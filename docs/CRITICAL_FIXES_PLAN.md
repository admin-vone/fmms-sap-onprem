# Critical Fixes — Execution Plan

**Scope:** every [CRIT] and the Phase 0/1 [HIGH] findings in `AUDIT_FINDINGS.md` — the items that are exploitable now or corrupt inventory data. `AUDIT_FINDINGS.md` stays the issue registry (what is wrong and why); this file is the execution plan (order, exact edits, compatibility guarantees, verification, rollback). Phases 2–4 of the audit are deliberately out of scope here and proceed later per that file.

**Why now:** PLAYBOOK and the SAP plan both make these prerequisites — the SAP posting hook lands inside the approval flow this plan rewrites, and the demo lock is theater while the auth backdoors exist.

---

## STATUS — implemented & verified 2026-07-10

Stages A, B, and C1–C7 are **implemented and runtime-verified**; C8 backend is done+verified, its create-form UI is the one remaining piece (below). Both TypeScript tiers are clean for every touched file; the repo's pre-existing error count dropped 188 → 146 (−42, all from dead-code removal and the inventory lean-typing fix — zero new errors introduced). `server/ tsc` is 0 errors.

**Runtime verification** (dev server on a real single-node replica set + isolated seed DB, driving the actual HTTP API — Docker was unavailable so the compose stack itself is owner-run):
- Stage A: `POST /api/create-demo-user` → 404; `critical-alerts` → 401 without token / 200 with; `employees/[id]/details` and `assets/bulk-import` → 401 without token.
- Atomic issue approval: part 100 → 90, one `inventory_history` row.
- **Failure atomicity** (the critical proof): 3-item approval where item 2 exceeds stock → HTTP 400, `details: ["Insufficient stock for P-C…"]`, **zero** quantity changes, **zero** history rows, status stays `pending`.
- Double-transition guard (N2): approve then complete → inventory applied **once**.
- Two-party transfer: source admin blocked from approving (403); destination admin approves → source −6, destination +6, two history rows.
- Reversal: cancel an approved issue → stock restored, reversal history row written.

**Remaining (C8 UI only):** `components/stock-transactions/stock-transaction-form.tsx` (1,964-line god-component) builds transfers on source/destination **locations**, both filtered to the user's own department. To create a cross-department transfer from the UI it needs: (a) source/destination **department** selectors for `transactionType === 'transfer'` (or derive `sourceDepartment`/`destinationDepartment` from the chosen locations' departments), and (b) the destination selector must allow departments **other** than the user's own. Deferred deliberately — it is greenfield (zero transfer records exist), it is client-side React that the API-level verification harness cannot exercise, and a rushed edit to this god-component risks the working receipt/issue flows. The backend accepts and correctly processes transfers today (verified via API).

**Owner follow-ups still open:** rotate the leaked Atlas password (A2) and untrack the secret env files (A5) — both owner-run; commit the changes when ready (nothing committed).

**Next critical fix:** audit 4.1 (client-orchestrated, non-atomic asset+BOM writes) — planned in `docs/ASSET_BOM_SYNC_FIX_PLAN.md` (10 Jul 2026), findings N4–N8 continue this file's numbering.

---

All code anchors below were re-verified against the working tree on 10 Jul 2026 (not taken from the audit on trust). Three new bugs found during that verification are included — see §2.

---

## 1. Binding rules for whoever executes this

