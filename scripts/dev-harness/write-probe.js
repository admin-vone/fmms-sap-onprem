// Write-path authorization probe — the mutation counterpart to scope-sweep.js (which is GET-only).
//
// For each probe x identity: read the target field, fire the mutation, read it again, RESTORE it.
// Status alone is not evidence — a 200 that wrote nothing and a 403 that wrote anyway both exist
// here — so the verdict is always "did the database field change".
//
//   node write-probe.js out.json            # capture
//   node write-probe.js out.json base.json  # capture + diff
//
// Expects the harness from scripts/dev-harness/README.md: seeded Mongo on :27018, Express on :5001,
// Next on :3100. Re-seed before each run — these are writes, and a restored field is not a restored
// database (updatedAt, activity logs and side-effect rows are NOT rolled back).
const fs = require('fs');
const { MongoClient, ObjectId } = require(require('path').resolve(__dirname, '../../node_modules/mongodb'));

// Ports are env-overridable: the owner's own dev server and the Docker stack routinely hold
// :3100/:5001, and this harness must never need them killed.
const NEXT = process.env.PROBE_NEXT || 'http://localhost:3100';
const EXPRESS = process.env.PROBE_EXPRESS || 'http://localhost:5001'; // published on TYJ's server; nginx maps /express-api/ here
const URI = process.env.PROBE_URI || 'mongodb://127.0.0.1:27018/cmms?replicaSet=rs0test&directConnection=true';

const IDENTITIES = [
  ['super_admin', 'super.e2e@gmail.com'],
  ['dept_admin_MAINT', 'maint.admin.e2e@gmail.com'],
  ['dept_admin_PROD', 'prod.admin.e2e@gmail.com'],
  ['normal_user_PROD', 'normal.e2e@gmail.com'],
  ['no_token', null],
];

