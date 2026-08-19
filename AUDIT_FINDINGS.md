# AUDIT_FINDINGS.md — Known Issues & Exact Fixes

Findings from a full code audit (backend/data-layer, frontend, shared-libs, performance). Every item has file:line evidence, why it is wrong, and the exact fix. **Read `PLAYBOOK.md` before touching anything.** Fix in the numbered order below — earlier fixes unblock later ones. After each fix: run `npx tsc --noEmit` (root) AND `cd server && npx tsc --noEmit`, then the runtime check named in the item. Do not mark a fix done off a green build alone.

Severity legend: **[CRIT]** breaks/exploitable now · **[HIGH]** breaks soon or at scale · **[MED]** correctness/maintainability · **[LOW]** hygiene.

**State as of 12 Jul 2026:** Phase 0, Phase 1, Phase 3 and 4.1/4.4 are **DONE** — every fixed item now carries a STATUS line, and the counts in the still-open items have been re-measured (several had drifted). Phase 2 and the rest of Phase 4 remain. A separate architecture audit (12 Jul) found **59 verified findings** this list does not cover — including a live data-corruption fuse (an inline `StockTransaction` schema re-registered in `app/api/stock-transactions/stats/route.ts`), three internal writes that never succeed (`https://undefined`), and inert maintenance filters. Those live in **`docs/ARCHITECTURE_FINDINGS.md`**, with the phased fix order in **`docs/ARCHITECTURE_PLAN.md`**. Do not duplicate them here.

---

## PHASE 0 — Defuse (do these first, low risk, high value)

### 0.0 [CRIT] Unauthenticated read AND write access across the API — **FIXED 12 Jul 2026**
- **STATUS: FIXED — see `docs/MED_FIXES_LOG.md` Pass 7.** This finding was NOT in the original audit; it was found by probing the running app. With **no token at all**, anyone could read `/api/locations`, `/api/tickets`, `/api/departments`, `/api/maintenance*`, `/api/performance`, `/api/reports/stats` across **all departments**, and could `PUT`/`DELETE` `/api/locations/{id}` (a location was renamed and deleted in the demo). Express on the published port 5001 additionally served `/api/employees` (PII), `/api/locations` and `/api/departments` unauthenticated.
- **Cause:** 25 handlers carried `// TEMPORARY: Allow access even without authentication for testing` with an empty `if (!user) {}`, and every department filter was written `if (user && ...)` — so no user meant no filter. `maintenance` POST invented a fake user (`test-user-123`). `reports` and `ai/asset-analysis` accepted any token *string* without verifying it.
- **Fix applied:** real 401 guard on 32 Next route files; `router.use(validateJWT)` on the 3 open Express routers; deleted `app/api/test-performance/route.ts` (unauthenticated write of fabricated data into the live DB).
- **Never reintroduce:** an `if (!user)` branch that does not `return` a 401. Department scoping written as `if (user && ...)` is a bug, not a style.

### 0.1 [CRIT] Unauthenticated super-admin backdoor
- **STATUS (10 Jul 2026): FIXED.** `app/api/create-demo-user/route.ts` is deleted (`ls` confirms it is gone; no caller remains). Owner action still open: check the real DB for any `demoemployee@gmail.com` super-admin the route already created.
- **File:** `app/api/create-demo-user/route.ts`
- **Problem:** Unauthenticated `POST` creates an `Employee` with `accessLevel: 'super_admin'` and a fixed password. Anyone who can reach the URL becomes a full admin.
- **Fix:** Delete the file. `rm app/api/create-demo-user/route.ts`. Grep for any client calling `/api/create-demo-user` and remove those calls. If a seed admin is needed, it belongs in a `server/src/scripts/` seed run manually, never an HTTP route.
- **Verify:** `curl -X POST http://localhost:3000/api/create-demo-user` returns 404.

### 0.2 [CRIT] Hardcoded database credentials in source
- **STATUS (10 Jul 2026): FIXED in code.** `server/src/config/database.ts:6-12` now throws when `MONGODB_URI` is missing; `grep -rn "mongodb+srv" app/ lib/ server/src` returns nothing. **Owner action still open: rotate the leaked Atlas password** — it is in git history forever.
- **File:** `server/src/config/database.ts:6`
- **Problem:** `process.env.MONGODB_URI || 'mongodb+srv://<user>:<pass>@...atlas...'` — live Atlas credentials committed as a fallback.
- **Fix:** Remove the fallback. Fail closed:
  ```ts
  const uri = process.env.MONGODB_URI
  if (!uri) throw new Error('MONGODB_URI is required')
  ```
  Then rotate the leaked Atlas password in the Atlas dashboard (the old one is in git history forever).
- **Verify:** `grep -rn "mongodb+srv" server/ app/ lib/` returns nothing.

### 0.3 [HIGH] Weak JWT secret fallback bypasses auth hardening
- **STATUS (10 Jul 2026): FIXED.** `grep -rn "fallback-secret" app/ lib/` returns 0 hits across all 4 routes.
- **Files:** `app/api/assets/bulk-import/route.ts`, `app/api/employees/[id]/work-history/route.ts`, `app/api/employees/[id]/details/route.ts`, `app/api/employees/[id]/analytics/route.ts`
- **Problem:** `process.env.JWT_SECRET || 'fallback-secret'` — tokens can be forged with a known secret. `lib/auth-helpers.ts` already refuses to run without a ≥32-char secret; these 4 routes undercut it.
- **Fix:** In each file, replace the fallback with the shared helper. Import `getUserFromToken`/`getUserContext` from `@/lib/auth-helpers` and delete the local `jwt.verify(..., 'fallback-secret')` block. Never write `|| 'fallback-secret'`.
- **Verify:** `grep -rn "fallback-secret" app/ lib/` returns nothing; the 4 routes still return 401 without a token.

### 0.4 [HIGH] Open endpoint leaks whole parts collection
- **File:** `app/api/notifications/critical-alerts/route.ts:11`
- **Problem:** No auth check; returns every part's stock data to any caller. Also `find({})` loads the entire collection (see 3.1).
- **Fix:** Add `const user = await getUserContext(request); if (!user) return NextResponse.json({success:false,message:'Authentication required'},{status:401})` at the top, and scope the query by `user.department` unless `user.accessLevel === 'super_admin'`.
- **Verify:** unauthenticated request → 401; as `normal_user`, only own-department alerts return.