1. Fix in the stage order below. Later stages assume earlier ones are merged and verified.
2. **Non-breaking contract:** every existing response shape, status code, and consumer-visible behavior stays identical unless a step explicitly lists a behavior change, and every listed behavior change needs owner sign-off before that step merges. Response envelopes stay `{ success, data, message }` where they are that today; `critical-alerts` keeps its bespoke shape (see B4).
3. After every step: `npx tsc --noEmit` (root) AND `cd server && npx tsc --noEmit` clean, then the runtime check named in the step. A green build alone never closes a step (this repo's transaction path compiles green and fails at runtime).
4. Runtime verification environment: Mongo up, `npm run dev` (:3000) + `cd server && npm run dev` (:5001), login via `POST /api/auth/login`, and test both as `super_admin` AND as a `normal_user` in a department — permission bugs are invisible to admins.
5. The tree carries ~146 dirty files that predate this work. Never `git add -A`, never `git checkout .` — stage explicit paths only, one commit per step, commits only when the owner says commit.
6. Editing `app/api/stock-transactions/`, `lib/inventory-service.ts`, `app/api/parts/*/inventory/`, `lib/part-stock-sync.ts` is hook-gated: read `docs/sap-integration/RULES.md` + `PLAN.md` + the three chained-flow files first, then run the `touch` command the deny message shows.
7. Never print, copy, or commit secret files. Where a step touches them (B2, B5) it names owner-run actions instead.

---

## 2. New findings from this verification pass (not yet in AUDIT_FINDINGS.md)

These change the shape of Stage C and are why "just add validation" is not enough:

**N1 — Transfers never move stock at all.** Three independent breaks stack:
1. The status route's inline `StockTransactionSchema` (`app/api/stock-transactions/[id]/status/route.ts:10-95`) has no `sourceDepartment`/`destinationDepartment` fields, and the hand-built `transactionForUpdate` object (`:353-387`) doesn't copy them either — so `validateTransactionForProcessing` (`lib/inventory-service.ts:207-215`) throws "Transfer transactions require source and destination departments" for every approved transfer.
2. Even if it passed, `processTransferLeg` sends `transactionType: 'transfer'` (`lib/inventory-service.ts:335`) to `POST /api/parts/[id]/inventory`, whose `validTransactionTypes` (`app/api/parts/[id]/inventory/route.ts:163`) is `['receipt','issue','transfer_in','transfer_out','adjustment','scrap']` — `'transfer'` gets a 400.
3. The `inventory_history` schema's `transactionType` enum (`app/api/parts/[id]/inventory/route.ts:79`) also lacks `'transfer'`.

Net effect today: a transfer can be approved, the response says approved with a warning buried in `message`, and no stock moves anywhere. Fixing this means transfers will START moving stock — a behavior change the owner must sign off (C6).

**N2 — approved → completed double-applies inventory.** The guard at `app/api/stock-transactions/[id]/status/route.ts:352` is `(status === 'approved' || status === 'completed') && oldStatus !== status`. Moving an already-approved transaction to `completed` passes that check and runs `processEnhancedInventoryUpdates` a second time — stock decrements twice for the same issue transaction. Fix in C4.

**N3 — Mongoose model registration is load-order roulette.** The `StockTransaction` model is defined inline with different schemas in the create route (has `sourceDepartment`, `:90`), the `[id]` route (enum `transfer_in/transfer_out`), and the status route (no `sourceDepartment`). All use `mongoose.models.StockTransaction || mongoose.model(...)` — whichever route loads first wins for the whole process, and the others silently get a schema they didn't declare. Same pattern for `Part` (status route, inventory route, `models/Part.ts`). This is the root enabler of the enum drift and must die in C1.

Minor, recorded for completeness: transfer reversal (`reverseInventoryUpdates`, `lib/inventory-service.ts:643-650`) calls `calculateQuantityChange` without department args, so for transfers it computes a change of 0 — a no-op reversal that still writes a 0-change history row. Absorbed by C5.

---

## 3. Stage A — Security defuse (audit Phase 0). Independent steps, do in any order, ~1 day total

### A1. Delete the unauthenticated super-admin backdoor (audit 0.1)
- **Change:** `rm app/api/create-demo-user/route.ts`. Verified today: zero callers anywhere in `app/`, `components/`, `lib/`, `stores/`, `hooks/`.
- **Compat:** none — nothing calls it.
- **Verify:** `curl -s -o /dev/null -w "%{http_code}" -X POST http://localhost:3000/api/create-demo-user` → `404`. Grep repo-wide for `create-demo-user` → only docs/audit mentions remain.
- **Owner follow-up:** if the demo employee (`demoemployee@gmail.com`, super_admin) exists in any real DB, decide whether to demote/delete it — it was creatable by anyone, treat it as compromised.

### A2. Remove hardcoded Atlas credentials (audit 0.2)
- **Change:** `server/src/config/database.ts:6` — replace the `process.env.MONGODB_URI || '<live Atlas URI>'` fallback with fail-closed:
  ```ts
  const MONGODB_URI = process.env.MONGODB_URI;
  if (!MONGODB_URI) { throw new Error('MONGODB_URI is required'); }
  ```
  (Type note: downstream `mongoose.connect(MONGODB_URI)` now sees `string`, not `string | undefined` — the throw narrows it.)
- **Compat:** all real deployments (compose sets `MONGODB_URI`, `.env` for dev) already provide the var; only a misconfigured boot changes behavior, and it should fail loudly.
- **Failure path to test:** boot the Express server once WITHOUT `MONGODB_URI` → expect immediate crash with that message, not a silent Atlas connection.
- **Verify:** `grep -rn "mongodb+srv" server/ app/ lib/` → nothing. Then normal boot with env intact connects fine.
- **Owner action (required, not code):** rotate the leaked Atlas password — it is in git history forever.

### A3. Kill the four `JWT_SECRET || 'fallback-secret'` verifiers (audit 0.3)
- **Files:** `app/api/assets/bulk-import/route.ts`, `app/api/employees/[id]/work-history/route.ts`, `app/api/employees/[id]/details/route.ts`, `app/api/employees/[id]/analytics/route.ts`. Verified pattern (details route `:19`): a local helper does `jwt.verify(token, process.env.JWT_SECRET || 'fallback-secret')` then `Employee.findById(decoded.userId)`.
- **Change:** in each file delete the local verifier and use `getUserContext` from `@/lib/auth-helpers` (verifies with the ≥32-char-enforced secret AND loads the employee).
- **Compat trap:** the local helpers return a full Employee document; `getUserContext` returns `UserContext` (`id, email, department, role, jobTitle, name, accessLevel`). Before editing each route, read what fields it actually uses from the returned object. If a route needs Employee fields beyond `UserContext`, keep its `Employee.findById(user.id)` call after auth — do NOT widen `UserContext`.
- **Verify per route:** no token → 401; valid token → identical response body to before (diff one real response pre/post); `grep -rn "fallback-secret" app/ lib/` → nothing. Test one of the employee routes as a `normal_user` for another employee's id and confirm the same allowed/denied behavior as before the change (behavior must not tighten or loosen silently — if a route turns out to have had NO department check, list it, don't fix it here).

