// Concurrency probe — proves the stock/SAP write paths are claim-once under a real race.
//
// The defects this exists to catch are all "read state, decide, then write" with a gap in the
// middle. They are NOT reachable by a single sequential request, so no existing suite sees them:
// transfer-e2e drives one request at a time, and write-probe asks "who may write", not "what
// happens when two writes arrive together".
//
// Each case fires TWO simultaneous requests at ONE record and asserts on the DATABASE (and on the
// SAP mock's own document list), never on status codes — a 200 that did the work twice and a 200
// that correctly did nothing look identical from the outside.
//
//   node scripts/dev-harness/concurrency-probe.js
//
// Needs the harness from README.md plus the SAP mock:
//   node dev/sap-mock/server.js &
//   SAP_INTEGRATION_ENABLED=true SAP_BASE_URL=http://127.0.0.1:5051 SAP_USERNAME=u SAP_PASSWORD=p \
//     ./node_modules/.bin/next dev -p 3100
//
// Ports are env-overridable — :3100/:5001 are routinely the owner's own processes.
const path = require('path');
const { MongoClient } = require(path.resolve(__dirname, '../../node_modules/mongodb'));

const NEXT = process.env.PROBE_NEXT || 'http://localhost:3100';
const MOCK = process.env.PROBE_SAP_MOCK || 'http://127.0.0.1:5051';
const URI = process.env.PROBE_URI || 'mongodb://127.0.0.1:27018/cmms?replicaSet=rs0test&directConnection=true';
const MATDOC = '/sap/opu/odata/sap/API_MATERIAL_DOCUMENT_SRV/A_MaterialDocumentHeader';

// Five rounds per case. One round can pass by luck — the race window is small and scheduling is
// not ours to control — so a single clean round is not evidence. Any round that double-applies
// fails the case.
const ROUNDS = Number(process.env.PROBE_ROUNDS || 5);
const RUN = Date.now().toString().slice(-6);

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

// How many requests hit the record simultaneously. Two is the real-world case (a double-click),
// but the unguarded window between the read and the write is sub-millisecond, so two requests
// only collide by luck — a baseline that reproduces intermittently cannot prove a fix. Four
// makes it land consistently while testing the identical code path.
const CONCURRENCY = Number(process.env.PROBE_CONCURRENCY || 4);

/** Fire N identical requests with no await between them — this is the whole point. */
function allAtOnce(url, token, body) {
  const opts = {
    method: body.__method || 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ ...body, __method: undefined }),
  };
  return Promise.allSettled(Array.from({ length: CONCURRENCY }, () => fetch(url, opts)));
}

async function mockDocs(filter) {
  const r = await fetch(`${MOCK}${MATDOC}?$filter=${encodeURIComponent(filter)}`, {
    headers: { Authorization: 'Basic dTpw' },
  });
  const j = await r.json().catch(() => ({}));
  return j?.d?.results || [];
}