### 0.5 [LOW] Secrets & junk tracked in git
- **Files:** `cookies.txt`, `.env`, `backupenv.txt`, `Mac.env.txt`, `local.env.local.txt`, `app/.DS_Store`, `app/api/.DS_Store`, `app/assets/.DS_Store`, root `.DS_Store`, `test_apis.js`, `test_db.js`, `test_express.js`, `app/api/maintenance/records/route-old.ts`, `route-new.ts`, `route-backup.ts`, `app/api/maintenance/records/[id]/route-old.ts`, `[id]/route-new.ts`, and 0-byte stubs `app/api/debug/employees/route.ts`, `app/api/debug/fix-karthick-status/route.ts`, `app/api/locations/seed/route.ts`.
- **Fix:** `git rm --cached` the secret/DS_Store files, `rm` the dead route/test files, and add to `.gitignore`: `.DS_Store`, `*.env`, `*.env.txt`, `cookies.txt`, `test_*.js`. Rotate any secret that was in the committed env files.
- **Verify:** `git ls-files | grep -E "\.DS_Store|cookies.txt|\.env"` returns nothing.

---

## PHASE 1 — Fix the critical inventory path (SAP-blocker)

> **PHASE 1 IS DONE (10 Jul 2026 atomicity campaign, `docs/CRITICAL_FIXES_PLAN.md`).** Every item below carries a STATUS line. The text after each STATUS describes the ORIGINAL broken state and is kept for history — **do not re-fix it.**
>
> Today's chained flow: `app/api/stock-transactions/[id]/status/route.ts` → **`lib/inventory-db.ts`** (`applyInventoryForTransaction`) → `models/`. **`lib/inventory-service.ts` no longer exists.** The approval opens ONE `session.withTransaction()`, applies all inventory, and flips `status` inside it — all-or-nothing. `app/api/parts/[id]/inventory/route.ts` remains a standalone endpoint with its own per-part department guard.

### 1.1 [CRIT] MongoDB transactions on a standalone server — always throws in on-prem
- **STATUS (10 Jul 2026): FIXED via the preferred option.** `docker-compose.yml:34` runs mongo as a single-node replica set (`command: ["--replSet","rs0","--bind_ip_all"]`) with a one-shot `mongo-init` service running `rs.initiate()`; both `MONGODB_URI` values carry `?replicaSet=rs0`. Transactions work on the on-prem stack. **Residual trap:** a bare `mongod` started by hand for a test harness is still standalone and will throw — see PLAYBOOK §4 for the replica-set harness recipe.
- **Files:** `app/api/parts/[id]/inventory/route.ts:175` (`session.withTransaction`), `docker-compose.yml` (mongo runs standalone, no `--replSet`).
- **Problem:** Multi-document transactions REQUIRE a replica set. On the on-prem compose stack this throws `Transaction numbers are only allowed on a replica set member or mongos`, surfacing as a 500 on every approved stock movement. Compiles green; fails at runtime.
- **Fix (preferred):** Make the container a single-node replica set. In `docker-compose.yml` mongo service: `command: ["--replSet","rs0","--bind_ip_all"]`, add a one-shot init (`mongosh --eval "rs.initiate()"`) or an init container, and add `?replicaSet=rs0&directConnection=true` to `MONGODB_URI`. Document in `README.docker.md`.
- **Fix (only if replica set is impossible):** Remove `withTransaction` and do the quantity update + history insert as a sequential best-effort write, accepting atomicity loss — but this makes 1.2 mandatory.
- **Verify:** approve a real stock transaction on the docker stack; confirm HTTP 200 AND `parts.quantity` changed AND an `inventory_history` row was written (mongosh).

### 1.2 [CRIT] Approval commits before inventory; no rollback; transfers lose stock
- **STATUS (10 Jul 2026): FIXED — this is now the repo's reference example of a correct service.** `app/api/stock-transactions/[id]/status/route.ts:111-130` wraps `applyInventoryForTransaction` (`lib/inventory-db.ts`) AND the `status` flip in ONE `session.withTransaction()`. A failed item throws → whole approval rolls back → status stays `pending`, no partial quantity changes, no history rows. Transfers run both legs (`transfer_out`/`transfer_in`) in the same session. Verified end-to-end (mongosh: both quantities + 2 history rows). **Do not make this non-atomic again.**
- **Files:** `app/api/stock-transactions/[id]/status/route.ts:307` (status set to `approved`), `:390` (inventory processed after), `:399-403` (comment: does not roll back on failure); `lib/inventory-service.ts:241-289` (transfer: outgoing leg then incoming leg, no reversal if incoming fails).
- **Problem:** A multi-item approval where one item fails leaves status=`approved`, some items decremented, others not. A failed transfer incoming-leg removes stock from source and never adds it to destination — stock silently disappears.
- **Fix:** Move the entire operation into ONE server-side function wrapped in ONE Mongo transaction (requires 1.1). Do NOT set status until all items succeed. Pattern:
  ```ts
  await session.withTransaction(async () => {
    const parts = await Part.find({ _id: { $in: partIds } }).session(session)  // one query, no N+1
    for (const item of tx.items) {
      const part = byId.get(String(item.partId))
      const delta = quantityDelta(tx.transactionType, item.quantity)
      if (part.quantity + delta < 0) throw new Error(`Insufficient stock: ${item.partNumber}`)
      part.quantity += delta
      await part.save({ session })
      await InventoryHistory.create([history(tx, item, part, delta)], { session })
    }
    tx.status = 'approved'; await tx.save({ session })   // flips only if ALL items succeed
  })
  ```
  This also removes the self-HTTP anti-pattern (1.3) and the N+1 (3.2) in the same change.
- **Verify:** approve a 3-item transaction where item 3 has insufficient stock → whole thing rolls back, status stays `pending`, no partial `parts.quantity` changes, no `inventory_history` rows written.

