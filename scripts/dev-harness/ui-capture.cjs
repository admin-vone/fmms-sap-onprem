/**
 * UI consistency audit — screenshot capture.
 *
 * READ-ONLY. Navigates and screenshots. Never submits a form, never mutates data.
 * Opens create dialogs to photograph them, then closes them with Escape.
 *
 * Credentials come from the environment and are never written to disk, echoed, or captured:
 *    FMMS_USER='you@example.com' FMMS_PASS='...' node scripts/dev-harness/ui-capture.cjs
 * Prefix the command with a space so it stays out of shell history.
 *
 * Target defaults to the Docker stack on :3000 (real data density). Override with UI_BASE.
 * Needs playwright from the npx cache:
 *    NODE_PATH=/Users/karthicks/.npm/_npx/e41f203b7505f1fb/node_modules
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = process.env.UI_BASE || 'http://localhost:3000';
const USER = process.env.FMMS_USER;
const PASS = process.env.FMMS_PASS;
const OUT = path.resolve(__dirname, '../../docs/ui-audit/screenshots');

const DESKTOP = { width: 1440, height: 900 };
const MOBILE = { width: 390, height: 844 };

// Per module: the route, how to reveal the filter section, and how to open the create form.
// `filter` strategies: 'visible' (always shown), or a button name to click.
// `create` is the button that opens the create dialog, by accessible name.
const MODULES = [
  { id: 'departments',      route: '/departments',           filter: 'visible',   create: /add department|new department|create department/i },
  { id: 'employees',        route: '/employees',             filter: /^filters$/i, create: /add employee|new employee/i },
  { id: 'shift-details',    route: '/shift-details',         filter: /^filters$/i, create: /add shift|new shift/i },
  { id: 'locations',        route: '/locations',             filter: /^filters$/i, create: /add location|new location/i },
  { id: 'parts',            route: '/parts',                 filter: 'visible',   create: /add part|new part/i },
  { id: 'assets',           route: '/assets',                filter: 'visible',   create: /add asset|new asset|create asset/i },
  { id: 'tickets',          route: '/tickets',               filter: /filter/i,   create: /create ticket|new ticket|add ticket/i },
  { id: 'maintenance',      route: '/maintenance',           filter: 'visible',   create: /add schedule|new schedule|create schedule/i },
  { id: 'safety-inspection',route: '/safety-inspection',     filter: 'visible',   create: /add schedule|new schedule|create schedule/i },
  { id: 'daily-log',        route: '/daily-log-activities',  filter: /filter/i,   create: /add activity|new activity|log activity/i },
  { id: 'meeting-minutes',  route: '/meeting-minutes',       filter: 'visible',   create: /add meeting|new meeting|create meeting/i },
  { id: 'notice-board',     route: '/notice-board',          filter: 'visible',   create: /add notice|new notice|create notice/i },
  { id: 'stock-history',    route: '/stock-history',         filter: 'visible',   create: /add transaction|new transaction|create transaction/i },
  { id: 'sap-parts',        route: '/sap-parts',             filter: 'visible',   create: null },
  { id: 'calendar',         route: '/calendar',              filter: /^filters$/i, create: null },
  { id: 'reports',          route: '/reports',               filter: 'visible',   create: null },
];

const log = [];
const note = (m) => { console.log(m); log.push(m); };

async function shoot(page, name) {
  const file = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
  return file;
}

/** Assert the page rendered real content, not a login redirect. HTTP 200 proves nothing here. */
async function assertRendered(page, id) {
  const url = page.url();
  if (/\/login/.test(url)) { note(`  !! ${id}: bounced to /login — session lost`); return false; }
  const text = (await page.locator('body').innerText().catch(() => '')) || '';
  if (text.trim().length < 40) { note(`  !! ${id}: page body nearly empty (${text.trim().length} chars)`); return false; }
  return true;
}