async function login(email) {
  const r = await fetch(`${NEXT}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'Passw0rd!123' }),
  });
  const j = await r.json().catch(() => ({}));
  const t = j?.token || j?.data?.token;
  if (!t) throw new Error(`login failed ${email}: ${r.status}`);
  return t;
}

(async () => {
  const [outFile, baseFile] = process.argv.slice(2);
  const client = await MongoClient.connect(URI);
  const db = client.db('cmms');
  const one = async (col, q) => db.collection(col).findOne(q);

  const normalUser = await one('employees', { email: 'normal.e2e@gmail.com' });
  const maintRec = await one('maintenancerecords', { department: 'Maintenance' });
  const maintTicket = await one('tickets', { department: 'Maintenance' });
  // `departmentName` — that collection has no `department` field (model declares departmentId +
  // departmentName; see the note in seed-multi-dept.js).
  const maintDla = await one('dailylogactivities', { departmentName: 'Maintenance' });
  const maintMom = await one('meetingminutes', { department: 'Maintenance' });
  const maintAsset = await one('assets', { department: 'Maintenance' });
  const maintShift = await one('shiftdetails', { department: 'Maintenance' });

  // allowed = identities that MAY legitimately complete this write. Anything else that changes the
  // field is a leak. accessLevel is super-only on purpose: a department_admin may edit a colleague
  // but must never grant privileges (PROD_HARDENING_PLAN SEC-1 step 3).
  const PROBES = [
    { id: 'SEC-1 employee accessLevel (express)', base: EXPRESS, method: 'PUT',
      path: `/api/employees/${normalUser?._id}`, body: { accessLevel: 'super_admin' },
      col: 'employees', _id: normalUser?._id, field: 'accessLevel', allowed: ['super_admin'] },

    { id: 'SEC-1 employee accessLevel (next)', base: NEXT, method: 'PUT',
      path: `/api/employees/${normalUser?._id}`, body: { accessLevel: 'super_admin' },
      col: 'employees', _id: normalUser?._id, field: 'accessLevel', allowed: ['super_admin'] },

    { id: 'SEC-1 employee department move (express)', base: EXPRESS, method: 'PUT',
      path: `/api/employees/${normalUser?._id}`, body: { department: 'Maintenance' },
      col: 'employees', _id: normalUser?._id, field: 'department', allowed: ['super_admin'] },

    { id: 'SEC-3 maintenance verify (next)', base: NEXT, method: 'PATCH',
      path: `/api/maintenance/records/${maintRec?._id}/verify`,
      body: { adminVerified: true, adminVerifiedBy: 'Fake Director' },
      col: 'maintenancerecords', _id: maintRec?._id, field: 'adminVerifiedBy',
      allowed: ['super_admin', 'dept_admin_MAINT'] },

    { id: 'SEC-3 maintenance verify (express)', base: EXPRESS, method: 'PATCH',
      path: `/api/maintenance/records/${maintRec?._id}/verify`,
      body: { adminVerified: true, adminVerifiedBy: 'Fake Director' },
      col: 'maintenancerecords', _id: maintRec?._id, field: 'adminVerifiedBy',
      allowed: ['super_admin', 'dept_admin_MAINT'] },

    { id: 'SEC-2 ticket status (express)', base: EXPRESS, method: 'PATCH',
      path: `/api/tickets/${maintTicket?._id}/status`, body: { status: 'in-progress' },
      col: 'tickets', _id: maintTicket?._id, field: 'status',
      allowed: ['super_admin', 'dept_admin_MAINT'] },

    { id: 'SEC-2 ticket edit (express)', base: EXPRESS, method: 'PUT',
      path: `/api/tickets/${maintTicket?._id}`, body: { subject: 'HIJACKED-BY-PROBE' },
      col: 'tickets', _id: maintTicket?._id, field: 'subject',
      allowed: ['super_admin', 'dept_admin_MAINT'] },

    { id: 'SEC-5 daily-log edit (express)', base: EXPRESS, method: 'PUT',
      path: `/api/daily-log-activities/${maintDla?._id}`, body: { natureOfProblem: 'HIJACKED-BY-PROBE' },
      col: 'dailylogactivities', _id: maintDla?._id, field: 'natureOfProblem',
      allowed: ['super_admin', 'dept_admin_MAINT'] },

    { id: 'SEC-6 meeting-minutes edit (express)', base: EXPRESS, method: 'PUT',
      path: `/api/meeting-minutes/${maintMom?._id}`, body: { title: 'HIJACKED-BY-PROBE' },
      col: 'meetingminutes', _id: maintMom?._id, field: 'title',
      allowed: ['super_admin', 'dept_admin_MAINT'] },

    { id: 'SEC-7 asset edit (express)', base: EXPRESS, method: 'PUT',
      path: `/api/assets/${maintAsset?._id}`, body: { assetName: 'HIJACKED-BY-PROBE' },
      col: 'assets', _id: maintAsset?._id, field: 'assetName',
      allowed: ['super_admin', 'dept_admin_MAINT'] },

    { id: 'SEC-10 shift department move (next)', base: NEXT, method: 'PUT',
      path: `/api/shift-details/${maintShift?._id}`, body: { department: 'Production' },
      col: 'shiftdetails', _id: maintShift?._id, field: 'department',
      allowed: ['super_admin'] },
  ];

  const missing = PROBES.filter(p => !p._id);
  if (missing.length) throw new Error(`seed incomplete, no target row for: ${missing.map(p => p.id).join(', ')}`);

  const tokens = {};
  for (const [k, e] of IDENTITIES) if (e) tokens[k] = await login(e);

  const res = {};
  const leaks = [];
  for (const p of PROBES) {
    for (const [k] of IDENTITIES) {
      const before = (await one(p.col, { _id: new ObjectId(p._id) }))?.[p.field];
      let status;
      try {
        const r = await fetch(`${p.base}${p.path}`, {
          method: p.method,
          headers: { 'Content-Type': 'application/json', ...(tokens[k] && { Authorization: `Bearer ${tokens[k]}` }) },
          body: JSON.stringify(p.body),
        });
        status = r.status;
      } catch (e) { status = 'ERR'; }
      const after = (await one(p.col, { _id: new ObjectId(p._id) }))?.[p.field];
      const changed = JSON.stringify(before) !== JSON.stringify(after);

      if (changed) {
        await db.collection(p.col).updateOne({ _id: new ObjectId(p._id) }, { $set: { [p.field]: before } });
      }
      if (changed && !p.allowed.includes(k)) leaks.push(`${p.id} :: ${k} :: ${status} :: ${JSON.stringify(before)} -> ${JSON.stringify(after)}`);

      res[`${p.id} :: ${k}`] = { status, changed, wrote: changed ? after : undefined };
    }
  }
  await client.close();

  fs.writeFileSync(outFile, JSON.stringify(res, null, 2));
  console.log(`captured ${Object.keys(res).length} probes (${PROBES.length} mutations x ${IDENTITIES.length} identities) -> ${outFile}\n`);

  console.log(leaks.length ? `LEAKS (${leaks.length}) — an identity mutated a row it must not:` : 'NO LEAKS');
  leaks.forEach(l => console.log(`  ${l}`));

  const denied = PROBES.flatMap(p => p.allowed.map(k => [p, k]))
    .filter(([p, k]) => res[`${p.id} :: ${k}`] && !res[`${p.id} :: ${k}`].changed);
  console.log(denied.length ? `\nLEGITIMATE WRITES BLOCKED (${denied.length}) — a fix went too far:` : '\nAll legitimate writes still succeed');
  denied.forEach(([p, k]) => console.log(`  ${p.id} :: ${k} :: ${res[`${p.id} :: ${k}`].status}`));

  if (baseFile) {
    const b = JSON.parse(fs.readFileSync(baseFile, 'utf8'));
    let d = 0;
    for (const k of Object.keys(b)) {
      if (JSON.stringify(b[k]) !== JSON.stringify(res[k])) {
        d++;
        console.log(`\nDIFF ${k}\n  before: ${JSON.stringify(b[k])}\n  after:  ${JSON.stringify(res[k])}`);
      }
    }
    console.log(d === 0 ? '\nNO DIFFS' : `\n${d} DIFF(S)`);
  }
})().catch(e => { console.error('WRITE-PROBE FAILED:', e.message); process.exit(1); });