### 1.3 [HIGH] Server-side self-HTTP calls
- **STATUS (12 Jul 2026): PARTIAL.** The inventory path is fixed — `lib/inventory-service.ts` is deleted and `lib/inventory-db.ts` calls models directly, inside the caller's session. **Residue still open (do not assume this item is closed):** `lib/part-stock-sync.ts:135,234` still `fetch()`es the app's own API; `app/api/reports/route.ts` page-walks its own HTTP API (`makeInternalAPICall`/`fetchAllInternal`); and 15 route files derive a self-origin in 5 different ways, 3 of them producing the literal string `https://undefined` (live bug — see `docs/ARCHITECTURE_FINDINGS.md` API-6). Fix path: `docs/ARCHITECTURE_PLAN.md` Phase 4 + Phase 6.
- **File:** `lib/inventory-service.ts` (`:469`, `:549`, `:669`, `:773`, `:359`) — server code `fetch()`es its own `/api/parts/[id]/inventory`, `/api/parts/[id]`, `/api/locations`. Also `lib/part-stock-sync.ts:135,234`, `app/api/maintenance/records/route.ts:53`.
- **Problem:** Each call is a full HTTP round-trip + re-auth + JSON round-trip inside a request handler; `baseUrl` is rebuilt from request headers (fragile behind proxies).
- **Fix:** Call the DB/model directly (as in 1.2). Extract shared DB helpers so both the route and the service use the same function. Delete the header-derived `baseUrl` logic.
- **Verify:** `grep -n "fetch(" lib/inventory-service.ts lib/part-stock-sync.ts` returns nothing.

### 1.4 [HIGH] `transactionType` enum drift disables transfer validation
- **STATUS (10 Jul 2026): FIXED in the Next tier.** `lib/constants/stock.ts` is the single source: a transaction's `transactionType` is `'transfer'`; `'transfer_in'`/`'transfer_out'` exist ONLY as `inventory_history` leg directions (`HISTORY_TRANSACTION_TYPES`). Stock-sufficiency now runs for transfers. **Residue:** `server/src/models/StockTransaction.ts:133` still hard-codes its enum as inline literals instead of importing the shared constants — a compile-time assertion should make that drift break the build (see `docs/ARCHITECTURE_PLAN.md` Phase 6, EXP-1).
- **Files:** `'transfer'` convention in `app/api/stock-transactions/route.ts:20`, `types/stock-transaction.ts:24`, `lib/inventory-service.ts:12`; `'transfer_in'/'transfer_out'` convention in `app/api/stock-transactions/[id]/route.ts:13`, `server/src/models/StockTransaction.ts`, `app/api/parts/[id]/inventory/route.ts:79`, and `inventory-service.ts:760` (`outboundTypes`).
- **Problem:** Transfers are stored as `'transfer'` but `validateInventoryAvailability` guards `['issue','transfer_out','scrap']` — so stock-sufficiency is SKIPPED for every transfer. The create route's transfer-field validation checks `'transfer_in'/'transfer_out'` which its own enum forbids → dead validation.
- **Fix:** Create `lib/constants/stock.ts` with ONE `TRANSACTION_TYPES = ['receipt','issue','transfer','adjustment','scrap'] as const` and an `OUTBOUND` set including `'transfer'`. Import it everywhere; delete every local enum copy. Update `outboundTypes` to use `OUTBOUND`.
- **Verify:** a transfer exceeding source stock is now rejected; `grep -rn "transfer_in\|transfer_out" app/ lib/ server/src` only appears where intentionally mapping history direction, not in type guards.

### 1.5 [HIGH] Dead/broken sync logic
- **STATUS (10 Jul 2026): FIXED for the dead code.** `processInventoryUpdates` died with `lib/inventory-service.ts` (`grep` returns 0 hits). `shouldCreateStockTransaction` (`lib/part-stock-sync.ts:279`) still hard-returns `false` — **that is deliberate; leave it.** The `updateStockReceiptForPartUpdate` dead-block question is still an owner decision.
- **Files:** `lib/inventory-service.ts` `processInventoryUpdates` (~line 506, imported at the status route but never called — dead, ~120 lines); `lib/part-stock-sync.ts:331` (`updateStockReceiptForPartUpdate` builds `adjustmentTransactionRequest` then ignores it, calls `createStockReceiptForNewPart` instead — wrong path); `lib/part-stock-sync.ts:359` (`shouldCreateStockTransaction` hard-returns `false` — path deliberately inert).
- **Fix:** Delete `processInventoryUpdates` and its dead import. For `updateStockReceiptForPartUpdate`, either use the `adjustmentTransactionRequest` it builds or delete the dead block — decide with the owner (see PLAYBOOK §5; this is a known deliberate-disable). Do NOT silently re-enable `shouldCreateStockTransaction`.
- **Verify:** build stays green; `grep -rn "processInventoryUpdates" app/ lib/` returns nothing.

---

## PHASE 2 — Kill duplication (maintainability)

### 2.1 [HIGH] ~100 routes repeat the auth→db→try/catch→envelope preamble — **FIXED 13 Jul 2026**
- **STATUS: FIXED (architecture P5, `docs/MED_FIXES_LOG.md` Passes 10-14).** `lib/http/with-auth.ts` now owns the preamble on **106 of 111** route files (**161 handlers**): `getUserContext` → 401, `connectDB`, try/catch → 500, **and** the Mongoose error mapping (ValidationError → 400 with a `details[]` array, duplicate-key → 409). The only 5 hand-rolled handlers left are public or pass-through (`auth/login`, `auth/signup`, `auth/validate`, `profile`) and **must stay that way**.
  The department half is done too: `canAccessDepartment`/`getDepartmentFilter` went from **zero callers** to being the single definition behind `scope()`/`scopeParams()`/`canAccess()`, used by **50 routes**; **zero plain department-scoping predicates remain hand-rolled**. Role gates, `normal_user` self-service, the tickets multi-condition `$or`, the stock **three-party** transfer rule and the `!body.department || !super` write pins were deliberately NOT folded in — they are different rules and folding them changes behavior.
  Verified with a **375-probe sweep** (79 GET routes × 5 identities, every `[id]` resolved to a Maintenance-owned entity so each detail route doubles as an escalation probe): refactor passes → **zero diffs**; guard passes → only the intended cross-department 403s. transfer-e2e 22/22, page-smoke 10/10.
  **Along the way this closed real leaks** (detail routes had no department check at all; `?department=` could widen scope; and `user.role !== 'admin'` left every department admin unscoped, because login maps `department_admin` to `role: 'admin'`). See `STATE.md` §2.
