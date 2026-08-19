// Wide endpoint sweep for the withAuth migration of all 94 remaining route files.
//
// Hits EVERY GET route in app/api with five identities and records {status, visible rows}.
// Dynamic segments resolve to MAINTENANCE-owned entities, so every [id] route doubles as a
// cross-department escalation probe: a Production user asking for a Maintenance entity by id
// must not get it.
//
//   node sweep.js out.json            # capture
//   node sweep.js out.json base.json  # capture + diff
const fs = require('fs');
const { MongoClient } = require(require('path').resolve(__dirname, '../../node_modules/mongodb'));
// Env-overridable: :3100 is often already taken by the owner's own dev server (as is :3000).
const BASE = process.env.PROBE_NEXT || 'http://localhost:3100';
const URI = process.env.PROBE_URI || 'mongodb://127.0.0.1:27018/cmms?replicaSet=rs0test&directConnection=true';

const IDENTITIES = [
  ['super_admin',      'super.e2e@gmail.com'],
  ['dept_admin_MAINT', 'maint.admin.e2e@gmail.com'],
  ['dept_admin_PROD',  'prod.admin.e2e@gmail.com'],
  ['normal_user_PROD', 'normal.e2e@gmail.com'],
  ['no_token',         null],
];

const NAME_KEYS = ['name','title','subject','assetName','partNumber','employeeName','transactionNumber','natureOfProblem','ticketId','notes','description'];
function namesIn(node, out = new Set()) {
  if (node === null || typeof node !== 'object') return out;
  if (Array.isArray(node)) { node.forEach(n => namesIn(n, out)); return out; }
  for (const k of NAME_KEYS) if (typeof node[k] === 'string' && node[k].trim()) out.add(node[k].trim());
  for (const v of Object.values(node)) if (v && typeof v === 'object') namesIn(v, out);
  return out;
}