### A4. Lock down and de-scan `notifications/critical-alerts` (audit 0.4)
- **File:** `app/api/notifications/critical-alerts/route.ts` — verified: no auth at all, `find({})` over all parts, plus asset/maintenance/ticket scans. Sole consumer: `lib/notifications-api.ts` (polled UI).
- **Change:** (1) add `getUserContext` auth → 401 without token (same 401 body shape the other routes use). (2) scope every query by department unless `super_admin` (parts/assets/records have `department`). (3) push filters into Mongo: low-stock via `$expr: { $lte: ['$quantity', '$minStockLevel'] }` plus `minStockLevel > 0`, the "approaching" band via the same pattern with `$multiply`, ticket count via `countDocuments`.
- **Compat:** the response shape is bespoke — `{ success, alerts, totalCount, criticalCount, warningCount }`. Keep it exactly; only the rows a non-admin sees shrink to their department. Confirm `lib/notifications-api.ts` sends the auth header (it must go through `apiClient`); if it somehow doesn't, fix the API client call, not the route.
- **Behavior change to sign off:** non-admin users stop seeing other departments' alerts. This is the intended security fix but it is user-visible — owner confirms.
- **Verify:** unauthenticated → 401; `normal_user` sees only own-department alerts; `super_admin` sees the same totals as before the change (compare counts pre/post on the same DB).

