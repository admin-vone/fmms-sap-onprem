# PROD_HARDENING_PLAN.md — Production-readiness remediation plan (FMMS 360)

**Created:** 19 Jul 2026, from a full runtime-verified audit (Next.js 15 + Express + MongoDB, on-prem
Docker for client TYJ). **Status of the app when this was written:** functionally complete, but **NOT
shippable** — two blockers (§1) and a systemic write-path authorization gap (§2) proven live.

---

## HOW TO USE THIS DOCUMENT (read first — applies to every model, small or large)

1. **This is an execution plan, not a discussion.** Each item has a stable ID (e.g. `SEC-1`), the exact
   ISSUE, what it BREAKS in the real flow, the FIX (behaviour-preserving), and a VERIFY step with a command
   or runtime check. Do them in the numbered order inside each section — earlier items unblock later ones.
2. **The prime directive: do not change what the app already does for a legitimate, authorized user.**
   Every fix here either (a) closes a hole a *malicious/unauthorized* caller uses, (b) removes a crash/broken
   path, or (c) unifies duplicated code into one implementation that renders/behaves identically. If a fix
   would change a screen a real user sees or a value a real user saves, it is flagged **⚠️ BEHAVIOUR CHANGE**
   and needs owner sign-off before you touch it.
3. **Done = demonstrated with pasted output, never "it should compile."** `next.config.mjs` used to ignore
   type errors; the gate is now ON, but a green build still proves nothing about behaviour. Drive the changed
   path. Test as `normal_user` and as a cross-department `department_admin`, not only `super_admin` —
   authorization bugs are invisible to admins.