const results = [];
function record(name, detail, ok) {
  results.push({ name, detail, ok });
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(46)} ${detail}`);
}

(async () => {
  const client = await MongoClient.connect(URI);
  const db = client.db('cmms');
  const parts = db.collection('parts');
  const txs = db.collection('stocktransactions');
  const hist = db.collection('inventory_history'); // explicitly named at models/InventoryHistory.ts:46 — NOT the pluralised default

  const token = await login('super.e2e@gmail.com');
  const anyPart = await parts.findOne({});
  if (!anyPart) throw new Error('no parts seeded — run seed-multi-dept.js first');
  const dept = anyPart.department;

  // ⚠️ `recipient` is REQUIRED for an issue transaction by a pre('validate') hook
  // (models/StockTransaction.ts:302). The raw driver skips validation on insert, but the route's
  // own `save()` enforces it — so a fixture missing it produces a 400 and NO state change, which
  // reads exactly like "the guard worked". Assert on responses, not just on outcomes.
  const baseTx = (n, extra) => ({
    transactionNumber: n,
    transactionType: 'issue',
    transactionDate: new Date(),
    description: 'Concurrency probe fixture — do not use for anything else',
    recipient: 'Concurrency Probe',
    createdBy: 'probe', createdByName: 'Probe', department: dept,
    status: 'pending', priority: 'normal', currency: 'SGD',
    createdAt: new Date(), updatedAt: new Date(),
    ...extra,
  });

  /** Summarise both responses so a fixture error can never masquerade as a passing guard. */
  async function summarise(settled) {
    const out = [];
    for (const s of settled) {
      if (s.status !== 'fulfilled') { out.push('network-error'); continue; }
      const j = await s.value.json().catch(() => ({}));
      out.push(`${s.value.status}${j?.message ? ` ${String(j.message).slice(0, 60)}` : ''}`);
    }
    return out;
  }

  // ── Case 1: two approvals of one FMMS transaction ───────────────────────────────────────────
  // Expected: stock moves ONCE and exactly one inventory_history row exists. The bug applies the
  // delta twice, because `oldStatus` is read outside the session and withTransaction re-runs its
  // callback on a write conflict.
  console.log('\nCASE 1 — two concurrent approvals of one FMMS issue transaction');
  let worst1 = null;
  for (let i = 0; i < ROUNDS; i++) {
    const num = `CP-${RUN}-A${i}`;
    const partId = anyPart._id.toString();
    await parts.updateOne({ _id: anyPart._id }, { $set: { quantity: 100 } });
    const ins = await txs.insertOne(baseTx(num, {
      partSource: 'fmms',
      items: [{ partId, partNumber: anyPart.partNumber, partName: anyPart.name, quantity: 7 }],
    }));
    const id = ins.insertedId.toString();

    const settled = await allAtOnce(`${NEXT}/api/stock-transactions/${id}/status`, token, { status: 'approved' });
    const replies = await summarise(settled);

    const after = await parts.findOne({ _id: anyPart._id });
    const rows = await hist.countDocuments({ transactionNumber: num });
    // A round where NEITHER request succeeded proves nothing about the guard — the code under
    // test never ran. Fail it as invalid rather than counting it as a pass.
    const fired = replies.some((r) => r.startsWith('200'));
    if (!fired) {
      worst1 = worst1 || `no request succeeded — fixture/route error, guard untested: ${replies.join(' | ')}`;
      console.log(`     round ${i}: NEITHER request succeeded -> ${replies.join(' | ')}`);
      continue;
    }
    const ok = after.quantity === 93 && rows === 1;
    if (!ok && !worst1) worst1 = `qty ${after.quantity} (want 93), history rows ${rows} (want 1)`;
    if (!ok) console.log(`     round ${i}: qty=${after.quantity} history=${rows} -> ${replies.join(' | ')}  <-- DOUBLE APPLIED`);
  }
  record('FMMS approval applies inventory once',
    worst1 || `all ${ROUNDS} rounds: qty 100->93, 1 history row`, !worst1);

  // ── Case 2: two concurrent SAP retries of one transaction ───────────────────────────────────
  // Expected: the SAP mock holds exactly ONE material document for this transaction. Two means
  // FMMS posted the same goods movement twice, which SAP does not deduplicate.
  console.log('\nCASE 2 — two concurrent SAP retries of one transaction');
  let worst2 = null;
  for (let i = 0; i < ROUNDS; i++) {
    const num = `CP-${RUN}-B${i}`;
    const ins = await txs.insertOne(baseTx(num, {
      status: 'approved', partSource: 'sap', sapPostStatus: 'failed',
      items: [{
        partId: 'sap-row-key', partNumber: '5AS13CS00001', partName: 'DWF SPRAY 400 ML', quantity: 1,
        sapMaterial: '5AS13CS00001', sapPlant: 'SG20', sapStorageLocation: '5009', sapBaseUnit: 'EA',
      }],
    }));
    const id = ins.insertedId.toString();

    await allAtOnce(`${NEXT}/api/stock-transactions/${id}/sap`, token, { __method: 'POST', action: 'retry' });

    const docs = await mockDocs(`MaterialDocumentHeaderText eq '${num}'`);
    if (docs.length !== 1 && !worst2) worst2 = `${docs.length} SAP documents for one transaction (want 1)`;
    if (docs.length !== 1) console.log(`     round ${i}: ${docs.length} documents  <-- DOUBLE POSTED`);
  }
  record('SAP posts exactly one material document',
    worst2 || `all ${ROUNDS} rounds: exactly 1 document`, !worst2);

  // ── Case 3: two concurrent cancels of one posted transaction ────────────────────────────────
  // Same read-then-write shape in cancelPostedTransaction. Two reversals of one document is the
  // mirror-image corruption, and IT-11 is about to be run against the client's real system.
  console.log('\nCASE 3 — two concurrent SAP cancels of one posted transaction');
  let worst3 = null;
  for (let i = 0; i < ROUNDS; i++) {
    const num = `CP-${RUN}-C${i}`;
    const ins = await txs.insertOne(baseTx(num, {
      status: 'approved', partSource: 'sap', sapPostStatus: 'failed',
      items: [{
        partId: 'sap-row-key', partNumber: '5AS13CS00001', partName: 'DWF SPRAY 400 ML', quantity: 1,
        sapMaterial: '5AS13CS00001', sapPlant: 'SG20', sapStorageLocation: '5009', sapBaseUnit: 'EA',
      }],
    }));
    const id = ins.insertedId.toString();

    // Post it once, sequentially, so there is a real document to cancel.
    await fetch(`${NEXT}/api/stock-transactions/${id}/sap`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action: 'retry' }),
    });
    const posted = await txs.findOne({ _id: ins.insertedId });
    if (posted.sapPostStatus !== 'posted') { console.log(`     round ${i}: setup failed (${posted.sapPostStatus})`); continue; }
    const doc = posted.sapMaterialDocumentNumber;

    // The FMMS transaction must BE cancelled before SAP may be. `cancelPostedTransaction` refuses
    // otherwise — cancelling the document of an approved transaction would leave the stock issued
    // here and returned there. This probe used to fire straight at an `approved` fixture, which
    // silently tested the permissive old contract; after the guard landed it reported 0 reversals
    // and read exactly like a broken cancel path.
    await txs.updateOne({ _id: ins.insertedId }, { $set: { status: 'cancelled' } });

    await allAtOnce(`${NEXT}/api/stock-transactions/${id}/sap`, token, { __method: 'POST', action: 'cancel' });

    const reversals = await mockDocs(`ReferenceDocument eq '${doc}'`);
    if (reversals.length !== 1 && !worst3) worst3 = `${reversals.length} reversals of one document (want 1)`;
    if (reversals.length !== 1) console.log(`     round ${i}: ${reversals.length} reversals  <-- DOUBLE CANCELLED`);
  }
  record('SAP cancels exactly once',
    worst3 || `all ${ROUNDS} rounds: exactly 1 reversal`, !worst3);

  await txs.deleteMany({ transactionNumber: { $regex: `^CP-${RUN}-` } });
  await hist.deleteMany({ transactionNumber: { $regex: `^CP-${RUN}-` } });
  await client.close();

  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${failed === 0 ? 'ALL CASES PASSED' : `${failed} CASE(S) FAILED`}`);
  process.exit(failed);
})().catch((e) => { console.error('probe error:', e); process.exit(99); });