### A5. Untrack secrets and dead files (audit 0.5)
- Verified tracked today: `app/.DS_Store`, `app/api/.DS_Store`, `app/assets/.DS_Store`, and 5 `route-old/new/backup.ts` files under `app/api/maintenance/records/`. The secret files (`.env`, `cookies.txt`, `backupenv.txt`, `Mac.env.txt`, `local.env.local.txt`) are policy-blocked from tooling here — **the owner runs the `git rm --cached` for those** and rotates every credential they contain.
- **Change (safe part):** `git rm --cached` the `.DS_Store` files; delete the dead `route-old/new/backup.ts` files and 0-byte `app/api/debug/*` stubs after grepping that nothing imports them; extend `.gitignore` with `.DS_Store`, `*.env`, `*.env.txt`, `cookies.txt`, `test_*.js`.
- **Verify:** `git ls-files | grep -iE "DS_Store|route-(old|new|backup)"` → nothing; build still green (proves the dead routes really were dead).

---

## 4. Stage B — Make Mongo transactions possible on-prem (audit 1.1), ~0.5 day

The atomic approval flow (Stage C) needs `withTransaction`, which needs a replica set. Today `app/api/parts/[id]/inventory/route.ts:178` already uses `withTransaction` — it works in dev (Atlas is a replica set) and **throws on every approved stock movement on the compose stack** (mongo:6 standalone, verified: no `--replSet` in `docker-compose.yml:25-44`). This is the known compiles-green-fails-at-runtime path.

### B1. Single-node replica set in `docker-compose.yml`
- `mongo` service: add `command: ["--replSet", "rs0", "--bind_ip_all"]`.
- One-shot init: either extend the healthcheck's start behavior or add a tiny init service that runs `mongosh --eval "try { rs.status() } catch (e) { rs.initiate() }"` — must be idempotent across restarts (the volume persists the replica config).
- Change `MONGODB_URI` in BOTH `backend` and `frontend` service env (`docker-compose.yml:90` and `:138`) to `mongodb://mongo:27017/cmms?replicaSet=rs0&directConnection=true`. DB name stays `cmms` — compose header and README say do not change it.
- **Existing data:** converting a standalone mongod with an existing data volume to `--replSet` keeps the data; `rs.initiate()` on first start after the flag is the only extra step. Still: take a `mongodump` of the volume before restarting, because this touches the client-shaped deploy stack.
- Document the change in `README.docker.md` (it is the real deploy runbook).

### B2. Dev environments
- Developers running non-docker local mongod need the same (`mongod --replSet rs0` + one-time `rs.initiate()`), or they keep using Atlas. Add one paragraph to `README.docker.md`. Owner decides nothing here; it's documentation.

### B3. Verify (this closes audit 1.1 only when demonstrated)
On the rebuilt compose stack: approve a real issue transaction end-to-end, then in mongosh confirm BOTH sides of the write — `parts.quantity` decreased AND a new `inventory_history` row exists for that transaction. Paste the mongosh output into the step's summary. Also confirm `rs.status()` shows `PRIMARY` after a container restart (init idempotence).

---

## 5. Stage C — Atomic approval flow (audit 1.2, 1.3, 1.4, 1.5 + findings N1–N3), ~2–3 days

This is one coherent rewrite of the approval path, landed as reviewable sub-steps. Read the full chained flow before editing (hook-gated): `app/api/stock-transactions/[id]/status/route.ts` → `lib/inventory-service.ts` → `app/api/parts/[id]/inventory/route.ts`.

**Target state:** approving a transaction runs ONE server-side function in ONE Mongo transaction that (a) re-validates stock, (b) applies every item's quantity change, (c) writes every `inventory_history` row, (d) sets `status: 'approved'` — all-or-nothing. No self-HTTP anywhere in the path. One shared model, one enum.

