/**
 * Checklist library probe — authorization, department scope, dedupe, module isolation.
 *
 * Every mutation is confirmed against Mongo, not against the API response. Needs the multi-department
 * seed (`seed-multi-dept.js`), NOT `seed.js` — the two seed different users and each drops the DB.
 *
 * ⚠️ It CLEARS the `checklists` collection on every run. Point it at a throwaway harness only.
 *
 *   node scripts/dev-harness/checklist-probe.js
 */
const { execSync } = require('child_process')

// Env-overridable: :3100 is the harness port; :3000 is usually the owner's own dev server.
const BASE = `${process.env.PROBE_NEXT || 'http://localhost:3100'}/api`
const MONGO_PORT = process.env.PROBE_MONGO_PORT || '27018'

// PROBE_MONGO_EVAL lets this run against a deployment whose Mongo is NOT on a host port — e.g. the
// local Docker stack, where the port is container-internal:
//   PROBE_MONGO_EVAL="docker compose exec -T mongo mongosh --quiet cmms --eval"
const MONGO = process.env.PROBE_MONGO_EVAL || `mongosh --quiet --port ${MONGO_PORT} cmms --eval`

// Identities and the two departments are parameterised so this suite can be pointed at a real
// deployment's accounts instead of only the harness seed. DEPT_A is where super/adminA live;
// DEPT_B is the "other" department every cross-department assertion is written against.
const USERS = {
  super: process.env.PROBE_USER_SUPER || 'super.e2e@gmail.com',
  maintAdmin: process.env.PROBE_USER_ADMIN_A || 'maint.admin.e2e@gmail.com',
  prodAdmin: process.env.PROBE_USER_ADMIN_B || 'prod.admin.e2e@gmail.com',
  normal: process.env.PROBE_USER_NORMAL || 'normal.e2e@gmail.com',
}
const PASSWORD = process.env.PROBE_PASSWORD || 'Passw0rd!123'
const DEPT_A = process.env.PROBE_DEPT_A || 'Maintenance'
const DEPT_B = process.env.PROBE_DEPT_B || 'Production'

const tokens = {}
let pass = 0
let fail = 0
const failures = []

function mongo(js) {
  return execSync(`${MONGO} '${js}'`, { encoding: 'utf8' }).trim()
}

function check(name, ok, detail) {
  if (ok) { pass++; console.log(`  PASS  ${name}`) }
  else { fail++; failures.push(`${name} :: ${detail}`); console.log(`  FAIL  ${name}  -> ${detail}`) }
}

