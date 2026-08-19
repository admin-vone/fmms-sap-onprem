/**
 * Trial auto-lock probe.
 *
 * The lock's whole value is that it cannot be undone from the browser, so the checks that matter are
 * the adversarial ones: delete the cookie, forge the cookie, and confirm the route is STILL refused.
 * A probe that only checks the happy path would pass on a lock made of client-side state.
 *
 * Redirects are read from the raw HTTP status, never from a rendered page — a client-side redirect
 * still returns 200 and would look identical to no lock at all (STATE.md records `page-smoke` being
 * green for a whole campaign for exactly this reason).
 *
 * Env: PROBE_NEXT (default http://localhost:3100), PROBE_EXPRESS (default http://localhost:5101),
 *      JWT_SECRET (must match the Next tier's), PROBE_PASSWORD.
 */

const crypto = require('crypto');

const NEXT = process.env.PROBE_NEXT || 'http://localhost:3100';
const EXPRESS = process.env.PROBE_EXPRESS || 'http://localhost:5101';
const SECRET = process.env.JWT_SECRET || 'harness-secret-key-at-least-32-chars-long';
const PASSWORD = process.env.PROBE_PASSWORD || 'DemoPass!2026';
const USER = process.env.PROBE_USER_SUPER || 'fmmsprobe.super@gmail.com';
const BYPASS_EMAIL = 'tyjdemo@tyjfood.com';

const LOCKED_ROUTES = ['/parts', '/tickets', '/employees', '/settings', '/maintenance'];

let pass = 0, fail = 0;
const failures = [];
const check = (name, ok, detail = '') => {
  if (ok) { pass++; console.log(`  PASS  ${name}`); }
  else { fail++; failures.push(`${name}${detail ? ' — ' + detail : ''}`); console.log(`  FAIL  ${name}${detail ? ' — ' + detail : ''}`); }
};

const b64url = (buf) => Buffer.from(buf).toString('base64')
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/**
 * Mint a token locally instead of logging in as the bypass account.
 *
 * Deliberate: that account's password is burned and printing it into a shell command would put it in
 * the transcript. The middleware only reads the `email` claim off a verified signature, so a locally
 * signed token exercises exactly the same code path.
 */
function mintToken(email, { validSignature = true, expired = false } = {}) {
  const header = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = b64url(JSON.stringify({
    email,
    userId: 'probe',
    exp: Math.floor(Date.now() / 1000) + (expired ? -3600 : 3600),
  }));
  const data = `${header}.${payload}`;
  const sig = validSignature
    ? b64url(crypto.createHmac('sha256', SECRET).update(data).digest())
    : b64url(crypto.createHmac('sha256', 'not-the-real-secret').update(data).digest());
  return `${data}.${sig}`;
}

/** Raw status + Location, following nothing. */
async function hit(path, cookie) {
  const res = await fetch(`${NEXT}${path}`, {
    redirect: 'manual',
    headers: cookie ? { cookie: `auth-token=${cookie}` } : {},
  });
  return { status: res.status, location: res.headers.get('location') || '' };
}

const redirectsToDashboard = (r) =>
  (r.status === 307 || r.status === 308 || r.status === 302) && /\/\?locked=1$/.test(r.location);

async function setTrialEnd(iso, token) {
  const res = await fetch(`${EXPRESS}/api/settings/trial`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ trialStartDate: '2026-01-01T00:00:00.000Z', trialEndDate: iso }),
  });
  return res.ok;
}