- **RE-MEASURED 12 Jul 2026 (the state this item described):** 106 of **111** route files import `getUserContext`/`getUserFromToken`. Department scoping was hand-rolled at **~210 sites across 76 files in 8 syntactic variants**, while the canonical `canAccessDepartment`/`getDepartmentFilter` (`lib/auth-helpers.ts:145,159`) had **zero callers**.
- **Evidence:** 103 of 117 routes import `getUserFromToken`/`getUserContext`; the same 15–25-line block is copy-pasted.
- **Fix:** Create `lib/api-handler.ts` exporting `withAuth(handler)` that does auth + department filter + `connectDB()` + standardized `{success,data,message}` envelope + 500 catch (see the pattern in the audit report / PLAYBOOK). Migrate routes to `export const GET = withAuth(async ({user, deptFilter}) => {...})`. Migrate incrementally, module by module; verify each.
- **Verify:** migrated routes behave identically (same status codes, same body shape) — test one GET and one POST per migrated module.

### 2.2 [HIGH] `SERVER_BASE_URL` redeclared in 56 files with drifting defaults
- **RE-MEASURED 12 Jul 2026: 51 files**, under **3 different names** (`SERVER_BASE_URL`, `SERVER_API_URL`, `API_BASE_URL`) with **2 drifting fallback chains** (`process.env.SERVER_BASE_URL || 'http://localhost:5001'` vs `SERVER_BASE_URL || NEXT_PUBLIC_SERVER_URL || 'http://localhost:5001'`). Separately, the app's **own** origin is derived 5 ways across 15 files, and 3 of those have an operator-precedence bug yielding the literal string `https://undefined` (live bug). Fix path: `docs/ARCHITECTURE_PLAN.md` Phase 4 (`lib/http/server-url.ts` + `lib/http/self-origin.ts`).
- **Fix:** Create `lib/config.ts` exporting resolved `SERVER_BASE_URL` (one fallback chain), `getBaseUrl()`, and JWT/Mongo env accessors. Replace the 56 local `const SERVER_BASE_URL = process.env... || ...` declarations with an import. Remove the unused declaration in `app/api/parts/route.ts:12`.
- **Verify:** `grep -rn "process.env.SERVER_BASE_URL" app/ lib/` only appears in `lib/config.ts`.

### 2.3 [MED] Duplicated date/format utils
- **OWNER RULING (16 Jul): the app-wide date format is `MMM dd, yyyy` (e.g. `Mar 05, 2025`)** — the existing
  `lib/date-utils.ts` default. Consolidate every divergent site onto `formatDate`/`formatDateTime` from
  `@/lib/date-utils`. ⚠️ **Scope re-measured 16 Jul: 42 files** carry inline `toLocaleDateString`/`toLocaleString`
  formatting (not the ~21 first estimated), and a large share are **printed reports** (`*-report.tsx`,
  `reports/*-tab.tsx`, `ticket-report`, `*-overall-report`) whose output is what TYJ prints — so this is a
  careful per-file sweep, NOT a blind find/replace. Per-file gotchas: skip **time-only** displays
  (`toLocaleTimeString`) and any `toLocaleString()` used for **numbers** (thousands separators) — only replace
  genuine date renders; verify a value passed to `formatDate` is a parseable date (else it renders
  `Invalid date`). Do reports last and eyeball each generated report's dates.
- **STARTER BATCH DONE (16 Jul, Pass 38) — 6 on-screen UI files consolidated onto the canonical, both tiers
  tsc 0 + `next build` ✓:** `maintenance-record-table`, `maintenance-schedule-table`,
  `safety-inspection-schedule-table` (each local `formatDate` helper now delegates to `formatDate as fmtDate`
  from `@/lib/date-utils`, preserving call sites), and `activity-log-table`, `meeting-minutes/page`,
  `notifications/page` (inline `toLocaleDateString`/`toLocaleString` → `formatDate`/`formatDateTime`). **Pattern
  for the rest:** local helper → delegate to `fmtDate`; inline date → `formatDate`; inline datetime →
  `formatDateTime`; SKIP `toLocaleTimeString` (times), weekday computations (`shift-details-table` uses one to
  compute "today"), number `toLocaleString()`, the month/year picker + calendar cells, and ALL `*-report.tsx` /
  `reports/*-tab.tsx` (printed — do last, eyeball output). **~36 files remain** (the rest of the on-screen UI +
  the printed reports). Browser spot-check of the 6 done pages (dates should read `Mmm dd, yyyy`, never
  "Invalid date") is the outstanding verification.
- **✅ COMPLETE (16 Jul) — the remaining 26 files consolidated; both tiers tsc 0; runtime-verified.**
  **14 on-screen UI files** (delegate or inline→canonical): `locations/[id]`, `employees/[id]` (kept its `N/A`
  guard), `tickets/[id]` (its `formatDate` was really a datetime → `formatDateTime`), `app-sidebar`, `header`,
  `login-notifications-popup`, `ticket-basic-info-card` (notification/activity timestamps → `formatDateTime`),
  `maintenance/schedule-detail`, `safety-inspection/schedule-detail` (both `formatDate` **and** the co-located
  `formatDateTime` helper delegated — the audit grep missed the latter because `.toLocaleString('en-US',{…})`
  has args), `employees/employee-ai-analysis-dialog`, `assets/asset-ai-analysis-dialog`,
  `stock-transactions/form-sections/asset-information-section`, `ticket/ticket-maintenance-schedule-dialog`,
  `trial-banner` (live — rendered by `components/layout/content-outlet.tsx`). **12 printed-report files**
  (data-date helpers + inline `${new Date(x).toLocaleDateString()}` + the zero-risk `currentDate` "Generated on"
  stamps → canonical): `ticket-report`, `parts/parts-inventory-report`, `safety-inspection/{schedule-detail-report,
  schedules-report}`, `maintenance/maintenance-overall-report`, `assets/{assets-overall-report,
  asset-individual-report}`, `locations/locations-overall-report`, `stock-transactions/stock-transaction-inventory-report`,
  `shift-details/shift-details-report`, `employees/employee-performance-report`, `reports/transactions-tab`.
  **Verified at runtime** (harness: replica-set mongo + seed + `next dev` :3100 + Playwright):
  (a) formatter unit-check on real shapes — ISO date/datetime strings + Date all → `Sep 05, 2025`, bad input →
  graceful `Invalid date`; (b) `locations/[id]`, `employees/[id]`, `tickets/[id]`, `meeting-minutes` render
  canonical dates, **0 page errors, 0 login-bounce, 0 "Invalid date"**; (c) the **Locations overall report**
  (11,878-char HTML, 5 canonical dates incl. `location.createdAt` cells, `Generated on Jul 16, 2026 at
  01:47:04 PM`) and **Parts inventory report** captured via a `window.open` stub — both fully canonical, no
  long-month leak, no invalid dates.
  **SKIPPED ON PURPOSE (28 sites, all verified deliberate):** 16 number `.toLocaleString()` (currency/counts);
  4 calendar month/year titles (`calendar-main`, `month-year-picker`); 2 month/year chart-axis labels
  (`employee-performance-report`); 1 weekday computation (`shift-details-table`); and **5 print-only `currentDate`
  "Generated on" stamps in HYBRID detail views** (`safety-inspection-record-detail`, `maintenance-record-detail`,
  `maintenance-schedule-detail`, the two ai-analysis dialogs) — per the handoff's "SKIP the print ones" rule for
  files that are primarily on-screen components. ⚠️ **Minor residual:** those 5 hybrid-view printed reports keep a
  long-month "Generated on" footer while their data dates are now short-month; converting those 5 stamps is a
  trivial zero-risk follow-up if full stamp-consistency is wanted.
  **DECISIONS made on the owner's behalf (all in scope of the app-wide ruling):** (1) co-located `formatDateTime`
  helpers converted alongside `formatDate` for per-view consistency (changes datetime display from 12-h long-month
  to canonical 24-h `MMM dd, yyyy HH:mm` — the same canonical `notifications/page` already adopted last session);
  (2) standalone reports' `currentDate` stamps converted (zero risk); (3) `trial-banner` converted since it is live.
  Pre-existing `impeccable` design-hook findings (ai-color-palette, side-tab, overused-font) surfaced on touched
  files — **unrelated to dates, left as-is** (restyling signed-off screens is out of scope for this item).
