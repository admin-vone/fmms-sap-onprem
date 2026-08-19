# ARCHITECTURE_FINDINGS.md — 59 verified findings
Every line below was verified by a second agent that tried to refute it. `behavior_risk: yes` = fixing it changes what the client already accepted -> OWNER DECISION.
Counts: HIGH 13 | MED 30 | LOW 16. Areas: docs-truth 10, next-api 13, express 6, state-data 8, ui-consistency 11, components 11.

---

## [HIGH] NEXT-4 (components) — Top-5 god files: 9,252 lines with data fetching, validation, form state, dialogs, tables and export all inline
**Evidence**

See corrected_evidence field above.
**Problem**

Nothing in these files is testable or reusable in isolation; a change to parts validation means editing a 1,947-line page. 94 of the 170 non-ui .tsx files are already over the repo's 300-line rule, so the pattern is self-propagating.
**Fix**

Extract along seams that already have in-repo precedent (components/asset-creation-form/* is the model: tabs + validation.ts + types.ts). stock-transaction-form → stock-transaction-schema.ts (zod), components/stock-transactions/sections/{TransactionHeaderCard,ItemsCard,TransactionDetailsCard,LocationCard,AssetCard,AdditionalInfoCard}.tsx, plus one shared <EntityPicker> for the part/asset/recipient/ticket lookups (see NEXT-7). app/parts/page.tsx → components/parts/part-form.tsx (lift PartFormStandalone out verbatim), components/parts/validation.ts, hooks/use-parts.ts (React Query, matching hooks/use-assets.ts), components/parts/parts-table.tsx, components/parts/parts-stats-cards.tsx. app/feedback/page.tsx → a section/question schema array + <FeedbackSection>/<CheckboxGroup> renderers. app/reports/page.tsx → components/reports/report-tab.tsx wrapping the repeated print-button + Card + chart-toggle block (components/reports/chart-renderers.tsx and overview-tab.tsx already exist — the other 5 tabs never adopted them). asset-edit-form → see NEXT-5.
**Blast radius**: 5 god files + ~20 new files; each extraction is a cut-and-paste of existing JSX so rendered output is unchanged. Do them one file per commit; verify by driving the page (create/edit/approve flows) rather than by build alone.
**Behavior risk (owner decision)**: YES

---

## [HIGH] DOCS-1 (docs-truth) — Client-facing docs sell a cloud-only AWS/Atlas/Vercel SaaS and explicitly deny on-prem — the product shipped to TYJ is on-prem Docker
**Evidence**

CONFIRMED, all lines read directly.

Cloud-only claims (docs/client/, the only client-cleared docs per README.md:33):
- CLIENT_IT_INFRASTRUCTURE_SECURITY_DOCUMENT.md:16 — "exclusively deployed as a cloud-based Software-as-a-Service (SaaS) solution. All infrastructure is hosted on AWS ... and MongoDB Atlas ... **On-premise or local deployment options are not available.**"
- :63 "Deployment Type: Cloud-only (no on-premise option)"
- :751 "No on-premise data center option is available."
- :1225 "**On-premise, self-hosted, or local deployment options are not available.**"
- :1245 "There is no on-premise deployment option available."
- :1760 (version table, v1.2, Jan 2025) — the denial was ADDED on purpose: "Removed any ambiguity about on-premise deployment options."
- CLIENT_COVER_EMAIL.md:20 "AWS Elastic Beanstalk, Vercel, and MongoDB Atlas"; :60 same trio; :80 "AWS WAF and Shield configuration"
- ARCHITECTURE_EXPLANATION_FOR_CLIENT.md:22 "All of this sits within AWS infrastructure in Singapore (ap-southeast-1)"; :201 Atlas as the database; :335 "Backend Server → MongoDB Atlas (via VPC Peering)"; :415 "Continuous backup: 5-minute point-in-time recovery (MongoDB Atlas)"; :459 "MongoDB Atlas M10 | $57.00"
- CLIENT_IT_MEETING_QA_GUIDE.md:89 — "Your manufacturing data is more secure in our cloud setup than on-premise, because AWS data centers have physical security..."

Reality:
- README.md:3 "Deployed **on-premises** at the client site via Docker"
- README.md:33 `| docs/client/ | Client-facing deliverables (TYJ) — do not edit casually |`
- HANDOFF.md:22 "this is a **local/on-prem deployment ONLY**"
- docker-compose.yml:25 local `mongo:6`; :57-:72 `mongo-init` runs `rs.initiate({_id:'rs0', members:[{host:'mongo:27017'}]})` — local single-node replica set, not Atlas; :75 minio (S3-compatible, local); local nginx edge
- nginx.conf:21 `rate=100r/s` (api), :25 `rate=10r/m` (auth) — the real rate limiting, nothing to do with AWS WAF
- lib/mongodb.ts:78 `clientCached.client.db('cmms')` — local DB

Net: the docs assert security controls (AWS WAF/Shield, Atlas point-in-time recovery, SOC 2 data centers) that do not exist in the delivered stack, and deny the deployment model TYJ actually runs and is being asked to approve for the on-prem/VPN SAP integration.

Recommended handling (owner decision, PLAYBOOK §2a — do NOT silently edit and re-send, since a cloud-only version may already be in TYJ's hands): archive docs/client/* under docs/archive/pre-onprem/ with a "describes a superseded cloud offering — not for sending" header, OR commission a rewrite against the real stack (Docker Compose on TYJ's server, local MongoDB single-node replica set, MinIO media, nginx rate limits per nginx.conf:21/:25, JWT + department RBAC), keeping SAP technicals out.
**Problem**

These are the only documents in the repo cleared for sending to the client, and README.md's doc map points at docs/client/ as the TYJ deliverables. Any reuse during the SAP engagement hands TYJ's IT/security reviewers a document that flatly contradicts the deployment they are being asked to approve (SAP integration is on-prem, VPN, internal network). It also states security controls that do not exist in the on-prem stack (AWS WAF/DDoS, Atlas point-in-time recovery at ARCHITECTURE_EXPLANATION_FOR_CLIENT.md:415) — a compliance-grade false statement, not a doc nit.
**Fix**

Owner-level decision (PLAYBOOK §2a: anything client-facing). Either (a) move docs/client/* into docs/archive/pre-onprem/ with a header stating they describe a superseded cloud offering and are not to be sent, or (b) rewrite them against the real stack: Docker Compose on TYJ's server, local MongoDB single-node replica set, MinIO for media, nginx edge rate limiting per nginx.conf:21,25 (100 r/s API, 10 r/min login), JWT + department RBAC. Do not silently edit and re-send — the previously-sent version made cloud-only claims the client may have already relied on. Keep SAP technicals out per PLAYBOOK §2a.
**Blast radius**: Docs only (5 files under docs/client/, ~2,500 lines). Zero code. Highest reputational/contractual risk of anything in this area; needs owner sign-off before any edit.
**Behavior risk (owner decision)**: no

---

## [HIGH] DOCS-3 (docs-truth) — PLAYBOOK still teaches the pre-fix world: standalone Mongo, no transactions, approval commits before inventory and never rolls back
**Evidence**

PLAYBOOK.md:40 — "list its failure modes against THIS stack: standalone Mongo (no transactions — see §5)". PLAYBOOK.md:51 — "Trap: `app/api/parts/[id]/inventory/route.ts` uses `session.withTransaction()`. On the docker-compose stack Mongo is **standalone**, so this throws at runtime (transactions need a replica set) while compiling green." PLAYBOOK.md:60 — "The approval flow commits `status: 'approved'` BEFORE inventory processing and deliberately does not roll back on partial failure (comment at `app/api/stock-transactions/[id]/status/route.ts:399`). The UI expects this. Changing it is an owner-level decision, not a cleanup." PLAYBOOK.md:83 — "Declaring done off a green `tsc`/build alone — the transaction path compiles green and fails at runtime on the on-prem stack." Contradicted by PLAYBOOK.md:57 in the same file ("`lib/inventory-service.ts` was DELETED (10 Jul 2026 atomicity campaign). The live inventory path is `applyInventoryForTransaction` in `lib/inventory-db.ts`, called inside the approval transaction at the status route.") and by PLAYBOOK.md:35 ("The approval path runs as one atomic Mongo transaction"). Code: docker-compose.yml:33-34 (`# The mongo-init service below runs rs.initiate() once (idempotent).` / `command: [ "--replSet", "rs0", "--bind_ip_all" ]`), :57 `mongo-init:` service, :118 and :168 `MONGODB_URI: mongodb://mongo:27017/cmms?replicaSet=rs0` (note :197, the seed/one-off service, omits `?replicaSet=rs0`). README.docker.md:50 "## MongoDB Replica Set (required — do not remove)", :61, :87 `mongod --replSet rs0 --dbpath <your-db-path>`, :152. app/api/stock-transactions/[id]/status/route.ts is 284 lines (cited line 399 does not exist): :6 imports `applyInventoryForTransaction, reverseInventoryForTransaction` from `@/lib/inventory-db`; :114 `await session.withTransaction(async () => {`; :116 `applied = await applyInventoryForTransaction(transaction as any, actingUser, session);`; :120-123 sets `approvedBy/approvedByName/approvedAt` INSIDE that transaction; :148 a second `session.withTransaction` for the reverse path. app/api/parts/[id]/inventory/route.ts:88 `await session.withTransaction(async () => {` — works on a replica set. docs/sap-integration/PLAN.md:51 "Approval flow — inventory + status flipped ATOMICALLY in one Mongo transaction ... SAP posting hook goes AFTER that `session.withTransaction(...)` succeeds". Fix is documentation-only (no source file touched), so no user-visible behavior change; the risk runs the other way — leaving :51/:60/:83 as-is invites a future agent to revert the atomic approval.
**Problem**

PLAYBOOK is the binding file CLAUDE.md auto-loads, and it is now self-contradictory: §5:57 says the approval is one atomic transaction, §5:60 says it commits first and deliberately does not roll back and that fixing it needs owner approval. An agent following §5:60 will either 'restore' the non-atomic behavior it thinks the UI expects, or refuse to touch the path. §3:40/§4:51 also tell every future agent that transactions throw at runtime on the deployed stack — the exact reason someone might rip out withTransaction and reintroduce the stock-loss bug the 10 Jul campaign fixed.
**Fix**

Rewrite PLAYBOOK §3:40, §4:51, §5:60 and §7:83 against today's code: the compose stack runs a single-node replica set (docker-compose.yml:34), multi-document transactions WORK, and approval is all-or-nothing in one session.withTransaction in the status route with inventory applied by lib/inventory-db.ts. Keep one trap sentence: any dev/test Mongo started WITHOUT --replSet still throws, so a local standalone mongod is not a valid harness (README.docker.md:87 gives the replSet command). Replace the §5:60 'owner-level decision' note with the locked fact: atomic approval is the accepted behavior and the SAP posting hook goes AFTER the transaction commits (docs/sap-integration/PLAN.md:51).
**Blast radius**: PLAYBOOK.md only (~6 lines). No code. High leverage: it is loaded into every agent session.
**Behavior risk (owner decision)**: no

---

## [HIGH] DOCS-4 (docs-truth) — AUDIT_FINDINGS Phase 1 and 4.1 are silently fixed — no STATUS line, so the registry reads as OPEN and points at a deleted file
**Evidence**

AUDIT_FINDINGS.md:55 — "Read the whole chained flow before editing: `app/api/stock-transactions/[id]/status/route.ts` → `lib/inventory-service.ts` → `app/api/parts/[id]/inventory/route.ts`" but `ls lib/` shows inventory-db.ts and NO inventory-service.ts; `grep -rn "processInventoryUpdates\|inventory-service" app/ lib/` = 0 hits.
No STATUS line on: 0.1 (:19-23), 0.2 (:25-34), 0.3 (:36-40), 1.1 (:57-62), 1.2 (:64-83), 1.3 (:85-89), 1.4 (:91-95), 1.5 (:97-100), 4.1 (:171-174) — while 0.0 (:12) and 2.3 (:117) do carry one, so the absence reads as OPEN.
Fixed-in-code proof: docker-compose.yml:34 `command: [ "--replSet", "rs0", "--bind_ip_all" ]` (1.1); app/api/stock-transactions/[id]/status/route.ts:114 and :148 `await session.withTransaction(async () => {` with `status === 'approved'` set inside (1.2); lib/constants/stock.ts:12 TRANSACTION_TYPES, :17 OUTBOUND_TYPES, :21 HISTORY_TRANSACTION_TYPES (1.4); lib/part-stock-sync.ts exports only createStockReceiptForNewPart:64, shouldCreateStockTransaction:279, extractPartSyncData:301 — updateStockReceiptForPartUpdate and adjustmentTransactionRequest no longer exist (1.5); lib/asset-part-sync.ts absent and components/asset-creation-form.tsx:365-367 reads "BOM → parts sync now happens server-side inside this same create request, atomically", file is 552 lines vs the cited 369-403 (4.1); server/src/config/database.ts:6-12 getRequiredMongoUri() throws 'MONGODB_URI is required', `grep -rn mongodb+srv server/src` = 0 (0.2); `grep -rn fallback-secret app/ lib/ server/src` = 0 (0.3); app/api/create-demo-user/ deleted (0.1).
Still genuinely open: 1.3 PARTIAL — lib/part-stock-sync.ts:135 and :234 still `fetch()` self-HTTP. 0.5 PARTIAL — `git ls-files` still tracks cookies.txt (the only tracked .txt) AND five dead route files: app/api/maintenance/records/route-backup.ts, route-new.ts, route-old.ts, [id]/route-new.ts, [id]/route-old.ts (the original evidence named only route-backup.ts).
**Problem**

AUDIT_FINDINGS.md:3 declares itself the issue registry and HANDOFF.md:8 says 'now carries a STATUS line on every fixed item — read those before fixing anything again'. That promise is false for 9 items. The next engineer either re-does Phase 1 (and can literally not find lib/inventory-service.ts, wasting a session), or distrusts every STATUS line in the file. The Phase 1 header at :55 is the single most misleading line in the repo: it is the first thing anyone touching stock reads.
**Fix**

Add a STATUS line to 0.1, 0.2, 0.3, 1.1, 1.2, 1.4, 1.5 and 4.1 in the same format the fixed items already use, pointing at docs/CRITICAL_FIXES_PLAN.md (Stages A-C) and docs/ASSET_BOM_SYNC_FIX_PLAN.md. Mark 1.3 PARTIAL with the exact residue (lib/part-stock-sync.ts:135,234 self-HTTP; app/api/maintenance/records/route.ts:20,73,121 self-fetch). Narrow 0.5 to what is actually still tracked (cookies.txt; route-backup.ts in the index) and drop the files that are no longer tracked. Rewrite the Phase 1 header at :55 to the current chain (status route -> lib/inventory-db.ts -> parts inventory route).
**Blast radius**: AUDIT_FINDINGS.md only. No code. Must be done before anyone works the remaining backlog, or Phase 2 work starts from a false map.
**Behavior risk (owner decision)**: no

---

## [HIGH] DOCS-6 (docs-truth) — The stats route still declares its own inline StockTransaction schema — the 'load-order roulette' bug the plan says was killed
**Evidence**

app/api/stock-transactions/stats/route.ts:7-47 — inline `const StockTransactionSchema = new mongoose.Schema({...})` (schema body ends at :47, not :46 as originally claimed) with items[]/status/department but NO sourceDepartment/destinationDepartment.
app/api/stock-transactions/stats/route.ts:49 — `const StockTransaction = mongoose.models.StockTransaction || mongoose.model('StockTransaction', StockTransactionSchema);` — the only remaining inline StockTransaction registration in the Next tier.
models/StockTransaction.ts:230-231 — canonical model uses the same `mongoose.models.StockTransaction || mongoose.model(...)` guard, so it silently yields to whatever registered first.
models/StockTransaction.ts:12 — header comment claims "Every route imports this now" — factually false; stats/route.ts does not.
models/StockTransaction.ts:100-101 — sourceDepartment/destinationDepartment exist ONLY in the canonical schema; :192-203 — pre-save auto-numbering hook also exists only there.
app/api/stock-transactions/route.ts:221-222 — `const transaction = new StockTransaction(transactionData); const savedTransaction = await transaction.save();` — the write path that loses those fields under Mongoose strict mode if the stats schema won registration.
Importers of the canonical model (3 of 4 routes): app/api/stock-transactions/route.ts:7, app/api/stock-transactions/[id]/route.ts:6, app/api/stock-transactions/[id]/status/route.ts:5.
lib/stock-transactions-api.ts:63 — the UI fetches /stock-transactions/stats, so the stats route is reachable before the list/create routes on a cold start; load order is genuinely nondeterministic.
docs/CRITICAL_FIXES_PLAN.md:58 — N3 "load-order roulette ... root enabler of the enum drift and must die in C1"; :9-11 — "Stages A, B, and C1-C7 are implemented and runtime-verified."
Behavior-neutrality of the fix: models/StockTransaction.ts:187 sets `collection: 'stocktransactions'` (same collection the stats schema resolves to by default pluralization), and all fields stats reads exist canonically — department :150, status :156, totalAmount :144, createdAt via `timestamps: true` :186.
Out of scope but same pattern (no competing canonical model, so no roulette): app/api/shift-details/route.ts:10, app/api/shift-details/[id]/route.ts:8, app/api/shift-details/stats/route.ts:7, app/api/shift-details/employee/[identifier]/route.ts:7 each re-declare ShiftDetailSchema.
**Problem**

If any request path loads app/api/stock-transactions/stats/route.ts before the canonical models/StockTransaction.ts in a given Node process, the process-wide StockTransaction model is the stats route's schema, and every write through it silently drops sourceDepartment/destinationDepartment — reintroducing 'transfers approve but nothing moves' non-deterministically, depending only on which endpoint the user hits first after a cold start. The doc says this class of bug is dead, so nobody is looking for it.
**Fix**

Delete the inline schema and the mongoose.model() call in app/api/stock-transactions/stats/route.ts and import the canonical model from models/StockTransaction.ts (the pattern the status/create routes already use after C1). Then correct docs/CRITICAL_FIXES_PLAN.md:58 to say N3 is closed EXCEPT this file, or close it fully once the import lands. Verify by cold-starting the dev server, hitting /api/stock-transactions/stats FIRST, then creating and approving a transfer and asserting sourceDepartment/destinationDepartment survive to Mongo.
**Blast radius**: One route file (app/api/stock-transactions/stats/route.ts, ~50 lines removed, one import added). Behavior-neutral for the stats response (same collection, same fields read); removes a cold-start-order hazard on the stock write path. Hook-gated file — read docs/sap-integration/RULES.md + PLAN.md first.
**Behavior risk (owner decision)**: no

---

## [HIGH] NEXT-1 (next-api) — Type-checking is disabled at the build gate, so the API tier ships 41 known type errors including a dead authorization branch
**Evidence**

next.config.mjs:4-9 — `eslint: { ignoreDuringBuilds: true }, typescript: { ignoreBuildErrors: true }`, so `npm run build` cannot fail on a type error.

Recounted by me with `npx tsc --noEmit`: 139 errors total, 41 of them in app/api. Worst app/api files: app/api/maintenance/records/[id]/route.ts (7), app/api/calendar/leaves/route.ts (7), app/api/performance/[employeeId]/route.ts (6). (Largest offenders overall are non-shipping fixtures: data/parts-sample.ts (23), data/maintenance-sample.ts (9), data/employees-sample.ts (6).)

Dead authorization branch, confirmed by grep across app/, lib/, server/src — only two hits:
  app/api/calendar/leaves/route.ts:199   `if (user.accessLevel === 'user') {`
  app/api/calendar/overtime/route.ts:260 `if (user.accessLevel === 'user') {`
lib/auth-helpers.ts:12 declares `accessLevel: 'super_admin' | 'department_admin' | 'normal_user'`. tsc reports:
  app/api/calendar/leaves/route.ts(199,9): error TS2367: This comparison appears to be unintentional because the types '"super_admin" | "department_admin" | "normal_user"' and '"user"' have no overlap.
Both guards are therefore unreachable; the POST self-service check ("you can only create leave/overtime requests for yourself") never runs. The GET handler in the same file (leaves route lines 37-66) uses the correct enum values, so read scoping is intact — only creation-on-behalf-of-others is unguarded.

Related type errors in the same file confirm UserContext has no `employeeId` field, which the guard also relies on:
  app/api/calendar/leaves/route.ts(43,33), (62,30), (201,46): error TS2339: Property 'employeeId' does not exist on type 'UserContext'.
app/api/calendar/overtime/route.ts:262 hides the same problem behind `(user as any).employeeId`.

BEHAVIOR RISK: repairing `=== 'user'` to `=== 'normal_user'` activates a currently-dead 403. A normal_user who can today create a leave/overtime record for another employee would start getting "Access denied". Client has accepted current behavior, so this is an owner decision. The build-gate half (add a `typecheck` script running root `tsc --noEmit` plus `cd server && npx tsc --noEmit`, report non-blocking to freeze the count) is behavior-neutral and can proceed; flipping `ignoreBuildErrors:false` must wait until the owner rules on these two comparisons.
**Problem**

`npm run build` cannot fail on a type error, so nothing stops a broken route from reaching the Docker image. The TS2367 above is not cosmetic: `lib/auth-helpers.ts:12` types accessLevel as `'super_admin' | 'department_admin' | 'normal_user'`, so the guard `if (user.accessLevel === 'user')` at app/api/calendar/leaves/route.ts:199 and app/api/calendar/overtime/route.ts:260 is unreachable — the self-service check that restricts a normal user to creating leave/overtime only for themselves never executes. The compiler already knows this and is being told to stay quiet.
**Fix**

Flip `typescript.ignoreBuildErrors` to false in next.config.mjs and add a `typecheck` script gate (root `tsc --noEmit` plus the existing `cd server && npx tsc --noEmit` from PLAYBOOK §4) that must pass before the Docker image builds. Because 139 errors exist today, do it in two steps: first add the gate as a non-blocking CI/pre-commit report to freeze the count, then burn down app/api's 41 errors (they cluster in 3 files) and only then set ignoreBuildErrors:false. Fix the two `=== 'user'` comparisons to `=== 'normal_user'` as part of the burndown — that is a defect repair, not a behavior change, since the branch is currently dead code.
**Blast radius**: Config: 1 file. Error burndown: 41 errors across ~12 app/api files, concentrated in maintenance/records/[id], calendar/leaves, performance/[employeeId]. Correcting the two accessLevel literals DOES change runtime behavior for normal_user on 2 calendar POST routes (they gain the intended 403) — flag to owner before merging, since it is currently a permissive hole rather than accepted product behavior.
**Behavior risk (owner decision)**: YES

---

## [HIGH] NEXT-2 (next-api) — Department-scoping authorization is hand-rolled 210 times across 76 routes while the canonical helpers in auth-helpers.ts have zero callers

> ✅ **FIXED 13 Jul 2026 (architecture P5, `docs/MED_FIXES_LOG.md` Passes 10-14).** `canAccessDepartment`/
> `getDepartmentFilter` went from **zero callers** to the single definition behind
> `scope()`/`scopeParams()`/`canAccess()` in `lib/http/with-auth.ts`, now used by **50 routes**;
> **zero plain department-scoping predicates remain hand-rolled**, and `withAuth` owns the preamble on
> **106 of 111** route files.
>
> **This finding's own caveat proved decisive — the "210 sites" were NOT one rule.** Role gates,
> `normal_user` self-service, the tickets multi-condition `$or`, the stock **three-party** transfer rule and
> the `!body.department || !super` write pins are *different rules*; folding them into `scope()` would change
> behavior, so they were deliberately left. Only the provably-identical shapes were converted.
>
> **It also understated the risk.** The scoping was not merely duplicated, it was *wrong* in places:
> detail (`[id]`) routes had **no department check at all** (a Production user could read another
> department's employee record, work-history and analytics by id); `?department=` could *widen* scope on
> proxy routes; and — the systemic one — `app/api/auth/login/route.ts:98` maps BOTH `super_admin` and
> `department_admin` to `role: 'admin'`, so every route gating on `user.role !== 'admin'` left **every
> department admin completely unscoped**. **Scope on `accessLevel`, never on `role`.**
**Evidence**

lib/auth-helpers.ts:145 `export function canAccessDepartment(user: UserContext, targetDepartment: string): boolean` and lib/auth-helpers.ts:159 `export function getDepartmentFilter(user: UserContext): string[]` — both DEAD. `grep -rn "canAccessDepartment\|getDepartmentFilter" app lib components hooks stores server` returns only the 2 definitions plus server/src/middleware/authMiddleware.ts:303 (`canAccessDepartmentData`, a different, Express-side function, also worth checking separately). Meanwhile 82 of 111 files under app/api reference `accessLevel`, with 301 total occurrences. Recounted predicate variants across app/api: `accessLevel !== 'super_admin'` x104; `accessLevel === 'super_admin'` x53; `accessLevel === 'department_admin'` x50; `accessLevel !== 'department_admin'` x22; `accessLevel === 'normal_user'` x4; `accessLevel === 'user'` x2 (app/api/calendar/leaves/route.ts:199, app/api/calendar/overtime/route.ts:260 — invalid enum literal, NEXT-1's territory); `user?.accessLevel` x10. Separately `department: user.department` is assigned onto a query object 24 times. 104 of 111 route files already import from '@/lib/auth-helpers', so the helper module is universally reachable. The rules genuinely differ per route, which is the real cost: app/api/parts/route.ts:44-46 hard-forces `query.department = user.department` for non-super_admin; app/api/parts/route.ts:189 `if (user.accessLevel !== 'super_admin' && user.department !== body.department) return 403`; app/api/employees/route.ts:21 only *defaults* the department search param (`if (!searchParams.has('department')) searchParams.set('department', user.department)`) so an explicit `?department=` is NOT blocked; app/api/employees/route.ts:80 is a pure role gate (`!== 'super_admin' && !== 'department_admin'` -> 403). Same security decision, at least four semantics. AUDIT_FINDINGS.md:108 already proposes a `withAuth(handler)` wrapper for exactly this and remains open, so this is a known, unaddressed gap.
**Problem**

The security-critical rule — who may see and write which department's rows — has no single definition. It has 8 syntactic variants scattered over 76 files, and it has already drifted into an invalid enum value in 2 of them. Any change to the access model (a new role, a cross-department viewer for SAP reconciliation) requires finding and editing 210 call sites correctly; missing one silently widens or narrows access, and department-scoping bugs are invisible when testing as super_admin (PLAYBOOK §4). The two dead helpers are the tell: someone built the abstraction and no route ever adopted it.
**Fix**

Adopt the existing helpers rather than inventing a new pattern. In list/GET routes, replace the inline `if (user.accessLevel !== 'super_admin') query.department = user.department` with a single `applyDepartmentScope(query, user)` built on `getDepartmentFilter` (empty array = unscoped, otherwise `{ department: { $in: filter } }`). In write/POST/PUT routes, replace the inline body-department check with `canAccessDepartment(user, body.department)`. Keep both helpers in lib/auth-helpers.ts — that is already the one auth module every route imports (104 of 111 import from it). Migrate in vertical slices per module (parts, tickets, assets, employees) so each slice can be smoke-tested as a normal_user, not just as admin. Do not touch the 2 calendar `=== 'user'` sites in this refactor; they are NEXT-1's behavior-changing fix and need owner sign-off separately.
**Blast radius**: 76 route files, ~210 predicate sites. Mechanically large but semantically narrow: each edit replaces an expression with a call that returns the same result for all three valid accessLevel values. Behavior-preserving for every route EXCEPT the 2 calendar routes carrying the invalid `'user'` literal — exclude those from this change to keep the diff behavior-neutral.
**Behavior risk (owner decision)**: YES

---

## [HIGH] NEXT-3 (next-api) — The StockTransaction schema is still re-declared inline in the stats route, reviving the exact model-registration race that models/StockTransaction.ts documents as fixed
**Evidence**

COUNTS CORRECTED (I recounted both schemas by hand):
- Inline copy (stats/route.ts:8-44) has 27 top-level fields, not 28.
- Canonical (models/StockTransaction.ts:19-184) has 57 top-level fields, not 59.
- Therefore 30 fields are missing from the inline copy, not 31.
The named fields the auditor lists are all genuinely absent from the inline copy and present in the canonical model: sourceDepartment (models/StockTransaction.ts:100), destinationDepartment (:101), priority (:165), referenceNumber (:111), materialCode (:105), attachments (:172), purchaseOrderNumber (:106), procurementType (:52), maintenanceType (:64), transferType (:93), transferReason (:89).
Validator drift is real: models/StockTransaction.ts:26-33 constrains transactionType by enum and marks it required; stats/route.ts:9 is a bare `{ type: String }`. The inline copy carries zero `required`, `enum`, `minlength`, or `maxlength` validators.
ADDITIONAL DAMAGE THE AUDITOR MISSED: the inline schema also omits both pre-hooks. models/StockTransaction.ts:191-215 (`pre('save')`) auto-generates `transactionNumber` (ST-YYMM-NNNN) and computes totalItems/totalQuantity/totalAmount; :218-228 (`pre('validate')`) enforces supplier-required-for-receipt and recipient-required-for-issue. If the stats schema wins registration, creates also lose auto-numbering and the computed totals, not just fields.

SEVERITY LOWERED CRIT -> HIGH: the corruption is conditional on module load order within a single cold Node process, and there is no evidence in the repo that it has actually fired. It is a latent race, not an active defect. Real, data-corrupting if it fires, but "CRIT" overstates a bug with no demonstrated occurrence.

BEHAVIOR RISK (why this must be an owner decision, not a silent refactor): the client has accepted current product behavior. If the stats module currently wins registration in the running on-prem process, then today's writes bypass required/enum/minlength validation and skip auto-numbering. Switching stats to import the canonical model makes the strict schema deterministically win, which would (a) start rejecting create/update payloads that currently save fine (e.g. description under 10 chars, transactionType outside TRANSACTION_TYPES, missing supplier on a receipt) and (b) start persisting sourceDepartment/destinationDepartment so transfers actually move stock. Both are user-visible changes. The fix is correct, but its blast radius is a behavior change and needs owner sign-off.

SAME-CLASS BUG NOT IN THE FINDING (grep for `new mongoose.Schema|mongoose.model(` across app/api/ returns exactly 5 files): the other 4 are app/api/shift-details/route.ts, app/api/shift-details/[id]/route.ts, app/api/shift-details/employee/[identifier]/route.ts, app/api/shift-details/stats/route.ts — four inline ShiftDetails schema declarations with the same `mongoose.models.X || mongoose.model(...)` registry race. If a lint/grep gate is added as the auditor proposes, it will trip on these four too; they need their own canonical model first.

SEPARATE LATENT BUG in the same file: stats/route.ts:63 calls `connectToDatabase()` from lib/mongodb.ts:64, which is the native `MongoClient` path — NOT `connectDB()` (lib/mongodb.ts:40, the `mongoose.connect` path). The route then queries via a mongoose model, so it relies on some other route having opened the mongoose connection; on a cold process it depends on mongoose command buffering. Worth folding into the same fix.
**Problem**

Mongoose's model registry is global per Node process. If a cold Next server serves GET /api/stock-transactions/stats before any other stock-transactions route, the stripped schema wins registration, and models/StockTransaction.ts:230 — which is itself `mongoose.models.StockTransaction || mongoose.model(...)` — hands that stripped schema back to the create, [id], and status routes. Every subsequent write then runs with no enum validation, no required fields, and 31 fields silently stripped on save, including sourceDepartment/destinationDepartment. That is verbatim the failure the model header says caused transfers to never move stock. Route hit order in production is not controllable, so this is a latent, intermittent, data-corrupting regression sitting directly under the SAP goods-movement work.
**Fix**

Delete the inline schema and model registration at app/api/stock-transactions/stats/route.ts:7-49 and replace with `import StockTransaction from '@/models/StockTransaction'` — matching the three sibling routes exactly. The stats route only aggregates, so it needs no schema of its own. Then make the class of bug non-recurrent: nothing in app/api/** should ever call `new mongoose.Schema` or `mongoose.model` — add that as a lint rule or a grep check in the pre-commit gate, since the model header comment already tried and failed to enforce it by prose.
**Blast radius**: 1 file, ~43 lines deleted plus 1 import added. Behavior-preserving in the happy case and behavior-restoring in the race case. Zero API-shape change — the stats route's aggregation reads only fields present in both schemas.
**Behavior risk (owner decision)**: YES

---

## [HIGH] NEXT-4 (next-api) — There is no server-side service layer: all business logic lives inside route handlers, with reports/route.ts at 1,252 lines tangling six distinct concerns
**Evidence**

CONFIRMED with two count corrections. Verified: 111 route.ts files under app/api totalling 26,747 lines; app/api/reports/route.ts is 1,252 lines with exactly 1 export (GET) and 20 module-private functions at the exact lines claimed (makeInternalAPICall:113, fetchAllInternal:148, generateReportsData:167, getTimeRangeFilters:278, then the 15 analytics fns + generateFallbackData:1067). Fat-route list verified verbatim: reports 1252, ai/asset-analysis 630, parts/[id] 571, daily-log-activities/[id] 563, ai/employee-analysis 559, calendar/overtime 555, maintenance/schedules 545, safety-inspection/records 531, performance/[employeeId] 528, calendar/events 495.

CORRECTION 1 — asset-bom-db is imported by 7 route files, not 9 (9 is the import-statement count; two files import it twice). All other helper counts recount exactly: log-tracking 14, pagination 11, escape-regex 8, fetch-all-pages 6, activity-log-api 5, duplication-utils 4, part-stock-sync 2, inventory-db 2, excel-validation 2.

CORRECTION 2 — the "only helpers" list is incomplete. Full recount of @/lib imports across app/api route.ts files: auth-helpers 106, mongodb 64, log-tracking 14, pagination 11, asset-bom-db 9 (7 files), escape-regex 8, fetch-all-pages 6, activity-log-api 5, duplication-utils 4, downtime-utils 4, part-stock-sync 2, inventory-db 2, excel-validation 2, rate-limit 1, constants 1, asset-analytics-utils 1, activity-downtime-utils 1. The auditor omitted lib/downtime-utils (4 routes), lib/asset-analytics-utils and lib/activity-downtime-utils (1 each). This strengthens rather than weakens the finding: even counting them, the entire shared server layer for 26,747 lines of handler code is ~17 small utility modules, none of which is a domain service.

lib/*-api.ts: there are 19 files, not 18. 18 of them are browser clients (they reference apiClient / API_BASE_URL / NEXT_PUBLIC_*); the one exception, lib/activity-log-api.ts, is the one imported server-side by 5 routes — so the auditor's "18 browser clients" is effectively correct.
**Problem**

Layers 3, 4, and 6 of reports/route.ts have nothing to do with HTTP routing and cannot be imported, unit-tested, or reused: they are module-private to a file whose only export is a GET handler. The 15 analytics functions are pure (records in, chart data out) and are the highest-value code in the tier to test — MTBF, uptime, turnover, completion rate all feed client-facing dashboards — yet none is reachable from a test. The same shape repeats in the other nine 500+ line routes. This is also what makes NEXT-2 and NEXT-5 unfixable in one place: with no service layer, cross-cutting concerns have nowhere to live except copy-paste.
**Fix**

Extract by concern, not by file size, and start where the payoff is highest. From reports/route.ts, lift the 15 pure analytics functions into lib/reports/ modules (e.g. lib/reports/overview.ts, lib/reports/maintenance.ts, lib/reports/inventory.ts) — they take plain arrays and return plain objects, so this is a pure move with zero behavior risk and immediately makes them testable. Lift makeInternalAPICall (line 113) into a shared lib/internal-fetch.ts alongside the existing lib/fetch-all-pages.ts, which fetchAllInternal already delegates to — the two belong together. The route handler then shrinks to: authenticate, derive scope, fan out, dispatch to the analytics module, envelope. Repeat the same split for the next tier of fat routes (parts/[id], daily-log-activities/[id], calendar/overtime), where lib/inventory-db.ts and lib/asset-bom-db.ts already prove the repo accepts a lib/*-db.ts server-service idiom — extend that idiom rather than inventing a new one.
**Blast radius**: Staged, one route at a time. The reports extraction touches 1 route file plus ~4 new lib/reports/* files and is behavior-preserving (pure functions moved verbatim, imports rewired). No API contract changes, no DB changes, no consumer changes. Later slices touch 1 route + 1 lib module each.
**Behavior risk (owner decision)**: no

---

## [HIGH] NEXT-6 (next-api) — Self-HTTP calls derive the app's own origin five different ways across 15 routes, and three of those sites carry an operator-precedence bug that yields the string 'https://undefined'
**Evidence**

Five self-origin derivations across app/api, all verified by reading the files:
(1) x-forwarded-proto/x-forwarded-host form — exactly 15 files (grep -rl "x-forwarded-host" app/api | wc -l => 15). Verified samples: app/api/reports/route.ts:43, app/api/tickets/route.ts:320, app/api/parts/route.ts:334, app/api/daily-log-activities/route.ts:313.
(2) Correctly parenthesized: app/api/safety-inspection/records/route.ts:23 and :96 — `process.env.NEXTAUTH_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000')`.
(3) DEFECT — same expression without parentheses at app/api/safety-inspection/schedules/route.ts:23, app/api/maintenance/records/route.ts:57, app/api/maintenance/schedules/route.ts:64: `process.env.NEXTAUTH_URL || process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000'`. `||` binds tighter than `?:`, so it parses as `(NEXTAUTH_URL || VERCEL_URL) ? ('https://' + VERCEL_URL) : 'http://localhost:3000'`.
(4) app/api/assets/excel-upload/validate-references/route.ts:148, :180, :210, :250 — `process.env.NEXTAUTH_URL || 'http://localhost:3000'`.
(5) app/api/locations/route.ts:24 and app/api/locations/[id]/route.ts:23 — `request.nextUrl.origin`.

NEW EVIDENCE the original finding lacked: docker-compose.yml:162 reads `NEXTAUTH_URL: ${NEXTAUTH_URL:-http://localhost:3000}` — a defaulted value, so NEXTAUTH_URL is set in EVERY on-prem container (README.docker.md:104 tells operators to set it to the LAN IP). VERCEL_URL appears nowhere in the repo. The variant-(3) condition is therefore always truthy and the base URL is always the literal string `https://undefined`. The bug is unconditionally live, not conditional.

The three affected fetches are swallowed by try/catch (app/api/maintenance/schedules/route.ts:91, :531; app/api/maintenance/records/route.ts likewise), so the failures are silent today: /api/performance (POST), /api/performance/{id} (PATCH), and the /api/employees lookup in safety-inspection/schedules never succeed. Fixing the origin restores those persisted writes — a user-visible change to accepted behavior.

Counts verified: `grep -rl 'fetch(' app/api --include='*.ts' | wc -l` => 58; `grep -ro 'fetch(' app/api --include='*.ts' | wc -l` => 117.
**Problem**

Variant (3) is a live defect: `||` binds tighter than the ternary, so the expression parses as `(NEXTAUTH_URL || VERCEL_URL) ? ('https://' + VERCEL_URL) : 'http://localhost:3000'`. On the on-prem Docker stack VERCEL_URL is never set, so if NEXTAUTH_URL is set the condition is truthy and the URL becomes the literal string `https://undefined` — the internal fetch to /api/performance from maintenance/records/route.ts:57 and maintenance/schedules/route.ts:64 then fails. Variant (2) in the sibling file proves someone knew the parentheses were needed and the fix was not propagated. Beyond the bug, five ways to answer one question ('what is my own origin?') means every new self-calling route is a coin flip, and the VERCEL_URL/NEXTAUTH_URL vestiges are dead weight in a deployment the brief states is local/on-prem only.
**Fix**

Add a single `getSelfOrigin(request: NextRequest): string` helper (next to the lib/server-url.ts from NEXT-5) implementing the x-forwarded-proto/x-forwarded-host form that 15 of the 20 sites already use — it is the only variant that works behind the on-prem reverse proxy. Replace all five variants with it, which deletes the VERCEL_URL and NEXTAUTH_URL references from the API tier entirely. Fixing variant (3) restores an internal call that is currently broken whenever NEXTAUTH_URL is set; verify against the deployed env whether NEXTAUTH_URL is in fact set before assuming the path is dead today. Longer term, the deeper issue is that a route calling its own API over HTTP re-pays auth, serialization, and a full network round trip to reach a Mongo query in the same process — but that consolidation is NEXT-4's service-layer extraction, not this fix.
**Blast radius**: 20 call sites across 15 route files, plus 1 new helper. Behavior-preserving for the 15 sites already on the forwarded-host form. The 3 precedence-bug sites change behavior — from a failing fetch to a working one — which is a defect repair; surface it to the owner explicitly since it alters what maintenance/records and maintenance/schedules do on create.
**Behavior risk (owner decision)**: YES

---

## [HIGH] NEXT-1 (state-data) — get().filterX() called INSIDE an immer set() recipe — the nested write is clobbered, so filtered lists never update (23 sites, 6 stores)
**Evidence**

MECHANISM (verified in installed source, not inferred): node_modules/zustand/middleware/immer.js:5-10 — `store.setState = (updater,...) => set(typeof updater === "function" ? produce(updater) : updater, ...)`. node_modules/zustand/vanilla.js:6-11 — `const nextState = typeof partial === "function" ? partial(state) : partial; ... state = Object.assign({}, state, nextState)`. Inside the outer recipe, get() returns the PRE-commit state S0. A nested get().filterX() runs its own set, committing S1. The outer produce then returns S2 — a full state object derived from S0 whose filteredX key is untouched — and Object.assign({}, S1, S2) lets every S2 key override S1. The nested write is discarded on every call. Also, filterX reads searchTerm/statusFilter off a draft of S0, so it filters on the OLD term as well.

STORES USING IMMER (confirmed line 3 of each): maintenance, assets, parts, locations, employees, shift-details, stock-transactions, notice-board. safety-inspection-store.ts:1 uses plain `create` with NO immer import — its 21 get().filterX() calls are unaffected. Correctly excluded by the original finding.

BROKEN — get().filterX() nested INSIDE the set() recipe, 23 sites / 6 stores (each line read and confirmed):
  stores/assets-store.ts:108,153,171,185,191,197 (6)
  stores/parts-store.ts:35,61,87 (3)
  stores/locations-store.ts:33,59,85 (3)
  stores/employees-store.ts:32 (1)
  stores/shift-details-store.ts:34,59,83,99 (4)
  stores/maintenance-store.ts:257,258,264,265,271,277 (6)
Worst instance, stores/maintenance-store.ts:254-259:
  setSearchTerm: (term) => set((state) => { state.searchTerm = term; get().filterSchedules(); get().filterRecords() })

CORRECT — called after the set() closes (spot-verified): stores/maintenance-store.ts:95,139,163,189,216,243,452,541; stores/parts-store.ts:175; stores/locations-store.ts:150; stores/employees-store.ts:193; stores/shift-details-store.ts:165; stores/stock-transactions-store.ts:136,173,205,241,268; stores/notice-board-store.ts:73,133,175,208,248,324. Two conventions genuinely coexist, sometimes in the SAME store (maintenance-store: 452 correct, 257 broken).

IMPACT — NARROWER THAN THE ORIGINAL FINDING CLAIMED:
  * USER-VISIBLE (6 of 23 sites, maintenance-store only): app/maintenance/page.tsx:27,28 destructures filteredSchedules/filteredRecords and renders them at :217, :221, :231, :239. The search input (:128) and the status/priority/frequency selects (:133,159,172) are therefore INERT — searchTerm updates in state but the rendered list keeps the last value written by an outside-set call (fetchSchedules at :452). Filters only appear to work after an unrelated refetch (e.g. setDateFilter -> get().fetchRecords -> maintenance-store.ts:541 calls filterRecords outside a set). components/maintenance/maintenance-overall-report.tsx:19 also reads filteredRecords.
  * NO USER-VISIBLE EFFECT (17 of 23 sites): assets/parts/locations/employees/shift-details shadow arrays are never read by any component. app/parts/page.tsx:945 and components/parts-list-table.tsx:72 build their OWN local filtered lists; app/locations/page.tsx:280 does the same; every filteredAssets/filteredEmployees hit outside stores/ is a local useState/useMemo (app/parts/page.tsx:71, components/stock-transactions/stock-transaction-form.tsx:317-319, components/calendar/*); filteredShiftDetails has ZERO references outside its store. These 17 sites corrupt state nobody reads — the original claim that assets shows "exactly the stale-list-after-mutation symptom" is wrong at the UI level (app/assets/page.tsx never destructures filteredAssets and refetches via fetchAssets() after every mutation, e.g. :192, :202, :211).

BEHAVIOR RISK — OWNER SIGN-OFF REQUIRED: fixing the 6 maintenance sites CHANGES OBSERVABLE BEHAVIOR. Maintenance filters that are currently inert would begin filtering. The client has accepted current product behavior, so this must be an explicit owner decision, not a drive-by cleanup. The other 17 sites can be fixed with zero behavior change (they feed dead state) — or, better, the dead shadow arrays deleted outright.
**Problem**

On the maintenance page the search box and the status/priority/frequency filters are inert: `searchTerm` updates but `filteredSchedules`/`filteredRecords` keep the last value written by an outside-set call (fetchSchedules at :452), i.e. the full unfiltered list. The filter only appears to "work" if some later refetch happens to re-run filterSchedules() from outside a set(). Same class of defect in assets-store after add/update/delete: `state.assets.push(x)` commits but `filteredAssets` never gains x. This is exactly the "stale list after mutation" symptom.
**Fix**

Never call `get().filterX()` inside a `set()` recipe. Two options, both matching patterns already in this repo: (a) hoist the call out — `set((state) => {...}); get().filterX()` — which is what maintenance-store.ts:452 and stock-transactions-store.ts:136 already do correctly; or (b) preferred, delete the shadow array entirely and derive the filtered list with `useMemo` in the consumer (see NEXT-5), which makes the bug structurally impossible. NOTE FOR OWNER: this is a defect, not a style issue, and fixing it CHANGES OBSERVABLE BEHAVIOR — maintenance filters that are currently inert would start filtering. Given the 'client has accepted current behavior' lock, this needs explicit sign-off before it is fixed; it must not be changed as a drive-by cleanup.
**Blast radius**: 6 store files, 23 call sites. Consumers that would change visible behavior: app/maintenance/page.tsx, components/maintenance/maintenance-overall-report.tsx, app/assets/page.tsx. parts/locations/employees/shift-details shadow arrays have zero readers (see NEXT-5), so fixing those is behavior-neutral.
**Behavior risk (owner decision)**: YES

---

## [HIGH] NEXT-3 (state-data) — THE ONE REFACTOR — a generic entity-query factory replaces 18 server-data Zustand stores and kills the most duplication by far
**Evidence**

Recounted from the tree: 21 stores, 6,358 total LOC (auditor said 6,379). Server-data stores = 18, totaling 5,922 LOC (auditor said ~5,940). Non-server: stores/navigation-store.ts 29 LOC / 2 consumers, stores/settings-store.ts 91 LOC / 2 consumers, stores/auth-store.ts 316 LOC / 61 consumers (auditor said 317 / 58). Duplication markers across stores/*.ts: 108 `try {` (not 104), 95 `console.error` (not 91), 26 `finally {` (correct). The claimed repeated block is real and verbatim: stores/parts-store.ts:25-46 (addPart) vs stores/locations-store.ts:23-44 (addLocation) — try -> set isLoading -> await xApi.create -> state.x.push(response.data) + get().filterX() -> catch console.error + throw -> finally reset isLoading. Same shape in stores/employees-store.ts. Migration precedent confirmed: hooks/use-departments.ts:6-13 defines departmentKeys (all/lists/list/details/detail/stats) with useQuery staleTime 5*60*1000 and mutation invalidation; 16 consumers; stores/departments-store.ts has 0 consumers (194 LOC, dead). Low-blast-radius targets confirmed at 1 consumer each: parts-store, locations-store, employees-store, activity-log-store, dashboard-store, chat-store. Higher blast radius: maintenance-store 8 consumers, assets-store 8 consumers. BEHAVIOR RISK: current stores keep persisted shadow filteredX arrays and never background-refetch; React Query's staleTime/refetch-on-mount/refetch-on-focus will change list freshness and loading-state timing that the client has already accepted.
**Problem**

Every entity re-implements fetch/loading/error/filter/pagination by copy-paste. There is no cache, so each store hand-splices its local array after a mutation (`state.parts.push(...)`, `findIndex`+assign, `filter` out) — which is precisely what causes NEXT-1 and NEXT-2. Adding a field to an entity means editing the store, the shadow-array filter, and the page. 21 stores, 19 hooks and React Query all serve the same domains.
**Fix**

Add ONE `hooks/use-entity-queries.ts` factory that takes an entity name + its `lib/<entity>-api.ts` client and returns `{ keys, useList, useDetail, useCreate, useUpdate, useDelete }` — mutations call `queryClient.invalidateQueries({ queryKey: keys.lists() })`. Copy hooks/use-departments.ts verbatim as the template; it is the pattern with the most consumers and it already does key factories + invalidation correctly. Then migrate ONE store per PR (start with the single-consumer ones — parts, locations, employees, chat, activity-log, dashboard — where blast radius is one file each) and delete each store as its consumers move. Filtering moves to `useMemo` in the consumer, which deletes the shadow arrays (NEXT-5) and structurally prevents NEXT-1. Do NOT add a 4th serving pattern — this is purely the browser-side data layer; the Next→Mongo / Next→Express routes are untouched.
**Blast radius**: Large but perfectly stageable: 18 stores can be retired one at a time, each as an independent PR. 6 stores have exactly 1 consumer (activity-log, chat, dashboard, employees, locations, parts) and 2 are already dead — those 8 are near-zero-risk. The high-consumer ones (maintenance 8, assets 8, safety-inspection 7) come last. No API/route change, no behavior change if filtering is preserved via useMemo — except where NEXT-1 currently breaks filtering, which needs the owner sign-off called out there.
**Behavior risk (owner decision)**: YES

---

## [HIGH] NEXT-4 (state-data) — 83 raw fetch() calls bypass apiClient and hand-roll the auth header from localStorage 76 times
**Evidence**

Raw fetch() recount (verified by grep, app/api server routes excluded): app 30, components 25, stores 24, hooks 4 = 83 (matches claim). Token reads: `localStorage.getItem('auth-token')` = 70 total across app/components/stores/hooks/lib, of which 7 are inside lib/ → 63 outside lib. The claimed "76" is wrong. Worst files confirmed: stores/calendar-store.ts 7 fetches (:81,:135,:170,:201,:253,:348,:400) + 7 token reads (:75,:126,:161,:196,:248,:342,:394); app/locations/page.tsx 5 fetches (:187,:232,:408,:455,:503) + 7 token reads (:121,:152,:231,:256,:386,:453,:501); app/parts/page.tsx 5 live fetches (:822,:857,:1176,:1186,:1321) + 4 token reads (:812,:892,:1102,:1312); stores/banner-store.ts 5; stores/departments-store.ts 4; stores/dashboard-store.ts 3; components/maintenance/maintenance-record-detail.tsx 3. Canonical client confirmed: lib/api.ts:17 (token read), :19-26 (Authorization header), :30-38 (error path unwrapping `errorData.details`). 19 lib/*-api.ts clients already exist (parts, locations, departments, employees, ... ) yet the pages raw-fetch the same endpoints. LIVE BUG found while verifying: app/parts/page.tsx:857 `await fetch('/api/departments')` sends no Authorization header; app/api/departments/route.ts:8-14 now 401s unauthenticated requests; lib/auth-helpers.ts:73's cookie fallback is dead because nothing in the codebase ever sets an `auth-token` cookie (grep for document.cookie/cookies().set over app, components, stores, lib returns nothing). BEHAVIOR RISK on the proposed fix: lib/api.ts:20 hardcodes `Content-Type: application/json` on every request, so routing FormData/multipart callers (components/assets/excel-import/excel-uploader.tsx and other upload sites) through apiClient as-is breaks those uploads; and error strings shown to users change at every migrated site.
**Problem**

The auth header is reconstructed 76 times. Any change to token storage, refresh, or the 401 path must be made in 76 places or it silently half-lands — and the recently-added 401 guards make a shared 401 handler valuable precisely now. The rich error message built in lib/api.ts:33-38 is unavailable to all 83 call sites, so approval/validation failures surface as bare 'HTTP error! status: 400' in the UI.
**Fix**

Route all browser HTTP through `apiClient`. Order of work: (1) fix the 3 stray lib/*-api.ts clients (NEXT-6) so every endpoint has a working client; (2) move each store/page/component raw fetch onto its matching lib/<entity>-api.ts; (3) the store fetches disappear on their own as NEXT-3 lands. Enforce with the check AUDIT 2.4 already specifies: `grep -rn 'fetch(' app/ components/ stores/` should only match inside lib/. Delete every `localStorage.getItem('auth-token')` outside lib/api.ts.
**Blast radius**: ~45 files, but each edit is mechanical and independently verifiable (swap fetch+manual headers for the existing typed client method). No response-shape change — the *-api.ts clients already return the same `{ success, data, message }` envelope the callers parse. app/parts/page.tsx and app/locations/page.tsx carry the most sites and should be done last.
**Behavior risk (owner decision)**: YES

---

## [MED] MED-10 (components) — The 'glass card' gradient is inlined 139 times across 24 files while components/ui/glass-wrapper.tsx and hooks/use-glass-morphism.ts sit unused
**Evidence**

COUNTS (recounted): `rgba(224, 242, 254, 0.95)` appears 141 times in 25 files; 2 are in app/globals.css, leaving 139 inline `style={{...}}` copies across 24 .tsx files. All 139 also set `borderRadius: "1rem"` and `border: "1px solid rgba(186, 230, 253, 0.6)"` (139/139 match) — the duplicated unit is 3 declarations.

Per-file: app/feedback/page.tsx 16; components/safety-inspection/safety-inspection-record-detail.tsx 13; components/maintenance/maintenance-record-detail.tsx 13; app/reports/page.tsx 12; app/employees/[id]/page.tsx 12; app/assets/[id]/page.tsx 11; app/locations/[id]/page.tsx 8; components/safety-inspection/safety-inspection-schedule-detail.tsx 7; components/maintenance/maintenance-schedule-detail.tsx 7; app/parts/page.tsx 6; app/meeting-minutes/page.tsx 5; then 3 or fewer in 13 more files.

ALREADY-EXISTING TOKEN (auditor missed this): app/globals.css:514 `.glass-card { background: linear-gradient(135deg, rgba(255,255,255,0.95) 0%, rgba(224,242,254,0.95) 100%) !important; backdrop-filter: blur(16px) !important; border: 1px solid rgba(186,230,253,0.6) !important; border-radius: 1rem !important; box-shadow: 0 2px 12px 0 rgba(14,165,233,0.08) !important; transition: ... }`; app/globals.css:524 `.dark .glass-card` (dark slate gradient); app/globals.css:530 `.glass-card:hover` (translateY(-2px) + brighter bg). Zero components use `.glass-card` — the only reference is components/ui/glass-wrapper.tsx:35 inside the unused GlassWrapper. Confirmed unused: grep for glass-wrapper|use-glass-morphism|GlassWrapper|useGlassMorphism returns only self-references. tailwind.config.ts has no glass/gradient token.

MISCITED LINE: components/safety-inspection/safety-inspection-record-detail.tsx:663 is a rose gradient `linear-gradient(135deg, rgba(255, 241, 242, 0.95) 0%, rgba(254, 226, 226, 0.95) 100%)`, not the blue one.

EXTRA DRIFT: app/page.tsx:168 uses the unspaced variant `rgba(255,255,255,0.95) 0%, rgba(224,242,254,0.95) 100%` — a 140th copy that string-matching misses.

DRIFT CONFIRMED: app/reports/page.tsx:524 `<Card style={{ background: 'linear-gradient(...)', borderRadius: "1rem", border: "1px solid rgba(186,230,253,0.6)" }}>` vs app/reports/page.tsx:976 plain `<Card>` with no style.

DARK MODE IS LIVE: tailwind.config.ts:4 `darkMode: ["class"]`; app/layout.tsx:5,81 mount next-themes ThemeProvider. The 139 inline styles hardcode near-white and therefore ignore the theme; the unused .glass-card has a dark variant that would not.
**Problem**

The house 'glass' surface style is a magic string, not a token: it can't be themed, can't be dark-mode-corrected (it hardcodes near-white), and a designer tweak means 139 edits. Two tabs of the same reports page already look different because of it.
**Fix**

Promote the exact string to a Tailwind utility (a `glass-card` component class in tailwind.config.ts or globals.css, or a `<GlassCard>` wrapper in components/common/). Replace the 139 inline `style={{...}}` objects with the class. The declared CSS values stay identical, so rendered output is unchanged. Then delete components/ui/glass-wrapper.tsx and hooks/use-glass-morphism.ts, or make the new class use them. The reports-page inconsistency (:524 vs :976) is an existing visual quirk — surface it, don't fix it silently.
**Blast radius**: 24 files, mechanical find/replace of a literal style object; 2 unused files deleted. No rendered change.
**Behavior risk (owner decision)**: YES

---

## [MED] MED-11 (components) — 12 components (3,721 lines) are never imported anywhere, including a 675-line parts table that the parts page reimplements inline
**Evidence**

Verified zero importers (grep of each basename across app/, components/, hooks/, lib/, stores/, excluding self): components/parts-list-table.tsx (675L), components/employees/employee-performance-report-new.tsx (668L), components/assets/asset-analytics-tab.tsx (626L), components/shift-details/employee-shift-history-dialog.tsx (586L), components/ticket/ticket-status-dialog.tsx (444L), components/maintenance/maintenance-record-table-clean.tsx (296L), components/sync/asset-parts-sync-button.tsx (277L), components/trial-warning-dialog.tsx (78L), components/page-transition.tsx (28L), components/auth-initializer.tsx (14L), components/session-provider.tsx (13L), components/page-wrapper.tsx (14L). Total 3,719 lines (finding said 3,721; auth-initializer is 14L not 15L). All 12 are git-tracked. Live twins confirmed in use: app/maintenance/page.tsx:17 imports components/maintenance/maintenance-record-table.tsx (551L); app/employees/[id]/page.tsx:43 imports components/employees/employee-performance-report.tsx (839L). app/parts/page.tsx:1660-1661 hand-rolls <Table>/<TableHeader> inline while parts-list-table.tsx is unused. Stats widgets: app/employees/page.tsx:51 imports employee-stats-widget.tsx (199L), app/shift-details/page.tsx:33 imports shift-stats-widget.tsx (197L); `diff` between them is 121 lines. Correction to the PROBLEM claim: unimported components are NOT bundled by Next.js (no dead weight in the shipped client bundle) — the cost is typecheck/lint time plus the grep-ambiguity trap.
**Problem**

Grep for 'parts table' or 'record table' returns two implementations and no signal about which is live — exactly the trap PLAYBOOK warns about with route-old/route-new. `-new`/`-clean` suffixed files invite pattern-matching off dead code. 3,721 lines are compiled and linted for nothing.
**Fix**

Delete the 12 unimported files (git history preserves them; deployment is local-only so there is no external consumer). Before deleting components/parts-list-table.tsx, confirm with the owner whether the parts page's inline table was meant to replace it — if the dead file is the better one, the fix is to adopt it, not delete it. Then fold employee-stats-widget/shift-stats-widget into one components/common/stats-widget.tsx taking a stat descriptor array (their card markup is identical), which also gives the 32 pages that inline `text-2xl font-bold` stat cards something to adopt.
**Blast radius**: 12 file deletions, zero call sites to update (that is the definition of the finding). Verify with `npx tsc --noEmit` plus a grep for each basename before removal.
**Behavior risk (owner decision)**: no

---

## [MED] MED-9 (components) — Five separate file-upload components with three different (and one missing) client-side validation policies
**Evidence**

Five uploaders, four validation policies: components/ticket-image-upload.tsx:34,39,52-67 (10MB + explicit image MIME allowlist + max 5); components/ticket-video-upload.tsx:28,34,55-70 (4MB + video MIME allowlist + max 3); components/parts/part-image-upload.tsx:24-31 (10MB + `file.type.startsWith('image/')`, no count check); components/daily-log-activity/daily-log-activity-image-upload.tsx:33-52 (10MB + `startsWith('image/')` + max-count); components/asset-creation-form/asset-image-upload.tsx:26-39 + inputs at :142,:194 — `accept="image/*"` only, NO JS size or type check. Upload path: lib/cloudinary-config.ts:15 `uploadToCloudinary` (misnamed — now POSTs multipart to `${NEXT_PUBLIC_SERVER_URL}/api/media/upload`), called from 6 UI files (app/tickets/[id]/page.tsx:236,254; app/parts/page.tsx:1115; components/asset-creation-form.tsx:213,227; components/asset-edit-form.tsx:606,626; components/ticket-creation-form.tsx:230,251; components/daily-log-activity/daily-log-activity-form.tsx:311). Server backstop: server/src/routes/media.ts:10-13 multer 10MB fileSize limit, but NO fileFilter — any MIME is written to disk (media.ts:54-61 preserves the original extension). Client failure mode: lib/cloudinary-config.ts:68-72 catches upload errors and returns `/placeholder.svg?...`, so a rejected asset image silently saves as a placeholder rather than surfacing an error. Behavior risk: adding size/type checks to asset-image-upload.tsx rejects files that today upload (or today become placeholders), and unifying toast copy changes user-visible messages across all five — owner decision, not a silent refactor. A pure lib/upload-validation.ts extraction that preserves each component's CURRENT limits and message strings verbatim is behavior-neutral and can proceed; changing asset-image-upload's behavior cannot.
**Problem**

A user can upload an arbitrarily large file (or a non-image with an image extension) through the asset image field but not through the ticket image field. Any change to the size cap or the allowed types must be made in 4 places and will still miss the asset uploader.
**Fix**

Add lib/upload-validation.ts exporting `validateUploadFile(file, {kind: 'image'|'video', maxBytes, maxCount})` returning the same toast messages each component emits today, and have all 5 uploaders call it. Then extract components/common/media-upload.tsx (dropzone + preview grid + remove + Cloudinary call) parameterised by kind/limits; the 5 uploaders become thin wrappers. Adding the missing checks to asset-image-upload rejects files that today silently upload — that is a behavior change on an accepted product, so raise it with the owner (it is also the only one of the five that is arguably a bug, not just duplication).
**Blast radius**: 5 upload components + 1 new lib file + 1 new shared component. The 4 already-validating uploaders keep identical behavior; asset-image-upload gaining validation needs sign-off.
**Behavior risk (owner decision)**: YES

---

## [MED] NEXT-1 (components) — Print/report engine copy-pasted into 21 report components (~13,900 lines) — identical 137-line print CSS + window.open/document.write shell, already drifted
**Evidence**

VERIFIED: 23 components call window.open('about:blank') + newWindow.document.write(reportHTML) + document.close() — the identical 5-line block at components/maintenance/maintenance-overall-report.tsx:105-118, components/locations/locations-overall-report.tsx:105-118, components/parts/parts-inventory-report.tsx:14-25. Combined LOC of those 23 files = 16,284.

REFUTED DRIFT CLAIM: maintenance-overall-report.tsx:168-305 vs locations-overall-report.tsx:141-278 diff to ZERO lines (diff exit 0). Both include `@media print { .controls { display: none; } body { padding: 10px; } ... }` (maintenance:300-305, locations:273-278). Locations does NOT print its controls.

CORRECTED DUPLICATION SHAPE: md5 of each file's <style>…</style> block = 7 distinct variants across 21 files:
- 138-line block (md5 23a065e4), 6 files: assets/assets-overall-report.tsx, employees/employees-overall-report.tsx, locations/locations-overall-report.tsx, maintenance/maintenance-overall-report.tsx, parts/parts-inventory-report.tsx, shift-details/shift-details-report.tsx
- 148-line block (6dbb11c2), 4 files: ticket-report.tsx, ticket/ticket-individual-report.tsx, maintenance/maintenance-schedule-detail.tsx, daily-log-activity/daily-log-activity-individual-report.tsx
- 161-line block (14daa052), 2 files: ticket/tickets-overall-report.tsx, daily-log-activity/daily-log-activities-overall-report.tsx
- 155-line block (ae0ce8c5), 2 files: safety-inspection/safety-inspection-schedules-report.tsx, stock-transactions/stock-transaction-inventory-report.tsx
- singletons: feedback-response-report.tsx (199), calendar/calendar-report-generator.tsx (330), assets/asset-individual-report.tsx (146), safety-inspection/safety-inspection-schedule-detail-report.tsx (171), employees/employee-performance-report-new.tsx (260), safety-inspection/safety-inspection-record-detail.tsx (31), employees/employee-performance-report.tsx (33)

TABLE COUNTS CONFIRMED: 163 raw `<table` tags across 24 component files; components/ui/table imported in 28 files.

SAFE FIX (byte-neutral): extract only openPrintWindow(html) wrapping window.open('about:blank','_blank') + document.write + document.close, applied to the 23 call sites. CSS consolidation across 7 variants is NOT byte-neutral and requires owner sign-off.
**Problem**

Every print/CSS fix (page-break rules, hidden .controls, font, margins) must be hand-applied 21 times; it already wasn't (locations prints its on-screen controls, maintenance doesn't). Adding a new module means copying ~600 lines of report scaffolding. `document.write` into a blank window also means none of it is type-checked or lint-covered as JSX.
**Fix**

Create lib/report-shell.ts exporting (a) `REPORT_PRINT_CSS` — the exact byte content of the current maintenance/locations style block, so no rendered pixel moves — and (b) `openPrintWindow(title, bodyHtml)` wrapping the window.open + document.write + print sequence. Each report component then keeps only its own body-HTML builder (`generateReportHTML` minus the <html>/<head>/<style> wrapper). Do it one report at a time, diffing the produced HTML string before/after. Where a report's CSS differs from the canonical block (tickets-overall-report.tsx:237-397 is 160 lines, not 137), pass an `extraCss` string rather than editing the shared block, so current output is preserved exactly.
**Blast radius**: 21 report components + 1 new lib file. Zero behavior change if the shared constant is a literal copy of today's CSS and per-file deltas go through `extraCss`; verification is a string diff of `generateReportHTML()` output, not a visual review.
**Behavior risk (owner decision)**: YES

---

## [MED] NEXT-2 (components) — Status/priority badge logic re-implemented 51 times and the SAME status renders 4 different ways
**Evidence**

RECOUNT (grep -rn on app/ components/, *.ts + *.tsx): 27 getStatusColor + 15 getStatusIcon + 11 getPriorityColor = 53 raw declarations (auditor said 51). Subtract 4 that are NOT badge logic: app/api/assets/excel-upload/create/route.ts:8 (Excel cell fill, returns 'green'|'yellow'|'red'), app/api/calendar/events/route.ts:453 (calendar hex string), components/assets/excel-import/validation-summary.tsx:24 and :30 (no-arg, keyed off summary.errorRows not a status value). TRUE BADGE-HELPER COUNT = ~49.

UNCOUNTED BY THE AUDITOR (const-object maps its get* grep cannot match, >=10 more sites): components/activity-log/activity-log-table.tsx:87 (priorityColors) and :94 (statusColors); components/parts/parts-detail-dialog.tsx:42; app/daily-log-activities/page.tsx:32,41; components/meeting-minutes/meeting-minutes-view.tsx:34; app/notice-board/page.tsx:41; components/notice-board/notice-board-form.tsx:91; components/daily-log-activity/daily-log-activity-individual-report.tsx:12,21. Real total duplication ~59+.

STATUS `completed` RENDERS 4 WAYS (all verified by reading the lines):
- Badge variant "default": components/ticket-records-table.tsx:70 (helper; case at :73), components/safety-inspection/safety-inspection-record-table-enhanced.tsx:102, components/maintenance/maintenance-record-table-clean.tsx:52, components/maintenance/maintenance-record-table.tsx:132
- Badge variant "secondary": components/maintenance/maintenance-schedule-table.tsx:106, components/maintenance/maintenance-schedule-detail.tsx:59, components/safety-inspection/safety-inspection-schedule-table.tsx:54, components/safety-inspection/safety-inspection-schedule-detail.tsx:103
- Raw class bg-green-100 text-green-800: components/maintenance/maintenance-record-detail.tsx:244; components/activity-log/activity-log-table.tsx:96 (statusColors — NOT :77, see below)
- Raw class bg-blue-100 text-blue-800 border-blue-200: components/ticket/ticket-status-dialog.tsx:98 (helper at :90)

MIS-CITATION IN ORIGINAL: components/activity-log/activity-log-table.tsx:77 is `completed: 'bg-green-100 text-green-800'` inside `const actionColors: Record<ActivityAction, string>` (line 74) — an audit-log ACTION verb, not an entity status. The correct citation is that file's `const statusColors` at line 94, where completed -> 'bg-green-100 text-green-800' at line 96.

INTRA-DOMAIN DRIFT (stronger than the cross-domain claim, and missed by the auditor): same entity = maintenance record, same status = completed, two renderings —
  components/maintenance/maintenance-record-table-clean.tsx:54  -> case "completed": return "default"
  components/maintenance/maintenance-record-table.tsx:134       -> case "completed": return "default"
  components/maintenance/maintenance-record-detail.tsx:244      -> case "completed": return "bg-green-100 text-green-800"
maintenance-record-detail.tsx:246 also handles `in_progress` -> bg-blue-100; BOTH tables omit in_progress and fall through to default "outline" (maintenance-record-table.tsx:136, maintenance-record-table-clean.tsx:56). This is a live, already-occurred instance of the "miss one case and it falls through" failure mode. maintenance-record-table.tsx and maintenance-record-table-clean.tsx carry byte-identical getStatusColor bodies — duplication that must stay in sync.

PRIORITY (10 copies, verified): app/tickets/[id]/page.tsx:418, components/ticket-records-table.tsx:107, components/ticket-list-table.tsx:117, components/calendar/calendar-event-dialog.tsx:79, components/calendar/calendar-report-generator.tsx:104, components/safety-inspection/safety-inspection-schedule-table.tsx:34, components/safety-inspection/safety-inspection-schedule-detail.tsx:83, components/maintenance/maintenance-schedule-table.tsx:96, components/maintenance/maintenance-schedule-detail.tsx:49, components/daily-log-activity/daily-log-activities-overall-report.tsx:182.

NOT ALREADY FIXED: `find . -name "*status-badge*"` returns nothing; no shared StatusBadge exists. lib/constants/ exists and contains only stock.ts.

BEHAVIOR RISK: call sites use two incompatible rendering channels — shadcn Badge `variant` (default/secondary/destructive/outline) vs raw Tailwind className strings. A single StatusBadge must support BOTH channels per call site or pixels change. Unifying the colours is itself user-visible, and the client has accepted current behavior -> owner ruling required before any consolidation.
**Problem**

A status the user sees as green on one screen is grey on another and blue on a third. Any new status value must be added to up to 26 switch statements; miss one and it falls through to a default badge. This is the single most-copied logic in the UI layer.
**Fix**

Add components/common/status-badge.tsx exporting `<StatusBadge domain="maintenance"|"ticket"|"safety"|"stock"|"activity" status={s} />` backed by a per-domain map in lib/constants (a constants dir already exists). Seed each domain map with EXACTLY the values that domain currently renders — i.e. maintenance-schedule-table keeps `secondary`, ticket-records-table keeps `default`. That removes 51 copies with zero pixel change. Only after that is a one-line map edit enough to unify colours — and unifying them IS a visible change, so it needs an explicit owner ruling (client has accepted current behavior).
**Blast radius**: ~30 component files lose a local helper; 1 new component + 1 constants file. No behavior change if the maps reproduce today's per-module values verbatim. The colour-unification step is a separate, owner-approved commit.
**Behavior risk (owner decision)**: YES

---

## [MED] NEXT-5 (components) — Asset create and edit forms have diverged: creation is composed from 8 extracted tab components, edit re-inlines all of them and now shows a different tab set
**Evidence**

components/asset-creation-form.tsx (552 lines) consumes the extracted split at lines 16-23: types, validation, ValidationSummary, BasicInfoTab, FinancialTab, PersonnelTab, PartsBOMTab, AdvancedTab from ./asset-creation-form/*. That directory is 1,975 lines across 10 files (advanced-tab.tsx 347, asset-image-upload.tsx 299, basic-info-tab.tsx 239, personnel-tab.tsx 235, types.ts 195, parts-bom-tab.tsx 171, form-fields.tsx 161, validation.ts 133, financial-tab.tsx 119, validation-summary.tsx 75).

components/asset-edit-form.tsx (1730 lines) reuses FOUR of those modules — AssetImageUpload (:27), PartsBOMTab (:28), validation (:29), ValidationSummary (:30) — and its parts tab (:1469-1477) does render the shared <PartsBOMTab> (via `formData as any` / `onChange as any` casts). The other five tabs are inline: basic (:813), technical (:1078), financial (:1178), personnel (:1272), additional (:1479). It carries its own personnel picker (addPersonnel :269, handleEmployeeSelect :294, toggleEmployeeDropdown :326) duplicating personnel-tab.tsx, and its own link editor (addLink :490) duplicating advanced-tab.tsx:185-225.

Tab sets have drifted: creation = 5 tabs, basic / financial / personnel / parts / advanced (asset-creation-form.tsx:490-495, grid-cols-5); edit = 6 tabs, basic / technical / financial / personnel / parts / additional (asset-edit-form.tsx:805-810). Labels differ ("Basic Info" vs "Basic Information"). Both are mounted from app/assets/page.tsx (:333 create, :603 edit; imports :20-21).

Consequence: a field added to creation does not appear in editing unless added twice, into two different tab layouts — except for parts/BOM, which is already shared. The extraction was done once and only partially adopted by the edit path.

Fix is NOT behavior-neutral: the extracted tabs group fields differently from the edit form's inline tabs (AdvancedTab holds Allocated To / Size / Production Hours Daily / Out of Order / Is Active / links / meter events, which the edit form spreads across "technical" and "additional"). Any consolidation moves fields between visible tabs on a client-accepted screen — owner decision required. A genuinely safe first step is narrower: extract the duplicated personnel picker and link editor into shared components used by both, keeping each form's existing tab strip and field placement unchanged, then rename components/asset-creation-form/ → components/asset-form/.
**Problem**

A field added to asset creation does not appear in asset editing (and vice versa) unless it is added twice, into two different tab layouts. The extraction work was done once and then abandoned for the edit path.
**Fix**

Make asset-edit-form.tsx consume components/asset-creation-form/{basic-info-tab,financial-tab,personnel-tab,parts-bom-tab,advanced-tab}.tsx, passing a `mode: 'create' | 'edit'` prop for the fields that genuinely differ. Because the tab sets differ, reconciling them changes the edit screen's visible tab strip — so either (a) keep the edit form's 6-tab strip and have those tabs render the shared field-group components (no visible change, safe now), or (b) unify to one tab set, which is a visible change and needs an owner ruling. Take (a). Rename components/asset-creation-form/ → components/asset-form/ once both consume it.
**Blast radius**: 2 form files + the 8 shared tab components; app/assets/page.tsx unchanged. Path (a) keeps rendered output identical. Verify by opening both create and edit dialogs and diffing the rendered field list.
**Behavior risk (owner decision)**: YES

---

## [MED] NEXT-6 (components) — Pagination implemented 3 ways: shadcn ui/pagination in 8 files, a copy-pasted 5-page-window algorithm in 7 files (3 different clamp formulas), plain prev/next in the rest
**Evidence**

15 non-API files own `currentPage` state. 8 import components/ui/pagination: app/tickets/page.tsx, app/locations/page.tsx, app/assets/page.tsx, app/shift-details/page.tsx, app/employees/page.tsx, components/stock-transactions/stock-transaction-list.tsx, components/common/log-tracking-tab.tsx, components/maintenance/maintenance-record-table.tsx.

SIX distinct page-window implementations (verified by reading each):
1. if/else-if ladder (`totalPages<=5 -> i+1`; `current<=3 -> i+1`; `current>=totalPages-2 -> totalPages-4+i`; else `current-2+i`) — 9 copies in 7 files: app/locations/page.tsx:1112-1122, app/tickets/page.tsx:642-652, app/tickets/page.tsx:726-731 (same math, restructured as `let p=i+1; if(totalPages>5){...}`), app/daily-log-activities/page.tsx:979-987, app/daily-log-activities/page.tsx:1049-1057, app/assets/page.tsx:540-550, components/common/log-tracking-tab.tsx:349-359, components/maintenance/maintenance-record-table.tsx:379-389.
2. Single-expression clamp: app/safety-inspection/page.tsx:347-349 — `Math.max(1, Math.min(pagination.totalPages - 4, pagination.currentPage - 2)) + i` with a `pageNum > totalPages -> null` guard.
3. startPage/endPage IIFE: app/meeting-minutes/page.tsx:547-566 (`maxPagesToShow = 5`).
4. First/ellipsis/current+/-1/ellipsis/last: app/employees/page.tsx:229-257.
5. Render ALL pages, unbounded: app/shift-details/page.tsx:1338 and components/stock-transactions/stock-transaction-list.tsx:673 — `Array.from({ length: pagination.totalPages }, (_, i) => i + 1).map(...)`, so a 40-page result renders 40 links.
6. Plain prev/next + "Page X of Y": app/notice-board/page.tsx:560-575.

Variants 1 and 2/3 render the ladder into shadcn PaginationLink in some files and into plain `<Button variant=...>` in others (daily-log-activities, safety-inspection, meeting-minutes), so the same algorithm also has two different visual shells.

No correctness bug found: every formula is guarded at totalPages < 5. Impact is drift/maintenance only.

BEHAVIOR RISK: the 7 ladder copies (variant 1) can be extracted into a shared component with zero visual change. Variants 2-5 (safety-inspection, meeting-minutes, employees, shift-details, stock-transaction-list) show DIFFERENT page numbers at the edges than the ladder does, so migrating them is a user-visible change to accepted product behavior and requires owner sign-off.
**Problem**

Five near-identical page-window algorithms with different edge behavior at the last page; each new list screen picks one at random. A bug in the ladder (off-by-one at totalPages<5) has to be fixed in up to 7 places.
**Fix**

Add components/common/data-pagination.tsx that takes {currentPage, totalPages, onPageChange} and renders the ui/pagination primitives using the if/else-if ladder that 4 of the 7 copies already use (that keeps the majority of screens pixel-identical). Migrate the 4 ladder copies first (no visual change), then safety-inspection and meeting-minutes — those two will change which page numbers are visible at the edges, so call that out to the owner when doing them.
**Blast radius**: 1 new component + 7 call sites. 4 sites are byte-equivalent; 2 have an edge-case visual delta that must be flagged.
**Behavior risk (owner decision)**: YES

---

## [MED] DOCS-2 (docs-truth) — The SAP/stock read-gate hook guards a file that no longer exists and leaves the live inventory path ungated
**Evidence**

.claude/hooks/guard-files.sh:41 — glob list is `*/lib/sap/*|*/app/api/stock-transactions/*|*/lib/inventory-service.ts|*/app/api/parts/*/inventory/*|*/lib/part-stock-sync.ts|*/lib/license/*|*/server/src/license/*|*/dev/sap-mock/*`. Neither `lib/inventory-db.ts` nor `lib/asset-bom-db.ts` matches any entry.
.claude/hooks/guard-files.sh:42 — deny message orders the agent to read "the chained flow (app/api/stock-transactions/[id]/status/route.ts, lib/inventory-service.ts, app/api/parts/[id]/inventory/route.ts)".
`ls lib/inventory-service.ts` -> No such file or directory (file deleted).
PLAYBOOK.md:56 — "`lib/inventory-service.ts` was DELETED (10 Jul 2026 atomicity campaign). The live inventory path is `applyInventoryForTransaction` in `lib/inventory-db.ts`".
docs/sap-integration/PLAN.md:52 — "Live inventory path — `applyInventoryForTransaction` (was `processEnhancedInventoryUpdates` in the now-DELETED `lib/inventory-service.ts`) | `lib/inventory-db.ts`".
app/api/stock-transactions/[id]/status/route.ts:6 — `import { applyInventoryForTransaction, reverseInventoryForTransaction } from '@/lib/inventory-db';`, called at :116 inside `session.withTransaction` opened at :114 (second transaction at :148).
app/api/parts/[id]/inventory/route.ts:7 — `import { applyInventoryChange } from '@/lib/inventory-db';`.
lib/asset-bom-db.ts is imported by 7 routes (app/api/parts/route.ts:13, app/api/parts/[id]/route.ts:12, app/api/parts/[id]/sync-assets/route.ts:4-5, app/api/parts/[id]/sync-deletion/route.ts:4, app/api/assets/route.ts:5, app/api/assets/[id]/route.ts:5, app/api/assets/[id]/sync-parts/route.ts:5-6) and is the transactional BOM sibling per docs/ASSET_BOM_SYNC_FIX_PLAN.md:63 — also ungated.
Fix caveat: .claude/hooks/* is itself governance-gated at guard-files.sh:33 (permissionDecision "ask"), so editing the hook requires owner approval.
**Problem**

The one mechanism that forces an agent to read RULES.md/PLAN.md before touching goods-movement code does not cover the file that actually performs the goods movement. An agent can rewrite the atomic approval math in lib/inventory-db.ts with zero gate, while being blocked from editing a file that does not exist. The deny message also sends readers hunting for a deleted file, which reads as 'the docs are wrong' and erodes trust in the whole gate.
**Fix**

In .claude/hooks/guard-files.sh:41, replace the `*/lib/inventory-service.ts` glob with `*/lib/inventory-db.ts` and add `*/lib/asset-bom-db.ts` (the transactional BOM sibling, per docs/ASSET_BOM_SYNC_FIX_PLAN.md:63). Update the deny text at :42 to name the current chain: app/api/stock-transactions/[id]/status/route.ts -> lib/inventory-db.ts -> app/api/parts/[id]/inventory/route.ts.
**Blast radius**: One line in one hook script; no product code. Changes which edits prompt the gate — strictly widens it.
**Behavior risk (owner decision)**: no

---

## [MED] DOCS-5 (docs-truth) — PLAYBOOK §5/§7 'non-obvious facts' list five hazards that no longer exist in the code
**Evidence**

All cited PLAYBOOK.md line numbers verified exact. DEAD ITEMS (7 clauses across 5 bullets): (1) PLAYBOOK.md:59 clause "Known bug nearby: updateStockReceiptForPartUpdate builds adjustmentTransactionRequest then ignores it (line ~331)" — `grep -rn "adjustmentTransactionRequest|updateStockReceiptForPartUpdate" lib/ app/ server/src` = 0 hits; lib/part-stock-sync.ts exports only :64 createStockReceiptForNewPart, :279 shouldCreateStockTransaction, :301 extractPartSyncData (10,492 bytes). (2) PLAYBOOK.md:62 clause "never JWT_SECRET || 'fallback-secret' (4 legacy routes have it)" — `grep -rn "fallback-secret" app/ lib/ server/src` = 0 hits. (3) PLAYBOOK.md:62 clause "app/api/create-demo-user/route.ts is an unauthenticated super-admin backdoor" — `ls -d app/api/create-demo-user` = No such file or directory. (4) PLAYBOOK.md:63 "Commented-out rate limiters in server/src/index.ts:226-234 and the log line claiming 'Rate limiting enabled' — the log lies" — server/src/index.ts:193-196 now carries an explanatory comment and :197 logs "Rate limiting: enforced by nginx at the edge; none in-process (see README.docker.md)"; grep for rateLimit in index.ts returns only those 3 comment/log lines; nginx.conf (3,768 bytes) enforces limit_req_zone at :21 (api 100r/s) and :25 (auth 10r/m), limit_conn at :52, limit_req at :71/:77/:83. (5) PLAYBOOK.md:64 "route-old.ts / route-new.ts / route-backup.ts files and 0-byte app/api/debug/* stubs" — `find app -name route-old.ts -o -name route-new.ts -o -name route-backup.ts` = 0; app/api/maintenance/records/ holds only [id]/, route.ts, schedule/; app/api/debug/ holds only safety-inspection-verification/ (a real route). (6) PLAYBOOK.md:66 "Employee is typed 3 ways with incompatible accessLevel enums (types/employee.ts vs hooks/use-employees.ts vs models/Employee.ts)" — `grep -c accessLevel hooks/use-employees.ts` = 0; types/employee.ts:62 and models/Employee.ts:43 both declare the IDENTICAL `'super_admin' | 'department_admin' | 'normal_user'`. (7) PLAYBOOK.md:85 repeats the dead rate-limiter item as an anti-pattern. STILL-TRUE ITEMS, independently recounted: PLAYBOOK.md:36 three serving patterns across 111 route.ts files, `stockTransactionRoutes` imported at server/src/index.ts:26 and never mounted (single grep hit = the import, no app.use); PLAYBOOK.md:37 exactly 21 files in stores/; PLAYBOOK.md:41 enum trap correctly repointed at lib/constants/stock.ts; PLAYBOOK.md:56 lib/mongodb.ts:78 still hardcodes .db('cmms') so the TODO(owner) stands; PLAYBOOK.md:59 first clause shouldCreateStockTransaction hard-returns false at lib/part-stock-sync.ts:284. REPLACEMENT FACTS VERIFIED: nginx.conf is the only rate limiter yet docker-compose.yml:108 publishes "5001:5001" and :156 publishes "3000:3000", so the edge limits are bypassable; lib/auth-helpers.ts:25 AUTH_CACHE_TTL_MS = 30_000 with invalidateAuthCache() exported at :52 and cache hit at :92-94; lib/escape-regex.ts (520 bytes) exists with 23 consumer files (24 including itself). FIX MUST BE CLAUSE-LEVEL: deleting whole bullets :59 and :62 would destroy the locked shouldCreateStockTransaction fact and the live no-credential-fallbacks invariant.
**Problem**

Half of the 'learned the hard way' list is archaeology. An agent that trusts it spends its first pass hunting a function, a route file, a fallback secret and a commented-out limiter that are all gone — and, worse, concludes the file is unreliable and starts ignoring the items that ARE still true and load-bearing (the unmounted Express stock routes, shouldCreateStockTransaction returning false, the three serving patterns).
**Fix**

Delete the five dead bullets from PLAYBOOK §5 and the rate-limiter clause from §7. Replace them with facts that are true today and still bite: nginx.conf is the only rate limiter and compose still publishes 3000/5001 so it is bypassable (README.docker.md §Rate limiting; HANDOFF.md:80); auth now caches the Employee lookup for 30s in lib/auth-helpers.ts with invalidateAuthCache() on employee PUT/DELETE; every ?search= must go through lib/escape-regex.ts (23 files already do). Keep §5's DB-name TODO(owner) — lib/mongodb.ts:78 still hardcodes .db('cmms') and the owner has not ruled.
**Blast radius**: PLAYBOOK.md §5/§7 (~7 bullets). No code.
**Behavior risk (owner decision)**: no

---

## [MED] DOCS-7 (docs-truth) — PROJECT_ANALYSIS.md is a pre-Docker proposal, yet PLAYBOOK and README present it as the stack map — following it breaks the atomic approval
**Evidence**

PROJECT_ANALYSIS.md:2 header dated 2026-03-05; PLAYBOOK.md:11 "Then `README.docker.md` (the real deploy runbook) and `PROJECT_ANALYSIS.md` (stack map)"; README.md:32 "| `PROJECT_ANALYSIS.md` | Stack/structure map |". Stale content: PROJECT_ANALYSIS.md §6 "1. **MongoDB Atlas** - *How it is used*: Primary data store"; §6.2 Cloudinary "via unauthenticated POST payloads ... `cloudName: 'dqvgfjr6v'`" vs lib/cloudinary-config.ts:3-4 ("Remove Cloudinary secrets entirely from the frontend") and :15-29 which POSTs to `${NEXT_PUBLIC_SERVER_URL}/api/media/upload`; §8 (~:80-96) and §11 (~:198-204) present MinIO as a future migration though docker-compose.yml:75-92 runs minio today and README.docker.md:127-139 documents the `cmms-assets` bucket; §9 compose block PROJECT_ANALYSIS.md:148-149 (`mongo:` / `image: mongo:6`, no --replSet) vs docker-compose.yml:34 `command: [ "--replSet", "rs0", "--bind_ip_all" ]` and README.docker.md:50 "MongoDB Replica Set (required — do not remove)"; §12:210-211 advises a fallback in lib/cloudinary-config.ts; the §5 env table (~:44-51) omits all MINIO_* vars. Atomicity dependency confirmed at app/api/stock-transactions/[id]/status/route.ts:114 and :148 (`await session.withTransaction(...)`). Fix is documentation-only (delete or rewrite PROJECT_ANALYSIS.md; drop PLAYBOOK.md:11 and README.md:32 pointers) — no runtime or user-visible behavior change.
**Problem**

A new engineer told to treat this as the stack map will believe media goes to Cloudinary and data lives in Atlas, and — worst case — copy the §9 compose block, which starts Mongo standalone. Standalone Mongo makes every session.withTransaction in the approval path (status/route.ts:114,148) throw at runtime while compiling green: that is precisely the CRIT bug (audit 1.1) the replica set was introduced to kill. The doc's own §9 heading ('BUILD_AND_DOCKER_RECOMMENDATION') gives no hint that a real, different compose file already exists.
**Fix**

Either delete PROJECT_ANALYSIS.md (README.docker.md + README.md now cover deploy and stack) or replace it with a short, current stack map: three serving patterns with measured counts (64 Next->Mongo-direct, 52 Express-proxy, 10 hybrid of 111 route.ts), MongoDB local `cmms` with single-node replica set rs0, MinIO via Express /api/media/upload, nginx edge profile. Remove PLAYBOOK.md:11's instruction to read it, and drop it from README.md's doc map, until it is rewritten.
**Blast radius**: One doc (228 lines), one PLAYBOOK line, one README table row. No code.
**Behavior risk (owner decision)**: no

---

## [MED] DOCS-9 (docs-truth) — Load-bearing traps documented only in HANDOFF (a scratch file) or nowhere — not in the binding PLAYBOOK
**Evidence**

(a) app/api/reports/stats/route.ts:106 `fetch(\`http://localhost:3000/api/maintenance/stats\`)`, :110 assets/stats, :114 parts/stats, :119 fetchAllStatRows(tickets), :120 fetchAllStatRows(maintenance?type=records) — hardcoded origin; documented only at HANDOFF.md:66, zero hits for "localhost:3000" in PLAYBOOK.md. (b) server/src/index.ts:535-536 `if (global.gc) { global.gc(); }` vs server/package.json:13 `"start": "node --max-old-space-size=512 dist/index.js"` — `--expose-gc` appears in no server script, Dockerfile, or compose file; noted in AUDIT_FINDINGS.md 3.2 (with a stale "index.ts:561" ref) and HANDOFF.md:86, absent from PLAYBOOK. (d) `git ls-files` still returns cookies.txt, app/api/maintenance/records/route-backup.ts, route-new.ts, route-old.ts and app/api/maintenance/records/[id]/route-new.ts, route-old.ts; `git status --short` shows ` D app/api/maintenance/records/route-backup.ts` (worktree-only delete, still in index). DROPPED: (c) .gitignore:5 `/server` and 0 tracked server files are real, but PLAYBOOK.md:58 already documents "Docker builds from the local tree (untracked `server/` changes ship)" and HANDOFF.md:65 records it as an owner-confirmed intentional local-only choice. DROPPED: (e) lib/mongodb.ts:78 `.db('cmms')` is real, but PLAYBOOK.md:56 already carries the trap and its TODO(owner) — it is an unanswered owner decision, not an undiscoverable trap. Fix is docs + `git rm --cached` only; no runtime path changes, so no user-visible behavior risk. Note the git-hygiene half is owner-run: git here is local-only with no remote (PLAYBOOK.md:58), which lowers the blast radius of the tracked cookies.txt but does not remove it from history.
**Problem**

HANDOFF.md is by its own header a per-session continuation note, and PLAYBOOK.md:11 tells agents to ignore root *.md files the task does not name — so these traps are, in practice, undiscoverable. (a) has already burned one session (a whole reports page reading 0 with no error). (c) means an agent can 'revert' its Express changes with git and silently keep shipping them into the Docker image. (d) means a live session cookie is still in the repo's history and index.
**Fix**

Promote (a), (b), (c) and (e) into PLAYBOOK §5 as one-liners with file:line — that file is the only doc guaranteed to be read. For (d), owner-run: `git rm --cached cookies.txt app/api/maintenance/records/route-backup.ts`, confirm .gitignore covers cookies.txt, and treat any session token inside it as burned. Leave HANDOFF as the session log; it should not be the sole home of a permanent trap.
**Blast radius**: PLAYBOOK.md (+5 bullets) plus one owner-run git command on 2 explicit paths. No product code.
**Behavior risk (owner decision)**: no

---

## [MED] NEXT-1 (express) — 7 entities are double-defined across tiers against the SAME MongoDB collections, and two of the schemas actively disagree
**Evidence**

Duplicated model pairs (recounted, wc -l): Counter 23/23, User 199/199, Employee 292/358, Location 82/125, Part 152/314, StockTransaction 233/421, Ticket 357/279. Same collections: models/Part.ts:120 collection:'parts', models/StockTransaction.ts:187 collection:'stocktransactions'; Express copies rely on default pluralization (server/src/models/Part.ts:313, server/src/models/StockTransaction.ts:420). LIVE drift (Part): server/src/models/Part.ts:154 minStockLevel required:[true,...] and :196 location required:[true,'Location is required'] vs models/Part.ts:90 minStockLevel {default:0} and :105 location {type:String,trim:true} (both optional). Express Part is reachable: server/src/index.ts:302 app.use('/api/parts', partRoutes); Next proxies at app/api/parts/stats/route.ts:32 and app/api/parts/sync/route.ts:36; server/src/controllers/partController.ts:5 imports it. DEAD drift (StockTransaction): server/src/models/StockTransaction.ts:133 enum values ['receipt','issue','transfer_in','transfer_out','adjustment','scrap'] vs models/StockTransaction.ts:29 TRANSACTION_TYPES (lib/constants/stock.ts:12) = ['receipt','issue','transfer','adjustment','scrap'] — but its only consumer, server/src/controllers/stockTransactionController.ts:5, is wired to server/src/routes/stockTransactionRoutes.ts, which is imported at server/src/index.ts:26 and NEVER mounted (no app.use entry among index.ts:291-306). Per PLAYBOOK §3 that unmounted state is an intentional locked decision, so this enum cannot validate or reject any document today.
**Problem**

Two Mongoose schemas are the sole validation authority over one set of documents, and they do not agree. A document legal under one tier is rejected or mis-validated by the other. The transactionType split is the exact 'transfer' vs 'transfer_in'/transfer_out' bug the Next tier already paid to fix (per the comment at lib/constants/stock.ts:1-8) — it survives, un-fixed, in the Express copy. Because SAP goods-movement work posts at the stock-approval step, this drifted copy is the first thing that work will reach for.
**Fix**

Establish one canonical schema definition per double-defined entity and have the Express tier consume it rather than redeclare it. Concretely: hoist the enum/constant source (lib/constants/stock.ts already exists and is documented as the single source of truth) into a location both tiers compile against, and make server/src/models/StockTransaction.ts and server/src/models/Part.ts import those constants instead of the inline literal arrays at server/src/models/StockTransaction.ts:133 and the hand-written required flags. Where a full shared-model extraction is too large, the staged step is: delete the Express duplicates that have no mounted consumer (see NEXT-3), and for the ones that remain, add a compile-time assertion that the Express enum array equals the canonical constant so drift breaks the build instead of the data. No product behavior changes — this makes the two definitions state the same rules they are already supposed to state.
**Blast radius**: Schema files only: server/src/models/{StockTransaction,Part,Employee,Location,Ticket,User,Counter}.ts plus a shared constants module. No controller or route signature changes. Behavior-change risk is confined to documents that are ALREADY invalid under one tier — aligning the enums cannot break a document that both tiers currently accept.
**Behavior risk (owner decision)**: YES

---

## [MED] NEXT-4 (express) — Zero service/repository layer: 9,868 lines of business rules welded to req/res across 15 controllers, none reusable
**Evidence**

server/src has no services/ or repositories/ directory (dirs: config, controllers, middleware, models, routes, scripts, utils). server/src/controllers/*.ts = 9,868 lines across 15 files (employeeController.ts 1215, ticketController.ts 867, partController.ts 816, stockTransactionController.ts 765, maintenanceController.ts 758, dailyLogActivityController.ts 724, assetController.ts 679, chatController.ts 664, noticeBoardController.ts 612, safetyInspectionController.ts 565, meetingMinutesController.ts 554, shiftDetailController.ts 525, departmentController.ts 432, locationController.ts 372, profileController.ts 320). Raw Mongoose ops executed inside handlers: ticketController 33, chatController 30, dailyLogActivityController 28, employeeController 26, safetyInspectionController 23, partController 21. A single handler mixes five concerns: assetController.ts:11-23 (req.query parsing), :27-75 (filter construction), :77-79 (pagination math), :81-90 (Mongoose call), :150-162 (response envelope). The department-scoping rule is duplicated inline in two handlers of one file: dailyLogActivityController.ts:66-70 and dailyLogActivityController.ts:569-573. CORRECTION to the original finding: stockTransactionController.ts (765 lines) is unreachable — stockTransactionRoutes is imported at server/src/index.ts:26 but absent from the app.use block at index.ts:291-306, and the live stock-approval/inventory path is the Next tier (lib/inventory-db.ts). The claim that the missing service layer blocks the SAP stock-approval hook is therefore false and is withdrawn; the finding stands only as a maintainability/testability issue in the Express tier.
**Problem**

No business rule in this backend can be called from anything other than an HTTP handler. That has a concrete cost right now: the stock-approval rules the SAP integration must hook into cannot be invoked, unit-tested, or reused from a job/CLI without faking req/res. It is also why the same rule gets reimplemented per controller instead of shared (NEXT-6, NEXT-7, NEXT-8 are all downstream symptoms of this one cause).
**Fix**

Introduce the missing middle layer following the shape the codebase already gestures at with utils/pagination.ts and utils/escapeRegex.ts. Each layer owns exactly one thing: the controller owns HTTP only (parse req, call a service, map the result to the response envelope); a service module per domain (server/src/services/<domain>Service.ts) owns business rules and takes/returns plain objects, never req/res; the Mongoose model stays the repository. Start with the highest-op controllers where the rules are genuinely reusable and SAP-adjacent — employee, ticket, part — extracting the query-construction + rule logic into services and leaving the controller as a thin adapter. Do not change any rule while moving it; this is a pure relocation, so the client-accepted behavior is preserved byte-for-byte.
**Blast radius**: Large but strictly additive and stageable: new server/src/services/*.ts, with controllers shrinking to adapters one domain at a time. Each domain is independently shippable and independently verifiable (same request in, same response out). No route, model, or frontend change. Behavior-change risk is low if extraction is mechanical, but it is the largest single item here — stage it, do not big-bang it.
**Behavior risk (owner decision)**: YES

---

## [MED] NEXT-5 (express) — The global error handler is dead code: 0 controllers call next(error); all 15 hand-roll 118 res.status(500) blocks instead
**Evidence**

server/src/index.ts:406-475 — global error middleware: ValidationError→400, CastError→400, `error.code === 11000`→409, JsonWebTokenError→401, TokenExpiredError→401, MongoNetworkError/MongooseServerSelectionError→503, default `res.status(error.status || 500)`.
Zero callers: `grep -rn "next(error)\|next(err)\|next(e)" server/src/` → 0 matches; `grep -rn "next(" server/src/controllers/ server/src/routes/` → 0 matches. The only `next(` calls in server/src are plain pass-throughs in middleware (server/src/middleware/authMiddleware.ts:135,173,202,221,237,261,298,331,338; noticeBoardValidation.ts:15; meetingMinutesValidation.ts:16; dailyLogActivityValidation.ts:14; index.ts:162,179).
Duplication counts (recounted): 118 `res.status(500)` across 15 controllers in server/src/controllers/ (chat 9, asset 7, location 6, employee 10, part 7, noticeBoard 7, department 6, dailyLog 8, stockTransaction 6, shiftDetail 6, maintenance 12, profile 3, meetingMinutes 7, ticket 14, safetyInspection 10). 125 catch blocks total. 10 inline `error.code === 11000` branches across controllers, two of them at server/src/controllers/departmentController.ts:248 and :342 — both duplicating the central 11000→409 rule at index.ts.
Copy-paste catch shape verified at departmentController.ts:79-85 and :121-127: `console.error('Error fetching departments:', error); res.status(500).json({ success:false, message:'Internal server error while fetching departments', error: process.env.NODE_ENV === 'development' ? error : undefined })`.
Divergence proving behavior risk: controller catches return 500 for Mongoose CastError/ValidationError; index.ts:411 and :424 would return 400 for the same errors. server/src/utils/ currently contains only escapeRegex.ts, logger.ts, pagination.ts — no asyncHandler exists.
**Problem**

The centralized error policy exists and is bypassed, so error behavior is defined in 118 places instead of 1. Changing how errors are reported (e.g. to stop leaking the raw error object, or to add request correlation for the on-prem deployment) requires editing 118 sites and will miss some. Mongoose ValidationError and CastError are caught by generic 500 handlers in controllers before the central middleware can turn them into the correct 400 — so validation failures surface as 500s from any handler that wraps its own try/catch, which is all of them.
**Fix**

Route controller errors to the handler that already exists. Wrap each controller handler in an async error-forwarding helper (a small `asyncHandler` in server/src/utils/) so a thrown error reaches index.ts's global middleware, and delete the copy-paste catch blocks. Where a handler needs a specific status, throw a typed error carrying `status` — index.ts's default branch already honors `error.status`. The inline 11000 branches at departmentController.ts:248/:342 become redundant and delete outright, since index.ts already maps 11000 to 409. Response envelope stays `{ success, data, message }` exactly as today.
**Blast radius**: All 15 controllers (124 catch blocks removed) plus one new utils/asyncHandler.ts. No route or model change. This one has real behavior-change surface — a handler that currently returns 500 for a Mongoose ValidationError would start returning the correct 400 — so it must be staged per controller and the status codes for each endpoint's failure paths re-verified against what the client accepted.
**Behavior risk (owner decision)**: YES

---

## [MED] NEXT-7 (express) — escapeRegex is applied at 64 of 93 $regex sites — the 29 unescaped ones are user-supplied filter values, and the drift is visible inside a single function
**Evidence**

server/src/utils/escapeRegex.ts:9 `export function escapeRegex(term: string): string { return term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }` — 82 references across 14 controllers.

93 `$regex` sites across 12 controllers (94 grep hits minus 1 doc-comment hit in escapeRegex.ts). 71 escaped; 22 interpolate user input raw:
- assetController.ts:36 `query.statusText = { $regex: status, $options: 'i' }`, :40 `query.department = { $regex: department, ... }`, :48 manufacturer, :52 location — all destructured from `req.query` at assetController.ts:11-24, while `search` from the SAME destructure is escaped at assetController.ts:66-73 (`{ $regex: escapeRegex(String(search)), $options: 'i' }` x8). Drift inside one function.
- employeeController.ts:31 department, :35 role (raw) vs :39-43 search (escaped) — same intra-function drift; also employeeController.ts:1061 department, :1073 `query['shiftInfo.location']`.
- maintenanceController.ts:50, :58, :59, :64, :349, :357, :358, :363 (8 sites, department/assignedTechnician/technician).
- shiftDetailController.ts:27 department, :39 location.
- safetyInspectionController.ts:81 assignedInspector, :393 inspector.
- departmentController.ts:150 `name: { $regex: new RegExp(\`^${name}$\`, 'i') }` and :294 `name: { $regex: new RegExp(\`^${updates.name}$\`, 'i') }` — RegExp injection from req.body into the duplicate-name uniqueness check (a shape the original finding missed).

NOT findings (wrongly included in the auditor's 29): dailyLogActivityController.ts:34, :35, :36, :37, :38 are TypeScript interface type annotations, not queries; assetController.ts:496 and :499 are hardcoded literal regexes in an aggregation with no user input.
**Problem**

The regex-hardening pass covered the `search` field and missed the filter fields, in the same functions. A raw user string reaching `$regex` is a ReDoS vector (a crafted pattern makes MongoDB burn CPU on a collection scan), and it silently widens filters: `?department=.*` compiles to `{ $regex: '.*' }`, which matches every department rather than none. Because 64 sites ARE escaped, this reads as finished work and will not be re-examined.
**Fix**

Apply the existing utils/escapeRegex.ts helper at the remaining 29 sites — mechanically, wrap each interpolated value as `escapeRegex(String(value))`, matching the exact idiom already used at assetController.ts:66-72. Then prevent recurrence structurally: once the query-construction logic moves into services (NEXT-4), the regex filter builder becomes a single shared function and no call site can forget the escape. For equality-style filters like `department`, prefer an exact match over `$regex` entirely where the existing behavior is already case-consistent — but confirm that with the owner first, since case-insensitive matching may be load-bearing for existing data.
**Blast radius**: 29 lines across 6 controllers (asset, employee x2, shiftDetail, maintenance x6, and the rest). Escaping is behavior-preserving for every input that does not contain regex metacharacters — i.e. for all legitimate department/status values — so the only inputs whose results change are the malicious ones. Low risk; verify with a normal department filter before and after.
**Behavior risk (owner decision)**: YES

---

## [MED] NEXT-8 (express) — Department scoping is reimplemented per controller with three different shapes and is absent from several list endpoints
**Evidence**

Shared helpers EXIST but are dead code (correcting the finding): lib/auth-helpers.ts:145 `canAccessDepartment(user, targetDepartment)` and lib/auth-helpers.ts:159 `getDepartmentFilter(user)` have zero call sites anywhere in app/ or lib/; server/src/middleware/authMiddleware.ts:207 `requireDepartment(departments)` is mounted on zero routes.

Shape 1 — partController.ts, 3 identical + 2 variants (not 5 copies of one check):
- Identical `accessLevel !== 'super_admin'` + `part.department === userDepartment || part.linkedAssets?.some(a => a.assetDepartment === userDepartment)`: :186-190 (getPartById), :518-522 (update), :683-687 (delete).
- Variant A, filter not guard: :258 `if (req.user?.accessLevel !== 'super_admin') matchQuery.$or = [{department: userDepartment}, {'linkedAssets.assetDepartment': userDepartment}]` (stats).
- Variant B, plain equality with no linkedAssets fallback: :385-388 `if (userAccessLevel !== 'super_admin' && department !== userDepartment) -> 403` (create).
- A 6th, different again: :32 `if (userRole === 'admin' || req.user?.accessLevel === 'super_admin')` (list) — mixes `role` and `accessLevel`.

Shape 2 — dailyLogActivityController.ts branches on `user.role !== 'admin'`, NOT accessLevel, so it is not even comparable to partController:
- Filter-assignment form at :67-70, :156-158, :570-573 (3 sites, as claimed).
- Plus 4 more inline guards of a 4th form: :256, :314, :465, :507 (`user.role !== 'admin' && <dept mismatch>` -> 403).
- Plus one accessLevel-based guard at :696 (`accessLevel !== 'super_admin' && role !== 'admin'`), so this single controller contains two conventions internally.

Shape 3 — NO scoping, client-supplied `department` query param used as the only department constraint (all confirmed):
- assetController.ts:38-40, employeeController.ts:29-31, employeeController.ts:1059-1061, shiftDetailController.ts:25-27 — each `if (department && department !== 'all') query.department = { $regex: department, $options: 'i' }` with `department` destructured from req.query and no user check anywhere in the handler.
- maintenanceController.ts:53-64 — the same, under a comment reading `// CRITICAL FIX: Add department filtering for access control`. It is not access control; the value comes from the caller.

Shape 4 — profileController.ts:250-251 and :271 hand-roll another accessLevel branch (confirmed).

Net: 15 Express controllers, at least 4 distinct expressions of the rule, 5 list endpoints with no server-side scoping at all, and 3 unused helpers that already express the rule correctly.
**Problem**

The rule 'a non-super_admin sees only their own department' is stated in three incompatible ways and simply not stated on several list endpoints, where the department filter is whatever the caller passes. Which endpoints enforce scoping and which merely filter is not discoverable without reading all 15 controllers — and per PLAYBOOK §4 these bugs are invisible when testing as super_admin, which is how they got here. Every future endpoint re-decides the rule from scratch.
**Fix**

Express the scoping rule once, as a service-layer function that takes the authenticated user and returns the department constraint to merge into the query (super_admin -> unconstrained; otherwise -> pinned to the user's own department, ignoring any client-supplied department). Call it from every list/detail handler instead of the three ad-hoc shapes. Do not change any endpoint's current effective scope as part of the extraction — first make the rule explicit and identical where it already exists (partController's 5 copies, dailyLogActivity's 3), then separately surface to the owner the list endpoints that currently apply no scoping, since tightening those IS a behavior change and the client has accepted current behavior.
**Blast radius**: Extraction touches partController (5 sites), dailyLogActivityController (3), profileController (2) — behavior-preserving. The unscoped list endpoints (asset, employee x2, shiftDetail, maintenance) are a SEPARATE, owner-level decision: adding scoping there changes what non-admin users see and must not be bundled into the refactor.
**Behavior risk (owner decision)**: YES

---

## [MED] NEXT-11 (next-api) — The ShiftDetail schema has no model file and is duplicated byte-for-byte across four route files that must stay in sync
**Evidence**

No models/ShiftDetail.ts exists — models/ contains exactly 13 files (BannerMessage, Counter, Employee, Feedback, InventoryHistory, Location, LogTracking, MaintenanceChecklistData, Part, Performance, StockTransaction, Ticket, User). The ShiftDetail schema is instead declared inline and registered via `mongoose.models.ShiftDetail || mongoose.model('ShiftDetail', ShiftDetailSchema)` in four routes:
- app/api/shift-details/route.ts:10-31 (registration line 34)
- app/api/shift-details/[id]/route.ts:8-29 (registration line 32)
- app/api/shift-details/employee/[identifier]/route.ts:7-28 (registration line 31)
- app/api/shift-details/stats/route.ts:7-28 (registration line 31)
All four schema literals are byte-identical: md5 c859cde329bffdcd8415f67dcd50f9b1 (18 fields, `{ collection: 'shiftdetails' }`). (The finding's md5 e0be8f05… is an artifact of an off-by-one line range and matches only 3 of the 4 blocks as cited.)

These four plus app/api/stock-transactions/stats/route.ts:7 are the only 5 inline `new mongoose.Schema` declarations under app/; zero in lib/.

ADDITIONAL, missed by the original finding: a fifth definition exists at server/src/models/ShiftDetail.ts and has ALREADY drifted from the Next-tier copies over the same `shiftdetails` data — employeeId is Number (vs String), it adds unique indexes on employeeId/email, enums on shiftType/status/workDays, regex validators on times and joinDate, `timestamps: true` (Date) vs the routes' ISO-string createdAt/updatedAt defaults, a pre('save') name capitalizer, and a toJSON transform that renames _id to employeeId. It runs in the Express process so there is no in-process registration collision, but it disproves the "identical everywhere" framing.

Because each Next route uses `mongoose.models.ShiftDetail || …`, whichever route module loads first defines the schema for the entire Next process — the same load-order roulette documented at models/StockTransaction.ts:5-16, which states that pattern already caused transfers to lose sourceDepartment/destinationDepartment and never move stock.

FIX SCOPE (important): create models/ShiftDetail.ts containing the current Next schema verbatim, including `{ collection: 'shiftdetails' }`, and import it in all four routes. Do NOT unify it with server/src/models/ShiftDetail.ts — that model's validators, enums, unique indexes and Number employeeId would reject or mutate writes the Next routes currently accept, which is a user-visible behavior change and an owner decision.
**Problem**

They have not drifted yet, but they must stay in sync or the same load-order roulette described at models/StockTransaction.ts:5-16 applies: whichever route registers first defines ShiftDetail for the whole process, and any field added to one copy but not the others is silently stripped on save through the routes that registered the stale copy. Four identical copies is the state immediately before drift, not a stable one — the StockTransaction case proves this exact schema-in-route pattern already drifted once in this repo and corrupted transfer data.
**Fix**

Create models/ShiftDetail.ts holding the single schema (keep `{ collection: 'shiftdetails' }` — the explicit collection name is load-bearing since Mongoose would otherwise pluralize to 'shiftdetails' anyway, but preserve it verbatim rather than relying on that), and import it in all four routes. This matches the 13 existing models and the canonical-model pattern models/StockTransaction.ts already establishes. Pair this with NEXT-3's grep/lint check banning `new mongoose.Schema` under app/api so no sixth inline schema can appear.
**Blast radius**: 1 new model file, 4 route files each losing ~25 lines and gaining 1 import. Behavior-preserving — the schema moved is byte-identical to what all four routes already register.
**Behavior risk (owner decision)**: no

---

## [MED] NEXT-12 (next-api) — Zod is a dependency but no API route uses it; request validation is ad-hoc if-checks with hand-rolled missingFields arrays in six routes
**Evidence**

zod declared at package.json:99 (^3.25.76). Imported in exactly 3 files, all client components: components/notice-board/notice-board-form.tsx:6, components/stock-transactions/stock-transaction-form.tsx:6, components/banner/banner-form.tsx:7. Zero zod imports under app/api, lib, or server/src (verified by grep for `from 'zod'` / `from "zod"` across app, lib, components, server, hooks, store). 111 route.ts files under app/api.

FIVE (not six) routes hand-roll presence checks with requiredFields/missingFields arrays:
- app/api/feedback/route.ts:26-31 — 6 fields, `requiredFields.filter(...)`
- app/api/parts/route.ts:159-164 — 7 fields, same filter idiom
- app/api/log-tracking/route.ts:144-149 — 5 fields, same filter idiom
- app/api/daily-log-activities/[id]/duplicate/route.ts:219-234 — 7 fields pushed one-by-one; response includes a `missingFields` key (plus emoji console.log at :213 and :228)
- app/api/shift-details/route.ts:243-258 and :261-276 — two separate arrays (missingEmployeeFields 4 fields, missingShiftFields 4 fields), both returning a `missingFields` response key

CORRECTION: app/api/auth/login/route.ts:94 is `missingFields: []` inside the `profileStatus` response object — a hardcoded empty array in the success payload, not request validation. The auditor miscounted it.

ADDITIONAL (auditor missed): app/parts/page.tsx:1021 defines the identical 7-field requiredFields list as app/api/parts/route.ts:159 — a client/server duplication that must stay in sync. server/src/models/User.ts:168-177 reuses the same idiom for profile-completion (not request validation).
**Problem**

The client validates with zod schemas the server never sees, so client and server rules can disagree and only the client's is written down. Where the server does validate, six routes each reimplement presence-checking with slightly different mechanics and error shapes (see NEXT-9: one of them invents a `missingFields` response key nothing else uses). Type coercion, enum membership, and range checks are largely absent server-side — the `transactionType` enum trap PLAYBOOK §3 documents ('transfer' vs 'transfer_in'/'transfer_out') is exactly the class of bug a schema at the boundary would catch, and it is currently caught only by a Mongoose enum that NEXT-3 can nullify.
**Fix**

Since zod is already a dependency and the forms already define schemas, add per-route zod request schemas under lib/schemas/ and parse the body at the top of each mutating handler, returning the canonical validation failure through NEXT-9's `fail(message, 400, { details })`. Do not attempt all 111 routes: start with the mutating routes that carry business risk — stock-transactions create/[id]/status (where the enum trap lives and where SAP posting will hook in), parts create/update, and the six routes already hand-rolling missingFields (converting those is a straight swap with no new coverage to argue about). Where a form schema already exists in components/, colocate the shared shape in lib/schemas/ and import it from both sides so the client and server rules cannot diverge.
**Blast radius**: Incremental, route by route. The six missingFields conversions are behavior-preserving if the 400 response keeps a `details` array. Adding zod to routes that currently do NOT validate WILL start rejecting malformed bodies that previously reached Mongoose or the DB — that is a behavior change on the failure path only, so land it route-by-route with the failure paths exercised (invalid body, empty body, wrong enum) before merging, and confirm with the owner for any route where the client is known to send loose payloads.
**Behavior risk (owner decision)**: YES

---

## [MED] NEXT-5 (next-api) — The Express backend URL is redeclared 51 times in app/api under 3 names with 2 drifting fallback chains, so sibling routes for the same resource resolve the backend differently
**Evidence**

52 backend-base-URL const declarations in app/api under 3 names: SERVER_BASE_URL (45), SERVER_API_URL (6: app/api/profile/route.ts:3, app/api/employees/route.ts:4, app/api/employees/[id]/route.ts:4, app/api/employees/[id]/work-history/route.ts:4, app/api/employees/[id]/details/route.ts:7, app/api/employees/[id]/analytics/route.ts:4), API_BASE_URL (1: app/api/assets/bulk-import/route.ts:4). Two fallback chains: Chain A `process.env.SERVER_BASE_URL || 'http://localhost:5001'` in 43 files; Chain B `process.env.SERVER_BASE_URL || process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:5001'` in 9 files (profile:3, assets/bulk-import:4, assets/[id]:8, assets/stats:5, employees:4, employees/[id]:4, employees/[id]/work-history:4, employees/[id]/details:7, employees/[id]/analytics:4). Drift is visible inside one resource: app/api/assets/route.ts:8 (Chain A) vs app/api/assets/[id]/route.ts:8 and app/api/assets/stats/route.ts:5 (Chain B). Three further chains outside app/api: next.config.mjs:19 `SERVER_BASE_URL || INTERNAL_SERVER_URL || NEXT_PUBLIC_SERVER_URL || 'http://localhost:5001'` then `.replace('localhost','backend')`; lib/api.ts:1 `NEXT_PUBLIC_API_BASE_URL || '/api'`; lib/assets-api.ts:3 `NEXT_PUBLIC_SERVER_URL || ''`; lib/dashboard-api.ts:3 `NEXT_PUBLIC_API_BASE_URL || ''`. CORRECTION TO THE PROBLEM: the split-brain scenario is not reachable in the deployed environment. docker-compose.yml:164 sets `SERVER_BASE_URL: http://backend:5001` as a literal (not a `${VAR:-default}` expansion) on the frontend service, so the first term of both chains is always populated and A and B resolve identically; the NEXT_PUBLIC_SERVER_URL term and the localhost:5001 fallback are both dead in the TYJ Docker deploy (Dockerfile.frontend:29-30 bakes NEXT_PUBLIC_SERVER_URL only for browser code). The finding stands as duplication-that-must-stay-in-sync and has demonstrably drifted (3 names, 2 chains, one resource split across both), but as a latent maintainability hazard, not a live routing bug. BEHAVIOR RISK in the proposed fix: (a) making resolution throw at module load when no env var is set replaces a currently-silent loopback fallback with a hard startup failure; (b) collapsing the 43 Chain-A routes onto the Chain-B ordering changes which host those routes resolve to in any config where only NEXT_PUBLIC_SERVER_URL is set. Both alter runtime behavior in configurations that today start successfully, so they are owner decisions. A behavior-neutral variant is safe: extract one lib/server-url.ts exporting a single constant that reproduces the existing Chain-A semantics exactly and import it at all 52 sites, matching the existing lib/pagination.ts and lib/escape-regex.ts single-purpose helper pattern; keep the fail-fast throw as a separate, explicitly-approved change.
**Problem**

In any deployment where SERVER_BASE_URL is unset but NEXT_PUBLIC_SERVER_URL is set, GET /api/assets proxies to localhost:5001 while GET /api/assets/[id] proxies to the real backend — the list works and the detail page breaks, or vice versa, with no error that names the cause. PLAYBOOK §4 already flags that NEXT_PUBLIC_SERVER_URL is baked at image build time, so the two variables genuinely do diverge in the Docker deploy, which is exactly the environment TYJ runs. The hardcoded `'http://localhost:5001'` fallback appears 51 times, so a misconfigured on-prem container silently falls back to a loopback address instead of failing loudly.
**Fix**

Add a single `lib/server-url.ts` exporting one resolved constant (name it SERVER_BASE_URL to match the 44-site majority) with one fallback chain, and import it in all 51 routes. Make the resolution fail fast rather than defaulting to loopback: in production, throw at module load if neither env var is set, instead of silently pointing at localhost. Mirror next.config.mjs:19's chain there so the rewrite rule and the route handlers cannot disagree. This is the same shape as the existing lib/pagination.ts and lib/escape-regex.ts single-purpose helpers, so it introduces no new pattern.
**Blast radius**: 51 route files, 1 line each (delete the const, add an import) plus 1 new lib file. No behavior change when SERVER_BASE_URL is set, which is the case in docker-compose. Behavior DOES change for a misconfigured environment — it fails loudly instead of hitting localhost; confirm with owner that fail-fast is wanted over silent loopback.
**Behavior risk (owner decision)**: YES

---

## [MED] NEXT-7 (next-api) — The auth + connect + try/catch + envelope preamble is copy-pasted through all 111 routes, with the 401 message alone written four different ways
**Evidence**

Recounted in /Users/karthicks/Desktop/tyjfmms: 111 files match `find app/api -name route.ts`; 111 contain `catch (error`; 106 import `@/lib/auth-helpers` and 106 call `getUserContext` (the 5 that do not are app/api/auth/login, app/api/auth/signup, app/api/auth/validate, app/api/auth-disabled, app/api/profile — auth endpoints, legitimately exempt). 64 files call `connectDB(`/`connectToDatabase(`. `status: 401` occurs 208 times, `status: 500` 193 times. Four distinct 401 bodies: `message: 'Authentication required'` 132 occurrences across 68 files; `'Unauthorized - User not authenticated'` 51; `message: 'Unauthorized'` 6; `'Authentication token required'` 5. 500 bodies: `message: 'Internal server error'` 50, `error: 'Internal server error'` 4. Verified preamble: app/api/parts/route.ts:17-30 (export GET -> try -> `const user = await getUserContext(request)` -> null-check 401 envelope -> `await connectDB()`; 13 lines before any parts logic). CORRECTION: app/api/stock-transactions/stats/route.ts:51-56 is the same block but uses the SAME 'Authentication required' string, not a different wording — that half of the cited evidence is wrong. No `withAuth`/`requireAuth` wrapper exists anywhere in lib/ (lib/auth-helpers.ts:52-159 exports only invalidateAuthCache, getUserFromSession, getUserFromToken, getUserContext, canAccessDepartment, getDepartmentFilter), so the finding is not already fixed.
**Problem**

Roughly 12-15 lines per handler × ~200 handlers of pure ceremony, and it is not benign boilerplate: it is where the auth guard lives. The brief notes 401 guards were just added across ~32 routes — that work had to be done 32 times by hand precisely because there is no wrapper, and the four different 401 strings are the fingerprint of it being redone by hand each time. The next cross-cutting requirement (audit logging on every mutation, a SAP correlation id, rate limiting) will cost another 111-file sweep. Clients cannot reliably branch on the 401 message because it varies by route.
**Fix**

Introduce one higher-order handler in lib/ — `withAuth(handler)` — that performs getUserContext, returns the single canonical 401 envelope on null, calls connectDB, invokes the inner handler with the resolved UserContext, and wraps it in the try/catch that emits the canonical 500 envelope. Routes then export `export const GET = withAuth(async (request, { user }) => { ... })` and start at their actual logic. This is where NEXT-2's department scoping should be threaded in too (the wrapper already has the UserContext in hand). Migrate module by module so each slice can be smoke-tested against 401 (no token) and 403 (wrong department as normal_user) per PLAYBOOK §4. Standardize on `{ success: false, message: 'Authentication required' }` — the 132-occurrence majority — and treat the other three strings as drift to be removed.
**Blast radius**: 111 route files eventually, ~200 handlers; strictly incremental, one module at a time, and each route's diff is a mechanical unwrap. Behavior-preserving except that 62 sites currently returning a non-canonical 401 string would return the canonical one — check that no UI store matches on the message text before switching (grep of components/stores found no such matching, but re-verify per module during migration).
**Behavior risk (owner decision)**: YES

---

## [MED] NEXT-6 (state-data) — 3 of 19 lib/*-api.ts clients bypass apiClient and re-implement auth themselves
**Evidence**

19 lib/*-api.ts clients exist (verified by ls). 16 use apiClient with zero raw fetch. The 3 bypassers, all verified: lib/tickets-api.ts (14 raw fetch; hand-rolled getAuthHeaders reading localStorage 'auth-token' at :18; throws only `HTTP error! status: ${status}` at :44 then catches at :49 and returns {success:false,error}), lib/assets-api.ts (8 raw fetch; token at :74; same throw/catch/return-{success:false} shape at :100-110), lib/dashboard-api.ts (1 raw fetch; token at :30; uses credentials:'include' at :44 and rethrows at :53). Non-client modules doing the same: lib/log-tracking.ts:74, lib/log-tracking-client.ts:26, lib/duplication-utils.ts:338. Shared unwrap they miss: lib/api.ts:31-38 (errorData.message plus joined errorData.details). BEHAVIOR RISK on the fix: apiClient throws while tickets-api/assets-api currently resolve with {success:false}; apiClient sets no `credentials`, so dashboard-api's credentials:'include' would be lost; error strings shown to users would change. The refactor therefore needs a per-function try/catch shim preserving {success:false,error} and an explicit owner decision on credentials:'include' and on the changed error text — it is not a silent structural-only swap.
**Problem**

These three are the designated shared clients — the layer everything else is supposed to funnel through — yet they are themselves the bypass. They miss the shared error unwrapping at lib/api.ts:31-38, so ticket and asset failures lose the actionable `details` message. They also make NEXT-4 impossible to finish: you cannot tell pages to 'use the client' when the client for tickets and assets is itself 14 raw fetches.
**Fix**

Rewrite lib/tickets-api.ts, lib/assets-api.ts and lib/dashboard-api.ts to call `apiClient.get/post/put/delete` exactly as the other 16 clients do (lib/parts-api.ts and lib/locations-api.ts are the cleanest templates). Keep every exported function signature and return shape byte-identical so no caller changes. Do this FIRST — it unblocks NEXT-4.
**Blast radius**: 3 files, internals only; public signatures unchanged so zero consumer edits. Removes 23 raw fetches and 3 localStorage token reads. Verify by diffing the response envelope for one endpoint per client before/after.
**Behavior risk (owner decision)**: YES

---

## [MED] NEXT-7 (state-data) — 2 dead stores (378 LOC) and 6 dead hooks — zero imports anywhere
**Evidence**

DEAD STORES (0 importers repo-wide, verified by grep across app/, components/, hooks/, lib/, stores/, server/, scripts/ and full-repo grep):
- stores/departments-store.ts — 194 LOC (not 195). Exports `useDepartmentsStore` at line 27. Contains 4 raw fetch() calls (violates the "all browser HTTP through lib/api.ts apiClient" rule). Carries the derived shadow-array pattern at lines 96, 134, 166, 183 (`filteredDepartments` recomputed from `departments` on every mutation). Superseded by hooks/use-departments.ts, which has exactly 16 importing files (app/tickets, app/daily-log-activities, app/meeting-minutes, app/departments, app/locations, app/shift-details, components/ticket-creation-form, components/notice-board/notice-board-form, components/calendar/calendar-filters, components/meeting-minutes/meeting-minutes-form, components/stock-transactions/stock-transaction-form, components/safety-inspection/safety-inspection-schedule-form, components/maintenance/maintenance-schedule-form, components/daily-log-activity/daily-log-activity-form, components/maintenance/maintenance-record-form, hooks/use-employees-query).
- stores/shift-details-store.ts — 182 LOC (not 183). Exports `useShiftDetailsStore` at line 8; uses devtools+immer (lines 9-10). Calls `get().filterShiftDetails()` from inside an open immer set() draft at lines 34, 59, 83, 99 — the NEXT-1 nested-set pattern. Superseded by app/shift-details/page.tsx:27, which imports useCommonQuery/useAllPagesQuery/useCreateMutation/useUpdateMutation/useDeleteMutation from @/hooks/use-query.
Total dead store LOC: 376.

DEAD HOOKS (0 importers; 6 of 19 hook files, but one is an empty stub):
- hooks/use-glass-morphism.ts (83 LOC, exports useGlassMorphism + getOptimizedGlassClass)
- hooks/use-location-asset-counts.ts (42 LOC)
- hooks/use-local-storage.ts (32 LOC)
- hooks/use-optimistic-updates.ts (26 LOC)
- hooks/use-performance.ts (26 LOC) — note: the only grep hits for "usePerformance" are app/employees/[id]/page.tsx:58,395, which is an unrelated local state variable `usePerformanceData`, not this hook.
- hooks/use-shift-details.ts — 0 bytes, empty file (same class as the 0-byte app/api/debug/* stubs PLAYBOOK already flags).
Real dead hook LOC: 209 across 5 files, plus 1 zero-byte stub.

TOTAL: 585 LOC removable across 8 files.

The only repo-wide reference to any of these outside their own files is AUDIT_FINDINGS.md:177, which already names both dead stores.

FIX (unchanged, safe): delete the 8 files, then `npx tsc --noEmit` (root) must stay green because nothing imports them. Side effects: removes 4 raw fetch() violations and 4 of the 23 NEXT-1 nested-set sites at zero risk.
**Problem**

stores/departments-store.ts and stores/shift-details-store.ts are the strongest trap in this layer: they are complete, plausible, correctly-typed implementations of departments and shift-details state that nothing calls. Any model or engineer pattern-matching for 'how does this repo do departments' will find the dead Zustand store as readily as the live React Query hook and copy the wrong one — and departments-store.ts:96,134,166,183 still carry the shadow-array pattern being removed. Both dead stores also still contain the NEXT-1 nested-set bug (shift-details-store.ts:34,59,83,99), so they read as endorsed patterns.
**Fix**

Delete stores/departments-store.ts, stores/shift-details-store.ts and the 6 zero-consumer hooks. Verify with `npx tsc --noEmit` (root) — nothing imports them, so it must stay green. This also removes 4 more raw fetches (departments-store) and 4 of the 23 NEXT-1 sites for free. hooks/use-local-storage.ts is a plausible keep-if-intentional (generic utility), but it has no callers today; delete it and reintroduce if needed rather than leave a decoy.
**Blast radius**: 8 file deletions, zero consumer edits by definition (zero imports). Safest item on this list — do it first to shrink the surface everything else has to reason about.
**Behavior risk (owner decision)**: no

---

## [MED] UI-1 (ui-consistency) — `.glass-card` (with a working dark-mode variant) exists in globals.css but is used by ZERO pages; 24 files inline the identical gradient as a `style={{}}` prop 141 times, so dark mode is broken on every one of those cards
**Evidence**

app/globals.css:514-537 — `.glass-card` + `.dark .glass-card` + hover variants defined; further `.glass-card` descendant rules at :668-679 (mobile max-height), :701-717 (forced text colors + text-shadow), :720-746 (table/child layout), :979/:989 (second hover block).
components/ui/glass-wrapper.tsx:35 — the only `glass-card` usage in any .tsx; `grep -rn "glass-wrapper|GlassWrapper" app components lib` outside that file = 0 importers (dead file).
Inline duplication: 139 occurrences of the byte-identical string `background: 'linear-gradient(135deg, rgba(255, 255, 255, 0.95) 0%, rgba(224, 242, 254, 0.95) 100%)'` across 24 .tsx files (NOT 141/25 — 2 of the raw grep hits are globals.css:515 and globals.css:806, the latter being the separate `.glass-table` rule). Same 24 files carry 139 `rgba(186, 230, 253, 0.6)` borders. Zero drift between the 139 copies.
Files (24): app/page.tsx, app/tickets/page.tsx (:400), app/tickets/[id]/page.tsx, app/parts/page.tsx (:1501, :1521), app/daily-log-activities/page.tsx (:361), app/safety-inspection/page.tsx (:155), app/meeting-minutes/page.tsx, app/feedback/page.tsx, app/reports/page.tsx, app/locations/[id]/page.tsx, app/assets/[id]/page.tsx, app/employees/[id]/page.tsx, components/calendar/calendar-main.tsx, components/maintenance/{maintenance-record-table.tsx:177, maintenance-schedule-table.tsx, maintenance-record-detail.tsx, maintenance-schedule-detail.tsx}, components/safety-inspection/{safety-inspection-schedule-table.tsx, safety-inspection-record-table-enhanced.tsx, safety-inspection-record-detail.tsx, safety-inspection-schedule-detail.tsx}, components/daily-log-activity/daily-log-activity-records-table.tsx, components/employees/employee-stats-widget.tsx, components/shift-details/shift-stats-widget.tsx.
Dark mode reachable: app/layout.tsx:81 `attribute="class"` (defaultTheme="light", enableSystem={false}); components/app-sidebar.tsx:441 renders `<ModeToggle />`.
Behavior risk: applying `className="glass-card"` is not visually neutral in light mode (adds blur, box-shadow, hover translateY(-2px) lift, heading text-shadow, forced muted-text colors, mobile max-height clamp), so it changes client-accepted appearance and must be an owner decision.
**Problem**

Every stats card, filter card, and table card that inlines the gradient keeps its light-blue background in dark mode — the `.dark .glass-card` rule can never match because the class is never applied. The abstraction that would fix it was written (glass-wrapper.tsx) and abandoned. Any future palette/tenant change means editing 141 literal gradient strings.
**Fix**

Replace the inline `style={{ background: 'linear-gradient(135deg, rgba(255,255,255,0.95)...)', borderRadius: '1rem', border: '1px solid rgba(186,230,253,0.6)' }}` prop with `className="glass-card"` on all 141 sites. The CSS rule is byte-identical in light mode (same gradient, same 1rem radius, same border) so the accepted look is preserved exactly, and dark mode starts working for free. Then either adopt or delete components/ui/glass-wrapper.tsx (currently dead).
**Blast radius**: 24 .tsx files, mechanical find/replace. Zero behavior change in light mode (identical declarations); dark mode visibly changes — but it is currently broken, so this is a fix, not a redesign. Verify by toggling the theme on /parts, /tickets, /maintenance.
**Behavior risk (owner decision)**: YES

---

## [MED] UI-10 (ui-consistency) — Department filter options come from the API in 4 modules but are HARDCODED as 5 literal strings in the stock-transactions filter — it will silently omit any department the client creates
**Evidence**

HARDCODED (1 file, the only one in the repo): components/stock-transactions/stock-transaction-list.tsx:448-453 — `<SelectItem value="all">All Departments</SelectItem>`, then literals `"Engineering"` (449), `"Production"` (450), `"Quality Assurance"` (451), `"Maintenance"` (452), `"Safety"` (453); the whole Select is gated on `user?.accessLevel === 'super_admin'`.
SAME-MODULE DRIFT (strongest evidence, missed by the original finding): components/stock-transactions/stock-transaction-form.tsx:61 `import { useDepartments } from "@/hooks/use-departments";` and :302 `const { data: departmentsData, isLoading: isLoadingDepartments } = useDepartments();` — the stock-transaction FORM already pulls departments from the API while the stock-transaction LIST filter hardcodes five strings.
API-DRIVEN (5, not 4): app/tickets/page.tsx:508 `departments.map` (with loading/error/empty disabled SelectItems at 495-506); app/employees/page.tsx:952 `departments.map` — sourced by a raw `fetch('/api/departments')` at app/employees/page.tsx:313, NOT the hook; app/daily-log-activities/page.tsx:451 `departments?.data?.departments?.map`; app/meeting-minutes/page.tsx:353 `departmentsData?.data?.departments?.map`; app/shift-details/page.tsx:1090 `departments.map`.
DATA-DERIVED (6th, different mechanism): app/parts/page.tsx:1554-1556 `uniqueDepartments.map` — computed from loaded parts, not the departments API.
HOOK EXISTS: hooks/use-departments.ts, consumed by 16 files including components/stock-transactions/stock-transaction-form.tsx.
**Problem**

TYJ's actual departments live in MongoDB and are managed on app/departments. Any department outside those five literals is unreachable from the stock-transactions department filter — a super_admin simply cannot filter transactions to it. This is the one filter inconsistency that produces a wrong result, not just a different look.
**Fix**

Replace the hardcoded SelectItems with the departments fetched via the existing hook (hooks/use-departments.ts, which app/tickets and app/daily-log-activities already consume), matching the loading/error/empty SelectItem states app/tickets/page.tsx:495-506 already renders.
**Blast radius**: 1 file (components/stock-transactions/stock-transaction-list.tsx). Adds a data dependency the component does not currently have; the hook is already used elsewhere so the pattern is established. Verify as super_admin with a department that is not one of the five literals.
**Behavior risk (owner decision)**: YES

---

## [MED] UI-2 (ui-consistency) — Six different filter/toolbar layout idioms across 13 list modules; no shared filter component exists (there is not a single *-filters.tsx file in the repo)
**Evidence**

Six idioms confirmed across 12 list modules. Idiom A (gradient Card + grid gap-3 grid-cols-2 md:grid-cols-3 lg:grid-cols-6 + h-8 text-sm controls, labeled cells, Search first): app/tickets/page.tsx:397-459 (with Collapsible), app/parts/page.tsx:1517-1545 (same gradient/grid/h-8, NO Collapsible), app/daily-log-activities/page.tsx:359+ (Collapsible, CardDescription instead of Filter icon). Idiom B (plain div, search flex-row + Clear Filters button, then grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 of default-height Selects): app/assets/page.tsx:348-419. Idiom C (search + Filters toggle button with active-count badge, grid hidden behind showFilters): app/employees/page.tsx:891-925, app/shift-details/page.tsx:1041-1075 (near byte-identical to employees, differs only in the active-count array), app/locations/page.tsx:777-800. Idiom D (flat flex row inside PageHeader, fixed-width Selects w-[150px]/w-[120px]/w-[140px]): app/maintenance/page.tsx:122-209. Idiom E (plain Card p-6, lg:grid-cols-4, Selects with placeholder only, no labels): components/stock-transactions/stock-transaction-list.tsx:369-400. Idiom F (filters inside CardHeader alongside action buttons): app/meeting-minutes/page.tsx:311+; and bare flex row, no Card, w-[130px] Selects: app/notice-board/page.tsx:467-500. Variant: app/safety-inspection/page.tsx:153-247 (gradient Card, no Collapsible, lg:grid-cols-4, labeled) plus a stray w-[200px] Frequency select on its own row at :249-256. Panel visibility recount: 7 always-open, 2 collapsible, 3 toggle-hidden. Shared component check: the only *-filters.tsx in the repo is components/calendar/calendar-filters.tsx (calendar-only, not reused by any list page); no shared list filter/toolbar component exists.
**Problem**

This is the owner's top complaint made concrete: the same job (search + filter a list) is built six ways, so filters sit in a different place, at a different height, behind a different affordance on every page. Control heights differ (`h-8 text-sm` in tickets/parts vs default 40px everywhere else), labels exist in some (tickets, parts, safety, daily-log, assets) and not others (stock-transactions, notice-board, maintenance, meeting-minutes rely on placeholders only), and the filter panel is always-open in 5 modules, collapsible in 2, toggle-hidden in 3.
**Fix**

Pick idiom A as canonical — it is already the most complete (collapsible, labeled cells, responsive 2/3/6 grid) and already duplicated 3 times, so it wins on both quality and existing adoption. Extract `components/common/filter-card.tsx` exporting `<FilterCard>` (gradient Card via `glass-card` per UI-1, `Collapsible`, `CardTitle` with the Filter icon, the `grid gap-3 grid-cols-2 md:grid-cols-3 lg:grid-cols-6` body) and `<FilterField label>` (the `space-y-1` + `text-xs font-medium` label wrapper) and `<FilterSearch>` (the `relative` + `Search absolute left-2 top-2.5 h-3` + `Input pl-7 h-8 text-sm` triple). Port tickets/parts/daily-log first (near-zero visual delta), then assets/safety/stock-transactions/shift-details/employees/locations/maintenance/meeting-minutes/notice-board. Search must always be the first grid cell; "Clear Filters" must always be the last cell (see UI-9).
**Blast radius**: 1 new file + 13 list pages/components. Visual result changes for the 10 non-idiom-A modules (control height 40px→32px, filters gain a collapse chevron). This is the one place where "preserve each module's look" and "unify" genuinely conflict — flag it to the owner as the one intentional visual change, or scope the rollout to idiom-A modules only and stage the rest.
**Behavior risk (owner decision)**: YES

---

## [MED] UI-3 (ui-consistency) — Destructive delete uses the native browser `window.confirm()` in 10 places and shadcn `AlertDialog` in 4 — same intent, two completely different-looking confirmations
**Evidence**

Native confirm() — all 10 verified at the exact claimed lines:
app/notice-board/page.tsx:106 (window.confirm), app/tickets/page.tsx:252, app/tickets/[id]/page.tsx:399, app/departments/page.tsx:361 (window.confirm), app/locations/page.tsx:450, app/parts/page.tsx:1307 (window.confirm), app/shift-details/page.tsx:1304, app/assets/page.tsx:188, components/parts-list-table.tsx:160 (session-local delete only, not a server delete), components/banner/banner-management.tsx:46 (window.confirm).

shadcn AlertDialog delete confirmations — 10 modules, NOT the 4 claimed:
app/employees/page.tsx:1133 (<AlertDialog>, title line 1136 "Delete Employee"), app/meeting-minutes/page.tsx:618 ("Are you sure?"), app/daily-log-activities/page.tsx:1174 ("Delete Daily Log Activity"), app/locations/[id]/page.tsx:827 ("Delete Location"), app/stock-history/page.tsx:357 ("Delete Stock Transaction"), components/activity-log/activity-log-table.tsx:726 ("Delete Activity Log"), components/maintenance/maintenance-record-table.tsx:499, components/maintenance/maintenance-record-detail.tsx:1160, components/maintenance/maintenance-schedule-table.tsx:385 (<AlertDialog>, title 388 "Are you sure?"), components/safety-inspection/safety-inspection-schedule-table.tsx:334 ("Delete Safety Inspection Schedule").

Primitive exists: components/ui/alert-dialog.tsx. Copy has already drifted within the AlertDialog group itself — 8 use a specific "Delete <Entity>" title, 2 use a generic "Are you sure?" (meeting-minutes:618, maintenance-schedule-table:388), so a shared component would also have to reconcile that wording.
**Problem**

Deleting a part shows an unstyled OS dialog; deleting an employee shows a themed AlertDialog. `window.confirm` is synchronous and blocking, ignores the app theme entirely, and is suppressible/no-op inside iframes and some kiosk/webview shells — an on-prem deploy risk. It also cannot show the record name in a styled, scannable way.
**Fix**

Standardize on `AlertDialog` (already the shadcn primitive in components/ui/alert-dialog.tsx, already used by 4 modules). Extract `components/common/confirm-delete-dialog.tsx` with the exact copy the AlertDialog modules already use (title, "This action cannot be undone." description, Cancel + destructive Confirm) and replace the 10 `confirm()` call sites with it, driven by a `deleteTarget` state like app/employees/page.tsx:1133 does.
**Blast radius**: 1 new file + 10 call sites. Behavior is equivalent (confirm → proceed / cancel → abort), so no product-behavior change; only the confirmation surface becomes themed and consistent. Verify by attempting a delete in each of the 10 modules as a department_admin.
**Behavior risk (owner decision)**: YES

---

## [MED] UI-4 (ui-consistency) — Two toast systems are mounted simultaneously — sonner in app/layout.tsx and the shadcn Toaster in client-layout.tsx — and 17 files still fire into the minority one
**Evidence**

app/layout.tsx:10 `import { Toaster } from "sonner"`; app/layout.tsx:93 `<Toaster position="top-right" richColors closeButton />`. components/client-layout.tsx:8 `import { Toaster } from "@/components/ui/toaster"`; rendered at :33 (login-page branch, early return at :29) and :63 (authenticated branch) — MUTUALLY EXCLUSIVE, only one mounts, so the claimed duplicate-viewport risk does not exist. components/ui/toaster.tsx:3 `import { useToast } from "@/hooks/use-toast"` (Radix stack). Recounted importers across app/ components/ hooks/ lib/ stores/: sonner = 53 files; `@/hooks/use-toast` = 17 files, minus components/ui/toaster.tsx itself = 16 real call sites (app/reports/page.tsx, app/settings/page.tsx, app/shift-details/page.tsx, components/app-sidebar.tsx, components/assets/asset-ai-analysis-dialog.tsx, components/assets/excel-import-dialog.tsx, components/employees/employee-ai-analysis-dialog.tsx, components/employees/employee-performance-report-new.tsx, components/employees/employee-performance-report.tsx, components/feedback-response-report.tsx, components/maintenance/maintenance-record-detail.tsx, components/maintenance/maintenance-record-form.tsx, components/maintenance/maintenance-record-table.tsx, components/parts-list-table.tsx, components/safety-inspection/safety-inspection-record-form.tsx, components/safety-inspection/safety-inspection-record-table-enhanced.tsx). API drift confirmed at components/parts-list-table.tsx:236-239 `toast({ title: "Part Added", description: ... })` vs sonner's `toast.success(...)` elsewhere. Additional unreported fact: components/ui/sonner.tsx has zero importers (dead file).
**Problem**

Two toast stacks render in different corners with different styling and different stacking/dismiss rules. A user deleting a part sees one visual language, and approving a stock transaction sees another. Two Toaster components are also mounted for the shadcn one (client-layout.tsx:33 and :63), so its viewport can be duplicated depending on which branch renders.
**Fix**

Standardize on sonner (49 files vs 17 — it already won). Convert the 17 `use-toast` call sites to `toast.success` / `toast.error` / `toast.message`, remove the `<Toaster />` renders at components/client-layout.tsx:33 and :63 plus the import at :8, and delete hooks/use-toast.ts + components/ui/toaster.tsx once no importers remain (verify with grep before deleting).
**Blast radius**: 17 call-site files + client-layout.tsx + 2 ui files deleted. No behavior change — every notification still fires, it just renders in one place with one style. Verify by triggering a success and an error toast in parts, employees, and maintenance.
**Behavior risk (owner decision)**: YES

---

## [MED] UI-5 (ui-consistency) — 38 local `formatDate` / `formatDateTime` / `formatTime` copies coexist with lib/date-utils.ts (only 5 importers), and they have DRIFTED — the same date renders as `05/03/2025, 14:30` in tickets and `Mar 5, 2025` in maintenance
**Evidence**

lib/date-utils.ts:6 `export function formatDate(date: string | Date, formatStr: string = 'MMM dd, yyyy')`; :24 formatTime ('HH:mm'); :42 formatDateTime ('MMM dd, yyyy HH:mm'). Importers (5 components + 1 lib re-export, verified by grep): components/ticket-records-table.tsx:23, components/calendar/calendar-event-dialog.tsx:24, components/safety-inspection/safety-inspection-record-table-enhanced.tsx:23, components/maintenance/maintenance-record-detail.tsx:30, components/daily-log-activity/daily-log-activity-records-table.tsx:18, lib/ticket-time-utils.ts:130. DRIFT PROOF: components/ticket-list-table.tsx:142-151 `date.toLocaleDateString('en-GB', {day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit'})` vs components/maintenance/maintenance-schedule-table.tsx:125-130 `new Date(dateString).toLocaleDateString("en-US", {year:"numeric", month:"short", day:"numeric"})`. RECOUNTED: 35 local definitions (not 38 — the auditor's 38 includes the 3 canonical exports in lib/date-utils.ts). Of the 35: components/maintenance/maintenance-record-detail.tsx:195 and :200 merely wrap formatDateUtil/formatDateTimeUtil with a null guard (not drift); components/maintenance/maintenance-record-table-clean.tsx:70,:78 and components/employees/employee-performance-report-new.tsx:38 sit in files with zero importers (dead). Live independent copies: ~30, spread across app/tickets/[id]/page.tsx:449, app/locations/[id]/page.tsx:237, app/employees/[id]/page.tsx:286, app/shift-details/page.tsx:613, components/ticket-report.tsx:28,:44, components/safety-inspection/safety-inspection-record-detail.tsx:181,:194,:207, components/safety-inspection/safety-inspection-schedule-detail-report.tsx:51,:59, components/safety-inspection/safety-inspection-schedule-detail.tsx:123,:131, components/safety-inspection/safety-inspection-schedule-table.tsx:74, components/common/log-tracking-tab.tsx:129, components/maintenance/maintenance-record-table.tsx:150,:158, components/maintenance/maintenance-schedule-detail.tsx:79,:87, components/maintenance/maintenance-overall-report.tsx:58, components/shift-details/shift-details-report.tsx:84,:96, components/shift-details/employee-shift-history-dialog.tsx:233,:242, components/daily-log-activity/daily-log-activity-records-table.tsx:88, components/employees/employee-performance-report.tsx:67, components/employees/employee-ai-analysis-dialog.tsx:333. Files calling toLocaleDateString directly: 40 (not 39).
**Problem**

Users see UK day-first dates in the tickets list and US month-first dates in the maintenance list on the same screen session — genuinely ambiguous for 01/02 vs 02/01. Nothing keeps the 38 copies in sync; the canonical util already exists and is being ignored.
**Fix**

Adopt lib/date-utils.ts as the single source. Decide one locale/format (recommend keeping the `MMM dd, yyyy` / `MMM dd, yyyy HH:mm` defaults already in date-utils, which is what the 5 adopters and the maintenance tables already render — the larger visual cluster). Delete the 38 local definitions and import `formatDate`/`formatDateTime`/`formatTime` instead. This DOES change the rendered string in ticket-list-table (en-GB numeric → 'MMM dd, yyyy HH:mm') — flag that one to the owner explicitly since the client accepted current behavior.
**Blast radius**: ~38 files, but each edit is a delete-local-fn + add-import. One user-visible change: the tickets list date format. Everything else converges onto what it already shows.
**Behavior risk (owner decision)**: YES

---

## [MED] UI-6 (ui-consistency) — Status/priority badge colors are re-derived in 40+ local helpers and have drifted: priority `high` is grey (`default`) in tickets but red (`destructive`) in maintenance and safety-inspection
**Evidence**

CONFIRMED cited lines: components/ticket-list-table.tsx:117-129 getPriorityColor -> critical:'destructive', high:'default', medium:'secondary', low:'outline'. components/maintenance/maintenance-schedule-table.tsx:96-104 -> critical:'destructive', high:'destructive', medium:'default', low:'secondary'. components/safety-inspection/safety-inspection-schedule-table.tsx:34-42 -> low:'secondary', medium:'default', high:'destructive', critical:'destructive'. Only 'critical' agrees across all three.

CORRECTED COUNT: 48 (not "40+" vaguely) definitions of getStatusColor/getPriorityColor/getStatusBadge/getStatusBadgeVariant/getPriorityBadgeVariant/getRiskLevelColor across 34 files in app/ + components/, verified with: grep -rEn "const get(Status|Priority|RiskLevel|Severity)(Color|Badge|Variant)" app/ components/ lib/ hooks/ | wc -l  ->  48. No shared helper exists in lib/.

NEW EVIDENCE (intra-module drift, missed by the auditor): app/tickets/[id]/page.tsx:418-427 getPriorityColor -> critical:'destructive', high:'destructive', medium:'default', low:'secondary'. This contradicts components/ticket-list-table.tsx:120 (high:'default') for the SAME ticket entity - a high-priority ticket renders grey in the list table and red on its detail page. This is the strongest single instance of the drift.

STOCK-TRANSACTIONS PAIR HAS ALREADY DRIFTED (not merely duplicated): components/stock-transactions/stock-transaction-list.tsx:162 getStatusBadgeVariant switches on status.toLowerCase() and includes cases 'in-progress' and 'rejected'; components/stock-transactions/stock-transaction-view.tsx:48 getStatusBadgeVariant does NOT lowercase and has NO 'in-progress' or 'rejected' case, so both fall through to default 'outline'. The priority mappers (list:228, view:83) are still byte-identical (urgent/high:'destructive', normal:'secondary', low:'outline'). This is the copy-paste pair that must stay in sync and demonstrably did not.

BEHAVIOR RISK: adopting the maintenance/safety mapping as canonical changes ticket-list high from grey to red - user-visible. Safe version of the fix is a pure extraction into lib/status-colors.ts that preserves each existing call site's current mapping (e.g. per-domain exports), with the question of unifying the ticket mapping raised to the owner as a separate, explicit decision.
**Problem**

A 'high' priority ticket and a 'high' priority maintenance schedule look like different severities to the same user. Color is the primary scan signal in these tables, so drift here is a correctness problem, not just polish. The stock-transactions list/view pair duplicates the same two mappers in two files with no link between them.
**Fix**

Create `lib/status-colors.ts` (matching the existing lib/ util idiom, alongside lib/date-utils.ts) exporting `getPriorityVariant(priority)`, `getStatusVariant(status)`, `getRiskLevelClasses(level)` — using the maintenance/safety mapping as canonical (2 of 3 modules already agree, and red-for-high is the semantically correct one). Replace the 40+ local helpers with imports. Merge stock-transaction-list.tsx:162/228 and stock-transaction-view.tsx:48/83 into the shared module first — they are the clearest must-stay-in-sync pair.
**Blast radius**: ~40 files. Visible change is limited to the tickets tables (priority 'high' badge grey→red, 'medium' secondary→default, 'low' outline→secondary). Flag to owner as an intentional convergence.
**Behavior risk (owner decision)**: YES

---

## [MED] UI-7 (ui-consistency) — Pagination is implemented 3 ways: 8 files import shadcn `Pagination` and each re-derives its own page-window math, 4 modules hand-roll Prev/Next with plain Buttons, and stock-transactions renders EVERY page link with no window
**Evidence**

Pagination is implemented 14 ways across 3 idioms (auditor said 12 / 3 — undercounted the hand-rolled group).

GROUP A — 8 files import shadcn Pagination primitives, each re-deriving its own page-window math. Repo-wide grep for "components/ui/pagination" returns exactly these 8, no more:
- app/tickets/page.tsx:20
- app/locations/page.tsx:31
- app/shift-details/page.tsx:44
- app/assets/page.tsx:32
- app/employees/page.tsx:48
- components/common/log-tracking-tab.tsx:16
- components/maintenance/maintenance-record-table.tsx:28
- components/stock-transactions/stock-transaction-list.tsx:64
Independent windowing implementations within this group:
- components/maintenance/maintenance-record-table.tsx:379 — Array.from({ length: Math.min(5, pagination.totalPages) }, (_, i) => {...}) with its own near-start / near-end branch logic. Most complete implementation.
- app/employees/page.tsx:228-233 — private renderPagination() that hand-builds a pages[] array and inserts its own '...' ellipsis markers.
- components/stock-transactions/stock-transaction-list.tsx:673 — NO WINDOW AT ALL: Array.from({ length: pagination.totalPages }, (_, i) => i + 1).map(...) renders one PaginationLink per page. Unbounded DOM.

GROUP B — 6 modules hand-roll pagers with plain Buttons, bypassing the shadcn primitives entirely (auditor listed only the first 4):
- app/notice-board/page.tsx:560-577 — Prev/Next Buttons around literal "Page {currentPage} of {totalPages}". No numbered links.
- app/meeting-minutes/page.tsx:530-555 — plain Buttons + its own maxPagesToShow=5 startPage/endPage computation.
- app/daily-log-activities/page.tsx:958-963 — plain Buttons, hardcoded page size 50.
- app/safety-inspection/page.tsx:330-350 — plain Buttons + its own 5-page window at :347-348 (Math.max(1, Math.min(totalPages - 4, currentPage - 2)) + i).
- components/activity-log/activity-log-table.tsx:698-716 — MISSED BY AUDITOR. "Showing A to B of C activities" + plain Previous/Next Buttons.
- components/assets/excel-import/excel-preview-table.tsx:276-297 — MISSED BY AUDITOR. Own currentPage useState, "Page X of Y", plain Prev/Next.

GROUP C — result-count strings diverge in at least 4 phrasings:
- app/assets/page.tsx:494 — "Showing {assets.length} of {totalCount} assets (Page {currentPage} of {totalPages})"
- app/locations/page.tsx:833 — "Showing A to B of {totalCount} locations"
- app/meeting-minutes/page.tsx:533 — "Showing A to B of {totalCount} results"
- app/notice-board/page.tsx:565 — "Page X of Y" only, no count.
Page size is hardcoded per call site and disagrees: 10 (locations:833, employees:995, shift-details:1166), 20 (tickets:574), 50 (daily-log:963, safety-inspection:333).

BEHAVIOR RISK (auditor did not flag): the proposed "replace all pagers" fix is not behavior-neutral. It would add numbered page links to notice-board and activity-log-table (today Prev/Next only), rewrite the assets count string, and window stock-transactions' currently-complete page-link list. Client has accepted current behavior, so the standardizing fix is an owner decision. A behavior-neutral variant exists: extract components/common/table-pagination.tsx built on the shadcn primitives with the maintenance-record-table.tsx:379 window, but keep each call site's existing count string and link mode behind props (e.g. variant: 'numbered' | 'prev-next', itemLabel, pageSize) so rendered output is unchanged. Only stock-transaction-list.tsx:673's unbounded link list is worth changing on its own merits, and that too is user-visible.
**Problem**

Pagination looks and behaves differently on every list: numbered links here, bare Prev/Next there, a result count in three phrasings or absent. stock-transaction-list.tsx:673 will render hundreds of page links once the transaction table grows — an unbounded DOM in the module that will grow fastest under SAP posting.
**Fix**

Extract `components/common/table-pagination.tsx` taking `{ currentPage, totalPages, totalCount, pageSize, onPageChange, itemLabel }`. Build it on the shadcn Pagination primitives with the 5-page sliding window from components/maintenance/maintenance-record-table.tsx:379 (the most complete existing implementation) and the `Showing A to B of C {itemLabel}` count string from app/locations/page.tsx:833. Replace all 12 pagers.
**Blast radius**: 1 new file + 12 call sites. Notice-board / meeting-minutes / daily-log / safety gain numbered page links (visual addition, not a behavior change); stock-transactions loses its unbounded link list. Verify against a >10-page parts and stock-transactions list.
**Behavior risk (owner decision)**: YES

---

## [LOW] LOW-13 (components) — 94 of 170 non-ui .tsx files break the repo's own 300-line rule; 17 exceed 1,000 lines
**Evidence**

Recounted with find+wc: components/**/*.tsx excluding components/ui = 120 files, app/**/*.tsx = 50 files (170 total). Over 300 lines: 70 components + 24 app files = 94 (55%). Over 500 lines: 64 (auditor said 65 — off by one). Over 1,000 lines: 17, exactly the list claimed — components/stock-transactions/stock-transaction-form.tsx 2121, app/parts/page.tsx 1947, app/feedback/page.tsx 1889, components/asset-edit-form.tsx 1730, app/reports/page.tsx 1565, components/maintenance/maintenance-schedule-form.tsx 1476, app/shift-details/page.tsx 1377, app/tickets/[id]/page.tsx 1324, components/assets/asset-ai-analysis-dialog.tsx 1214, components/feedback-response-report.tsx 1211, app/daily-log-activities/page.tsx 1210, components/maintenance/maintenance-record-detail.tsx 1205, app/employees/page.tsx 1175, app/locations/page.tsx 1174, components/safety-inspection/safety-inspection-schedule-form.tsx 1094, components/ticket-creation-form.tsx 1055, components/safety-inspection/safety-inspection-record-detail.tsx 1054. components/ui over 300: only chart.tsx 365 and sidebar.tsx 763. Rule source: PLAYBOOK.md:74 — "New files: pages/components have god-file history (2,000+ lines). Keep new components under ~300 lines; extract before you exceed it." Note the rule is scoped to NEW files, so the 94 legacy files are unenforced debt rather than rule violations; the gap is that nothing (no eslint max-lines, no CI check) applies the rule to new or touched files.
**Problem**

PLAYBOOK.md §6 says 'extract before you exceed 300 lines' — the rule is violated by the majority of the codebase, so it currently provides no guardrail and new files keep growing.
**Fix**

Do not attempt a blanket split. Enforce the rule going forward only (a lint rule or CI check on files CHANGED in a diff, e.g. max-lines with a grandfather list of the existing 94), and pay down the debt via NEXT-1/NEXT-4/NEXT-5, which between them account for roughly 24,000 of the offending lines. Update PLAYBOOK.md to state the rule applies to new and touched files, so it stops being aspirational.
**Blast radius**: Config/process only; no runtime code touched.
**Behavior risk (owner decision)**: no

---

## [LOW] MED-7 (components) — Search input duplicated 25 times with 4 different icon-position variants; debounce applied in only 10 of them
**Evidence**

24 absolute-positioned search-icon + padded-Input blocks across app/ and components/ (excluding the 6 non-positioned `<Search>` uses in components/ui/command.tsx:43, components/stock-transactions/stock-transaction-form.tsx:1300/1631/1883/1949, components/safety-inspection/safety-inspection-schedule-form.tsx:601).

Five rendering-distinct variants:
- A (16 sites, same rendering, two class orderings): app/asset-types/page.tsx:369, app/assets/page.tsx:351, app/assets/equipment/page.tsx:49, app/assets/facilities/page.tsx:49, app/assets/products/page.tsx:49, app/assets/tools/page.tsx:49, app/departments/page.tsx:684, app/employees/page.tsx:896, app/locations/page.tsx:785, app/maintenance/page.tsx:124, app/shift-details/page.tsx:1046, components/header.tsx:96, components/parts-list-table.tsx:247, components/stock-transactions/stock-transaction-list.tsx:375 (order: `text-muted-foreground h-4 w-4`), plus app/parts/page.tsx:387 and app/feedback/responses/page.tsx:260 (order: `h-4 w-4 text-muted-foreground`) — both MISSED by the original finding.
- B `left-2 top-2.5 h-4 w-4` (3): app/daily-log-activities/page.tsx:398, app/safety-inspection/page.tsx:171, components/safety-inspection/safety-inspection-schedule-form.tsx:1018.
- C `left-2 top-2.5 h-3 w-3` (2): app/tickets/page.tsx:434, app/parts/page.tsx:1537.
- D `text-gray-400` instead of `text-muted-foreground` (3): app/notice-board/page.tsx:469, app/meeting-minutes/page.tsx:323, components/activity-log/activity-log-table.tsx:424. Legible in dark mode, but hardcoded rather than theme-token.
- E `left-2 top-1/2 transform -translate-y-1/2 h-4 w-4` (1): components/assets/excel-import/excel-preview-table.tsx:125 — MISSED by the original finding.

Debounce reality (hooks/use-debounce.ts has exactly 10 consumer files: app/departments, app/locations, app/meeting-minutes, app/parts, app/shift-details, app/employees, app/assets/{tools,products,equipment,facilities}):
- app/tickets/page.tsx:181-187 IS debounced (inline 400 ms setTimeout + clearTimeout cleanup) — the original claim that it searches per keystroke is FALSE.
- app/notice-board/page.tsx issues no network request on typing at all; stores/notice-board-store.ts:320-330 -> filterNotices() at :338-360 filters in memory — claim FALSE.
- Genuinely un-debounced server calls: app/daily-log-activities/page.tsx:138-144 and app/safety-inspection/page.tsx:95-99, both `setTimeout(() => fetch..., 300)` with no clearTimeout, so each keystroke still fires its own request 300 ms later.

behavior_risk=true: only the 16 variant-A sites can be migrated pixel-identically. Normalising the h-3 w-3 (tickets, parts:1537), left-2 top-2.5, and text-gray-400 sites changes icon size/offset/colour on screens the client has accepted, and adding real debounce to daily-log-activities / safety-inspection changes when results appear as the user types. Those are owner decisions, not a silent refactor.
**Problem**

Three list screens have a hardcoded gray-400 icon that does not follow the theme; search icon size/offset is inconsistent across the app; half the list screens fire a request per keystroke.
**Fix**

Add components/common/search-input.tsx (Input + positioned icon + optional `debounceMs` wired to hooks/use-debounce.ts) with the majority `left-3 / h-4 w-4 / text-muted-foreground` styling. Migrate the 16 majority-variant call sites first (pixel-identical). The `text-gray-400` and `h-3 w-3` sites change appearance slightly — list them for the owner rather than silently normalising. Adding debounce where it is absent changes request timing, not rendered output, so it is safe.
**Blast radius**: 1 new component + 25 call sites, mechanical. 5 sites have a small visual delta that needs sign-off.
**Behavior risk (owner decision)**: YES

---

## [LOW] MED-8 (components) — Delete confirmation split 50/50 between shadcn AlertDialog (10 files) and native window.confirm (10 files)
**Evidence**

Native window.confirm / confirm (10 sites, all verified):
- app/notice-board/page.tsx:106 — `if (window.confirm('Are you sure you want to delete this notice? This action cannot be undone.'))`
- app/tickets/page.tsx:252 — `if (!confirm(\`Are you sure you want to delete ticket ${ticket.ticketId}? This action cannot be undone.\`))`
- app/tickets/[id]/page.tsx:399 — `if (!confirm("Are you sure you want to delete this ticket? This action cannot be undone."))`
- app/departments/page.tsx:361 — `if (window.confirm(\`Are you sure you want to delete the department "${name}"? This action cannot be undone.\`))`
- app/locations/page.tsx:450 — `if (!confirm('Are you sure you want to delete this location?')) return`
- app/parts/page.tsx:1307 — `if (!window.confirm('Are you sure you want to delete this part? This action cannot be undone.'))`
- app/shift-details/page.tsx:1304 — `if (confirm('Are you sure you want to delete this shift detail?'))`
- app/assets/page.tsx:188 — `if (confirm('Are you sure you want to delete this asset?'))`
- components/parts-list-table.tsx:160 — `if (confirm(\`Are you sure you want to delete ${partName}? This action is for the current session only.\`))`
- components/banner/banner-management.tsx:46 — `if (window.confirm(\`Are you sure you want to delete the banner message: "${text}"? ...\`))`

shadcn AlertDialog (10 files, all verified via AlertDialogAction grep): app/daily-log-activities/page.tsx, app/employees/page.tsx (title at :1136), app/locations/[id]/page.tsx, app/meeting-minutes/page.tsx, app/stock-history/page.tsx (:354-378), components/activity-log/activity-log-table.tsx (:726), components/maintenance/maintenance-record-detail.tsx, components/maintenance/maintenance-record-table.tsx, components/maintenance/maintenance-schedule-table.tsx, components/safety-inspection/safety-inspection-schedule-table.tsx.

Split is exactly 50/50 (10/10). "This action cannot be undone." appears in 6 of the 10 confirm() strings. No shared confirm component exists (components/common/ = animated-banner.tsx, duplication-dialog.tsx, log-tracking-tab.tsx).

BEHAVIOR RISK: converting the 10 window.confirm sites to an in-app dialog replaces an OS-chrome modal with a styled one — directly user-visible, and app/locations/page.tsx:450 additionally changes the blocking-return control flow. The client has accepted current behavior, so this batch is an owner decision, not a refactor. Even the "safe" AlertDialog batch is not zero-diff: stock-history and employees carry bespoke descriptions, labels and destructive styling that a naive {title, description} wrapper would silently flatten.
**Problem**

Deleting a part shows an OS-chrome browser dialog; deleting a maintenance record shows a styled in-app dialog. The native confirm() path also can't show a loading/error state, so a failed delete gives no feedback beyond a toast.
**Fix**

Add components/common/confirm-dialog.tsx wrapping AlertDialog with {title, description, confirmLabel, onConfirm, isPending}. Adopt it for the 10 AlertDialog sites first (identical markup, no visual change). Converting the 10 window.confirm sites to it IS a visible change (browser dialog → in-app dialog) — the client has accepted the current behavior, so that batch needs an owner ruling before it ships.
**Blast radius**: 1 new component; 10 sites migrate with no visual change, 10 sites need approval. No data-flow change — the confirm callback bodies are untouched.
**Behavior risk (owner decision)**: YES

---

## [LOW] DOCS-10 (docs-truth) — CRITICAL_FIXES_PLAN's 'remaining work' section is closed work, and its findings anchor to a deleted file with no historical marker
**Evidence**

docs/CRITICAL_FIXES_PLAN.md:21 — "**Remaining (C8 UI only):** `components/stock-transactions/stock-transaction-form.tsx` (1,964-line god-component) builds transfers on source/destination **locations** ... Deferred deliberately". Refuted by reality: `wc -l components/stock-transactions/stock-transaction-form.tsx` = 2121, and the file already has the dept selectors the line says it needs — `sourceDepartment: z.string()` (:102), `destinationDepartment: z.string()` (:105), cross-field refine (:263, :273), defaults (:340-341). HANDOFF.md:42 "Transfer-form UI: DONE, browser-verified (22/22 Playwright checks)" and HANDOFF.md:84 "~~Transfer-form UI~~ DONE (12 Jul, browser-verified with Playwright — 22/22 checks)".
Deleted-file anchors with no historical marker: docs/CRITICAL_FIXES_PLAN.md:50 (`lib/inventory-service.ts:207-215`), :51 (`lib/inventory-service.ts:335`), :60 (`reverseInventoryUpdates`, `lib/inventory-service.ts:643-650`). `ls lib/inventory-service.ts` → "No such file or directory"; live path is lib/inventory-db.ts. `grep -n "deleted\|historical\|DELETE" docs/CRITICAL_FIXES_PLAN.md` → only :170 (unrelated dead-code deletion); no marker. Contrast PLAYBOOK.md:57 "`lib/inventory-service.ts` was DELETED (10 Jul 2026 atomicity campaign)..." and docs/sap-integration/PLAN.md:52 "Live inventory path — `applyInventoryForTransaction` (was `processEnhancedInventoryUpdates` in the now-DELETED `lib/inventory-service.ts`)".
Counts (recounted): `ls *.md | wc -l` = 9, vs PLAYBOOK.md:11 "Ignore the ~30 other root `*.md` files". Dirty-file drift: PLAYBOOK.md:82 "142 dirty files", docs/CRITICAL_FIXES_PLAN.md:39 "~146 dirty files", HANDOFF.md:4 "~150 pre-existing dirty files" — actual `git status --porcelain | wc -l` = 238, so all three numbers are stale; drop the number rather than pick one.
**Problem**

Someone auditing what is left of the critical-fixes campaign reads :21 and believes cross-department transfers still cannot be created from the UI — the single highest-value user-facing outcome of the last session — and may rebuild it. The un-marked inventory-service anchors compound the DOCS-4 problem: three docs now cite line numbers in a file that cannot be opened.
**Fix**

Replace docs/CRITICAL_FIXES_PLAN.md:21 with a DONE line pointing at HANDOFF.md:84 and the Playwright verification. Add one sentence above §2: 'N1-N3 anchors reference lib/inventory-service.ts, deleted 10 Jul 2026; they are the historical record of why the rewrite happened, not current code.' Fix PLAYBOOK.md:11's '~30 root *.md files' to 9 and pick one dirty-file count (or drop the number).
**Blast radius**: Two docs, ~4 lines. No code.
**Behavior risk (owner decision)**: no

---

## [LOW] DOCS-8 (docs-truth) — Every quantitative claim in AUDIT_FINDINGS Phase 2/4 has drifted; one cites a file path that does not exist
**Evidence**

Recounted 12 Jul against the working tree. AUDIT_FINDINGS.md:107 (2.1) "103 of 117 routes" -> 106 of 111 route.ts files under app/api. :111 (2.2) "SERVER_BASE_URL redeclared in 56 files" -> 45 `const SERVER_BASE_URL` declarations across app/ + lib/ (52 files reference the name). :122 (2.4) "~89 raw fetch() (24 stores, 26 components, 39 pages)" -> 79 total: 24 stores, 25 components, 30 in app/ outside app/api; the 3 stray clients it names are real (lib/assets-api.ts 8, lib/tickets-api.ts 14, lib/dashboard-api.ts 1 raw fetch). :177 (4.2) "React Query in 6 files" -> exactly 6, correct; stores/departments-store.ts and stores/shift-details-store.ts have 0 importers, correct. :182 (4.3) app/parts/page.tsx = 1,947 lines (doc says 2,024); components/stock-transactions/stock-transaction-form.tsx = 2,121 lines (doc says 1,964) — it grew 157 lines during the 12 Jul transfer-UI fix, i.e. the flagged god component is getting worse and the doc hides it. :194 (4.5) cites `components/activity-log-table.tsx`, which does not exist; the file is components/activity-log/activity-log-table.tsx (its "1 React.memo in the codebase" is still exactly right). :202 cross-cutting "zod is installed but imported nowhere" is false — zod is imported in components/notice-board/notice-board-form.tsx, components/stock-transactions/stock-transaction-form.tsx, components/banner/banner-form.tsx; the accurate statement is "zero API-side input validation; zod is used only in 3 client forms". :138 (3.2) still cites stores/safety-inspection-store.ts:440 and stores/daily-log-activities-store.ts:440 requesting limit=10000 -> 0 occurrences remain in app/, components/, stores/ (Pass 2 replaced them; lib/fetch-all-pages.ts is imported by 21 files, capPageSize appears in 27 files). The two residues 3.2's STATUS line already names are genuinely open: the unbounded linkedAssets[] is still projected per row at app/api/parts/route.ts:97, and the global.gc()/--expose-gc half. Fix is documentation-only: re-measure 2.1/2.2/2.4/4.3, correct the 4.5 path, restate the zod bullet, and strike the dead limit=10000 evidence from 3.2. No code path changes, no user-visible behavior risk.
**Problem**

Phase 2 is the next scheduled block of work (HANDOFF.md:83) and every number sizing it is wrong, one file path is unresolvable, and one 'nobody uses zod' claim is false — so the first thing the next engineer does is re-count everything, or worse, scopes the withAuth/config refactor off numbers that are 10-25% off. The stock-transaction-form growth is the signal that matters and is invisible: the file the audit flags as a god component got bigger, not smaller.
**Fix**

Re-measure and update the counts in AUDIT_FINDINGS 2.1, 2.2, 2.4, 4.2, 4.3, 4.5 and the cross-cutting zod bullet; fix the 4.5 path to components/activity-log/activity-log-table.tsx; strike the limit=10000 evidence from 3.2 (Pass 2 killed it) leaving only the two genuinely-open residues that item already names (linkedAssets projection — still shipped per row at app/api/parts/route.ts:97 — and the global.gc half). Re-state the zod item as 'zero API-side input validation; zod is used only in 3 client forms'.
**Blast radius**: AUDIT_FINDINGS.md only. No code. Cheap to do and it is the input to the next work block.
**Behavior risk (owner decision)**: no

---

## [LOW] NEXT-9 (express) — index.ts hardcodes a stale hand-maintained route inventory in two places, one of which advertises a route that does not exist
**Evidence**

server/src/index.ts:26 imports `stockTransactionRoutes` but the 16 mounts at index.ts:290-305 never `app.use` it. Despite that, index.ts:330 advertises `stock_transactions: '/api/stock-transactions'` in the root `/` response. Two more hand-maintained inventories duplicate the same information and are also stale: the 404 handler's `availableRoutes` array (index.ts:343-401, 58 route strings) lists nothing for the 9 mounted routers parts, chat, media, tickets, locations, meeting-minutes, daily-log-activities, profile, settings; and `startServer()` prints 51 per-endpoint `console.log` lines (index.ts:565-616) enumerating the same routes a third time. None of the three is derived from the Express router stack. `availableRoutes` has zero consumers anywhere in app/, lib/, components/, hooks/ or server/src (grep). Safe fix: drop the `stock_transactions` key at index.ts:330, delete the `availableRoutes` array (the 404 already returns `Route ${req.originalUrl} not found` on index.ts:342), and delete the 51 endpoint console.log lines, keeping the existing `Server running on port` line.
**Problem**

Three hand-maintained copies of the route inventory, already wrong (the stock-transactions entry is fiction). They cost real edit time on every route change and actively mislead anyone probing the API or reading a 404 — a client integrator following index.ts:330 would call an endpoint that 404s.
**Fix**

Stop hand-maintaining the inventory. Remove the `availableRoutes` array from the 404 handler (a 404 should state the path was not found, which index.ts already does on the line above it) and remove the ~50 per-endpoint startup console.log lines in favor of the single 'Server running on port' line already present. Correct or delete the stock_transactions entry at index.ts:330. If a discoverable route list is wanted, derive it from the router stack rather than retyping it.
**Blast radius**: server/src/index.ts only — roughly 110 lines of deletions in the 404 handler and startup logger. No route, controller, or model change. The only observable difference is a smaller 404 body and quieter startup logs.
**Behavior risk (owner decision)**: no

---

## [LOW] NEXT-10 (next-api) — Nine route files still type params synchronously and read them without await — works on Next 15, breaks on Next 16, and two files contradict themselves
**Evidence**

19 sync handler signatures across 10 files (not 9). app/api/meeting-minutes/[id]/route.ts:8, :84, :200 (sync reads at :11, :87, :203); app/api/departments/[id]/route.ts:8, :96, :162 (reads at :29, :117, :165); app/api/maintenance/[id]/route.ts:10, :61, :177, :269; app/api/maintenance/records/[id]/route.ts:11, :124, :189; app/api/maintenance/records/[id]/verify/route.ts:9; app/api/maintenance/records/schedule/[scheduleId]/route.ts:11; app/api/daily-log-activities/assets/department/[departmentId]/route.ts:58; app/api/employees/[id]/work-history/route.ts:6 (read at :17); app/api/performance/[employeeId]/route.ts:62 (read at :74); app/api/maintenance/schedules/[id]/route.ts:348 (read at :351 — the finding cited :351 as the signature line, it is the read line). Counts recounted: 51 route.ts files under a dynamic segment; 43 contain `params: Promise`; the 2 mixed files (performance/[employeeId] awaits at :22/:137/:497; maintenance/schedules/[id] awaits at :14/:93) appear in both sets. next.config.mjs:8 `ignoreBuildErrors: true` confirms the type error is suppressed. Fix is a pure type/await conversion with identical Next 15 semantics — no user-visible behavior change, so it does not touch the client-accepted-behavior lock.
**Problem**

Next 15 still supports the sync access with a deprecation warning, so this is invisible today — and `ignoreBuildErrors: true` (NEXT-1) suppresses the type error that would otherwise flag it. On the Next 16 upgrade these 19 handlers break at runtime, and because they are scattered across maintenance, meeting-minutes, departments, performance and employees, the breakage will look like five unrelated regressions rather than one migration miss. The two self-contradicting files prove this is unfinished migration, not a deliberate choice.
**Fix**

Convert all 19 signatures to `{ params }: { params: Promise<{ id: string }> }` and every read to `const { id } = await params`, matching the 43 files that already do it (PLAYBOOK §1 names this as a known version trap). Start with the two self-contradicting files, since they demonstrate the pattern already lives inside them. Once NEXT-1's typecheck gate is on, Next's own generated route types will prevent this from reappearing.
**Blast radius**: 9 files, 19 handler signatures, 19 read sites. Behavior-preserving on Next 15 (awaiting an already-resolved value is a no-op) and required for Next 16. No consumer impact.
**Behavior risk (owner decision)**: no

---

## [LOW] NEXT-13 (next-api) — The Next-direct-to-Mongo pattern is internally split between Mongoose models and the raw driver, with four files using both at once
**Evidence**

Counts confirmed by recount over app/api/**/route.ts: 26 files import '@/models/...', 31 call db.collection(...), exactly 4 do both — app/api/tickets/route.ts (import Ticket at line 6; db.collection('assets') at line 21), app/api/tickets/[id]/route.ts (line 4 / lines 62, 282), app/api/tickets/[id]/status/route.ts (line 4 / line 170), app/api/employees/[id]/details/route.ts (line 3 / lines 74, 104, 134, 173). Both entry points are first-class in lib/mongodb.ts: connectToDatabase at line 64, connectDB default export at line 87.

CORRECTION: models/ contains no Asset, DailyLogActivity, Maintenance, or SafetyInspection model (ls models/ = BannerMessage, Counter, Employee, Feedback, InventoryHistory, Location, LogTracking, MaintenanceChecklistData, Part, Performance, StockTransaction, Ticket, User). Every raw call in the 4 cited files targets a model-less collection except employees/[id]/details/route.ts:104 (db.collection('tickets')), and all of them are reads. The only raw-driver WRITE in app/api to a collection that has a model — i.e. the only place validation/defaults/hooks are actually bypassed — is app/api/departments/route.ts:130: `await db.collection('employees').insertOne(employeeData)` against models/Employee.ts.

BEHAVIOR RISK: the proposed fix is not behavior-neutral. Reading `assets` (or `tickets`) through a Mongoose model instead of the raw driver hydrates the document against a schema and drops undeclared fields; the tickets routes read loose fields (asset.assetName || asset.name, asset.serialNo || asset.assetTag, asset.statusText || asset.status), so a model-mediated read can change API payloads the client has accepted. Routing departments/route.ts:130 through the Employee model would additionally fire pre-save hooks that the current raw insert skips. Any migration here is an owner decision, not a silent refactor. The safe, behavior-neutral half of the fix is documentation only: write the rule in PLAYBOOK §5 (collections with a model in models/ go through the model; db.collection() is for the model-less collections — assets, departments, dailylogactivities, meetingminutes, safetyinspection*, employeeovertime, employeeleaves, activitylogs, userNotificationStates) and note departments/route.ts:130 and employees/[id]/details/route.ts:104 as the two known violations.
**Problem**

The two idioms have different guarantees, and the difference is not documented anywhere: model reads/writes run schema validation, defaults, and pre-save hooks; `db.collection()` reads/writes bypass all of them. In app/api/tickets/route.ts a write through the Ticket model is validated while a read of the assets collection through the raw driver is not, in the same request. A developer copying the wrong neighbour silently opts out of validation — which is how a route ends up writing a document the model would have rejected. This is not the fourth serving pattern the brief forbids proposing (it is inside the existing Next-to-Mongo pattern), but it is an undocumented fork within it, and it interacts badly with NEXT-3: a stripped inline schema and a raw-driver write are indistinguishable from the outside.
**Fix**

Do not consolidate wholesale — that is a large, risky sweep with no user-visible payoff. Instead, write the rule down and enforce it going forward: any collection that has a model in models/ must be accessed through that model, and `db.collection()` is reserved for collections with no model (a list worth enumerating in PLAYBOOK §5). Fix only the four both-idioms files, since they are where a reader is most likely to be misled: in app/api/tickets/*, the assets lookups should go through a model or through a shared lib/ helper rather than a raw collection handle inside a route-private function. Treat the remaining 31 raw-driver routes as legacy-but-consistent and migrate them opportunistically when they are touched for other reasons.
**Blast radius**: Documentation plus 4 route files. The tickets fix touches the three tickets routes and employees/[id]/details; each is a read path, so the change is observable only if the raw-driver read was relying on a field the model omits — verify the model covers every field read before switching (models/Ticket.ts exists; there is no Asset model in models/, so the assets lookups may need to stay on the raw driver and simply be extracted to a shared helper instead).
**Behavior risk (owner decision)**: YES

---

## [LOW] NEXT-8 (next-api) — Five distinct pagination shapes are returned by list endpoints, and reports/route.ts consumes them all through one reader that survives on coincidence
**Evidence**

Shape 1 (currentPage, totalPages, totalCount, hasNext, hasPrevious) — 9 Next routes, all verified: app/api/tickets/route.ts:196-202, app/api/meeting-minutes/route.ts:111-117, app/api/departments/route.ts:53-59, app/api/feedback/route.ts:161-167, app/api/locations/route.ts:167-173, app/api/performance/route.ts:71-77, app/api/shift-details/route.ts:131-137, app/api/stock-transactions/route.ts:152-158, app/api/safety-inspection/records/schedule/[scheduleId]/route.ts:65-71.
Shape 2 (hasPrev instead of hasPrevious): app/api/daily-log-activities/route.ts:145-151.
Shape 3 (currentPage, totalPages, totalItems, itemsPerPage — no hasNext/hasPrevious): app/api/parts/route.ts:126-131.
Shape 4 (shape 1 + limit): app/api/parts/[id]/inventory/route.ts:227-234, app/api/shift-details/employee/[identifier]/route.ts:193-200.
Shape 5 (page, limit, total, totalPages, hasNext, hasPrev): app/api/activity-logs/route.ts:264-271.
Express tier is NOT drifted — it emits shape 1 uniformly: server/src/controllers/assetController.ts:154-160, maintenanceController.ts:117-123 and :407-413, ticketController.ts:117-121 and :723-727, stockTransactionController.ts:151-155, shiftDetailController.ts:96-100.
Cross-shape coupling: app/api/reports/route.ts:153-163 (fetchAllInternal) reads body?.data?.pagination?.totalPages ?? 1 and is called at :193 (/api/maintenance?type=records, Express shape 1), :198 (/api/tickets, shape 1), :203 (/api/assets, Express shape 1), :208 (/api/parts, shape 3), :234 (/api/stock-transactions, shape 1), :246 (/api/maintenance?type=schedules, shape 1) — two shapes, not three. totalPages is the only key common to both, so the page-walker works today but the ?? 1 fallback would silently truncate a report to page 1 on any future key rename, with no error.
Consumers are each already shape-matched (no live breakage): components/activity-log/activity-log-table.tsx:705 (hasPrev), components/stock-transactions/stock-transaction-list.tsx:669 and components/maintenance/maintenance-record-table.tsx:370-374 (hasPrevious), components/parts/inventory-history-dialog.tsx:191 (hasPrevious + totalCount), hooks/use-query.ts:77 (totalPages ?? 1), and an existing adapter at stores/safety-inspection-store.ts:396 (hasPrev: pagination.hasPrevious). No consumer anywhere reads /api/parts's totalItems or itemsPerPage.
The helper module the fix would extend already exists and is imported by 11 routes: lib/pagination.ts (capPageSize, resolvePagination, MAX_PAGE_SIZE) — mirrored by server/src/utils/pagination.ts.
**Problem**

PLAYBOOK §6 already names this ("three shapes exist — never invent a fourth") and there are now five. reports/route.ts's page-walker works only because `totalPages` happens to be the one key all five shapes share; it has a `?? 1` fallback that would silently truncate a report to page 1 if any endpoint's shape drifted again — a wrong report with no error. Any UI consumer reading `pagination.hasPrevious` gets undefined from /api/parts (shape 3) and /api/daily-log-activities (shape 2), and any consumer reading `pagination.totalCount` gets undefined from /api/parts and /api/activity-logs.
**Fix**

Pick shape 1 as canonical (9 endpoints already emit it, the largest cluster) and export a `buildPagination(page, limit, totalCount)` helper from the existing lib/pagination.ts — the module 11 routes already import for capPageSize, so no new pattern. Migrate the four outliers (daily-log-activities, parts, parts/[id]/inventory, shift-details/employee/[identifier], activity-logs) to emit shape 1, adding rather than removing keys where a consumer might depend on the old ones (e.g. keep `totalItems` alongside `totalCount` on /api/parts for one release if a store reads it — grep each consumer first). Fill PLAYBOOK's open TODO ("pick the canonical pagination shape for new endpoints") with the answer once chosen.
**Blast radius**: 5 route files emit the change; consumers of those five endpoints (stores/hooks and reports/route.ts) must be grepped per-endpoint before the outlier keys are dropped. Purely additive migration (add canonical keys, retain old ones) is zero-risk; the removal step is a second, separate pass.
**Behavior risk (owner decision)**: YES

---

## [LOW] NEXT-9 (next-api) — Four distinct error-envelope shapes and one route with no envelope at all, so clients cannot handle failures uniformly
**Evidence**

Success envelope: 71 of 111 files under app/api emit `success: true` (verified by grep -rl). Error shapes, all re-verified by reading:
(a) {success:false, message} — ~795 of the 805 total `success: false` occurrences in app/api (auditor's "701" is wrong).
(b) {success:false, error} — exactly 5: app/api/notifications/critical-alerts/route.ts:174; app/api/notifications/user-state/route.ts:21, 46, 56, 89.
(c) {success:false, message, error, details} — app/api/stock-transactions/route.ts:306-311 (error:'VALIDATION_ERROR', details: string[]) and 315-318 (error:'DUPLICATE_ERROR', no details).
(d) {success:false, message, code} — app/api/reports/route.ts:19-26, code:'NO_TOKEN'.
(e) {success:false, message, missingFields, receivedData} — app/api/daily-log-activities/[id]/duplicate/route.ts:230-241 (auditor omitted receivedData).
No envelope at all: app/api/notice-board/[id]/route.ts:81 and :214 return bare {error:'Unauthorized'} (401); :91 and :224 return bare {error:'Insufficient permissions'} (403). These four are the ONLY bare-{error} returns in the entire app/api tree.
Counter-evidence to the stated problem: lib/api.ts:30-38 already is the single shared error handler and already absorbs all five shapes — `const baseMessage = errorData.message || \`HTTP error! status: ${response.status}\`` plus an existing `errorData.details` array append. No consumer today reads `error`, `code`, `missingFields`, or `receivedData`; they are dead keys, not a broken contract. Every store/hook reads only `response.message` (e.g. stores/notice-board-store.ts:76,103,138,180,213,253,280).
Behavior-risk evidence: because notice-board's four returns carry no `message`, the user currently sees "HTTP error! status: 401/403"; normalizing them changes the visible toast string. Same for the 5 shape-(b) sites.
**Problem**

A shared client error handler cannot exist: it must probe for `message`, then `error`, then `details`, then `code`, and tolerate the two notice-board responses that carry none of the envelope. The four discriminator keys (`error`, `code`, `details`, `missingFields`) each appear at exactly one or two sites, so they are not a designed error taxonomy — they are four independent one-offs. Fixing this is a precondition for surfacing SAP posting failures coherently, since those will need a machine-readable code and the tier currently has no place to put one.
**Fix**

Define the envelope once in lib/ as `ok(data, message)` and `fail(message, status, opts?)` where opts carries an optional machine-readable `code` and optional `details`. Fold shapes (b), (c), (d) and the missingFields case into it — they are all expressible as `fail(message, status, { code, details })`. Convert the four bare-`{error}` returns in app/api/notice-board/[id]/route.ts to the canonical shape. Wire the helpers into NEXT-7's withAuth wrapper so the 401 and 500 paths emit them by construction rather than by discipline. Leave app/api/auth-disabled/route.ts alone — NextAuth owns its own response format.
**Blast radius**: Adding the helpers is 1 new lib file. The only behavior-changing edits are the 4 notice-board returns (which gain a `success: false` key — additive, and any client currently checking `.error` still finds it if retained) and feedback/route.ts gaining a `message`. The 701-site conversion to `ok()`/`fail()` is cosmetic and can ride along with the NEXT-7 module-by-module migration rather than as a separate sweep.
**Behavior risk (owner decision)**: YES

---

## [LOW] NEXT-2 (state-data) — Dashboard cache invalidation is a dead no-op: two competing dashboard data layers, so the dashboard is stale after every employee mutation
**Evidence**

Dead code, not a freshness bug. hooks/use-employees-query.ts:4 imports dashboardKeys; :94 (create), :122 (update), :149 (delete) invalidate dashboardKeys.stats(). Grep across all .ts/.tsx (excluding node_modules) for useDashboardStats|useDashboardActivities|useInvalidateDashboard yields zero consumers outside hooks/use-dashboard-query.ts:12,22,32 — so those queries are never mounted and the invalidations are no-ops. The real dashboard is Zustand: app/page.tsx:7 imports useDashboardStore, :270 destructures it; stores/dashboard-store.ts:110-113 raw-fetches /api/dashboard/stats, /activities, /kpis. But it is NOT uncached-until-reload: stores/dashboard-store.ts initializeData applies a 1-minute staleness check before refetching, and app/page.tsx:275-297 refetches on mount and auto-refreshes via setInterval every 2 minutes (forceRefresh), with a manual refresh at :331. Practical impact of the no-op invalidation: employee counts can lag up to ~1-2 minutes, not indefinitely. Additional refutation of the fix: hooks/use-dashboard-query.ts (37 lines) exposes only stats + activities; lib/dashboard-api.ts exports no KPI fetcher, so migrating app/page.tsx to it would silently drop the kpiMetrics section and the 2-minute auto-refresh — user-visible, so it is an owner decision. Behavior-neutral cleanup: delete hooks/use-dashboard-query.ts and the three dashboardKeys.stats() invalidations plus the import at hooks/use-employees-query.ts:4.
**Problem**

Invalidating a React Query key nobody reads does nothing. Creating, editing, or deleting an employee leaves the dashboard's employee counts stale until a full page reload. The invalidation calls give a false impression the cache is wired up. hooks/use-dashboard-query.ts (37 lines) is dead code that exists solely to export a key factory used for a no-op.
**Fix**

Pick one dashboard data layer. Consistent with the repo's own proven pattern (hooks/use-departments.ts, React Query, 16 consumers): migrate app/page.tsx off `useDashboardStore` onto `useDashboardStats()`/`useDashboardActivities()` from hooks/use-dashboard-query.ts, then delete stores/dashboard-store.ts (266 LOC). The three existing `invalidateQueries(dashboardKeys.stats())` calls then start working for free — no new invalidation code needed. This is a data-freshness fix, not a UI change: same numbers, just refreshed.
**Blast radius**: 2 files changed (app/page.tsx, hooks/use-dashboard-query.ts), 1 file deleted (stores/dashboard-store.ts, its only consumer is app/page.tsx). Kills 3 raw fetches and 1 localStorage token read (stores/dashboard-store.ts:99). Low risk — dashboard-store has exactly one consumer.
**Behavior risk (owner decision)**: YES

---

## [LOW] NEXT-5 (state-data) — 15 dual entity[]+filteredEntity[] shadow arrays across 12 stores; 4 have ZERO readers and exist only to be corrupted by NEXT-1
**Evidence**

13 shadow arrays across 11 stores (verified declarations): stores/assets-store.ts:60 (filteredAssets), stores/daily-log-activities-store.ts:19 (filteredActivities), stores/departments-store.ts:29 (filteredDepartments), stores/employees-store.ts:14 (filteredEmployees), stores/locations-store.ts:11 (filteredLocations), stores/maintenance-store.ts:39,40 (filteredSchedules, filteredRecords), stores/notice-board-store.ts:20 (filteredNotices), stores/parts-store.ts:11 (filteredParts), stores/safety-inspection-store.ts:44,45 (filteredSchedules, filteredRecords), stores/shift-details-store.ts:12 (filteredShiftDetails), stores/stock-transactions-store.ts:17 (filteredTransactions).

ZERO UI readers — 7, not 4: filteredParts, filteredLocations, filteredEmployees (parts-/locations-/employees-store's only consumer is components/stock-transactions/stock-transaction-form.tsx, which reads the plain arrays; the `filteredParts`/`filteredEmployees`/`filteredAssets` names at stock-transaction-form.tsx:317-319 are local `useState`, and app/parts/page.tsx:945 + app/locations/page.tsx:280 are local `.filter()` values), filteredShiftDetails and filteredDepartments (stores/shift-details-store.ts and stores/departments-store.ts have NO importer anywhere — app/departments/page.tsx:89 is a local useMemo over React Query data), filteredActivities (no hit in app/ or components/), and filteredAssets (no hit in app/assets/*; app/assets/page.tsx destructures only `assets` + pagination — the auditor's app/assets/page.tsx:87 citation is `hasNext,`, not a read).

ACTUALLY READ — 6, not 5: maintenance filteredSchedules/filteredRecords (app/maintenance/page.tsx:27,28; components/maintenance/maintenance-overall-report.tsx:19), safety-inspection filteredSchedules/filteredRecords (app/safety-inspection/page.tsx:24,25), filteredNotices (app/notice-board/page.tsx:59), filteredTransactions (components/stock-transactions/stock-transaction-list.tsx:90).

Re-derive discipline currently holds: maintenance-store.ts:95,139,163,257,264,271,277,452 and notice-board-store.ts:73,133,175,208,248,324 all call filterX() after each mutation. No stale-render bug is currently demonstrable.

Safe scope: delete the 7 zero-reader arrays (and consider deleting the 2 fully dead stores outright). Do not rewrite the 6 read arrays into consumer useMemo without owner sign-off — it changes when filtering applies.
**Problem**

Every mutation must remember to re-derive the shadow array; forgetting (or doing it inside a set() — NEXT-1) leaves the rendered list stale while the source array is correct, which is the hardest version of this bug to spot. Four of the arrays are pure dead weight: computed, kept in sync, corrupted by NEXT-1, and never rendered. The source of truth is duplicated in memory for no benefit.
**Fix**

Delete the shadow arrays. Keep only the source array plus the filter criteria in state, and derive the list in the consumer with `useMemo` — the same thing app/parts/page.tsx:945 and app/locations/page.tsx:280 already do locally, so the pattern is established in this repo. Start with the 4 zero-reader arrays (parts, locations, employees, shift-details): deleting those is provably behavior-neutral because nothing renders them. The 5 read ones fall out naturally during the NEXT-3 migration.
**Blast radius**: Phase 1 (zero-reader arrays): 4 store files, no consumer changes, behavior-neutral by construction. Phase 2 (read arrays): 5 stores + their consumers (app/maintenance/page.tsx, app/safety-inspection/page.tsx, app/notice-board/page.tsx, components/stock-transactions/stock-transaction-list.tsx, app/assets/page.tsx) — do these as part of NEXT-3, not separately.
**Behavior risk (owner decision)**: YES

---

## [LOW] NEXT-8 (state-data) — React Query is used in 5 files with 4 competing queryKey factories and one hand-written inline key; invalidation exists only inside React Query and never crosses into Zustand
**Evidence**

VERIFIED: 4 key factories — departmentKeys (hooks/use-departments.ts:6-13), employeeKeys (hooks/use-employees-query.ts:8-16), dashboardKeys (hooks/use-dashboard-query.ts:5-9), queryKeys (hooks/use-query.ts:166-188). React Query is imported in 6 files, not 5: components/query-provider.tsx, hooks/use-departments.ts, hooks/use-employees-query.ts, hooks/use-dashboard-query.ts, hooks/use-query.ts, components/shift-details/employee-shift-history-dialog.tsx.

CORRECTION 1 — factories ARE cross-imported, contradicting "none shared": hooks/use-employees-query.ts:3-4 `import { departmentKeys } from '@/hooks/use-departments'; import { dashboardKeys } from '@/hooks/use-dashboard-query';` and invalidates all three at lines 86-94 / 114-122 / 138-149. What is missing is a single registry file, not cross-module invalidation.

CORRECTION 2 — `queryKeys` (hooks/use-query.ts:166) is DEAD CODE. Its only importer, app/shift-details/page.tsx:27, never dereferences it (`grep -n "queryKeys\." app/shift-details/page.tsx` returns nothing). Its `departments*` entries duplicate departmentKeys with a drifted filter shape (`['departments','list', filters]` vs `[...lists(), { filters }]`), but nothing calls them, so this drift is inert.

CORRECTION 3 — there are at least TWO hand-written inline keys, not one: components/shift-details/employee-shift-history-dialog.tsx:115 `queryKey: ['employee-shift-history', employeeId, filters]`, and app/shift-details/page.tsx:229 `[['shift-details', 'list'], ['shift-details', 'stats']]` passed straight into useCreateMutation (same pattern at the useUpdateMutation/useDeleteMutation calls, lines 272 and 300).

CONFIRMED — zero cross-system invalidation: `grep -rn "invalidateQueries\|queryClient" stores/` returns 0 matches across all 21 stores in stores/ (activity-log, assets, auth, banner, calendar, chat, daily-log-activities, dashboard, departments, employees, locations, maintenance, meeting-minutes, navigation, notice-board, notification, parts, safety-inspection, settings, shift-details, stock-transactions). Stores hand-splice local arrays, so store writes are invisible to the React Query cache and vice versa. This is the mechanism behind NEXT-2 and should be reported there, not double-counted here.

SCOPE — React Query's live consumer surface is 2 pages (app/employees/page.tsx, app/shift-details/page.tsx) plus 16 importers of use-departments. Fix (one lib/query-keys.ts re-exporting the existing factories unchanged, delete the dead `queryKeys`, move the 2 inline keys onto factories) is pure structure: identical key arrays, no request/response change, no user-visible behavior change.
**Problem**

The two state systems cannot see each other's writes. Creating an employee via React Query correctly invalidates employeeKeys and departmentKeys, but a maintenance record created via useMaintenanceStore cannot invalidate anything, and the dashboard (Zustand) never hears about either — which is the concrete mechanism behind NEXT-2. The inline key at employee-shift-history-dialog.tsx:115 is permanently un-invalidatable. As more modules migrate, a 5th key factory will be added unless a registry exists.
**Fix**

Create ONE `lib/query-keys.ts` exporting the key factory per entity, re-export the 4 existing factories from it unchanged (departmentKeys, employeeKeys, dashboardKeys, queryKeys) so nothing breaks, and have the NEXT-3 entity factory generate new entities' keys into the same registry. Move employee-shift-history-dialog.tsx:115 onto a factory key. This is the prerequisite that makes NEXT-3's automatic invalidation actually reach across modules.
**Blast radius**: 1 new file + 5 files re-pointed to it (imports only, same key values, so cache behavior is byte-identical). components/shift-details/employee-shift-history-dialog.tsx is the only real change. Zero behavior change if the key arrays are preserved exactly.
**Behavior risk (owner decision)**: no

---

## [LOW] UI-11 (ui-consistency) — Four loading idioms and three empty-state idioms for the same list-is-loading / list-is-empty moment
**Evidence**

LOADING — five idioms for the same list-is-loading moment, plus two tables with none:

(1) `<LoadingSpinner/>` inside a gradient Card (identical inline style object in both):
  - components/maintenance/maintenance-record-table.tsx:173-187
  - components/maintenance/maintenance-schedule-table.tsx:137-151

(2) `<LoadingSpinner/>` inside a bare div, no Card:
  - components/daily-log-activity/daily-log-activity-records-table.tsx:110-115 (`<div className="flex items-center justify-center p-6">`)

(3) Hand-rolled `animate-pulse` divs (NOT the shadcn Skeleton component — none of these files import components/ui/skeleton):
  - components/safety-inspection/safety-inspection-schedule-table.tsx:132-135 (`<div key={i} className="h-16 bg-muted animate-pulse rounded" />` x5)
  - app/employees/page.tsx:546-554
  - app/shift-details/page.tsx:627-635
  - app/departments/page.tsx:377-385

(4) The actual shadcn `<Skeleton>` component:
  - components/stock-transactions/stock-transaction-list.tsx:328-333 (`<Skeleton key={i} className="h-16 w-full" />` x5). NOTE: this is an early return that unmounts the entire Card — it does NOT keep the TableHeader mounted, contrary to the original finding's claim.

(5) Hand-rolled CSS border-circle spinner, `animate-spin rounded-full h-8 w-8 border-b-2 border-primary`:
  - app/assets/page.tsx:502 (with a "Loading assets..." caption)
  - components/activity-log/activity-log-table.tsx:222 (no caption)
  - `grep -rn "animate-spin rounded-full" --include="*.tsx" app components` = 15 occurrences across 12 files.

(6) No loading state at all — grep for `isLoading|loading|Skeleton` returns zero matches:
  - components/ticket-list-table.tsx
  - components/asset-list-table.tsx

Reach of the two shared idioms: `<LoadingSpinner>` is rendered in 22 files; components/ui/skeleton is imported in 14.

The shared component itself is mis-scoped: components/loading-spinner.tsx:1-70 is a full-page splash (rotating Cog + Wrench + Loader2, the heading "Loading FMMS 360", the copy "Please wait while we prepare your dashboard...", a hardcoded 60%-width progress bar, and two mock skeleton Cards). It is being rendered inside table CardContents.

EMPTY — three idioms:
(a) A message row that keeps the TableHeader mounted:
  - components/parts-list-table.tsx:279-281 (`<TableCell colSpan={7} className="text-center py-8 text-muted-foreground">`)
  - components/stock-transactions/stock-transaction-list.tsx:503-508 (`<TableCell colSpan={11}>` + Package icon + a "Create" Button)
(b) A full Card that REPLACES the table (icon + heading + copy), causing a layout jump:
  - components/maintenance/maintenance-record-table.tsx:189-204 (MessageSquare icon)
  - components/daily-log-activity/daily-log-activity-records-table.tsx:118-133 (Clock icon)
(c) A centered div INSIDE the existing Card, keeping the Card+CardHeader but dropping the table:
  - components/safety-inspection/safety-inspection-schedule-table.tsx:157-161 (Shield icon)

NET: the same ~300ms of latency yields a "Loading FMMS 360" splash on Maintenance, grey pulsing bars on Safety Inspections, Skeleton bars on Stock Transactions, a rotating border-circle on Assets, and nothing at all on Tickets. No canonical in-table-body skeleton exists anywhere in the repo to extract — it would have to be written.
**Problem**

The same 300ms of latency produces a spinner on Maintenance, shimmering skeleton rows on Stock Transactions, a rotating border-circle on Assets, and nothing at all on Tickets — where the table simply appears with no feedback. Empty lists likewise either collapse the table entirely (layout jump) or keep the headers with a message row.
**Fix**

Canonical loading = Skeleton rows inside the table body, keeping the TableHeader mounted (components/stock-transactions/stock-transaction-list.tsx:328-333 is the best existing version — no layout jump, matches shadcn convention). Canonical empty = keep the TableHeader, render a single `<TableCell colSpan={n} className="text-center py-8">` with the module's icon + message (components/stock-transactions/stock-transaction-list.tsx:504-508). Extract both as `components/common/table-states.tsx` (`<TableSkeletonRows rows cols />`, `<TableEmptyRow colSpan icon message />`). Add an `isLoading` prop to ticket-list-table and asset-list-table, which currently have none.
**Blast radius**: 1 new file + ~10 table components. Visual change on the pages that currently spin or blank; none change what data is shown.
**Behavior risk (owner decision)**: YES

---

## [LOW] UI-13 (ui-consistency) — components/ui/glass-wrapper.tsx is dead code — the exact abstraction these findings call for was built and never imported
**Evidence**

components/ui/glass-wrapper.tsx:9 declares `variant?: 'card' | 'table' | 'dialog' | 'stats' | 'module'`; lines 24-35 map those to 'glass-table' / 'glass-dialog' / 'glass-stats-card' / 'glass-module-card' / 'glass-card'; lines 38-48 render a single div composing the variant class with optional 'hover:shadow-2xl', 'float-animation', 'shimmer', and always 'glass-transition'. `grep -rn "glass-wrapper|GlassWrapper"` across the whole repo (excluding node_modules/.git) returns only 3 hits, all inside components/ui/glass-wrapper.tsx itself (lines 6, 15, 22) — zero importers, zero JSX usages, no barrel re-export. Target CSS all present and dark-mode-aware in app/globals.css: .glass-card:514 (.dark .glass-card:524, :hover:530), .glass-module-card:766 (.dark:778), .glass-table:805 (.dark:817), .glass-dialog:827 (.dark:838), .glass-stats-card:998 (.dark:1010), plus .float-animation:589, .shimmer:613, .glass-transition:630. Correction to the original evidence: 19 .tsx files in app/ and components/ apply glass-card / glass-table / glass-dialog / glass-module-card directly as className strings, so the CSS layer is live and in use — only the React wrapper component is dead. Fix: delete components/ui/glass-wrapper.tsx (behavior-neutral, nothing imports it). Do NOT retrofit the 19 existing pages onto GlassWrapper as a drive-by — that changes live DOM on client-accepted UI and is an owner decision.
**Problem**

Someone already solved the surface-consistency problem and the codebase routed around it by inlining 141 gradient style props instead (UI-1). Leaving it in place means the next contributor may 'discover' it and add a fourth surface idiom, or reasonably assume it is live.
**Fix**

Either adopt it as the surface primitive for UI-1 and UI-12 (`<GlassWrapper variant="card">` / `variant="table"`), or delete the file. Adopting is cheaper than deleting, since the CSS classes it points at (app/globals.css:514, and the .glass-table/.glass-dialog rules) are already correct and dark-mode-aware.
**Blast radius**: 1 file. Zero risk to delete (no importers); adopting it folds into the UI-1 blast radius.
**Behavior risk (owner decision)**: YES

---

## [LOW] UI-8 (ui-consistency) — Page shell splits 12/6: PageLayout/PageHeader/PageContent vs four different hand-rolled root divs with four different horizontal gutters and no inner scroll container
**Evidence**

components/page-layout.tsx:12 PageLayout `h-full flex flex-col`; :21 PageHeader `flex-shrink-0 rounded-md space-y-6 pb-4` (auditor omitted `rounded-md`); :27-30 PageContent `flex-1 overflow-hidden pt-4` wrapping `h-full overflow-y-auto custom-scrollbar`.
USERS = 20 page.tsx files (grep -rl PageLayout app --include=page.tsx): app/tickets/page.tsx, app/tickets/[id]/page.tsx, app/assets/page.tsx, app/assets/[id]/page.tsx, app/assets/equipment|facilities|products|tools/page.tsx, app/parts, app/maintenance, app/meeting-minutes, app/safety-inspection, app/daily-log-activities, app/notice-board, app/stock-history, app/calendar, app/chat, app/feedback/page.tsx, app/feedback/responses/page.tsx, app/employees/[id]/page.tsx.
NON-USERS = 13 of 33 non-api page.tsx, roots verified: app/employees/page.tsx:585 `<div className="space-y-6">` (no gutter); app/asset-types/page.tsx:246 `<div className="space-y-6">`; app/departments/page.tsx:416 `px-2 py-0`; app/locations/page.tsx:545 `px-3 py-0`; app/shift-details/page.tsx:662 `px-2 py-0` (NOT :625/:652 — those are the loading and error branches, `px-6`); app/reports/page.tsx:401 `p-4 sm:p-6`; app/notifications/page.tsx:74 `container mx-auto p-6 max-w-4xl`; app/profile/page.tsx:293 `px-6 py-0`; app/settings/page.tsx:99 `px-6 py-0`.
SCROLLING: refuted. components/client-layout.tsx:40 `h-screen flex w-full relative overflow-hidden` and :52 `flex-1 px-1.5 overflow-hidden`; components/layout/content-outlet.tsx:50 `flex-1 overflow-y-auto overflow-x-hidden min-h-0 scrollbar-hide` already wraps ALL children. No page scrolls the document; only header-pinning differs.
INTRA-FILE DRIFT (unreported, stronger): employees/departments/shift-details each use `px-6` in their loading/error branches but 0/px-2 in the loaded root, so the gutter shifts within a single page as data arrives.
**Problem**

Four different left/right gutters (0, px-2, px-3, px-6) mean the page content visibly shifts horizontally when the user navigates between Employees, Departments, Locations and Shift Details. More importantly the 12 PageLayout pages scroll INSIDE a fixed-height content pane (header stays pinned) while the 6 others scroll the whole document — so the page header and filter bar scroll away on Employees but stay put on Tickets. That inconsistency is exactly what reads as 'this app was built by different people'.
**Fix**

Adopt PageLayout/PageHeader/PageContent (12 of 18 already do; it is the only shell with a real abstraction). Wrap the 6 hold-outs: title/description/action-buttons/filter-bar into `<PageHeader>`, table + pagination into `<PageContent>`. Drop the ad-hoc `px-2`/`px-3`/`px-6` so all pages share one gutter. Note that app/maintenance/page.tsx:122-209 puts its filter bar inside PageHeader while app/tickets/page.tsx:397 puts it inside PageContent — pick PageHeader (filters are chrome, they should stay pinned while the table scrolls) and align tickets/parts/daily-log/safety to it.
**Blast radius**: 6 pages restructured (wrapping edits, no logic change) + a decision on filter-bar placement that touches 4 more. Scroll behavior changes on the 6 hold-outs — that is the point. Verify each page still scrolls its table with the header pinned at 1280px and at 375px.
**Behavior risk (owner decision)**: YES
