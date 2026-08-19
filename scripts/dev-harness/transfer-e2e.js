/* Browser-level verification of the two-party cross-department transfer UI.
 * Runs against Next dev on :3100 + throwaway Mongo :27018 (seeded by seed.js). */
const { chromium } = require('playwright');

// Env-overridable: :3100 is often already taken by the owner's own dev server (as is :3000).
const BASE = process.env.PROBE_NEXT || 'http://localhost:3100';
const PASS = 'Passw0rd!123';
const results = [];
let failed = 0;

function check(name, cond, extra) {
  const ok = !!cond;
  if (!ok) failed++;
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? ` | ${extra}` : ''}`);
}

async function login(page, email) {
  await page.goto(`${BASE}/login`);
  await page.fill('#email', email);
  await page.fill('#password', PASS);
  await page.click('button[type="submit"]');
  await page.waitForURL((u) => !u.toString().includes('/login'), { timeout: 60000 });
}

function comboAfterLabel(scope, labelText) {
  return scope
    .locator(`xpath=//label[contains(normalize-space(),"${labelText}")]/following::button[@role="combobox"][1]`)
    .first();
}

async function pickOption(page, trigger, optionName) {
  await trigger.click();
  await page.getByRole('option', { name: optionName }).first().click();
}


async function openRowMenu(page, row, itemName) {
  await row.scrollIntoViewIfNeeded();
  await row.getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('menu').waitFor({ state: 'visible', timeout: 10000 });
  const item = page.getByRole('menuitem', { name: itemName });
  return item;
}