- **⚠️ CORRECTION + TRANCHE 2 DONE (16 Jul) — the "complete" above was `toLocaleString`-ONLY.** The scope grep
  searched `toLocaleDateString`/`toLocaleString()` and therefore **missed the entire date-fns `format()` family**.
  A follow-up sweep found **43 more divergent display-date sites across 13 files** using
  `format(x, 'MMMM dd, yyyy')`, `'… • h:mm a'` (12-h + `•`), `'PPP'`/`'PPP p'`, `'EEEE, MMMM dd, yyyy'`, `'MMM d, yyyy'`.
  (Checked `toDateString`/`Intl.DateTimeFormat`/`moment` too — **0** — so date-fns `format()` was the last family.)
  **All 43 converted (owner chose "convert all to canonical", incl. datetimes → 24-h `MMM dd, yyyy HH:mm`):**
  `notice-board/page`, `meeting-minutes-view`, `daily-log-activity-view`, `safety-inspection-record-detail` (its
  two `'PPP'`/`'PPP p'` on-screen helpers), `feedback-response-report`, `calendar-report-generator`,
  `meeting-minutes-{individual,overall}-report`, `ticket-{individual,overall}-report`,
  `daily-log-activity-{individual-report,activities-overall-report}`, `employees-overall-report`. Also converted the
  5 hybrid-view print `currentDate` stamps flagged as the residual. **Mapping:** date → `formatDate`; datetime
  (`• h:mm a`) → `formatDateTime`; weekday (`'EEEE, MMMM dd, yyyy'`) → `formatDate(x, 'EEE, MMM dd, yyyy')` (keeps
  the weekday, canonical month); already-canonical `'MMM dd, yyyy'` / month-only `'MMM dd'` / time-only / machine
  `'yyyy-MM-dd'` left untouched. Dead `date-fns` `format` import removed from the 4 files where it went unused.
  **Runtime-verified** (harness re-stood): formatter check incl. `'EEE, MMM dd, yyyy'` → `Fri, Sep 05, 2025`;
  `meeting-minutes-view` + `daily-log-activity-view` render `Thu, Jul 16, 2026` (weekday) and `Jul 16, 2026 14:10`
  (24-h) with **0 "Invalid date", 0 page errors, and NO leftover `• h:mm a` bullet-time**; the Employees-overall
  and Daily-log-activities reports captured (11.6-12.2 KB) show `Generated on Jul 16, 2026 14:12` and canonical
  dates, no long-month/bullet leak. **⚠️ CLIENT-FACING CHANGE (owner-approved):** report datetimes that read
  `September 05, 2025 • 2:30 PM` now read `Sep 05, 2025 14:30` (24-hour). Both tiers tsc 0.
  **FINAL: 0 divergent date renders remain in EITHER family** (`toLocaleString` and date-fns `format`).
- **STATUS (11 Jul 2026): PARTIALLY FIXED — see `docs/MED_FIXES_LOG.md` Pass 1.** Only the duplicates whose output is byte-identical to `lib/date-utils.ts` were consolidated (5 component sites), plus `getActionDescription` (now `lib/log-tracking-shared.ts`) and `isValidTimeFormat`/`getCurrentTime`. The remaining copies render **different** formats — consolidating them changes what users see and needed the owner ruling above.
- **Evidence:** `formatDate`/`formatTime`/`formatDateTime` reimplemented inline in ~25 components; `getCurrentTime`, `isValidTimeFormat`, `getActionDescription` each defined twice.
- **Fix:** Keep the canonical versions in `lib/date-utils.ts` (and `lib/log-tracking.ts` for `getActionDescription`); delete the inline copies and import. Consolidate the duplicated time-math helpers across `downtime-utils.ts`/`ticket-time-utils.ts`/`activity-downtime-utils.ts` into one.
- **Verify:** build green; spot-check 3 migrated components render dates identically.

### 2.4 [MED] ~89 raw `fetch()` calls bypass the shared client
- **RE-MEASURED 12 Jul 2026: 83 raw `fetch()`** — 30 in `app/**/*.tsx`, 25 in components, 24 in stores, 4 in hooks. Worse: the `Authorization` header is rebuilt from `localStorage` **63 times outside `lib/`**. Two traps for whoever does this: (a) `apiClient` **throws** where `tickets-api`/`assets-api` currently resolve with `{success:false}` — migrating them needs a per-function shim; (b) `lib/api.ts:20` hardcodes `Content-Type: application/json`, so **FormData/multipart uploads will break** unless `apiClient` skips that header for `FormData` first. Fix path: `docs/ARCHITECTURE_PLAN.md` Phase 7.
- **Evidence:** 24 in stores, 26 in components, 39 in pages; `lib/api.ts` (`apiClient`) already exists and is used correctly by the 19 `lib/*-api.ts` files (except `assets-api.ts`, `tickets-api.ts`, `dashboard-api.ts`).
- **Fix:** Route all browser HTTP through `apiClient`. Fix the 3 stray `lib/*-api.ts` first, then move component/store/page `fetch()` calls onto the matching `*-api.ts` client. No raw `fetch()` in the UI layer.
- **Verify:** `grep -rn "fetch(" app/ components/ stores/ | grep -v node_modules` only shows calls inside `lib/*-api.ts`/`lib/api.ts`.