### C1. One model, one enum (kills N3 and audit 1.4)
- Create `lib/constants/stock.ts`: `TRANSACTION_TYPES = ['receipt','issue','transfer','adjustment','scrap'] as const`; `OUTBOUND_TYPES = ['issue','transfer','scrap']`; `HISTORY_TRANSACTION_TYPES = [...TRANSACTION_TYPES, 'transfer_in', 'transfer_out']` (history rows record leg direction; the transaction itself is always `'transfer'`).
- Create `models/StockTransaction.ts` (Next tier, beside `models/Part.ts`): the UNION of the three inline schemas — must include `sourceDepartment`/`destinationDepartment` (today only the create route has them) and every field the status route maps. Enum from the constants module.
- Replace the inline `StockTransactionSchema`/`PartSchema` definitions in `app/api/stock-transactions/route.ts`, `app/api/stock-transactions/[id]/route.ts`, `app/api/stock-transactions/[id]/status/route.ts`, `app/api/parts/[id]/inventory/route.ts` with imports of the shared models. `models/Part.ts` already exists — routes import it instead of redefining.
- Fix `types/stock-transaction.ts:198` (filter type) and `validateInventoryAvailability`'s `outboundTypes` (`lib/inventory-service.ts:760`) to the constants module. `server/src/models/StockTransaction.ts` keeps `transfer_in/transfer_out` ONLY if something Express-side actually stores them — check first; the Express stock routes are unmounted, so aligning it is likely free, but do not mount anything.
- **Compat:** schema union is additive; no stored document becomes invalid. `runValidators` behavior must be re-tested on the create route after the swap.
- **Verify:** `tsc` both tiers clean; create + read + status-change one transaction of each type through the UI/API and diff responses pre/post.

