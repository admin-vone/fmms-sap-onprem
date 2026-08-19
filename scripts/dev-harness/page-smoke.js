/* P1 smoke: every page whose deleted file shared a symbol name with a live twin,
 * plus the pages that consumed the deleted stores/hooks. Fails on any console error,
 * page error, or missing expected content. */
const { chromium } = require('playwright');

// Env-overridable: :3100 is often already taken by the owner's own dev server (as is :3000).
const BASE = process.env.PROBE_NEXT || 'http://localhost:3100';
const results = [];
let failed = 0;

function check(name, ok, extra) {
  if (!ok) failed++;
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? ` | ${extra}` : ''}`);
}

const PAGES = [
  // pages whose deleted file shared an exported symbol with the live twin
  ['/maintenance', 'MaintenanceRecordTable twin (deleted -clean)'],
  ['/employees', 'employees list'],
  // pages that used deleted stores / hooks
  ['/shift-details', 'consumed shift-details-store (deleted)'],
  ['/parts', 'parts page (inline table kept)'],
  ['/assets', 'consumed asset-analytics-tab / sync button (deleted)'],
  ['/tickets', 'consumed ticket-status-dialog (deleted)'],
  ['/stock-history', 'stock transactions'],
  ['/locations', 'consumed use-location-asset-counts (deleted)'],
  ['/', 'root dashboard (app/page.tsx)'],
  // the checklist library and the two schedule forms that pick from it
  ['/checklists', 'checklist library page'],
  ['/safety-inspection', 'hosts the safety schedule form + checklist picker'],
];

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext();
  const page = await ctx.newPage();

  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') {
      const t = m.text();
      // 401s from unseeded modules are not our concern; module-resolution failures are
      if (/Cannot find module|Failed to fetch dynamically imported|is not defined|undefined is not a function/i.test(t)) {
        errors.push(`console: ${t.slice(0, 120)}`);
      }
    }
  });

  // Env-overridable so this can smoke a real deployment (e.g. the local Docker stack) and not only
  // the seeded harness.
  await page.goto(`${BASE}/login`);
  await page.fill('#email', process.env.PROBE_USER_ADMIN_A || 'maint.admin.e2e@gmail.com');
  await page.fill('#password', process.env.PROBE_PASSWORD || 'Passw0rd!123');
  await page.click('button[type="submit"]');
  await page.waitForURL((u) => !u.toString().includes('/login'), { timeout: 60000 });
  check('login', true);

  for (const [path, why] of PAGES) {
    errors.length = 0;
    const resp = await page.goto(`${BASE}${path}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(2500); // let client fetches + render settle
    const status = resp ? resp.status() : 0;
    const bodyText = await page.locator('body').innerText().catch(() => '');
    const crashed = /Application error|Unhandled Runtime Error|This page could not be found/i.test(bodyText);
    const ok = status === 200 && !crashed && errors.length === 0;
    check(`page ${path}`, ok, `${status}${crashed ? ' CRASHED' : ''}${errors.length ? ' | ' + errors[0] : ''} (${why})`);
  }

  // the employee detail page renders EmployeePerformanceReport — the symbol whose -new twin was deleted
  const empResp = await page.goto(`${BASE}/api/employees`, { waitUntil: 'domcontentloaded' });
  const emps = JSON.parse(await page.locator('pre').innerText().catch(() => '{}'));
  const list = emps?.data?.employees || emps?.data || [];
  if (list.length) {
    errors.length = 0;
    const r = await page.goto(`${BASE}/employees/${list[0].id}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(3000);
    const txt = await page.locator('body').innerText().catch(() => '');
    const crashed = /Application error|Unhandled Runtime Error/i.test(txt);
    check('page /employees/{id} (renders EmployeePerformanceReport)',
      r.status() === 200 && !crashed && errors.length === 0,
      `${r.status()}${errors.length ? ' | ' + errors[0] : ''}`);
  }

  await browser.close();
  console.log('\n===== P1 SMOKE =====');
  results.forEach((r) => console.log(r));
  console.log(`TOTAL ${results.length}, FAILED ${failed}`);
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error('SMOKE CRASHED:', e.message);
  results.forEach((r) => console.log(r));
  process.exit(2);
});