---

## PHASE 3 — Performance & scalability

### 3.1 [HIGH] Whole-collection scans in polled endpoints
- **STATUS (11 Jul 2026): FIXED — see `docs/MED_FIXES_LOG.md` Pass 3.** `critical-alerts` was already fixed in Phase 0. `shift-details/stats` (loaded every shift doc + 8 JS filter passes) is now one `$facet` aggregation; `departments/stats` (2N+2 queries) is now 2 queries, and it no longer serves employee counts to unauthenticated callers (it fetched the user context and never checked it). Response shapes verified identical against golden output; op counts verified with the Mongo profiler.
- **Files:** `app/api/notifications/critical-alerts/route.ts:15` (`find({})` on all parts, polled every 5 min by 2 components per user; `tickets.find(...).toArray().length` at :126); `app/api/departments/stats/route.ts:14` (2N+2 queries); `app/api/shift-details/stats/route.ts:54` (unbounded find + JS filters).
- **Fix:** Push work into the DB. Low-stock: `find({ $expr: { $lte: ['$quantity','$minStockLevel'] } })`. Counts: `countDocuments(...)` not `.toArray().length`. Stats: single `$group` aggregation. Copy the correct pattern from `app/api/stock-transactions/stats/route.ts:78`.
- **Verify:** endpoint returns the same numbers; log query count before/after (should drop from O(N) to O(1)).

### 3.2 [HIGH] Uncapped page size + frontend fetching whole collections
- **STATUS (11 Jul 2026): FIXED (page-size cap) — see `docs/MED_FIXES_LOG.md` Pass 2.** All list endpoints (12 Express controllers + 11 Next routes) now cap `limit` at 100 via `capPageSize`; the ~35 callers that needed whole collections page through (`lib/fetch-all-pages.ts`). Runtime-verified with 150 parts / 130 tickets / 120 employees seeded. **`linkedAssets[]` on parts list rows — FIXED 16 Jul (Pass 38).** ⚠️ The audit's `.select()` prescription was **UNSAFE** — the table AND detail dialog read `linkedAssets`, and `app/parts/page.tsx` fed the edit form from the same list-row object and saved `formData.linkedAssets` back (`:426`), so trimming the list would **wipe assets on the next edit-save**. Done the safe way instead: the list now returns ≤2 `linkedAssets` + a `linkedAssetsCount`, and `handleEdit`/`handleViewDetail` fetch the full part via `GET /parts/[id]` so the round-trip stays complete; table uses the count for "+N more". Verified at the data-integrity bar: a real browser edit-save of a part with 4 linked assets preserved all 4 in Mongo (INTEGRITY PASS), list returns 2+count, both tiers tsc 0, `next build` ✓. The `global.gc()`/`--expose-gc` half was already DONE (P9).
- **Files:** `server/src/controllers/partController.ts:95`, `assetController.ts:84`, `employeeController.ts:55`, `stockTransactionController.ts:99`, `ticketController.ts:104` pass `limit` straight to `.limit()`; frontend requests `limit=10000` (`stores/safety-inspection-store.ts:440`, `stores/daily-log-activities-store.ts:440`, several report components).
- **Problem:** With a 512 MB backend heap, one `limit=10000` fetch of full docs can OOM. The memory monitor (`server/src/index.ts:561`) calls `global.gc()` which is undefined (`--expose-gc` never set) — no protection.
- **Fix:** Cap server-side: `const lim = Math.min(100, Number(limit) || 20)`. Project only needed fields in list endpoints (`.select(...)`), especially exclude the unbounded `linkedAssets[]` from parts list rows. Replace `limit=10000` report fetches with a dedicated aggregation/export endpoint.
- **Verify:** requesting `?limit=10000` returns ≤100 rows; parts list payload no longer includes full `linkedAssets`.

### 3.3 [HIGH] Per-request auth DB lookup on ~102 routes
- **STATUS (11 Jul 2026): FIXED via the cache option, NOT the claims option — see `docs/MED_FIXES_LOG.md` Pass 4.** The claims are already in the JWT; the DB lookup is what revokes a deleted/demoted employee, and tokens live 7 days — dropping it outright would give a removed user up to a week of access. Instead: 30s in-process cache in `lib/auth-helpers.ts` (bounded, negative-cached) + `invalidateAuthCache()` called from the employee PUT/DELETE routes for immediate revocation. Measured: 0 auth queries across 10 requests (was 10).
- **File:** `lib/auth-helpers.ts:52` — every authed request does `Employee.findById(...)`.
- **Fix:** Put `department`, `accessLevel`, `name` into the JWT claims at login (`app/api/auth/login/route.ts`) and read them from the verified token in `getUserFromToken`, removing the DB call. (Optional: short-TTL in-process cache keyed by userId.)
- **Verify:** authed requests make one fewer DB query; role/department checks still work.

### 3.4 [MED] Uncapped / duplicated connection pools
- **STATUS: FIXED 16 Jul (Pass 38) — the two Next drivers are now ONE pool.** `lib/mongodb.ts` no longer opens a separate native `MongoClient` pool: `connectToDatabase()` now `await connectDB()` (mongoose) and returns mongoose's OWN underlying client + the `'cmms'` Db (`mongoose.connection.getClient().db('cmms')`). Its `{ client, db }` signature is unchanged and all **38 consumers use only `db`**, so behaviour is identical — there is now one pool (`maxPoolSize: 10`) instead of two. **Verified:** both tiers tsc 0, `next build` ✓; 7/7 native-driver routes (dashboard/stats, departments, stock-transactions/stats, meeting-minutes, activity-logs, tickets, parts) return data; **transfer-e2e 22/22** (stock create→approve→inventory, which uses both mongoose transactions AND native stock routes); and `connections.current` under a 20-concurrent-read burst was 30 (Next single pool ≤10 + Express ≤10 + mongosh + rs internals), consistent with the second Next pool being gone. **(Earlier partial: 11 Jul set `maxPoolSize: 10` on both pools — see MED_FIXES_LOG Pass 1.)**
- **File:** `lib/mongodb.ts:40,64` — Next.js opens BOTH a mongoose pool and a native `MongoClient` pool, neither with `maxPoolSize`; Express opens a third.
- **Fix:** Standardize the Next.js side on ONE driver (mongoose, since models use it), set explicit `maxPoolSize` (e.g. 10). Remove the unused driver path once routes are migrated.
- **Verify:** `db.serverStatus().connections.current` in mongosh drops after the change under the same load.