### C2. Direct-DB inventory application (kills the self-HTTP, audit 1.3)
- New `lib/inventory-db.ts` (server-only): `applyInventoryForTransaction(tx, user, session)` — for each item computes the delta (reusing `calculateQuantityChange` semantics), loads all parts in ONE `Part.find({_id: {$in: ...}}).session(session)`, throws on insufficient stock or missing part, updates `quantity`/`totalValue`/`stockStatus`/usage-tracking fields exactly as `app/api/parts/[id]/inventory/route.ts:200-224` does today (same field math — lift it, don't reinvent it), and inserts `InventoryHistory` rows with the same field population as `:234-258`.
- Transfers: both legs computed inside the same function, history rows typed `transfer_out`/`transfer_in`, both-or-neither by virtue of the shared session.
- Department access rule carries over: non-`super_admin` may only move stock of parts in their own department (same rule as `inventory/route.ts:187`). For cross-department transfers this rule needs an owner ruling — see C6.
- `getDepartmentLocationMapping`'s `fetch('/api/locations')` (`lib/inventory-service.ts:359`) becomes a direct query on the locations collection.
- **What stays:** `POST /api/parts/[id]/inventory` remains as an HTTP endpoint (other things may call it; it becomes a thin wrapper over the same helper inside its own session). Its response shape does not change.
- **Verify:** `grep -n "fetch(" lib/inventory-service.ts` → nothing (part-stock-sync is handled in C7).

### C3. Rewire the status route around one transaction (audit 1.2)
- In `app/api/stock-transactions/[id]/status/route.ts`: replace pre-validate → `findByIdAndUpdate(status)` → post-hoc HTTP inventory with:
  ```
  session.withTransaction(async () => {
    applyInventoryForTransaction(tx, user, session)   // throws on any item failure
    tx.status = 'approved'; tx.approvedBy/...; await tx.save({ session })
  })
  ```
  Status flips ONLY if every item succeeded. Insufficient stock → 400 with the same `{ success: false, message: 'Insufficient inventory for transaction', details }` shape the pre-validation returns today, status stays `pending`.
- Keep: the 401/403 permission gates, ObjectId validation, activity-log call (outside the transaction, still non-fatal), the full response mapping, and the `inventoryUpdate` field in the response (verified: no UI consumer, but keep the shape — populate it from the applied results).
- Pass the mapped transaction object WITH `sourceDepartment`/`destinationDepartment` (N1 fix — the shared model from C1 makes them available).
- **Listed behavior change (owner sign-off before merge):** today a failed inventory update still returns `success: true` with `status: 'approved'` and a warning string; after this step the approval fails atomically with a 4xx and status stays `pending`. PLAYBOOK §5 marks the old behavior deliberate; the audit (1.2), and HANDOFF next-step 3 ("atomic approval flow") sanction the change — but the owner confirms the UI copes before merge. Check `components/stock-transactions/` for any code that string-matches the old warning message.
- The dropped standalone pre-validation (`validateInventoryAvailability` call at `:288`) is subsumed by in-transaction validation; keep the exported function for any other callers (grep first), fixed per C1.

### C4. Transition guards (fixes N2)
- Apply inventory only when the new status ∈ {approved, completed} AND `oldStatus` ∉ {approved, completed}. Reverse only when new status = cancelled AND `oldStatus` ∈ {approved, completed} (already the case, keep).
- **Verify:** approve then complete the same transaction → quantity changes exactly once (mongosh before/after paste).

### C5. Reversal path on the same rails
- `reverseInventoryUpdates` moves to the direct-DB helper inside one session (negate each item's delta; transfers reverse both legs — fixes the 0-change no-op). History rows keep `changeType`/reason conventions (`REVERSAL: ...`).
- **Verify:** approve a 2-item issue, cancel it, confirm quantities restored AND history has both the original and reversal rows.

### C6. Owner decisions — RESOLVED 10 Jul 2026
1. **Approval atomicity (C3): CONFIRMED atomic all-or-nothing.** A failed inventory write rolls back the status change; approval returns 4xx and stays `pending`. Supersedes the deliberate commit-then-warn behavior PLAYBOOK §5 documented.
2. **Cross-department transfer authorization: two-party workflow, built end-to-end.** Source dept admin CREATES the transfer (their department = `sourceDepartment`) and picks the destination; it sits in `pending`; the DESTINATION dept admin (or super_admin) APPROVES, which atomically moves both legs. No new status states — reuses draft→pending→approved. This requires three coordinated changes (see C8): (a) widen the list filter so a dept admin sees transfers where their department is source OR destination, not just creator-department; (b) split auth — create=source-admin/super, approve=destination-admin/super; (c) inside the atomic movement, the two transfer legs run with transaction-level authority (the per-part `part.department === user.department` guard is NOT applied per-leg for an authorized transfer, else the destination admin can't decrement the source's parts). Non-transfer types keep today's same-department rule.
3. **`updateStockReceiptForPartUpdate` (audit 1.5): DELETE the dead block** (decided — it builds an adjustment request then ignores it, calling `createStockReceiptForNewPart` instead; deleting is safe and does not re-enable the disabled `shouldCreateStockTransaction` path). Handled in C7.
4. **Historical no-op transfers (N1): report-only follow-up, not blocking.** After the fix, transfers move stock for the first time; any pre-existing `approved` transfers never moved stock. Do NOT auto-repair. A separate read-only script to list them is a post-merge item, noted for the owner, out of this plan's critical path.

### C8. Two-party transfer workflow (end-to-end — decision C6.2)
- **List filter** (`app/api/stock-transactions/route.ts:307`): for non-super-admin, replace `filter.department = user.department` with `filter.$or = [{ department }, { sourceDepartment }, { destinationDepartment }]` (all = `user.department`). Non-transfer transactions are unaffected (they have no source/dest department set). Verify the create route still stamps `department` = creator's dept (`:450`) so same-dept lists are unchanged.
- **Create auth** (`app/api/stock-transactions/route.ts` POST): a department_admin may only create a transfer where `sourceDepartment === user.department` (or be super_admin). Confirm the create route already accepts `sourceDepartment`/`destinationDepartment` (it does, `:90-91`); add the ownership check.
- **Approve auth** (status route, C3): for `transactionType === 'transfer'`, the approver must be super_admin OR `user.department === destinationDepartment`. For all other types, keep the existing rule (super_admin OR department_admin of `transaction.department`).
- **Leg authority** (C2 helper): `applyInventoryForTransaction` runs the movement after the caller is authorized at the transaction level; it does NOT re-check `part.department` per leg. The standalone `POST /api/parts/[id]/inventory` endpoint KEEPS its per-part guard (it's a direct part operation, not a transfer leg).
- **UI** (verify then wire the minimum): (a) the create/transfer form lets a source admin pick a destination department other than their own; (b) the destination admin sees incoming `pending` transfers in their list (follows from the widened filter) and can approve them; (c) approval-failure surfaces the new 4xx `details` cleanly. Read `components/stock-transactions/stock-transaction-form.tsx` and the list/status components first; add only what's missing, matching existing patterns.

### C7. Dead code removal (audit 1.5, after C1–C5 verified)
- Delete `processInventoryUpdates` (~120 dead lines, `lib/inventory-service.ts:506-625`) and its import at the status route. `shouldCreateStockTransaction` stays hard-`false` — deliberately disabled, do NOT re-enable; its self-HTTP is inert and is left alone unless the owner picks "use it" in C6.4.
- **Verify:** `grep -rn "processInventoryUpdates" app/ lib/` → nothing; build green.

---

## 6. Stage D — Exit criteria (the whole plan is done only when ALL of these are demonstrated)

Run on the docker compose stack (the client-shaped environment), pasted output required for each:

1. `npx tsc --noEmit` (root) + `cd server && npx tsc --noEmit` + `npm run build` + `npm run lint` + `cd server && npm test` — all clean.
2. Backdoor gone (A1 404), no `fallback-secret` (A3 grep), no `mongodb+srv` in source (A2 grep), critical-alerts 401s unauthenticated (A4).
3. Full lifecycle per type as `department_admin` (not super_admin): **issue** draft→pending→approved: quantity down, history row written, both shown in mongosh. **receipt**: quantity up + history. **transfer** (cross-department, after C6.3 ruling): source down AND destination up AND two history rows, or clean 4xx with zero movement. **cancel** after approve: restored + reversal rows.
4. Failure atomicity: 3-item issue where item 3 exceeds stock → 400, status still `pending`, ZERO quantity changes, ZERO history rows (mongosh proof).
5. Double-transition: approve then complete → inventory applied exactly once.
6. Low-privilege: `normal_user` cannot change status (403); department_admin of department X cannot approve department Y's transaction (403); critical-alerts scoped.
7. Restart the mongo container → replica set comes back PRIMARY without manual steps; approval still works.

## 7. Rollback

Each stage is a separate explicit-path commit. Stage A steps are independently revertible. Stage B rollback = revert compose + URI (data unaffected; a replica-set data dir still runs standalone if `--replSet` is removed). Stage C is the risky one: keep C1 (models) and C2+C3 (flow) as separate commits so the model consolidation can survive a flow rollback. The pre-Stage-B `mongodump` is the data safety net.

## 8. Explicitly out of scope (tracked in AUDIT_FINDINGS.md, do not drive-by fix)

Phase 2 duplication (`withAuth` wrapper, config module, apiClient migration), Phase 3 performance (page-size caps, aggregation stats, auth-claim caching, pool sizing, rate limiting — the "Rate limiting enabled" log still lies until then), Phase 4 frontend structure. Also out of scope: enabling `shouldCreateStockTransaction`, mounting Express `stockTransactionRoutes`, and anything SAP — the SAP posting hook lands only after this plan's Stage C is verified.