4. **The harness** (needed for any runtime verify) is in `HANDOFF.md` §"HOW TO VERIFY ANY CHANGE": replica-set
   Mongo on :27018, Express on :5001 (or :5101 for a throwaway), Next on **:3100** (never :3000 — that's the
   owner's). Seeded logins are listed there (password `Passw0rd!123`). The definitive stock check is
   `node scripts/dev-harness/transfer-e2e.js` (22 checks). Root `node_modules` may be empty — run
   `npm ci --legacy-peer-deps` first.
5. **Cross-reference, don't duplicate.** The existing registries are authoritative for their items:
   `AUDIT_FINDINGS.md` (phased audit), `docs/ARCHITECTURE_FINDINGS.md` (59 findings), `STATE.md` (what's
   fixed/broken/owner-blocked). This plan only adds items those registries do NOT already cover, or where
   they went stale. IDs from those files are referenced where relevant.
6. **Hard rules that never bend** (`STATE.md` §7, `PLAYBOOK.md` §7): never commit/push unasked; never
   `git add -A`; never print/copy `.env*`/`cookies.txt`; no credential fallbacks; don't add a 4th serving
   pattern or a new Zustand store for server data; nothing SAP-technical in client-facing text; stock/SAP/
   licence code paths are hook-gated (read the SAP docs + the chained flow first).

---

## 0. VERDICT, ORDER OF WORK, AND WHAT IS ALREADY GOOD

**Verdict: TIME BOMB on two axes** — (1) the frontend Docker image cannot build right now, and (2) any user
who can log in can escalate themselves to super_admin. Both proven live this session. Everything else is
scale/consistency debt that is real but not a ship-stopper.

**Do the sections in this order:**
1. **§1 Ship blockers** — until these are done, nothing ships and the biggest hole is open.
2. **§2 Row-level security / authorization** — the largest correctness+security lever; needs the probe
   harness built first.
3. **§3 Correctness bugs** — a broken user flow (new-part receipt) and silent data loss.
4. **§4 DB indexes & scale**, **§5 Deployment config** — before the test window / before real data volume.
5. **§6 UI consistency**, **§7 State/hooks**, **§8 Code standard** — maintainability; large but low-risk,
   do incrementally.

**ZERO-RISK QUICK WINS (no behaviour change — safe to do first, any time):** `SEC-BUILD-1` (delete the dead
script so the image builds), `CS-3` (`removeConsole` config — strips 487 browser logs, one-line), `CS-4` (delete
the duplicate `Logger.ts`), `CS-1` step 1 (add the non-blocking lint report to freeze the count). These unblock
or protect everything else and touch no user-facing behaviour.

**Code-standard / UI scorecard (measured this session):** type safety 🔴 (781 `any`), logging 🔴 (655
`console.log`, 487 shipped to browser), error handling 🟠 (258 swallowed catches), file size 🟠 (92 files break
the 300-line rule, 8 over 1000), lint enforcement 🔴 (gate off), UI loaders 🔴 (9 idioms), UI filters 🔴 (6
idioms, 2/13 extracted), UI shell 🟠 (4 gutters, content shifts on load). Naming/async ✅ (magic strings gone,
async consistent). Full detail: §6 (UI) and §8 (code standard).

**What is ALREADY GOOD — do NOT "fix" or refactor these (verified this session):**
- **Password security is correct.** bcrypt (salt rounds 12) via a pre-save hook on both `Employee` models;
  `comparePassword` uses `bcrypt.compare`; password stripped from every JSON response (`toJSON` deletes it);
  the `findByIdAndUpdate`-bypass trap is handled (`server/src/services/employeeService.ts:227` uses `.save()`
  only when the password changed so the hash hook always fires); `app/api/departments/route.ts:106` hashes
  the manager password too. **There is no "unhashed password" problem. Do not add one to the plan.**
- **Stock approval atomicity holds** — `transfer-e2e` 22/22 this session, including rollback/failure paths.
- **Read-path (GET) authorization holds** — the prior 375-probe sweep + Next `withAuth`/`scope()` are solid.
- **Type gate works** — root and server `tsc` both at 0; the gate correctly *fails* the build on the one dead
  import (that's SEC-BUILD-1 doing its job, not a false alarm).
- **The refactor spine is real** — one `apiClient`, a React-Query factory (`hooks/use-entity-queries.ts`),
  and the god files were genuinely decomposed. Build on these; don't reinvent them.

---

## 1. SHIP BLOCKERS (fix before any Docker build or deploy)

### SEC-BUILD-1 [CRIT] · Frontend Docker image cannot be built — dead import trips the type gate
- **ISSUE:** `scripts/populate-notice-board.ts:8` imports `../data/notice-board-sample`, a file the session-2
  dead-code sweep deleted. `next.config.mjs:11` now has `ignoreBuildErrors: false`, and `Dockerfile.frontend:27,34`
  does `COPY . .` then `npm run build`. `next build` type-checks all `**/*.ts` and fails.
- **BREAKS:** the release pipeline. `docker buildx build --platform linux/amd64` for the frontend exits 1
  (`Cannot find module '../data/notice-board-sample'`). No image = no deploy. **Verified this session:**
  `next build` → exit 1, "Failed to compile."
- **FIX:** delete `scripts/populate-notice-board.ts` (verified: **0 importers**, not in `package.json` scripts,
  it's a one-off seeder for a sample that no longer exists). Add a one-line entry to `docs/DEAD_CODE_LEDGER.md`
  like the other session-2 deletions. No behaviour change — it was never part of the app or build wiring.
  *(Alternative if you want to keep it: add `scripts/` to both `.dockerignore` and the `exclude` in the
  relevant tsconfig — but deleting is consistent with session 2 and simpler.)*
- **VERIFY:** `rm -rf .next && ./node_modules/.bin/next build` exits 0. Root `tsc --noEmit` = 0, server = 0
  (both were 0 this session apart from this one script).

### SEC-1 [CRIT] · Privilege escalation — any authenticated user can make themselves super_admin
- **ISSUE:** the Express employee routes have no authorization. `server/src/routes/employeeRoutes.ts` mounts
  only `validateJWT` (0 access guards); the controllers call `EmployeeService.create/update/remove(req.body)`
  **without `req.user`**, and `server/src/services/employeeService.ts` applies no department/accessLevel check
  on `getById/update/remove/create`, and accepts `accessLevel`/`role`/`department` straight from the body.
  nginx exposes Express to the browser at `/express-api/` (`nginx.conf:76` → `http://backend:5001/api/`), and
  both tiers load the same `.env` (shared `JWT_SECRET`), so a normal login token is valid on Express.
- **BREAKS:** the entire tenant's access model. **Proven live this session:** as seeded `normal_user`,
  `PUT /api/employees/<ownId>` with `{"accessLevel":"super_admin"}` → HTTP 200, and mongosh confirmed
  `accessLevel: normal_user → super_admin`. In production this is `PUT /express-api/employees/<id>` with a
  normal login token. Full account/tenant takeover.
- **FIX (behaviour-preserving for legitimate admins):**
  1. Thread `UserContext` into `EmployeeService.create/update/remove/getById/getDetails/getAnalytics/getWorkHistory`
     (the same shape `partService`/`ticketService` already take).
  2. At the top of each, enforce: `if (!isSuperAdmin(user) && target.department !== user.department) throw new AppError(403,…)`.
     Use the existing `isSuperAdmin` from `server/src/services/userContext.ts` (it correctly keys on
     `accessLevel`, never `role`).
  3. Whitelist writable fields for non-super callers: a `department_admin`/`normal_user` may **never** set or
     raise `accessLevel`, `role`, or `department` on the body. Strip those keys unless `isSuperAdmin(user)`.
  4. Apply `requireAccessLevel(['super_admin','department_admin'])` on the create/update routes and
     `requireAccessLevel(['super_admin'])` on delete in `employeeRoutes.ts` (the middleware already exists and
     `assetRoutes.ts` shows the usage) — coarse gate as defence-in-depth; the service check is the row-level gate.
- **VERIFY:** as `normal_user`, `PUT /api/employees/<self>` with `accessLevel:super_admin` → **403** and Mongo
  unchanged; as Maintenance `department_admin`, same against a Production employee → **403**; as `super_admin`,
  a legitimate edit still succeeds. (This is item #1 of the SEC-PROBE harness in §2.)

---

## 2. ROW-LEVEL SECURITY & WRITE-PATH AUTHORIZATION (the systemic gap)

**The whole problem in one paragraph.** The prior security campaign hardened GET routes (a 375-probe sweep)
and the Next tier's `withAuth`. It never systematically covered **write** paths, and on the **Express** tier
`enforceDepartmentAccess` only rewrites `req.query.department` — it does nothing for POST/PUT/PATCH/DELETE
bodies or `:id` lookups. So every Express mutation controller had to re-implement authorization itself, and
most did not. Because nginx exposes Express at `/express-api/`, these are reachable in production by any
logged-in user. "Row-level security" here means: **a non-super user may only mutate rows in their own
department, and may never elevate privileges.** MongoDB has no native RLS; this is enforced in application
code, and today it is enforced inconsistently or not at all on writes.

**The two-layer fix model (apply to every module):**
- **Layer 1 — coarse gate (middleware, already exists):** apply `requireAccessLevel([...])` / `requireRole([...])`
  from `server/src/middleware/authMiddleware.ts` on each mutation route (Express) and the equivalent
  `accessLevel` check in the Next handler. This stops a `normal_user` from reaching admin-only mutations.
- **Layer 2 — row-level gate (service, mostly missing):** after loading the target entity, call a shared
  `assertDepartmentAccess(user, entity.department)` (build it in `server/src/services/userContext.ts`, mirroring
  the Next `canAccess`): `if (!isSuperAdmin(user) && entity.department !== user.department) throw AppError(403)`.
  Middleware cannot do this — it doesn't know the target row's department until the row is loaded. This is the
  actual row-level security the client asked for. **A coarse gate alone is insufficient**: a `department_admin`
  passes `requireAccessLevel` and can still write another department's rows without Layer 2.

**BUILD THIS FIRST — SEC-PROBE-0 [the write-path probe harness].**
Before changing any authorization code, write `scripts/dev-harness/write-probe.js` (model it on the existing
GET-sweep approach). For every mutation endpoint (both `/api/*` and `/express-api/*` = direct Express) × the 3
access levels × {own department, other department}, fire the request and record status + the resulting DB state.
Run it BEFORE (capture the current leaks as the baseline) and AFTER each module's fix (prove the leak closed and
that legitimate same-department admin writes still succeed). This is the write-side equivalent of the 375-probe
GET sweep and is the objective "no regression" gate for all of §2.

### Per-route coarse-gate checklist (Layer 1) — measured this session
`grep` of `requireAccessLevel|requireRole|requireAuth|requireDepartment` per Express route file:

| Route file | Mutation routes | Guards today | Action |
|---|---|---|---|
| `employeeRoutes.ts` | 3 | **0** | add guards (SEC-1) |
| `ticketRoutes.ts` | 8 | **0** | add guards (SEC-2) |
| `maintenanceRoutes.ts` | 7 | **0** | add guards (SEC-3) |
| `safetyInspectionRoutes.ts` | 6 | **0** | add guards (SEC-4) |
| `locationRoutes.ts` | 3 | **0** | add guards |
| `departmentRoutes.ts` | 3 | **0** | add guards (super_admin only for create/delete) |
| `shiftDetailRoutes.ts` | 3 | **0** | add guards |
| `chatRoutes.ts` | 5 | **0** | review (chat may be intentionally open within a room — confirm) |
| `dailyLogActivityRoutes.ts` | 4 | 1 | complete (SEC-5) |
| `meetingMinutesRoutes.ts` | 4 | 5 | Layer-1 OK; add Layer-2 row check |
| `noticeBoardRoutes.ts` | 4 | 6 | Layer-1 OK (notices are global broadcast — confirm no dept ownership) |
| `partRoutes.ts` | 3 | 5 | Layer-1 OK; partService already row-scopes (done 17 Jul) |
| `assetRoutes.ts` | 4 | 6 | Layer-1 OK; add Layer-2 (assetController.updateAsset has no dept check) |

### SEC-2 [HIGH] · Ticket service — cross-department leak + `role`-based admin + unguarded mutations
- **ISSUE:** `server/src/services/ticketService.ts` — `:79` `userDepartment = (department as string) || departmentScope(user)`
  lets the client `?department=` override scope for non-super users; `:32`
  `isTicketAdmin = user?.role === 'admin' || isSuperAdmin(user)` treats a `department_admin` (who maps to
  `role:'admin'` at login) as an unscoped admin in `getById/update/remove`; `updateStatus(:216)`, `assign(:323)`,
  `addActivityLog(:353)` do **no** `canSeeTicket` check at all.
- **BREAKS:** a Production user requesting `?department=Maintenance` reads Maintenance tickets; a department_admin
  reads/edits/deletes any department's tickets; any authenticated user can restatus/reassign/comment on any
  ticket by id (via `/express-api/tickets/:id/status` etc.). Confirmed by reading; the same file's `verify(:247)`
  scopes correctly, proving the intended rule.
- **FIX:** `userDepartment = isSuperAdmin(user) ? (department ?? undefined) : user?.department`; base the admin
  bypass on `isSuperAdmin(user)` only (delete the `role === 'admin'` disjunct); add the existing `canSeeTicket`
  gate to `updateStatus/assign/addActivityLog`. Keep the open-ticket / assigned-user / assigned-department
  visibility logic exactly as-is (that's a deliberate rule, not a bug).
- **VERIFY:** as `normal_user`, `?department=Other` returns own-dept only; `PATCH /tickets/<otherDeptId>/status`
  → 403; a super_admin's list total still equals the stats total (the 17-Jul fix stays intact).

### SEC-3 [HIGH] · Maintenance-record verify — approval bypass + forged approver
- **ISSUE:** `app/api/maintenance/records/[id]/verify/route.ts` forwards with no gate → `maintenanceRoutes.ts`
  (validateJWT only) → `maintenanceController.ts` verify sets `adminVerified:true, adminVerifiedBy: req.body.adminVerifiedBy`
  with no checks. (The safety-inspection and daily-log verify routes are correctly gated — maintenance was missed.)
- **BREAKS:** compliance integrity. **Proven live:** as `normal_user` (Production), `PATCH /api/maintenance/records/<id>/verify`
  on a **Maintenance** record with `{"adminVerifiedBy":"Fake Director"}` → HTTP 200; mongosh: `adminVerified=true
  by=Fake Director`. Any unprivileged, cross-department user forges a maintenance approval and the approver name.
- **FIX:** gate to `super_admin`/`department_admin` in the record's department (Layer 1 + Layer 2); set
  `adminVerifiedBy` from `user.name` server-side, never from the body. Copy the shape of
  `app/api/safety-inspection/records/[id]/verify/route.ts` (the clean twin).
- **VERIFY:** `normal_user` verify → 403; cross-department `department_admin` verify → 403; approver name comes
  from the token, not the request body.

### SEC-4..SEC-N [HIGH/MED] · The rest of the write-path gap (same pattern, fix identically)
Each is confirmed by reading; fix with the two-layer model + the `assertDepartmentAccess` helper. Verify each
with the SEC-PROBE harness (own-dept admin succeeds, cross-dept/lower-role → 403, DB unchanged on 403).

- **SEC-4 · Safety-inspection schedules & records:** `app/api/safety-inspection/schedules/[id]/route.ts` PUT/DELETE
  forward with no check; Express `safetyInspectionController` create/update/verify (`:485,:536,:579`) unguarded.
- **SEC-5 · Daily-log (Express) uses `role !== 'admin'`:** `dailyLogActivityController.ts:265,327,482,528,725` —
  `department_admin` (role=admin) skips the `departmentName !== user.department` scope. Switch to `accessLevel`.
  Also fixes the dead department filter in DATA-2 below.
- **SEC-6 · Meeting-minutes (Express) uses `role !== 'admin'`:** `meetingMinutesController.ts:232,324` — create
  takes `department` from body for role=admin; update has no department scope. Switch to `accessLevel` + Layer 2.
- **SEC-7 · Assets:** `app/api/assets/route.ts` create doesn't pin `department`; `assetController.updateAsset`
  (`:364`) has no department check → cross-dept edit via `/express-api/assets/:id`. Pin create to caller's dept
  for non-supers; add Layer 2 to update.
- **SEC-8 · Maintenance schedule/record update & the `maintenance/[id]` unified route:**
  `app/api/maintenance/[id]/route.ts` PUT/DELETE and `maintenance/schedules/[id]` PUT forward with no `canAccess`
  and echo `body.department`; `app/api/maintenance/[id]` DELETE bypasses the super_admin-only rule the dedicated
  `records/[id]` route enforces. Add Layer 2; pin department.
- **SEC-9 · Location & department mutations (Express):** `locationRoutes.ts`/`departmentRoutes.ts` mutations
  have no access guard (Next side is gated, so exposure is `/express-api/` only). Add `requireAccessLevel`
  (departments create/delete → super_admin only).
- **SEC-10 · shift-details/[id] PUT** (`app/api/shift-details/[id]/route.ts:108`) applies `body.department`
  with no `canAccess(body.department)` — a department_admin can move a shift into another department. Block the
  department change for non-supers (mirror the asset PUT which does block it).

**Note on scope of §2:** most of these change behaviour only for *unauthorized* callers (a real
same-department admin sees no difference), so they are **not** ⚠️ BEHAVIOUR CHANGE for legitimate use. The one
to confirm with the owner is whether any real workflow currently *relies* on the permissive cross-department
behaviour (e.g. a super_admin who was actually operating as a shared account). The SEC-PROBE before/after diff
makes that visible.

---

## 3. CORRECTNESS BUGS (broken flows / silent data loss)

### FIX-1 [HIGH] · New-part receipt transaction is broken (zod ↔ Mongoose contract mismatch)
- **ISSUE:** `components/stock-transactions/form-sections/stock-transaction-schema.ts:76` `partId: z.string().optional()`
  and `hooks/use-stock-transaction-form.ts:569` strips `partId` for new parts, but `models/StockTransaction.ts:144`
  requires `items[].partId`, and `app/api/stock-transactions/route.ts` does `new StockTransaction(body)` with no
  Part creation.
- **BREAKS:** the "add a new part via a receipt" UI path. **Proven live:** `POST /api/stock-transactions` for a
  receipt with `isNewPart` (no partId) → **HTTP 400 "Part ID is required"**. (transfer-e2e's receipt check passes
  only because it uses an existing part, so this hid.)
- **FIX (choose one, keep behaviour for existing-part receipts identical):** in the POST route, when an item has
  no `partId` but carries the new-part fields the schema validates at `:151`, create the `Part` first (in the same
  request; ideally the same transaction) and backfill `partId` before constructing the StockTransaction. Do NOT
  re-enable `lib/part-stock-sync.ts` `shouldCreateStockTransaction` (deliberately inert). If auto-stock is ever
  wanted it must apply inventory via `lib/inventory-db.ts` inside the approval transaction, never by self-HTTP.
- **VERIFY:** the new-part receipt POST → 201, a `parts` row is created, the transaction references it, and an
  existing-part receipt still behaves exactly as today (transfer-e2e F1 stays green).

### DATA-1 [MED] · Maintenance-schedule form loses data silently on a failed save
- **ISSUE:** `hooks/use-maintenance-schedule-form.ts:551-582` fires the mutation then immediately closes the
  dialog + resets state; `hooks/use-maintenance.ts` mutations only `console.error` on failure.
- **BREAKS:** on a 400/500 the dialog closes, the entered data is gone, and it looks like success — the user
  believes a schedule was created when it wasn't.
- **FIX:** move `setScheduleDialogOpen(false)` + form reset into the mutation's `onSuccess`; add an `onError`
  that shows a sonner toast and keeps the dialog open with the data intact.
- **VERIFY:** force the mutation to 400 (e.g. invalid payload) → dialog stays open, data retained, error toast
  shown; on success → dialog closes as before.

### DATA-2 [MED] · Daily-log department scope is a dead filter (field-name mismatch) + `role` bug
- **ISSUE:** `server/src/controllers/dailyLogActivityController.ts:69` sets `filters.department = user.department`,
  but the schema field is **`departmentId`** (`server/src/models/DailyLogActivity.ts`), so the scope never
  applies and the `{departmentId:1,date:-1}` index is unused. Compounded by the `role !== 'admin'` branch (SEC-5).
- **BREAKS:** daily-log list is mis-scoped (wrong/again-unscoped results) AND does a collection scan instead of
  an index hit.
- **FIX:** use `departmentId` for the filter and the `accessLevel` key (fold into SEC-5).
- **VERIFY:** as a department user, the list returns only own-department activities; `.explain()` shows the
  `{departmentId:1,date:-1}` index used, not COLLSCAN.

### HYG-1 [LOW] · `lib/api.ts` header-merge order would drop the bearer token
- **ISSUE:** `lib/api.ts:41-48` spreads `...options` *after* the computed `headers`, so a caller passing
  `{headers}` would overwrite Authorization + Content-Type. Latent (no caller does this today).
- **FIX:** spread `...options` first, then set `headers` last so computed headers win.
- **VERIFY:** `apiClient.post(url, data, { headers: { X: '1' } })` still sends the bearer token (unit check).

---

## 4. DATABASE INDEXES & SCALABILITY (before real data volume)

The client will accumulate years of append-heavy rows. Add these indexes (additive, no behaviour change) and a
retention story. **Do NOT add a `$text` index for search** — measured and rejected (regex substring search
can't be index-backed in Mongo; see `AUDIT_FINDINGS.md` 3.5).

- **IDX-1 [HIGH] · `activitylogs` — no model, no index, unbounded.** Written raw at
  `app/api/activity-logs/route.ts:313`; read filters `{module,action,department,createdAt}` + sorts `createdAt`
  → full collection scan + blocking sort on every read. **FIX:** add indexes (raw or via a new model)
  `{createdAt:-1}`, `{department:1,createdAt:-1}`, `{module:1,createdAt:-1}`, and a retention/TTL policy.
  **VERIFY:** `.explain()` shows IXSCAN; a retention job caps growth.
- **IDX-2 [HIGH] · `inventory_history` — only `{partId}`.** Read path
  `app/api/parts/[id]/inventory/route.ts:148` does `find({partId}).sort({performedAt:-1})` → in-memory sort per
  part. **FIX:** `models/InventoryHistory.ts` add `{partId:1, performedAt:-1}`. **VERIFY:** `.explain()` shows
  the compound index covering the sort.
- **IDX-3 [HIGH] · `stocktransactions` list sorts unindexed `createdAt`.** `app/api/stock-transactions/route.ts:91`
  sorts `createdAt` but the only date index is `transactionDate`; also `sourceDepartment`/`destinationDepartment`
  (the transfer `$or`) are unindexed. **FIX:** add `{createdAt:-1}` (or switch the sort to the indexed
  `transactionDate`) + indexes on source/destination department. **VERIFY:** `.explain()` IXSCAN.
- **IDX-4 [MED] · `Part.materialCode` has no unique index** (`models/Part.ts:76`; server model `:81` non-unique).
  The SAP integration matches on it — duplicates break the sync. **⚠️ OWNER DECISION (SAP-blocker):** check for
  existing duplicates first (`db.parts.aggregate([{$group:{_id:'$materialCode',n:{$sum:1}}},{$match:{n:{$gt:1}}}])`),
  report, then add a unique index. Do before SAP Phase 0.
- **IDX-5 [MED] · No TTL/archival anywhere.** `activitylogs`, `inventory_history`, `logtrackings`, `messages`,
  `stocktransactions` grow forever. **FIX:** define a retention policy per collection (TTL index where a hard
  expiry is acceptable — e.g. activity logs; archival export where history must be kept — e.g. inventory_history).
  **⚠️ OWNER DECISION** on retention periods (compliance may require keeping inventory/stock history).

---

## 5. DEPLOYMENT / PROD CONFIG (before shipping to TYJ's AMD64 server)

- **DEP-1 [HIGH] · arm64 pins on infra images.** `docker-compose.yml:27,66,84` pin `platform: linux/arm64` on
  `mongo`/`mongo-init`/`minio` — pulled on TYJ's AMD64 host → refuse to run or crawl under QEMU. **FIX:** remove
  the pins (resolve per-host) or set `linux/amd64`. **VERIFY:** `docker compose config` + a test `up` on an amd64
  host (or `docker manifest inspect` shows amd64 selected).
- **DEP-2 [HIGH] · No automated backup exists.** Single-node Mongo + MinIO volumes, no backup service. A volume
  loss = total data loss. **FIX:** add a scheduled `mongodump --out` (folder mode, per `docs/TYJ_RELEASE_RUNBOOK.md`)
  + a MinIO mirror to a mounted host path; document restore. **⚠️ OWNER:** decide schedule/retention and where
  backups land (the on-prem safety net today is the *dev code* backup, not the live DB).
- **DEP-3 [HIGH] · `SERVER_BASE_URL` not set on the backend container.** `docker-compose.yml` sets it only on
  the frontend; `server/src/routes/media.ts:98` then bakes absolute `http://localhost:5001/...` media URLs into
  Mongo → broken images even after the known nginx `/media` fix. **FIX:** set `SERVER_BASE_URL: http://backend:5001`
  on the backend service, or store **relative** `/media/...` paths (the code comment already says it should).
  **VERIFY:** upload media in the compose stack → stored URL is relative or `backend`-hosted, and renders.
- **DEP-4 [MED] · No resource limits, no log rotation.** No `deploy.resources`/`mem_limit`/`cpus`; no `logging:`
  driver config → a runaway OOMs the host, and `morgan('combined')` logs grow until the disk fills. **FIX:** add
  `mem_limit`/`cpus` per service and a `json-file` driver with `max-size`/`max-file`.
- **DEP-5 [MED] · HTTP-only + no security headers on the app tier.** nginx is `:80` only; `helmet()` runs only on
  Express, so the app HTML (where the localStorage token lives) has no `X-Frame-Options`/`nosniff`. **FIX:**
  self-signed cert + `:443`; set the headers in the nginx `location /` block. **⚠️ OWNER:** confirm TLS is wanted
  on the closed LAN (it's cheap and closes credential sniffing).
- **DEP-6 [LOW] · Cleanups:** `client_max_body_size 10m` == multer's 10MB cap → a max-size upload can 413 on
  multipart overhead (bump nginx to ~12m); stale `server/Dockerfile` (node:18) beside the real
  `Dockerfile.backend` (node:20) — delete it + fix the README; `cmms-deployment/` not in `.dockerignore` (a
  nested `.env` could bake into a layer) — add it; `media.ts:70` hardcodes `folder='misc'` ignoring the sent
  `folder` field.
- **DEP-KNOWN (already logged in `STATE.md` §3, confirmed still open — fix alongside):** the nginx `/api/media`
  + `/media/` locations are missing and compose bakes `NEXT_PUBLIC_SERVER_URL=localhost:5001`; the `/media`
  rewrite breaks bare dev; no image compression (sharp not installed). These plus DEP-3 are the full media
  story — fix them together and test upload+display end-to-end through nginx.

---

## 6. UI CONSISTENCY (design-system convergence — "one way to do each thing")

**Goal (the "million-dollar SaaS" bar): cohesion.** A user should never notice that Employees, Shift Details,
Locations, and Parts were built by different hands. Today they diverge on filter layout, loaders, stats cards,
page shell, and even horizontal gutters. None of this changes *functionality* — it's converging duplicated UI
onto one canonical implementation, verified by "the page still renders the same content, zero new console
errors." Where a convergence changes a visible look (e.g. a page adopting the standard filter card), it's
flagged ⚠️ and should be shown to the owner. When implementing, invoke the `frontend-design` / `impeccable`
design skills for the token/spacing polish.

### UI-CANON-1 [MED] · One loader component (retire 9 idioms → 2)
- **ISSUE:** 9 distinct loading implementations. Same "list is loading" moment looks different per page —
  Employees uses a copy-pasted `animate-pulse` shimmer block (triplicated byte-identical in departments/employees/
  shift-details), Locations uses `Loader2`+text, meeting-minutes/notice-board use `Loader2 text-white` (invisible
  on the light background), plus a full-page branded `LoadingSpinner` (25 uses), `TableSkeletonRows` (2 uses),
  shadcn `Skeleton`, a raw CSS ring (11 files), bespoke `animate-pulse` blocks, and bare "Loading…" text.
- **FIX:** standardize on **two** canonical loaders and delete the rest:
  - **In-table lists →** `components/common/table-states.tsx` `TableSkeletonRows` (already shared, best-implemented).
    Migrate every list page's loading branch to it; delete the triplicated shimmer block (idiom #2) and the
    in-table `Loader2`/ring variants.
  - **Full-page / route-level →** one lightweight skeleton (keep the branded `LoadingSpinner` only for the initial
    app boot / Suspense, not inside buttons or tables — `STATE.md` already warns it's a full-page splash). Retire
    the invisible `Loader2 text-white` (idiom #4) and bespoke `animate-pulse` blocks (idiom #8) first.
  - Button spinners → the inline `Loader2 h-4 w-4 animate-spin` is fine as the button-busy indicator; keep that
    one use consistently.
- **VERIFY:** grep shows `LoadingSpinner` only in boot/Suspense sites; every list page's loading state renders
  `TableSkeletonRows`; no `text-white` spinner on a light background.

### UI-CANON-2 [MED] · One filter component (6 idioms → 1 extracted `<XFilters>` per module)
- **ISSUE:** 6 filter idioms: (A) search + "Filters" toggle → expanding panel [employees, shift-details,
  locations]; (B) always-visible titled `glass-card` [safety, parts]; (C) inline toolbar no card [maintenance,
  meeting-minutes, notice-board, departments]; (D/E) Collapsible glass-card w/ chevron [tickets, daily-log]; plus
  assets (bare grid) and stock-transactions (untitled plain Card). Grid columns are 3/4/6/dynamic — no two agree.
  Only `parts-filters.tsx` and `shift-details-filters.tsx` are extracted; the rest inline filter JSX in the page.
- **FIX:** adopt **idiom B as implemented in `components/parts/parts-filters.tsx`** as the canonical shape
  (extracted `*-filters.tsx`, shared `glass-card` + titled "Filters" header, explicit `Clear Filters`, typed props).
  Create a `components/<module>/<module>-filters.tsx` for each module modelled on it; fold the inline filter JSX
  out of each page into it. Pick ONE responsive grid (e.g. `grid-cols-1 md:grid-cols-2 lg:grid-cols-4`) and use it
  everywhere. **⚠️ BEHAVIOUR CHANGE (visible):** pages that used a toggle/collapsible will show filters in a
  titled card — show the owner one migrated page (e.g. employees) before rolling out.
- **VERIFY:** every list module imports its `*-filters.tsx`; the four screenshot modules (employees, shift-details,
  locations, parts) render an identical filter chrome; each still filters correctly (drive one filter per page).

### UI-CANON-3 [MED] · One page shell + one gutter (retire 4 hand-rolled root divs)
- **ISSUE:** `PageLayout/PageHeader/PageContent` exists (`components/page-layout.tsx`) and 23 pages use it, but
  departments/employees/shift-details/locations hand-roll root divs. **Re-verified this session — the content
  jumps horizontally when a page finishes loading**, because the loading branch and the loaded branch use
  different gutters in the SAME file: `departments/page.tsx` loading `px-6` (`:380`,`:408`) → loaded `px-2`
  (`:421`); `employees/page.tsx` loading `px-6` (`:533`,`:561`) → loaded `px-2` (`:757`); `shift-details/page.tsx`
  loading `px-6` (`:561`,`:588`) → loaded `px-2` (`:598`); `locations/page.tsx` loading centered `min-h-[400px]`
  (`:489`) → loaded `px-3` (`:499`). So the four hand-rolled pages use gutters `px-2`/`px-3` and all shift on
  load. Three other pages adopt `PageLayout` but skip `PageHeader`/`PageContent`; stock-history has `PageHeader`
  commented out.
- **FIX:** migrate the 4 hand-rolled pages to `PageLayout > PageHeader > PageContent`; use the same gutter on the
  loading and loaded branches so nothing shifts. Standardize the header pattern: `h1 text-3xl font-bold
  tracking-tight` + a subtitle with one consistent top-margin + a right-aligned action group — the matrix shows
  9 different header wrapper class strings today; pick one. Fix the one odd-one-out: stock-transactions uses
  `h2 text-2xl` for its title — make it `h1 text-3xl`.
- **VERIFY:** all list pages share one root shell and gutter; no horizontal shift between loading and loaded;
  headers are visually identical across modules.

### UI-CANON-4 [MED] · One stats-card component; one empty-state; one pagination
- **ISSUE:** stats cards are inline in parts (`md:grid-cols-3`) and meeting-minutes (`lg:grid-cols-4 gap-6`),
  bespoke `*StatsWidget` components in 3 modules, absent in 7 — no shared component. Empty states have ≥4 idioms
  and the shared `TableEmptyRow` (`components/common/table-states.tsx:38`) is used by **zero** pages. Pagination
  has 5 implementations; the shared `TablePagination` is used by only 2.
- **FIX:** extract one `components/common/stats-cards.tsx` (props: array of `{label, value, icon, tone}`), adopt
  it in all stats modules with one grid. Adopt `TableEmptyRow` in every list table (icon + heading + optional CTA
  variant). Migrate every paginated list onto the shared `TablePagination` (5-page window); delete the
  employees-ellipsis, safety-manual-window, notice prev/next, and assets-inline variants.
- **VERIFY:** grep shows one stats component, one empty-state helper, one pagination component across list pages.

---

## 7. STATE MANAGEMENT & SHARED HOOKS

**Where it stands (verified):** the campaign's spine is real — 12 of 17 modules cleanly use React Query, the 8
entity Zustand stores are deleted, and the 13 remaining stores are UI-only **except one** (`settings-store`).
The remaining work is (a) drag the 4 inconsistent modules onto React Query, (b) extract the biggest hand-rolled
duplications into shared hooks, and (c) finish the query-layer unification the campaign started. All of this is
behaviour-preserving (same data, same screens) — it's consolidation, verified by "the page still loads/mutates
the same data, and a mutation still refreshes dependent views."

### ST-1 [MED] · `usePermissions()` — replace 148 inline access-level checks (highest-volume, security-relevant)
- **ISSUE:** no shared auth hook. `useAuthStore(s => s.user)` then `user?.accessLevel === 'super_admin' | 'department_admin'`
  is recomputed inline **148 times across ~46 files** (`app/tickets/page.tsx`, `app/employees/page.tsx`,
  `app/maintenance/page.tsx`, `app/parts/page.tsx`, `app/locations/page.tsx`, `components/asset-creation-form.tsx`,
  `components/calendar/*`, `components/maintenance/*`, `components/stock-transactions/*`, …).
- **BREAKS (risk):** a change to the access model (a new role, a cross-department viewer) means editing 148 sites
  correctly; miss one and a button/section shows for the wrong role. Client-side gating is cosmetic (the server
  §2 fixes are the real guard), but the inconsistency is a maintenance and correctness hazard.
- **FIX:** `hooks/use-permissions.ts` returning `{ user, isSuperAdmin, isDepartmentAdmin, isNormalUser, canAccessDepartment(dept) }`.
  Replace the inline reads as files are touched (do it opportunistically alongside other fixes in a module, not a
  148-site big bang). Renders identically.
- **VERIFY:** grep for inline `accessLevel === 'super_admin'` in `.tsx` trends to 0 over time; each migrated page
  still shows/hides the same controls per role.

### ST-2 [MED] · Put the 4 inconsistent modules on React Query
- **tickets** (worst — no RQ, no store): `app/tickets/page.tsx:41-77` hand-rolls `tickets`/`filteredTickets`/
  `isLoading`/pagination + a `useEffect` fetch via `lib/tickets-api`. **FIX:** `hooks/use-tickets.ts` via
  `createEntityQueries('tickets', ticketsApi)` (the factory at `hooks/use-entity-queries.ts:43`).
- **locations**: `app/locations/page.tsx:189,385,387,425,466` does raw `apiClient` CRUD though
  `hooks/use-locations-query.ts` already exists and is unused by the page. **FIX:** adopt the existing factory hook.
- **parts**: `hooks/use-parts-page.tsx:109,438-619` re-implements fetch/CRUD with `apiClient`+`useState` while the
  RQ factory `hooks/use-parts.ts:17` exists (consumed only by the stock-transaction form). **FIX:** consolidate the
  god-hook onto `useParts`/`useCreatePart`/etc.
- **employees**: RQ list is fine, but `app/employees/page.tsx:200` fetches `/employees/stats` and `:307` fetches
  `/departments` via raw `apiClient` though `useEmployeeStats` (`hooks/use-employees-query.ts:72`) and
  `useDepartments` exist. **FIX:** use the hooks; delete the 2 ad-hoc calls.
- **VERIFY:** each page loads the same data; a create/update/delete now refreshes the list (and stats) via cache
  invalidation without a manual reload — drive one mutation per page and watch the list update.

### ST-3 [MED] · `useListFilters()` — collapse the filter-state block duplicated ~8 ways
- **ISSUE:** no shared filter hook. The same `search + status + priority + department + page (reset on filter
  change)` block is hand-rolled in 8 pages/hooks (`app/tickets/page.tsx:45-77`, employees, shift-details,
  locations, meeting-minutes, departments, assets, `hooks/use-parts-page.tsx:42`) and again as filter state in 5
  UI stores (daily-log, safety, notice-board, stock-transactions, maintenance).
- **FIX:** `hooks/use-list-filters.ts` → `{ searchTerm, debouncedSearch, status, priority, department, page,
  setX, reset }` with page-reset-on-filter-change built in (the convention already in
  `daily-log-activities-store.ts:63-67`). Fold the shared `useDebounce` into it and centralize the delay
  (`SEARCH_DEBOUNCE_MS = 300` — today it's 200/300/500 across 13 sites for no reason). Adopt as modules are touched.
- **VERIFY:** migrated pages filter identically (drive search + a dropdown per page); one debounce delay everywhere.

### ST-4 [LOW] · Finish the query-layer + store unification
- **`lib/query-keys.ts` isn't the single registry it claims** — `entityKeys()` is used by only 2 hooks; ~12 hooks
  hand-roll local key factories (`assetKeys`, `maintenanceKeys`, `safetyKeys`, `stockTransactionKeys`,
  `dailyLogKeys`, `noticeBoardKeys`, `meetingMinutesKeys`, `calendarKeys`, `chatKeys`, `bannerKeys`,
  `notificationKeys`, `activityLogKeys`). No active collision (namespaced by entity root, pages never hand-write
  keys), but it's the NEXT-8 drift risk unclosed. **FIX:** migrate them to `entityKeys('<entity>')` or at least
  re-export all through `query-keys.ts`.
- **Two generic RQ layers compete** — `use-entity-queries.ts` (factory) and `use-query.ts` (`useCommonQuery`/
  `useAllPagesQuery`, used only by shift-details). **FIX:** fold `use-query.ts` into the factory / migrate
  shift-details, then delete it.
- **Legacy raw-fetch dropdown hooks** — `hooks/use-employees.ts` (7 consumers), `use-locations.ts` (4),
  `use-assets.ts` (3) hand-roll `fetch`+localStorage token beside their RQ twins; migration explicitly deferred at
  `use-locations-query.ts:8`. **FIX:** point consumers at the `-query` versions; delete the legacy hooks.
- **`settings-store` is the last server-data store** — `stores/settings-store.ts:32,58` holds trial dates via 2
  raw `fetch` to `NEXT_PUBLIC_SERVER_URL/api/settings`. **⚠️ OWNER-BLOCKED** (`STATE.md` §5): routing it through RQ
  needs a new Next `/api/settings` proxy route next to the licence-gated area — a scope expansion, not a refactor.
  **FIX (when owner rules):** `hooks/use-trial-settings.ts` (RQ + mutation) behind a new proxy route; reduce the
  store to nothing.
- **VERIFY:** one key registry; one generic RQ layer; no legacy dropdown hook imports; (settings) pending owner.

---

## 8. CODE STANDARD (cross-cutting, apply to all new + touched code)

**All counts below measured this session.** The theme: the refactor spine is real, but nothing *enforces* the
standard — lint is off at the gate, so `any`, `console.log`, and god files silently accumulate. CS-1 is the
keystone: turn on the enforcement and the rest stops regressing. Do CS-1..CS-6 in this order.

### CS-1 [HIGH] · Turn on the lint gate — the missing enforcement
- **ISSUE:** `next.config.mjs` has `eslint.ignoreDuringBuilds: true` (type gate is ON, lint is OFF). Nothing at
  the build gate stops `any`, unused vars, or `console.log` — which is exactly why CS-2/CS-3 grew unchecked.
  (`STATE.md` §0.3 already flags this as the one gate still open.)
- **BREAKS (risk):** every future change can reintroduce the debt this plan removes; a manual review can't hold
  the line that a lint rule holds automatically.
- **FIX (two-step, same as the type gate was rolled out):** (1) add a `lint` script/CI step as a **non-blocking**
  report to freeze the count, with rules `@typescript-eslint/no-explicit-any` (warn), `no-console`
  (allow `warn`/`error`), `no-unused-vars`; (2) burn CS-2/CS-3 down, then flip `ignoreDuringBuilds: false`. Do
  **not** flip before the count is near zero or the Docker image stops building (the type-gate lesson).
- **VERIFY:** `npm run lint` runs in the gate; the count only decreases; flipping the flag later keeps
  `next build` green.

### CS-2 [HIGH] · 781 type-safety escapes (`any`) in a strict-TS repo
- **ISSUE:** 619 explicit `: any` + 162 `as any` across `app/components/lib/hooks`. Only ~23 are the accepted
  `form: any` threading (6) + `(e: any)` catch params (17) — the other **~758 are genuine untyped code**, which
  passes `tsc` and can crash at runtime, defeating the type-gate investment. (`@ts-ignore` = 0, which is good.)
- **BREAKS (risk):** a wrong-shaped API response or prop typed `any` compiles green and fails live — the exact
  "compiles-but-breaks" class this repo already got bitten by.
- **FIX:** enable `no-explicit-any` as `warn` (CS-1), burn down per module. Prioritize `any` on API-response
  shapes and function params over local annotations. Type the `form: any` props with the real
  `UseFormReturn<Schema>` when each form's brain hook is next touched (accepted debt from the god-file split).
- **VERIFY:** the `any` count trends down per module; no new `any` clears the lint gate.

### CS-3 [HIGH] · 655 `console.log` — 487 ship to the browser; server bypasses its own Logger 6:1
- **ISSUE:** frontend has **487** `console.log` and `next.config.mjs` has **no `compiler.removeConsole`**, so
  they ship into the production browser bundle. Server has **168** `console.log` while `server/src/utils/logger.ts`
  `Logger` is used only 26× — bypassed 6:1. Plus **220 emoji/`DEBUG`-tagged** log lines (`✅`/`❌`/`🔥`/`[X DEBUG]`),
  the exact noise `PLAYBOOK.md` bans.
- **BREAKS:** prod browser noise + minor info leak + perf; server logs are inconsistent and unfilterable.
- **FIX:** (1) **instant, zero-code:** add `compiler: { removeConsole: { exclude: ['error','warn'] } }` to
  `next.config.mjs` — strips `console.log` from prod builds; (2) route server logging through the single
  `Logger`; (3) delete emoji/DEBUG-tagged lines as files are touched; enforce with `no-console` (CS-1).
- **VERIFY:** `grep -r "console.log" .next` after a build → 0 in the frontend bundle.

### CS-4 [MED] · Duplicate byte-identical `Logger.ts` / `logger.ts` — case-sensitivity landmine
- **ISSUE:** `server/src/utils/Logger.ts` and `server/src/utils/logger.ts` are **byte-identical** (3556 bytes
  each). On macOS (case-insensitive) they collide; in the Linux Docker build they compile as two modules. Imports
  use lowercase (2×); the capitalized file has **0 importers**.
- **BREAKS (risk):** "works on my Mac, differs in the container"; dead duplication.
- **FIX:** delete `server/src/utils/Logger.ts` (0 importers); note it in `docs/DEAD_CODE_LEDGER.md` (`server/` is
  gitignored, so just remove the file).
- **VERIFY:** `ls server/src/utils | grep -i logger` → one file; server `tsc` = 0; imports resolve.

### CS-5 [MED] · 258 error-swallowing catch blocks (logged then dropped)
- **ISSUE:** 258 `catch` blocks whose body is only `console.*` — logged, never surfaced or rethrown (empty
  `catch {}` = 0, so it's "logged-then-dropped," not silent-ignore). This is the class behind DATA-1 (the
  maintenance form that closes on failure looking like success).
- **BREAKS:** user-triggered actions fail silently — the user believes something saved when it didn't.
- **FIX:** for user actions, `catch` → sonner toast (or React Query `onError`) + keep the UI recoverable; for
  genuine fire-and-forget, keep the log and add a one-line comment saying why it's safe. Per module as touched —
  not a blind sweep.
- **VERIFY:** the touched flow shows an error to the user on failure instead of a silent no-op.

### Remaining standards (STD-1..4)

- **STD-1 [MED] · Adopt `zod` at the API boundary.** `zod` is a dependency but imported by **0** API routes;
  validation is hand-rolled `if (!x) missingFields.push(...)`. Add a zod schema per API input, parse at the top
  of the handler, return 400 with the existing `{success:false, message, details[]}` envelope on failure. Do it
  as routes are touched, not in a big bang. (`AUDIT_FINDINGS.md` cross-cutting + `ARCHITECTURE_FINDINGS` NEXT-12.)
- **STD-2 [LOW] · One pagination key shape.** `totalCount` (97) vs `totalItems` (20) vs `totalRecords` (6) name
  the same concept. Pick one (`totalCount` is the majority) via a shared `buildPagination()` (exists in
  `lib/pagination.ts`); migrate consumers as touched. ⚠️ the browser parses these by name — this is a behaviour
  change per endpoint, so change endpoint + its consumer together. (Envelope itself is fine: 96 routes use
  `{success:false}`, only 2 legacy bare `{error}` remain.)
- **STD-3 [MED] · The remaining god files (was CS-6).** Measured: **92** non-ui `.tsx` files exceed the repo's
  own 300-line rule, **57** exceed 500, **8** exceed 1000. Worst: `asset-ai-analysis-dialog.tsx` (1203),
  `daily-log-activities/page.tsx` (1187), `feedback-response-report.tsx` (1186), `employees/page.tsx` (1164),
  `locations/page.tsx` (1129), `maintenance-record-detail.tsx` (1099), `safety-inspection-schedule-form.tsx`
  (1089), `ticket-creation-form.tsx` (1037). Extract along the proven recipe (`HANDOFF.md` "THE PROVEN EXTRACTION
  RECIPE"): a `use<Module>Page` brain hook + `<ModuleFilters>` + `<ModuleTable>` + form component, verbatim `sed`
  extraction, verify by driving the page. **Prioritize the pages users edit daily** (`employees`, `locations`,
  `daily-log`) over report/dialog files. `parts` (284) and the already-split forms are the model.
- **STD-4 · Per-module standard template (apply the same review to every module).** For each module: frontend
  page uses `PageLayout`, one loader, an extracted `*-filters.tsx`, a shared table + pagination, and pulls
  server data via its `use-*` React-Query hook (not inline `useState`+fetch, not a Zustand store); reused data
  (departments, locations, employees-for-dropdown) comes from the shared hook, not a re-fetch. Backend: route
  uses `withAuth` (Next) or `validateJWT` + `requireAccessLevel` + service-layer `assertDepartmentAccess`
  (Express); one envelope; zod-validated input; no self-HTTP; scopes on `accessLevel` not `role`. **Template
  module = `departments`** (cleanest today) for the frontend hook usage and `withAuth`; **anti-pattern examples
  to fix = `employees`/`locations`** (god files + inline dept fetch) and the ungated Express controllers in §2.

---

## APPENDIX A — Per-module scorecard (frontend + backend, at a glance)

| Module | Serving | Data fetch | Filter idiom | Loader | Shell | Write-authz | Priority fixes |
|---|---|---|---|---|---|---|---|
| departments | Next-direct + `withAuth` | `useDepartments` ✅ | C (inline) | shimmer | hand-rolled | super-only create/del ✅ | UI-CANON-2/3 |
| employees | Next `withAuth` | inline dept fetch ❌ | A (toggle) | shimmer + Loader2 | hand-rolled `px` shift | **SEC-1 escalation** | SEC-1, STD-3, UI-CANON |
| shift-details | proxy | mixed | A (extracted) | shimmer | hand-rolled | SEC-10 dept move | SEC-10, UI-CANON |
| locations | Next-direct | raw useState | A-variant | Loader2+text | `px-3` | Next gated; Express? | UI-CANON, STD-3 |
| parts | Next-direct | god-hook, bypasses RQ factory ❌ | B (canonical) ✅ | LoadingSpinner | PageLayout ✅ | scoped ✅ (17 Jul) | FIX-1, ST-2 |
| assets | mixed | React Query ✅ | bare grid | TableSkeleton ✅ | PageLayout ✅ | SEC-7 | SEC-7 |
| tickets | proxy→Express | **raw useState, NO RQ** ❌ | E (collapsible) | TableSkeleton ✅ | PageLayout ✅ | **SEC-2** | SEC-2, ST-2 |
| maintenance | proxy→Express | React Query ✅ + UI store | C (toolbar) | LoadingSpinner | PageLayout ✅ | **SEC-3/8** | SEC-3, DATA-1 |
| safety-inspection | proxy→Express | query | B | LoadingSpinner | partial shell | **SEC-4** | SEC-4 |
| daily-log | proxy→Express | query | E | LoadingSpinner | partial shell | **SEC-5** + DATA-2 | SEC-5, DATA-2 |
| meeting-minutes | proxy→Express | query | C | Loader2 white ❌ | partial shell | **SEC-6** | SEC-6, UI-CANON-1 |
| notice-board | proxy→Express | query | C | Loader2 white ❌ | PageLayout ✅ | Layer-1 ok | UI-CANON-1 |
| stock-transactions | Next-direct | hook | B-variant | Skeleton | PageHeader off | 3-party rule ✅ | UI-CANON-3, FIX-1 |

*(Serving-pattern and data-fetch cells for the proxy modules are finalized in §7 from the state survey.)*

---

## APPENDIX B — What was checked and is NOT a problem (don't add these to the plan)
- Passwords ARE bcrypt-hashed everywhere (see §0). No hashing work needed.
- Stock approval atomicity is correct and must stay atomic (`STATE.md` §0.1).
- GET/read authorization is solid (375-probe sweep).
- Ports 3000/5001 are unpublished; only nginx :80 is exposed (verified still done).
- MinIO fails closed on missing creds (`:?` in compose).
- `$text` search index — measured and rejected; do not add.
- The 8 refuted architecture findings in `docs/ARCHITECTURE_PLAN.md` — do not act on them.