async function call(method, path, { token, body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
  let json = null
  try { json = await res.json() } catch { /* non-JSON */ }
  return { status: res.status, json }
}

async function login(key) {
  const res = await fetch(`${BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: USERS[key], password: PASSWORD }),
  })
  const json = await res.json()
  if (!json.success) throw new Error(`login ${key} failed: ${json.message}`)
  tokens[key] = json.token || json.data?.token
  if (!tokens[key]) throw new Error(`login ${key}: no token in body`)
}

const countInMongo = (filter) =>
  Number(mongo(`print(db.checklists.countDocuments(${JSON.stringify(filter)}))`))

async function main() {
  console.log('\n=== SETUP ===')
  mongo('db.checklists.deleteMany({})')
  console.log(`  cleared checklists (${countInMongo({})} rows)`)
  for (const key of Object.keys(USERS)) await login(key)
  console.log(`  logged in: ${Object.keys(tokens).join(', ')}`)

  console.log('\n=== 1. NO TOKEN -> 401 ===')
  for (const [method, path] of [
    ['GET', '/checklists?module=maintenance'],
    ['POST', '/checklists'],
    ['PUT', '/checklists/000000000000000000000000'],
    ['DELETE', '/checklists/000000000000000000000000'],
  ]) {
    const r = await call(method, path, { body: method === 'GET' ? undefined : { text: 'x' } })
    check(`${method} ${path.split('?')[0]} without a token is 401`, r.status === 401, `got ${r.status}`)
  }

  console.log('\n=== 2. HARVEST WRITES REAL ROWS ===')
  let r = await call('POST', '/checklists', {
    token: tokens.maintAdmin,
    body: { module: 'maintenance', department: DEPT_A, items: ['Check oil level', 'Inspect drive belts'] },
  })
  check('harvest of 2 new items returns 200', r.status === 200, `got ${r.status} ${JSON.stringify(r.json)}`)
  check('response reports added=2', r.json?.data?.added === 2, `added=${r.json?.data?.added}`)
  check('Mongo holds 2 Maintenance/maintenance rows',
    countInMongo({ department: DEPT_A, module: 'maintenance' }) === 2,
    `count=${countInMongo({ department: DEPT_A, module: 'maintenance' })}`)

  console.log('\n=== 3. DEDUPE (the unique index) ===')
  r = await call('POST', '/checklists', {
    token: tokens.maintAdmin,
    body: { module: 'maintenance', department: DEPT_A, items: ['Check oil level'] },
  })
  check('re-harvesting the same line adds nothing', r.json?.data?.added === 0, `added=${r.json?.data?.added}`)
  r = await call('POST', '/checklists', {
    token: tokens.maintAdmin,
    body: { module: 'maintenance', department: DEPT_A, items: ['CHECK OIL LEVEL', 'check Oil Level'] },
  })
  check('different casing adds nothing', r.json?.data?.added === 0, `added=${r.json?.data?.added}`)
  check('Mongo still holds exactly 2 rows',
    countInMongo({ department: DEPT_A, module: 'maintenance' }) === 2,
    `count=${countInMongo({ department: DEPT_A, module: 'maintenance' })}`)

  r = await call('POST', '/checklists', {
    token: tokens.maintAdmin,
    body: { module: 'maintenance', department: DEPT_A, items: ['Same line', 'same LINE', 'Same line'] },
  })
  check('duplicates WITHIN one request collapse to 1', r.json?.data?.added === 1, `added=${r.json?.data?.added}`)

  console.log('\n=== 4. BLANKS AND OVER-LONG LINES ARE DROPPED ===')
  r = await call('POST', '/checklists', {
    token: tokens.maintAdmin,
    body: { module: 'maintenance', department: DEPT_A, items: ['', '   ', '\t', 'x'.repeat(201)] },
  })
  check('blank and over-long lines add nothing', r.json?.data?.added === 0, `added=${r.json?.data?.added}`)
  check('no empty-text row reached Mongo', countInMongo({ text: '' }) === 0, `count=${countInMongo({ text: '' })}`)

  console.log('\n=== 5. MODULE ISOLATION ===')
  await call('POST', '/checklists', {
    token: tokens.maintAdmin,
    body: { module: 'safety', department: DEPT_A, items: ['Verify emergency stop'] },
  })
  r = await call('GET', '/checklists?module=maintenance', { token: tokens.maintAdmin })
  const maintTexts = (r.json?.data?.checklists ?? []).map((c) => c.text)
  check('maintenance list excludes the safety line',
    !maintTexts.includes('Verify emergency stop'), JSON.stringify(maintTexts))
  r = await call('GET', '/checklists?module=safety', { token: tokens.maintAdmin })
  const safetyTexts = (r.json?.data?.checklists ?? []).map((c) => c.text)
  check('safety list contains only the safety line',
    safetyTexts.length === 1 && safetyTexts[0] === 'Verify emergency stop', JSON.stringify(safetyTexts))

  console.log('\n=== 6. DEPARTMENT READ SCOPE ===')
  await call('POST', '/checklists', {
    token: tokens.prodAdmin,
    body: { module: 'maintenance', department: DEPT_B, items: ['Production only line'] },
  })
  r = await call('GET', '/checklists?module=maintenance', { token: tokens.normal })
  const normalTexts = (r.json?.data?.checklists ?? []).map((c) => c.text)
  check('a Production normal_user sees only Production lines',
    normalTexts.length === 1 && normalTexts[0] === 'Production only line', JSON.stringify(normalTexts))

  r = await call('GET', `/checklists?module=maintenance&department=${encodeURIComponent(DEPT_A)}`, { token: tokens.normal })
  const widened = (r.json?.data?.checklists ?? []).map((c) => c.text)
  check('a normal_user CANNOT widen with ?department=',
    widened.length === 1 && widened[0] === 'Production only line', JSON.stringify(widened))

  r = await call('GET', `/checklists?module=maintenance&department=${encodeURIComponent(DEPT_B)}`, { token: tokens.maintAdmin })
  const adminWidened = (r.json?.data?.checklists ?? []).map((c) => c.text)
  check('a department_admin CANNOT widen with ?department=',
    !adminWidened.includes('Production only line'), JSON.stringify(adminWidened))

  r = await call('GET', '/checklists?module=maintenance', { token: tokens.super })
  const superAll = (r.json?.data?.checklists ?? []).map((c) => c.text)
  check('a super_admin sees every department', superAll.includes('Production only line') && superAll.includes('Check oil level'),
    JSON.stringify(superAll))

  r = await call('GET', `/checklists?module=maintenance&department=${encodeURIComponent(DEPT_B)}`, { token: tokens.super })
  const superNarrow = (r.json?.data?.checklists ?? []).map((c) => c.text)
  check('a super_admin CAN narrow with ?department=',
    superNarrow.length === 1 && superNarrow[0] === 'Production only line', JSON.stringify(superNarrow))

  console.log('\n=== 7. DEPARTMENT WRITE SCOPE ===')
  r = await call('POST', '/checklists', {
    token: tokens.normal,
    body: { module: 'maintenance', department: DEPT_A, items: ['Cross-department write'] },
  })
  check('a normal_user writing to another department is 403', r.status === 403, `got ${r.status}`)
  check('the cross-department write reached nothing in Mongo',
    countInMongo({ text: 'Cross-department write' }) === 0, 'row exists')

  r = await call('POST', '/checklists', {
    token: tokens.normal,
    body: { module: 'maintenance', department: DEPT_B, items: ['Typed by a normal user'] },
  })
  check('a normal_user CAN add to their own department', r.status === 200 && r.json?.data?.added === 1,
    `got ${r.status} added=${r.json?.data?.added}`)

  r = await call('POST', '/checklists', {
    token: tokens.super,
    body: { module: 'maintenance', department: DEPT_B, items: ['Added by super for Production'] },
  })
  check('a super_admin CAN add for another department', r.status === 200 && r.json?.data?.added === 1,
    `got ${r.status} added=${r.json?.data?.added}`)
  check('it landed under Production, not the super admin\'s own department',
    countInMongo({ text: 'Added by super for Production', department: DEPT_B }) === 1, 'wrong department')

  console.log('\n=== 8. RENAME AND DELETE ARE ADMIN-ONLY ===')
  const prodList = await call('GET', '/checklists?module=maintenance', { token: tokens.prodAdmin })
  const prodRowId = (prodList.json?.data?.checklists ?? []).find((c) => c.text === 'Production only line')?.id
  check('found the Production row id via the API', !!prodRowId, JSON.stringify(prodList.json?.data?.checklists))

  r = await call('PUT', `/checklists/${prodRowId}`, { token: tokens.normal, body: { text: 'Renamed by normal' } })
  check('PUT as a normal_user is 403', r.status === 403, `got ${r.status}`)
  r = await call('DELETE', `/checklists/${prodRowId}`, { token: tokens.normal })
  check('DELETE as a normal_user is 403', r.status === 403, `got ${r.status}`)
  check('the row survived both attempts', countInMongo({ text: 'Production only line' }) === 1, 'row gone')

  r = await call('PUT', `/checklists/${prodRowId}`, { token: tokens.maintAdmin, body: { text: 'Renamed cross-dept' } })
  check('a Maintenance admin cannot rename a Production row', r.status === 403, `got ${r.status}`)

  r = await call('PUT', `/checklists/${prodRowId}`, { token: tokens.prodAdmin, body: { text: 'Production line renamed' } })
  check('the OWNING department_admin can rename', r.status === 200, `got ${r.status} ${JSON.stringify(r.json)}`)
  check('the rename persisted in Mongo', countInMongo({ text: 'Production line renamed' }) === 1, 'not renamed')

  r = await call('PUT', `/checklists/${prodRowId}`, { token: tokens.prodAdmin, body: { text: 'Typed by a normal user' } })
  check('renaming onto an existing line is 409', r.status === 409, `got ${r.status}`)

  r = await call('DELETE', `/checklists/${prodRowId}`, { token: tokens.prodAdmin })
  check('the OWNING department_admin can delete', r.status === 200, `got ${r.status}`)
  check('the row is gone from Mongo', countInMongo({ text: 'Production line renamed' }) === 0, 'row still there')

  console.log('\n=== 8b. AN ITEM CAN BE MOVED BETWEEN MODULE POOLS ===')
  mongo('db.checklists.deleteMany({})')
  await call('POST', '/checklists', {
    token: tokens.maintAdmin,
    body: { module: 'maintenance', department: DEPT_A, items: ['Movable line'] },
  })
  let list = await call('GET', '/checklists?module=maintenance', { token: tokens.maintAdmin })
  const movableId = (list.json?.data?.checklists ?? []).find((c) => c.text === 'Movable line')?.id
  check('the line starts in the maintenance pool', !!movableId, JSON.stringify(list.json?.data))

  r = await call('PUT', `/checklists/${movableId}`, {
    token: tokens.maintAdmin, body: { text: 'Movable line', module: 'safety' },
  })
  check('PUT with module=safety returns 200', r.status === 200, `got ${r.status} ${JSON.stringify(r.json)}`)
  check('it left the maintenance pool',
    countInMongo({ module: 'maintenance', text: 'Movable line' }) === 0, 'still in maintenance')
  check('it landed in the safety pool',
    countInMongo({ module: 'safety', text: 'Movable line' }) === 1, 'not in safety')

  list = await call('GET', '/checklists?module=safety', { token: tokens.maintAdmin })
  check('the safety picker query now returns it',
    (list.json?.data?.checklists ?? []).some((c) => c.text === 'Movable line'),
    JSON.stringify(list.json?.data?.checklists))

  r = await call('PUT', `/checklists/${movableId}`, {
    token: tokens.maintAdmin, body: { text: 'Movable line', module: 'nonsense' },
  })
  check('an unknown module on PUT is 400', r.status === 400, `got ${r.status}`)

  // "Both" in the UI is two rows, one per pool — prove the second insert is not blocked by the first.
  await call('POST', '/checklists', {
    token: tokens.maintAdmin,
    body: { module: 'maintenance', department: DEPT_A, items: ['Movable line'] },
  })
  check('the SAME text can exist in both pools at once',
    countInMongo({ text: 'Movable line' }) === 2, `count=${countInMongo({ text: 'Movable line' })}`)

  console.log('\n=== 9. BAD INPUT ===')
  r = await call('GET', '/checklists?module=nonsense', { token: tokens.maintAdmin })
  check('an unknown module on GET is 400', r.status === 400, `got ${r.status}`)
  r = await call('POST', '/checklists', { token: tokens.maintAdmin, body: { module: 'nonsense', department: DEPT_A, items: [] } })
  check('an unknown module on POST is 400', r.status === 400, `got ${r.status}`)
  r = await call('POST', '/checklists', { token: tokens.maintAdmin, body: { module: 'maintenance', department: '', items: [] } })
  check('a missing department is 400', r.status === 400, `got ${r.status}`)
  r = await call('POST', '/checklists', { token: tokens.maintAdmin, body: { module: 'maintenance', department: DEPT_A, items: 'not-an-array' } })
  check('a non-array items is 400', r.status === 400, `got ${r.status}`)
  r = await call('DELETE', '/checklists/not-an-objectid', { token: tokens.maintAdmin })
  check('a malformed id is 400, not 500', r.status === 400, `got ${r.status}`)
  r = await call('DELETE', '/checklists/000000000000000000000000', { token: tokens.maintAdmin })
  check('a missing id is 404', r.status === 404, `got ${r.status}`)

  console.log('\n=== 10. toJSON MAPS id (the .lean() trap) ===')
  r = await call('GET', '/checklists?module=maintenance', { token: tokens.maintAdmin })
  const first = r.json?.data?.checklists?.[0]
  check('list rows expose `id`, not `_id`', !!first?.id && first._id === undefined,
    JSON.stringify(Object.keys(first || {})))

  console.log('\n=== 11. TRUST BOUNDARY: the UI cannot send these, a client can ===')
  r = await call('POST', '/checklists', {
    token: tokens.maintAdmin,
    body: { module: 'maintenance', department: DEPT_A, items: [{ a: 1 }, ['x'], 42, true, null] },
  })
  check('non-string items are rejected, not coerced', r.json?.data?.added === 0, `added=${r.json?.data?.added}`)
  check('no "[object Object]" row was created',
    countInMongo({ text: '[object Object]' }) === 0, 'junk row exists')

  r = await call('POST', '/checklists', {
    token: tokens.maintAdmin,
    body: { module: 'maintenance', department: DEPT_A, items: Array.from({ length: 5000 }, (_, i) => `bulk ${i}`) },
  })
  check('an oversized batch is 400', r.status === 400, `got ${r.status}`)
  check('none of the oversized batch was written', countInMongo({ text: 'bulk 0' }) === 0, 'rows written')

  r = await call('GET', `/checklists?module=maintenance&search=${encodeURIComponent('seal (')}`, { token: tokens.maintAdmin })
  check('an unescaped-regex search returns 200, not 500', r.status === 200, `got ${r.status}`)

  console.log('\n=== 12. CONCURRENCY: several users harvest the SAME new line at once ===')
  mongo('db.checklists.deleteMany({})')
  const shared = ['Race line one', 'Race line two', 'Race line three']
  const raced = await Promise.all(Array.from({ length: 10 }, () =>
    call('POST', '/checklists', { token: tokens.maintAdmin, body: { module: 'maintenance', department: DEPT_A, items: shared } })))
  check('all 10 concurrent harvests return 200 (no E11000 leaking as a 500)',
    raced.every((x) => x.status === 200), JSON.stringify(raced.map((x) => x.status)))
  check('exactly 3 rows exist — the race created no duplicates',
    countInMongo({}) === 3, `count=${countInMongo({})}`)
  check('exactly one caller reports having added them',
    raced.filter((x) => (x.json?.data?.added ?? 0) > 0).length === 1,
    JSON.stringify(raced.map((x) => x.json?.data?.added)))

  console.log(`\n=== RESULT: ${pass} passed, ${fail} failed ===`)
  if (fail > 0) { failures.forEach((f) => console.log(`  - ${f}`)); process.exit(1) }
}

main().catch((error) => { console.error('\nPROBE CRASHED:', error); process.exit(1) })