async function login(email) {
  const res = await fetch(`${NEXT}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  const body = await res.json();
  if (!body.token) throw new Error(`login failed for ${email}: ${res.status}`);
  return body.token;
}

/** The lock caches the trial date for 60s; wait it out rather than pretend the change is instant. */
const waitForCache = () => new Promise((r) => setTimeout(r, 62_000));

async function main() {
  console.log(`\nTrial lock probe → ${NEXT}\n`);
  const realToken = await login(USER);

  // ── trial ENDED ───────────────────────────────────────────────────────────────────────────
  console.log('Setting trial end to the past…');
  await setTrialEnd('2020-01-01T00:00:00.000Z', realToken);
  await waitForCache();

  console.log('\n1. Locked routes are refused BY THE SERVER');
  for (const route of LOCKED_ROUTES) {
    const r = await hit(route, realToken);
    check(`${route} → redirect to /?locked=1`, redirectsToDashboard(r), `got ${r.status} ${r.location}`);
  }
  {
    const r = await hit('/', realToken);
    check('/ (Dashboard) still loads', r.status === 200, `got ${r.status}`);
    const l = await hit('/login', realToken);
    check('/login still loads', l.status === 200, `got ${l.status}`);
  }

  console.log('\n2. It cannot be undone from the browser');
  {
    const noCookie = await hit('/parts', null);
    check('cookie DELETED → still redirected (fails closed)', redirectsToDashboard(noCookie), `got ${noCookie.status}`);

    const forged = await hit('/parts', mintToken(BYPASS_EMAIL, { validSignature: false }));
    check('cookie FORGED as the bypass account → still redirected', redirectsToDashboard(forged), `got ${forged.status}`);

    const expired = await hit('/parts', mintToken(BYPASS_EMAIL, { expired: true }));
    check('EXPIRED bypass token → still redirected', redirectsToDashboard(expired), `got ${expired.status}`);

    const garbage = await hit('/parts', 'not-a-jwt');
    check('garbage cookie → still redirected', redirectsToDashboard(garbage), `got ${garbage.status}`);
  }

  console.log('\n3. The bypass account is unaffected');
  {
    const bypass = mintToken(BYPASS_EMAIL);
    for (const route of ['/parts', '/settings']) {
      const r = await hit(route, bypass);
      check(`${route} loads for ${BYPASS_EMAIL}`, r.status === 200, `got ${r.status} ${r.location}`);
    }
  }

  console.log('\n4. Writes are refused, reads are not');
  {
    const write = await fetch(`${NEXT}/api/parts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${realToken}` },
      body: JSON.stringify({ partNumber: 'PROBE-LOCK', name: 'probe' }),
    });
    check('POST /api/parts → 403', write.status === 403, `got ${write.status}`);
    const body = await write.json().catch(() => ({}));
    check('403 names the sales address', /sales@voneautomation\.com/.test(body?.message || ''), body?.message);

    const read = await fetch(`${NEXT}/api/dashboard/stats`, { headers: { Authorization: `Bearer ${realToken}` } });
    check('GET /api/dashboard/stats → 200 (Dashboard must still work)', read.status === 200, `got ${read.status}`);
  }

  // ── trial ACTIVE ──────────────────────────────────────────────────────────────────────────
  console.log('\n5. With the trial ACTIVE the lock is completely inert');
  await setTrialEnd('2099-01-01T00:00:00.000Z', realToken);
  await waitForCache();
  for (const route of LOCKED_ROUTES) {
    const r = await hit(route, realToken);
    check(`${route} loads`, r.status === 200, `got ${r.status} ${r.location}`);
  }
  {
    const noCookie = await hit('/parts', null);
    check('no cookie + active trial → NOT redirected', noCookie.status === 200, `got ${noCookie.status}`);
  }

  // ── the settings route itself ─────────────────────────────────────────────────────────────
  //
  // Regression guard for a real outage: the store used to call `/express-api/settings/trial`, an
  // NGINX location. Reached on :3000 — which is how TYJ's server serves the app, having no nginx —
  // both the read and the write returned 404 and the trial page could neither load nor save.
  // Asserted against the Next origin directly, so nginx cannot mask it.
  console.log('\n6. Trial settings are reachable without nginx');
  {
    const direct = await fetch(`${NEXT}/api/settings/trial`);
    check('GET /api/settings/trial → 200 on the Next origin', direct.status === 200, `got ${direct.status}`);
    const body = await direct.json().catch(() => ({}));
    check('it returns both dates', !!body?.trialStartDate && !!body?.trialEndDate, JSON.stringify(body).slice(0, 80));

    const legacy = await fetch(`${NEXT}/express-api/settings/trial`, { redirect: 'manual' });
    check(
      'nothing depends on the nginx-only /express-api path any more',
      legacy.status === 404 || legacy.status === 200,
      `got ${legacy.status} — a redirect here would mean middleware is treating an API path as a page`,
    );
  }

  console.log(`\n${pass}/${pass + fail} checks passed`);
  if (failures.length) { console.log('\nFAILURES:'); failures.forEach((f) => console.log('  - ' + f)); }
  process.exit(fail > 0 ? 1 : 0);
}

main().catch((e) => { console.error('\nPROBE ERROR:', e.message); process.exit(1); });