### 3.5 [MED] Unindexed regex search = collection scan
- **STATUS (12 Jul 2026): the `$text` prescription below is REJECTED on evidence; the real bug in these files is fixed — see `docs/MED_FIXES_LOG.md` Pass 5.** Measured on 5,000 parts: `$text` search for `1004` returns 1 row where the current regex returns 101 (part numbers like `CAT-1R-100447` are searched by fragment; `$text` cannot match inside a token), and it examined the whole collection anyway — so it would break search AND not reduce the scan. Mongo has no substring index; substring search cannot be index-backed. What WAS broken: raw `?search=` went into `RegExp` unescaped in **22 files**, so a user typing `seal (` made Mongo reject the query (error 51091) and the endpoint 500 — now escaped via `lib/escape-regex.ts` / `server/src/utils/escapeRegex.ts`. Do not "fix" this by adding a `$text` index without re-running that comparison.
- **Files:** `app/api/parts/route.ts:52` (9-field `$regex`), `server/src/controllers/partController.ts:48`, `stockTransactionController.ts:42`, `noticeBoardController.ts:95`.
- **Fix:** Add a MongoDB `$text` index to the searched collections and use `$text` search, OR add anchored prefix indexes. Remove unanchored case-insensitive `$regex` on large collections.
- **Verify:** `.explain()` on the search query shows an index scan, not `COLLSCAN`.