async function openCreateDialog(page) {
  await page.goto(`${BASE}/stock-history`);
  await page.getByRole('button', { name: 'Create Transaction' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.waitFor({ state: 'visible', timeout: 30000 });
  return dialog;
}

async function addItemAndPickPart(page, dialog, partName, qty) {
  await dialog.getByRole('button', { name: 'Add Item' }).click();
  const partBtn = dialog.getByRole('combobox').filter({ hasText: 'Select part' }).first();
  await partBtn.click();
  await page.getByPlaceholder('Search parts...').fill(partName.slice(0, 8));
  await page.getByRole('option', { name: new RegExp(partName) }).first().click();
  await dialog.getByPlaceholder('0', { exact: true }).first().fill(String(qty));
}

async function submitCreate(page, dialog) {
  const reqPromise = page.waitForRequest(
    (r) => r.method() === 'POST' && r.url().includes('/api/stock-transactions'),
    { timeout: 30000 },
  );
  const respPromise = page.waitForResponse(
    (r) => r.request().method() === 'POST' && r.url().includes('/api/stock-transactions'),
    { timeout: 30000 },
  );
  await dialog.getByRole('button', { name: 'Create Transaction' }).click();
  const req = await reqPromise;
  const resp = await respPromise;
  let body = {};
  try { body = JSON.parse(req.postData() || '{}'); } catch {}
  let respJson = {};
  try { respJson = await resp.json(); } catch {}
  return { body, status: resp.status(), respJson };
}

(async () => {
  const browser = await chromium.launch();

  // ---------- A. Source dept admin creates a cross-department transfer ----------
  const maintCtx = await browser.newContext();
  const maint = await maintCtx.newPage();
  maint.on('pageerror', (e) => console.log('PAGEERROR(maint):', e.message));
  await login(maint, 'maint.admin.e2e@gmail.com');

  let dialog = await openCreateDialog(maint);
  await pickOption(maint, comboAfterLabel(dialog, 'Transaction Type'), /Transfer Parts/);

  // From Department is locked to the admin's own department (static text, no combobox)
  const fromDeptStatic = await dialog.getByText('From Department').isVisible();
  const maintShown = await dialog.locator('div', { hasText: /^Maintenance$/ }).first().isVisible().catch(() => false);
  check('A1 From Department rendered + locked to own dept', fromDeptStatic && maintShown);

  // To Department excludes the source department
  const toDeptTrigger = comboAfterLabel(dialog, 'To Department');
  await toDeptTrigger.click();
  const prodOpt = await maint.getByRole('option', { name: 'Production' }).count();
  const maintOpt = await maint.getByRole('option', { name: 'Maintenance' }).count();
  check('A2 To Department lists Production, excludes Maintenance', prodOpt === 1 && maintOpt === 0);
  await maint.getByRole('option', { name: 'Production' }).click();

  await addItemAndPickPart(maint, dialog, 'Hydraulic Seal', 5);
  await dialog.getByPlaceholder('Describe the purpose of this transaction').fill('UI e2e transfer Maintenance to Production');

  await pickOption(maint, comboAfterLabel(dialog, 'From Location'), /Maintenance Store A \(MSA\)/);
  const destLocInput = dialog.getByPlaceholder('Enter destination location/store');
  check('A3 destination location is free-text input', await destLocInput.isVisible());
  await destLocInput.fill('Production Store B');

  const created = await submitCreate(maint, dialog);
  check('A4 POST succeeded (was 403 before fix)', created.status === 200 || created.status === 201, `status=${created.status}`);
  check('A5 payload carries sourceDepartment=Maintenance', created.body.sourceDepartment === 'Maintenance');
  check('A6 payload carries destinationDepartment=Production', created.body.destinationDepartment === 'Production');
  const t1Number = created.respJson?.data?.transactionNumber || '';
  check('A7 transaction number returned', !!t1Number, t1Number);
  await maint.getByRole('dialog').waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});

  // ---------- A8. Second transfer whose materialCode has no Production counterpart ----------
  dialog = await openCreateDialog(maint);
  await pickOption(maint, comboAfterLabel(dialog, 'Transaction Type'), /Transfer Parts/);
  await pickOption(maint, comboAfterLabel(dialog, 'To Department'), 'Production');
  await addItemAndPickPart(maint, dialog, 'Gearbox Oil', 2);
  await dialog.getByPlaceholder('Describe the purpose of this transaction').fill('UI e2e transfer failure path oil');
  await pickOption(maint, comboAfterLabel(dialog, 'From Location'), /Maintenance Store A \(MSA\)/);
  await dialog.getByPlaceholder('Enter destination location/store').fill('Production Store B');
  const created2 = await submitCreate(maint, dialog);
  const t2Number = created2.respJson?.data?.transactionNumber || '';
  check('A8 failure-path transfer created', (created2.status === 200 || created2.status === 201) && !!t2Number, t2Number);
  await maint.getByRole('dialog').waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});

  // ---------- B. Source admin can open Update Status but has NO Approve option ----------
  await maint.goto(`${BASE}/stock-history`);
  const t1RowM = maint.locator('tr', { hasText: t1Number });
  await t1RowM.waitFor({ timeout: 30000 });
  const arrowLine = await t1RowM.getByText('Maintenance → Production').isVisible();
  check('B1 transfer row shows source → destination line', arrowLine);
  await (await openRowMenu(maint, t1RowM, 'Update Status')).click();
  const statusDlgM = maint.getByRole('dialog');
  await statusDlgM.waitFor({ state: 'visible' });
  await comboAfterLabel(statusDlgM, 'New Status').click();
  const approvedForSource = await maint.getByRole('option', { name: 'Approved' }).count();
  const cancelledForSource = await maint.getByRole('option', { name: 'Cancelled' }).count();
  check('B2 source admin sees NO Approved option, Cancelled available', approvedForSource === 0 && cancelledForSource === 1);
  await maint.keyboard.press('Escape');
  await maint.keyboard.press('Escape');

  // ---------- C. Edit the failure-path transfer; departments must survive the round-trip ----------
  const t2RowM = maint.locator('tr', { hasText: t2Number });
  await (await openRowMenu(maint, t2RowM, 'Edit')).click();
  const editDlg = maint.getByRole('dialog');
  await editDlg.waitFor({ state: 'visible' });
  await editDlg.getByPlaceholder('Describe the purpose of this transaction').fill('UI e2e transfer failure path oil EDITED');
  const editReq = maint.waitForRequest((r) => r.method() === 'PUT' && r.url().includes('/api/stock-transactions'), { timeout: 30000 });
  await editDlg.getByRole('button', { name: /Update Transaction|Create Transaction/ }).click();
  const editBody = JSON.parse((await editReq).postData() || '{}');
  check('C1 edit PUT still carries both departments', editBody.sourceDepartment === 'Maintenance' && editBody.destinationDepartment === 'Production');
  await maint.getByRole('dialog').waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});

  // ---------- D. Destination dept admin sees + approves the transfer ----------
  const prodCtx = await browser.newContext();
  const prod = await prodCtx.newPage();
  prod.on('pageerror', (e) => console.log('PAGEERROR(prod):', e.message));
  await login(prod, 'prod.admin.e2e@gmail.com');
  await prod.goto(`${BASE}/stock-history`);
  const t1Row = prod.locator('tr', { hasText: t1Number });
  await t1Row.waitFor({ timeout: 30000 });
  check('D1 destination admin sees incoming transfer in list', await t1Row.isVisible());

  const updItem = await openRowMenu(prod, t1Row, 'Update Status');
  check('D2 destination admin has Update Status action', (await updItem.count()) === 1);
  await updItem.click();
  const statusDlg = prod.getByRole('dialog');
  await statusDlg.waitFor({ state: 'visible' });
  // preselected 'Approved' for the destination admin
  const trigger = comboAfterLabel(statusDlg, 'New Status');
  const preselected = (await trigger.textContent()) || '';
  check('D3 Approved preselected for destination admin', preselected.includes('Approved'), preselected.trim());
  const approveResp = prod.waitForResponse((r) => r.url().includes('/status') && r.request().method() === 'PUT', { timeout: 30000 });
  await statusDlg.getByRole('button', { name: 'Update Status' }).click();
  const aResp = await approveResp;
  check('D4 approval PUT returned 200', aResp.status() === 200, `status=${aResp.status()}`);
  const successToast = await prod.getByText('Transaction status updated successfully').first().waitFor({ state: 'visible', timeout: 10000 }).then(() => true).catch(() => false);
  check('D5 success toast shown', successToast);
  await prod.getByRole('dialog').waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});

  // ---------- E. Approving the no-counterpart transfer fails WITH the details reason ----------
  const t2Row = prod.locator('tr', { hasText: t2Number });
  await (await openRowMenu(prod, t2Row, 'Update Status')).click();
  const statusDlg2 = prod.getByRole('dialog');
  await statusDlg2.waitFor({ state: 'visible' });
  const failResp = prod.waitForResponse((r) => r.url().includes('/status') && r.request().method() === 'PUT', { timeout: 30000 });
  await statusDlg2.getByRole('button', { name: 'Update Status' }).click();
  const fResp = await failResp;
  check('E1 approval of broken transfer returns 400', fResp.status() === 400, `status=${fResp.status()}`);
  const detailToast = await prod.getByText(/No part with material code MAT-OIL-77/).first().waitFor({ state: 'visible', timeout: 10000 }).then(() => true).catch(() => false);
  check('E2 toast surfaces the details reason (lib/api.ts fix)', detailToast);
  await prod.keyboard.press('Escape');

  // ---------- F. Regression: receipt and issue unchanged, no dept fields in payload ----------
  dialog = await openCreateDialog(maint);
  // default type is receipt
  await dialog.getByPlaceholder('Describe the purpose of this transaction').fill('UI e2e regression receipt');
  await dialog.getByPlaceholder('Enter supplier name').first().fill('Acme Supplies');
  await addItemAndPickPart(maint, dialog, 'Hydraulic Seal', 3);
  await dialog.getByPlaceholder('Enter supplier address').fill('12 Acme Road');
  await pickOption(maint, comboAfterLabel(dialog, 'Receiving Location'), /Maintenance Store A \(MSA\)/);
  const receipt = await submitCreate(maint, dialog);
  check('F1 receipt create still works', receipt.status === 200 || receipt.status === 201, `status=${receipt.status}`);
  check('F2 receipt payload has NO dept fields', !('sourceDepartment' in receipt.body) && !('destinationDepartment' in receipt.body));
  await maint.getByRole('dialog').waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});

  dialog = await openCreateDialog(maint);
  await pickOption(maint, comboAfterLabel(dialog, 'Transaction Type'), /Issue Parts|Issue/);
  await addItemAndPickPart(maint, dialog, 'Hydraulic Seal', 1);
  await dialog.getByPlaceholder('Describe the purpose of this transaction').fill('UI e2e regression issue');
  await dialog.getByPlaceholder('Enter recipient name').fill('Bench 4');
  await pickOption(maint, comboAfterLabel(dialog, 'From Location'), /Maintenance Store A \(MSA\)/);
  const issue = await submitCreate(maint, dialog);
  check('F3 issue create still works', issue.status === 200 || issue.status === 201, `status=${issue.status}`);
  check('F4 issue payload has NO dept fields', !('sourceDepartment' in issue.body) && !('destinationDepartment' in issue.body));

  await browser.close();
  console.log('\n===== E2E RESULTS =====');
  for (const r of results) console.log(r);
  console.log(`TOTAL: ${results.length}, FAILED: ${failed}`);
  console.log(JSON.stringify({ t1Number, t2Number }));
  process.exit(failed ? 1 : 0);
})().catch(async (e) => {
  console.error('E2E CRASHED:', e && e.message);
  console.log('\n===== PARTIAL RESULTS =====');
  for (const r of results) console.log(r);
  process.exit(2);
});
