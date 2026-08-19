/**
 * Seed the Facility department with demo data — and be able to remove it again.
 *
 * WHY. TYJ's demo hands out four logins, two of them Facility, but Facility has almost no data
 * (0 parts, 0 tickets, 0 daily-log activities, 0 stock transactions, 1 asset against ASRS's
 * 14/312/418/68). Half the demo accounts therefore open most modules onto a correct-but-empty
 * screen, and department scoping — the thing the maintenance fix just secured — cannot be shown at
 * all. `docs/DEMO_READINESS_AUDIT.md` R-10 calls this more important than any code fix.
 *
 * HOW. Everything is written through the **API as the Facility admin**, not by raw insert. That is
 * deliberate: `HANDOFF` §6.5 records the bcrypt trap from writing straight to Mongo, and going
 * through the API means model validation, `pre('save')` hooks, transaction numbering and department
 * scoping all run exactly as they do for a real user. If a payload is wrong, this fails loudly
 * instead of writing a row the app cannot read.
 *
 * REMOVAL. Every created id is recorded in `.facility-seed.json` beside this file. `--teardown`
 * reads that manifest and deletes precisely those rows — nothing is matched by name, so real
 * Facility data created during the demo is never touched.
 *
 *   node scripts/dev-harness/seed-facility.js              # seed
 *   node scripts/dev-harness/seed-facility.js --teardown   # remove exactly what was seeded
 *
 * 🔴 This is INVENTED data sitting in the same database as TYJ's real records. Run --teardown before
 * any mongodump that could reach them, alongside deleting the `fmmsprobe.*` accounts.
 */

const fs = require('fs');
const path = require('path');

const BASE = process.env.PROBE_NEXT || 'http://localhost:3000';
const EMAIL = process.env.SEED_USER || 'fmmsprobe.facility@gmail.com';
const PASSWORD = process.env.PROBE_PASSWORD || 'DemoPass!2026';
const DEPARTMENT = process.env.SEED_DEPARTMENT || 'Facility';
const MANIFEST = path.join(__dirname, '.facility-seed.json');

let token = '';
let EMAIL_OVERRIDE = '';
const created = { assets: [], parts: [], tickets: [] };