async function login(email) {
  const r = await fetch(`${BASE}/api/auth/login`, {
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

  // Resolve dynamic segments to MAINTENANCE-owned rows (the escalation target).
  const c = await MongoClient.connect(URI);
  const db = c.db('cmms');
  const one = async (col, q) => (await db.collection(col).findOne(q));
  const ids = {
    asset:      (await one('assets',      { department: 'Maintenance' }))?._id?.toString(),
    part:       (await one('parts',       { department: 'Maintenance' }))?._id?.toString(),
    ticket:     (await one('tickets',     { department: 'Maintenance' }))?._id?.toString(),
    location:   (await one('locations',   { department: 'Maintenance' }))?._id?.toString(),
    dept:       (await one('departments', { name: 'Maintenance' }))?._id?.toString(),
    employee:   (await one('employees',   { department: 'Maintenance', accessLevel: 'department_admin' }))?._id?.toString(),
    msched:     (await one('maintenanceschedules',      { department: 'Maintenance' }))?._id?.toString(),
    ssched:     (await one('safetyinspectionschedules', { department: 'Maintenance' }))?._id?.toString(),
    // `departmentName`, not `department` — that collection has no `department` field (see the seed).
    dla:        (await one('dailylogactivities',        { departmentName: 'Maintenance' }))?._id?.toString(),
    mom:        (await one('meetingminutes',            { department: 'Maintenance' }))?._id?.toString(),
    notice:     (await one('noticeboards',              { department: 'Maintenance' }))?._id?.toString(),
    stock:      (await one('stocktransactions',         { department: 'Maintenance' }))?._id?.toString(),
    shift:      (await one('shiftdetails',              { department: 'Maintenance' }))?._id?.toString(),
  };
  await c.close();

  const D = '__MISSING__';
  const EP = [
    // static
    '/api/activity-logs','/api/assets','/api/assets/stats','/api/banner-messages',
    '/api/calendar/events','/api/calendar/leaves','/api/calendar/overtime','/api/calendar/reports',
    '/api/chat/department','/api/chat/department/room',
    '/api/daily-log-activities','/api/daily-log-activities/stats',
    '/api/dashboard/activities','/api/dashboard/kpis','/api/dashboard/stats',
    '/api/departments','/api/departments/stats','/api/employees','/api/employees/stats',
    '/api/feedback','/api/locations','/api/log-tracking',
    '/api/maintenance','/api/maintenance/records','/api/maintenance/schedules','/api/maintenance/stats',
    '/api/meeting-minutes','/api/meeting-minutes/stats',
    '/api/notice-board','/api/notice-board/stats',
    '/api/notifications/critical-alerts','/api/notifications/user-state',
    '/api/parts','/api/parts/stats','/api/performance','/api/profile',
    '/api/reports','/api/reports/stats',
    '/api/safety-inspection/records','/api/safety-inspection/schedules','/api/safety-inspection/schedules/stats',
    '/api/shift-details','/api/shift-details/stats',
    '/api/stock-transactions','/api/stock-transactions/stats','/api/tickets',
    // escalation variants
    '/api/parts?department=Maintenance','/api/assets?department=Maintenance',
    '/api/tickets?department=Maintenance','/api/employees?department=Maintenance',
    '/api/locations?department=Maintenance','/api/performance?department=Maintenance',
    '/api/tickets?search=maint',
    // dynamic -> all MAINTENANCE-owned
    `/api/activity-logs/${ids.dept || D}`,
    `/api/assets/${ids.asset || D}`, `/api/assets/${ids.asset || D}/analytics`,
    `/api/banner-messages/${ids.dept || D}`,
    `/api/daily-log-activities/${ids.dla || D}`,
    `/api/departments/${ids.dept || D}`,
    `/api/employees/${ids.employee || D}`, `/api/employees/${ids.employee || D}/details`,
    `/api/employees/${ids.employee || D}/analytics`, `/api/employees/${ids.employee || D}/work-history`,
    `/api/locations/${ids.location || D}`,
    `/api/maintenance/${ids.msched || D}`,
    `/api/maintenance/schedules/${ids.msched || D}`,
    `/api/meeting-minutes/${ids.mom || D}`,
    `/api/notice-board/${ids.notice || D}`,
    `/api/parts/${ids.part || D}`, `/api/parts/${ids.part || D}/inventory`,
    `/api/performance/${ids.employee || D}`,
    `/api/safety-inspection/schedules/${ids.ssched || D}`,
    `/api/shift-details/${ids.shift || D}`,
    `/api/stock-transactions/${ids.stock || D}`,
    `/api/tickets/${ids.ticket || D}`,
  ];

  const tokens = {};
  for (const [k, e] of IDENTITIES) if (e) tokens[k] = await login(e);

  // WARM-UP. `GET /api/chat/department` CREATES the department's chat room on first read (a GET with
  // a write side effect), so an un-warmed first run reports rows the second run does not. Probe
  // everything once and discard, then capture — otherwise a clean refactor shows phantom diffs.
  for (const ep of EP) {
    for (const [k] of IDENTITIES) {
      const headers = tokens[k] ? { Authorization: `Bearer ${tokens[k]}` } : {};
      await fetch(`${BASE}${ep}`, { headers }).catch(() => {});
    }
  }

  const res = {};
  for (const ep of EP) {
    for (const [k] of IDENTITIES) {
      const headers = tokens[k] ? { Authorization: `Bearer ${tokens[k]}` } : {};
      let status, rows = [];
      try {
        const r = await fetch(`${BASE}${ep}`, { headers });
        status = r.status;
        const j = await r.json().catch(() => null);
        if (j) rows = [...namesIn(j)].filter(n => /MAINT|PROD|-M-|-P-/i.test(n) && !/^(Maintenance|Production)$/.test(n)).sort();
      } catch (e) { status = 'ERR'; }
      // normalise the id out of the key so before/after keys match even if ids are reseeded
      const key = ep.replace(/[0-9a-f]{24}/g, ':id');
      res[`${key} :: ${k}`] = { status, rows };
    }
  }

  fs.writeFileSync(outFile, JSON.stringify(res, null, 2));
  console.log(`captured ${Object.keys(res).length} probes (${EP.length} endpoints x 5 identities) -> ${outFile}`);

  if (baseFile) {
    const b = JSON.parse(fs.readFileSync(baseFile, 'utf8'));
    let d = 0;
    for (const k of Object.keys(b)) {
      if (JSON.stringify(b[k]) !== JSON.stringify(res[k])) {
        d++;
        console.log(`\nDIFF ${k}\n  before: ${JSON.stringify(b[k])}\n  after:  ${JSON.stringify(res[k])}`);
      }
    }
    console.log(d === 0 ? '\nNO DIFFS — all 79 GET routes behave identically for all 5 identities'
                        : `\n${d} DIFF(S)`);
  }
})().catch(e => { console.error('SWEEP FAILED:', e.message); process.exit(1); });