### 3.6 [MED] Rate limiting defined but not applied; in-memory (breaks multi-instance)
- **STATUS (12 Jul 2026): FIXED at nginx — see `docs/MED_FIXES_LOG.md` Pass 6.** `nginx.conf` did not exist at all (the compose `nginx` profile mounted a missing file), so it was written: 10 r/min on `/api/auth/login` and 100 r/s + burst 300 on `/api/*` — the burst is sized around `lib/fetch-all-pages.ts`, which fires every page in parallel, so a tighter limit would 429 our own reports. The dead Express limiter and the lying "Rate limiting enabled" log line are gone. Verified live (`nginx -t` + 429s on brute-force login, zero 429s on the app's own parallel paging). **Two things remain for the owner:** compose still publishes `3000`/`5001`, which bypasses nginx entirely; and the compose wiring was not runtime-verified (no Docker daemon on the dev machine).
- **Files:** `server/src/index.ts:72` (limiter defined, never `app.use`d), `:226-234` (per-route limiters commented out, but log at `:236` claims "enabled"); `lib/rate-limit.ts:4` (module-level `Map`).
- **Fix:** Re-enable Express rate limiting with a shared store (Redis) OR enforce it at the nginx reverse proxy (already a compose service). Replace the in-memory `Map` in `lib/rate-limit.ts` for any multi-instance deployment. Fix the misleading log line.
- **Verify:** rapid repeated requests get 429; behavior is consistent across two backend replicas.

---

## PHASE 4 — Frontend structure (do after Phases 1–3)

### 4.1 [HIGH] Client-orchestrated non-atomic multi-step writes
- **STATUS (11 Jul 2026): FIXED — see `docs/ASSET_BOM_SYNC_FIX_PLAN.md`.** Asset+BOM creation is now one server-side transactional endpoint (`lib/asset-bom-db.ts`) with a compensating delete; the browser-side `syncAssetBOMToParts` orchestration was deleted. 22/22 runtime checks passed.
- **File:** `components/asset-creation-form.tsx:369-403` — creates the asset (committed), THEN runs `syncAssetBOMToParts` (creates N parts). Closing the tab between steps orphans the asset. The code ships `toast.warning('Asset created but parts sync failed...')` acknowledging the broken state. `lib/asset-part-sync.ts` runs in the browser.
- **Fix:** Move the asset+BOM creation behind ONE server endpoint that does both in one Mongo transaction (like 1.2). The client makes one call. `asset-part-sync` logic moves server-side.
- **Verify:** creating an asset with a BOM either fully succeeds or fully fails; no orphaned asset if interrupted.

### 4.2 [MED] Three competing state systems + dead stores
- **RE-MEASURED 12 Jul 2026:** 21 stores / 6,358 LOC; **18 hold server data**. `departments-store.ts` and `shift-details-store.ts` confirmed **dead (0 importers)**. **New, live bug found:** `get().filterX()` is called INSIDE an immer `set()` recipe at **23 sites across 6 stores** — the nested write is clobbered by zustand's `Object.assign`, which is why the **maintenance page's search box and status filters do nothing today** (`stores/maintenance-store.ts:257`). Fix path: `docs/ARCHITECTURE_PLAN.md` Phase 7 (one `hooks/use-entity-queries.ts` factory, template `hooks/use-departments.ts`) — retires 18 stores and makes the bug structurally impossible.
- **Evidence:** 21 Zustand stores (~80% boilerplate), React Query in 6 files, plain `useState`+fetch elsewhere — for the same domains. Dead: `stores/departments-store.ts`, `stores/shift-details-store.ts`. Near-dead: `parts-store`, `employees-store`, `locations-store` (single consumer).
- **Fix:** Standardize: **React Query for all server data** (gives cache invalidation for free — fixes the stale-list bug where mutations don't refresh other views), **Zustand only for pure UI state**. Migrate one module at a time; delete each store once its page uses React Query. Remove the dual `entity[]`+`filteredEntity[]` shadow arrays; filter via query params or `useMemo`.
- **Verify:** after a mutation, dependent lists refresh without a manual reload; deleted stores have zero imports.

### 4.3 [MED] God components
- **STATUS: SUBSTANTIALLY DONE (P8 + Passes 28-38).** Every god file the audit named has been decomposed via
  verbatim `sed` section extraction (the `components/asset-creation-form/*` precedent): `asset-edit-form`
  1,730→811, `feedback` 1,802→413, `parts/page` 1,871→865 (+ table memoized, 4.5), `stock-transaction-form`
  2,136→1,429, `maintenance-schedule-form` 1,457→**755**, `shift-details` 1,312→734, `tickets/[id]` 1,303→690,
  `reports` 1,439→484. **What remains is the higher-risk tail:** the state/handlers "brains" of the two big
  forms (`stock-transaction-form` ~600 + Items field-array; `maintenance-schedule-form` ~580) and `parts/page`
  (~600) — brain-to-hook refactors, marginal-value/higher-risk, to be done deliberately, not in bulk.
- **RE-MEASURED 12 Jul 2026:** `stock-transaction-form.tsx` **2,121**, `app/parts/page.tsx` **1,947**, `app/feedback/page.tsx` **1,889**, `components/asset-edit-form.tsx` **1,730**, `app/reports/page.tsx` **1,565**. **94 non-`ui/` components exceed the 300-line rule** — the rule is being lost, not held. Precedent for the fix already exists in-repo: `components/asset-creation-form/*` (tabs + `validation.ts` + `types.ts`). Fix path: `docs/ARCHITECTURE_PLAN.md` Phase 8.
- **Evidence:** `app/parts/page.tsx` (2,024 lines, 31 `useState`, inline form component, sync orchestration, image upload); `components/stock-transactions/stock-transaction-form.tsx` (1,964 lines, 3 stores).
- **Fix:** Extract: data hooks (`useParts`), the inline form to its own file, dialog components, and the table to a memoized component. Target <300 lines per file. Do this incrementally, verifying behavior after each extraction.
- **Verify:** page behaves identically; no new console errors.

### 4.4 [MED] Type drift — incompatible `Employee.accessLevel` enums
- **STATUS (11 Jul 2026): FIXED — see `docs/MED_FIXES_LOG.md` Pass 1.** `types/employee.ts` and `models/Employee.ts` were already aligned; the drift lived only in `hooks/use-employees.ts`, whose local interface is deleted in favour of the canonical type. No Mongoose enum change was needed, so no stored document became invalid.
- **Files:** `types/employee.ts:50`, `hooks/use-employees.ts:3` (has `manager|technician|viewer`), `models/Employee.ts:13`.
- **Problem:** Three `Employee` shapes; the `accessLevel` enums disagree — an authorization hazard.
- **Fix:** Canonical runtime enum is `super_admin | department_admin | normal_user` (what `lib/auth-helpers.ts` uses). Make `types/employee.ts` the single source, import it in the hook and align the Mongoose enum. Delete the local interface in `hooks/use-employees.ts`.
- **Verify:** `grep -rn "manager\|technician\|viewer" hooks/ types/` shows no stray accessLevel values; role checks still pass.

### 4.5 [MED] No memoization / virtualization on large tables
- **STATUS (16 Jul, Pass 38): SUPERSEDED / MEASURED-AND-DEFERRED — the real bug is already fixed; the remainder is poor-ROI.** The item's actual target — tables rendering *unbounded* rows — was closed elsewhere: **P8 killed the 2,000-DOM-node `<PaginationLink>`-per-page bar** (both `stock-transaction-list` and `shift-details` now use the 5-page-window `table-pagination.tsx`), and **3.2 capped list fetches at 100**. Re-measured 16 Jul: `activity-log-table.tsx` **no longer exists**; `parts-list-table.tsx` was **deleted** in P8; the two live large tables (`stock-transaction-list` 693, `parts-table` 269) are **server-paginated** (render one page, ≤~100 rows). `@tanstack/react-virtual` is **not installed** and virtualization is moot on paginated ≤100-row tables. `React.memo` helps only with referentially-stable props. **DONE for the parts table (16 Jul, owner-approved despite marginal gain):** `components/parts/parts-table.tsx` is now `React.memo`'d, and `app/parts/page.tsx` was made to pass stable props — `filteredParts` via `useMemo` (deps: parts + the 5 filter criteria) and all 5 handlers via `useCallback` (`handleEdit [isSuperAdmin,user]`, `handleDelete [confirm]` after removing a dead `parts.find`, `handleViewDetail`/`handleViewHistory`/`getStockStatus` `[]`). So the memo now actually holds when unrelated page state changes. **Verified (no stale-closure breakage, no data loss):** browser-drove filter (table 2→1), edit-save (form opens, and Mongo kept all 4 linkedAssets + saved the description — 3.2 integrity still holds), and delete (parts 2→1); both tiers tsc 0, `next build` ✓. **Virtualization remains moot/skipped** — the tables are server-paginated (≤~100 rows) and `@tanstack/react-virtual` isn't installed; do NOT add it without a genuinely unpaginated large list. The `stock-transaction-list` table is left un-memoized (it owns its data via a hook, so parent re-renders don't cascade the same way — lower value).
- **(Historical) RE-MEASURED 12 Jul 2026: still exactly 1 `React.memo`** in the whole app. Also `components/stock-transactions/stock-transaction-list.tsx:673` rendered one `<PaginationLink>` per page with **no window** (fixed by P8). `components/parts-list-table.tsx` (675 lines) had **zero importers** (deleted in P8).
- **Evidence:** 1 `React.memo` in 83k lines; big tables (`activity-log-table.tsx` 749 lines, `stock-transaction-list.tsx` 705, `parts-list-table.tsx` 675) render unbounded rows.
- **Fix:** Wrap row/table components in `React.memo`; add `@tanstack/react-virtual` for lists that can exceed ~100 rows. Prefer server-side pagination (3.2) over rendering everything.
- **Verify:** large list scroll stays smooth; React DevTools shows rows not re-rendering on unrelated parent updates.

---

## Cross-cutting standards (apply to all new code)

- **Validation:** `zod` is installed but imported nowhere. Add a `zod` schema per API input; parse at the top of the handler; return 400 on failure. Do not hand-roll `missingFields` arrays.
- **One response envelope:** `{ success, data, message }`. One pagination shape (pick it, put it in `lib/config.ts` or a shared type). Never invent a fourth.
- **One data-access pattern per module:** do not add a new serving pattern (Next-direct-DB vs Express-proxy). Parts/stock are Next-direct-DB.
- **No new Zustand store for server data. No raw `fetch()` in the UI. No `|| 'fallback-secret'`. No `git add -A`.**