const api = async (method, endpoint, body) => {
  const res = await fetch(`${BASE}/api${endpoint}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
};

async function login() {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: EMAIL_OVERRIDE || EMAIL, password: PASSWORD }),
  });
  const body = await res.json();
  if (!body.token) throw new Error(`login failed for ${EMAIL_OVERRIDE || EMAIL}: ${res.status} ${body.message || ''}`);
  token = body.token;
}

/* ── the data ──────────────────────────────────────────────────────────────────────────────── */

const ASSETS = [
  ['Air Handling Unit AHU-01', 'Equipment', 'HVAC Plant Room', 'good', 18500],
  ['Chiller Unit CH-02', 'Equipment', 'HVAC Plant Room', 'good', 42000],
  ['Fire Pump FP-01', 'Equipment', 'Pump Room', 'excellent', 9800],
  ['Diesel Generator DG-01', 'Equipment', 'Generator Bay', 'fair', 65000],
  ['Passenger Lift LFT-03', 'Equipment', 'Block B Lobby', 'good', 88000],
  ['Water Booster Pump WP-04', 'Equipment', 'Pump Room', 'good', 5400],
];

const PARTS = [
  ['FAC-BLT-001', 'V-Belt A-52 (AHU drive)', 'Mechanical', 'Gates', 24, 12],
  ['FAC-FLT-002', 'Pre-filter panel 595x595x48', 'Consumables', 'Camfil', 40, 20],
  ['FAC-BRG-003', 'Deep groove ball bearing 6205-2RS', 'Mechanical', 'SKF', 16, 8],
  ['FAC-CTR-004', 'Contactor 3P 25A 240V', 'Electrical', 'Schneider', 10, 4],
  ['FAC-SEL-005', 'Mechanical seal 35mm (booster pump)', 'Mechanical', 'John Crane', 6, 3],
  ['FAC-OIL-006', 'Compressor oil ISO VG 46 (20L)', 'Consumables', 'Shell', 12, 6],
  ['FAC-FUS-007', 'HRC fuse link 63A', 'Electrical', 'Bussmann', 30, 15],
  ['FAC-GKT-008', 'Flange gasket DN80 EPDM', 'Consumables', 'Klinger', 25, 10],
  ['FAC-SNS-009', 'Differential pressure switch 0-500Pa', 'Instrumentation', 'Dwyer', 8, 4],
  ['FAC-BAT-010', 'Sealed lead-acid battery 12V 7Ah', 'Electrical', 'Panasonic', 14, 6],
  ['FAC-CPL-011', 'Flexible coupling element L090', 'Mechanical', 'Lovejoy', 9, 4],
  ['FAC-LMP-012', 'LED high-bay 150W 5000K', 'Electrical', 'Philips', 22, 10],
];

const TICKETS = [
  ['AHU-01 vibration on start-up', 'Noticeable vibration from the AHU-01 drive assembly during morning start-up. Belt tension suspected.', 'high', 'HVAC Plant Room'],
  ['Chiller CH-02 low delta-T', 'Chilled water delta-T reading below design. Requires investigation of flow balance.', 'medium', 'HVAC Plant Room'],
  ['Lift LFT-03 door re-opening intermittently', 'Block B lift doors re-open without obstruction roughly once per twenty cycles.', 'high', 'Block B Lobby'],
  ['Generator weekly test failed to auto-start', 'DG-01 did not auto-start on the scheduled weekly test. Started manually without fault.', 'critical', 'Generator Bay'],
  ['Booster pump WP-04 seal weeping', 'Minor water seepage at the mechanical seal. Collection tray in place.', 'medium', 'Pump Room'],
  ['Fire pump FP-01 pressure switch drift', 'Cut-in pressure drifting below set point over the last two weeks.', 'high', 'Pump Room'],
  ['High-bay lighting out in Bay 3', 'Four high-bay fittings not illuminating in Bay 3.', 'low', 'Warehouse Bay 3'],
  ['Pre-filters overdue for replacement', 'AHU pre-filters past the scheduled replacement interval.', 'medium', 'HVAC Plant Room'],
  ['Condensate drain blocked', 'Standing water in the AHU-01 condensate tray.', 'medium', 'HVAC Plant Room'],
  ['Panel MCB tripping intermittently', 'Distribution board MCB for the pump room trips roughly weekly.', 'high', 'Pump Room'],
  ['Lift emergency phone not connecting', 'Emergency intercom in LFT-03 does not reach the security desk.', 'critical', 'Block B Lobby'],
  ['Generator fuel level sensor reading low', 'Fuel gauge reads low while the tank is visibly near full.', 'low', 'Generator Bay'],
];

const REPORT_TYPE = { service: true, maintenance: false, incident: false, breakdown: false };

/* ── seed ──────────────────────────────────────────────────────────────────────────────────── */

async function seed() {
  await login();
  console.log(`Seeding ${DEPARTMENT} as ${EMAIL} -> ${BASE}\n`);

  for (const [assetName, category, location, condition, costPrice] of ASSETS) {
    const { status, json } = await api('POST', '/assets', {
      assetName,
      serialNo: `FAC-${assetName.split(' ').pop()}-${Math.floor(Math.random() * 9000 + 1000)}`,
      category,
      categoryName: category,
      statusText: 'operational',
      condition,
      department: DEPARTMENT,
      location,
      costPrice,
      productName: assetName,
    });
    const id = json?.data?.id || json?.data?._id;
    if (id) { created.assets.push(id); console.log(`  asset   ${assetName}`); }
    else console.log(`  asset   SKIPPED ${assetName} (${status}) ${String(json?.message || '').slice(0, 70)}`);
  }

  for (const [partNumber, name, category, supplier, quantity, minStock] of PARTS) {
    const { status, json } = await api('POST', '/parts', {
      partNumber, sku: partNumber, materialCode: name, name, category, supplier,
      department: DEPARTMENT, quantity, minStockLevel: minStock, unitPrice: 25,
    });
    const id = json?.data?.id || json?.data?._id;
    if (id) { created.parts.push(id); console.log(`  part    ${partNumber}  ${name}`); }
    else console.log(`  part    SKIPPED ${partNumber} (${status}) ${String(json?.message || '').slice(0, 70)}`);
  }

  for (const [title, description, priority, area] of TICKETS) {
    const { status, json } = await api('POST', '/tickets', {
      title, description, reportType: REPORT_TYPE, priority,
      department: DEPARTMENT, area, inCharge: 'Demo Facility Admin',
    });
    // Tickets answer `{ data: { ticket, ticketId } }`, not `{ data: { id } }` like assets and
    // parts. Reading only `data.id` recorded nothing while every row was in fact created — a
    // manifest that silently could not remove what it made.
    const id = json?.data?.ticket?.id || json?.data?.ticket?._id || json?.data?.id || json?.data?._id;
    if (id) { created.tickets.push(id); console.log(`  ticket  ${title}`); }
    else console.log(`  ticket  SKIPPED ${title} (${status}) ${String(json?.message || '').slice(0, 70)}`);
  }

  fs.writeFileSync(MANIFEST, JSON.stringify({ seededAt: new Date().toISOString(), base: BASE, created }, null, 2));
  console.log(`\nSEEDED assets=${created.assets.length} parts=${created.parts.length} tickets=${created.tickets.length}`);
  console.log(`manifest: ${MANIFEST}`);
}

/* ── teardown ──────────────────────────────────────────────────────────────────────────────── */

async function teardown() {
  if (!fs.existsSync(MANIFEST)) { console.log('No manifest — nothing was seeded from here.'); return; }
  const { created: rows } = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));

  // Teardown authenticates as a SUPER ADMIN, unlike seeding.
  // Deleting an asset is super-admin-only, so the Facility admin that created these rows gets 403
  // on exactly the assets it made — the first teardown removed the parts, left six assets behind,
  // and still deleted the manifest.
  EMAIL_OVERRIDE = process.env.TEARDOWN_USER || 'fmmsprobe.super@gmail.com';
  await login();

  let removed = 0;
  const failed = [];
  for (const [collection, endpoint] of [['tickets', '/tickets'], ['parts', '/parts'], ['assets', '/assets']]) {
    for (const id of rows[collection] || []) {
      const { status } = await api('DELETE', `${endpoint}/${id}`);
      if (status >= 200 && status < 300) removed += 1;
      else { failed.push(`${collection}/${id} (${status})`); console.log(`  could not delete ${collection}/${id} (${status})`); }
    }
  }

  if (failed.length) {
    // The manifest is the ONLY record of what is safe to delete. Removing it while rows survive
    // strands invented data in the client's database with no way to identify it.
    console.log(`\nKEPT the manifest — ${failed.length} row(s) could not be deleted. Fix and re-run.`);
    process.exitCode = 1;
    return;
  }
  fs.unlinkSync(MANIFEST);
  console.log(`REMOVED ${removed} seeded rows; manifest deleted.`);
}

(process.argv.includes('--teardown') ? teardown() : seed())
  .catch((error) => { console.error('SEED ERROR:', error.message); process.exit(1); });