(async () => {
  if (!USER || !PASS) {
    console.error('FMMS_USER and FMMS_PASS must be set in the environment. Nothing was captured.');
    process.exit(2);
  }
  fs.mkdirSync(OUT, { recursive: true });

  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: DESKTOP });
  const page = await ctx.newPage();

  note(`base: ${BASE}`);
  await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
  await page.fill('input[type="email"]', USER);
  await page.fill('input[type="password"]', PASS);
  await page.click('button[type="submit"]');
  await page.waitForURL((u) => !u.pathname.includes('/login'), { timeout: 45000 })
    .catch(() => { throw new Error('login did not leave /login — check credentials'); });
  note('login: ok');

  for (const m of MODULES) {
    note(`\n[${m.id}] ${m.route}`);
    try {
      await page.setViewportSize(DESKTOP);
      await page.goto(`${BASE}${m.route}`, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(3500);
      if (!(await assertRendered(page, m.id))) continue;

      await shoot(page, `${m.id}--list--desktop`);
      note('  list (desktop)');

      // Filters visible — either already, or behind a toggle.
      if (m.filter !== 'visible') {
        const btn = page.getByRole('button', { name: m.filter }).first();
        if (await btn.count()) {
          await btn.click().catch(() => {});
          await page.waitForTimeout(1200);
          await shoot(page, `${m.id}--filters-open--desktop`);
          note('  filters opened');
        } else {
          note('  !! filter toggle not found');
        }
      } else {
        await shoot(page, `${m.id}--filters-visible--desktop`);
        note('  filters (always visible)');
      }

      // Row affordance: hover the first data row, then open its action menu if present.
      const row = page.locator('table tbody tr').first();
      if (await row.count()) {
        await row.hover().catch(() => {});
        await page.waitForTimeout(500);
        await shoot(page, `${m.id}--row-hover--desktop`);
        const menuBtn = row.locator('button').last();
        if (await menuBtn.count()) {
          await menuBtn.click().catch(() => {});
          await page.waitForTimeout(900);
          await shoot(page, `${m.id}--row-actions--desktop`);
          note('  row hover + action menu');
          await page.keyboard.press('Escape').catch(() => {});
          await page.waitForTimeout(400);
        }
      } else {
        note('  (no table rows — card/grid module)');
      }

      // Create form: open, photograph top, scroll the dialog to the bottom, photograph again.
      // This is what makes the scroll-away action-button problem visible instead of asserted.
      if (m.create) {
        const cbtn = page.getByRole('button', { name: m.create }).first();
        if (await cbtn.count()) {
          await cbtn.click().catch(() => {});
          await page.waitForTimeout(2500);
          const dlg = page.locator('[role="dialog"]').first();
          if (await dlg.count()) {
            await shoot(page, `${m.id}--form-top--desktop`);
            await dlg.evaluate((el) => {
              const s = el.querySelector('[class*="overflow-y-auto"]') || el;
              s.scrollTop = s.scrollHeight;
            }).catch(() => {});
            await page.waitForTimeout(800);
            await shoot(page, `${m.id}--form-bottom--desktop`);
            note('  create form: top + scrolled to bottom');
            await page.keyboard.press('Escape').catch(() => {});
            await page.waitForTimeout(600);
          } else {
            note('  !! create control clicked but no dialog appeared (may be a route)');
          }
        } else {
          note('  !! create button not found');
        }
      }

      // Mobile list view.
      await page.setViewportSize(MOBILE);
      await page.waitForTimeout(1500);
      await shoot(page, `${m.id}--list--mobile`);
      note('  list (mobile)');
    } catch (e) {
      note(`  !! ${m.id} failed: ${e.message.split('\n')[0]}`);
    }
  }

  await browser.close();
  fs.writeFileSync(path.join(OUT, '_capture-log.txt'), log.join('\n'));
  note(`\ndone -> ${OUT}`);
})().catch((e) => { console.error('CAPTURE FAILED:', e.message); process.exit(1); });
