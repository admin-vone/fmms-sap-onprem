# STATE.md — what is fixed, what is broken, what is next

**Read this before you touch anything.** It is auto-loaded with `CLAUDE.md`. It is the single answer to
"what is the state of this codebase" — so you never re-fix a solved problem, never revert a hard-won fix,
and never trip over a known-live bug thinking you found something new.

Last updated: **19 Aug 2026 (session 21).** ⚠️ Sessions 13–21 are recorded in `HANDOFF.md` §12–§15,
not here — this file carries the standing rules and traps; the handoff carries what happened.
🔴 **START AT `HANDOFF.md`** — it carries the full session detail, the complete owner-action list and the
session's traps (§6–§8, §13.6, §15.10). Current state in four lines:

- ✅ **SESSION 21 (18–19 Aug): five reported defects fixed, both tiers rebuilt, DEPLOYED and
  owner-confirmed, and the client email SENT.** The headline fix: a stock-transaction validation
  error that reported on the **wrong field** — one refinement checked two things and reported both
  at `purchaseOrderNumber`, so a blank PO line item put the error under an already-filled field.
  Also the Clear filter button (TYJ-reported, a stale-closure bug), row-click on the transaction
  table, two Daily Log downtime filters, **USD → SGD everywhere** (`lib/currency.ts` is the single
  source; `lib/sap/*` is untouched on purpose — RULES §14), and required-field asterisks.
  Detail: `HANDOFF.md` §15. Artifacts: frontend **`d4a3f4a9…`**, backend **`02919505…`**.
  🔴 **A pre-existing stuck-menu bug is LIVE on their server and was NOT fixed** — see §3.
  ⚠️ **New standing rule:** on a `DropdownMenuItem`, `stopPropagation` ONLY, never `preventDefault`
  — Radix skips closing the menu when the event is defaulted, leaving the page with
  `pointer-events: none`. Measured, not theorised (§15.4).
  ⚠️ **New Docker rule:** `docker save <repo>` without a tag saves **every tag in that repo** — it
  produced a 112 MB tar carrying the rollback image too. Always `docker save repo:tag` (§15.6).

- ✅ **SESSION 18 (3–5 Aug): five batches, all DEPLOYED and owner-confirmed.** A functional sweep
  found 5 real defects (calendar department scope, `Ticket: undefined`, a shift layer that had never
  rendered, an unreachable ticket approval, leave with no lifecycle); then the notification module
  (10 defects), `/profile`+`/settings` gated to `tyjdemo` and enforced in `middleware.ts`, ticket
  colours + Work Type/date filters, and **filter-aware reports across 10 modules**. A post-deploy
  hotfix removed a duplicate fetch in the tickets report that was discarding the filtered rows.
  Detail: `HANDOFF.md` §13. Live frontend checksum **`32fd330f…`**; rollback tag `:pre-0805b`.

- **Session 12 fixed 21 defects**, all runtime-verified, and the production build passes: stock/SAP
  claim-once guards, the safety-inspection CHECKLIST bug the client reported 22 Jul, the two-tier ticket
  model divergence, the daily-log Records tab, AuthGuard remount + expired-token UX, calendar DoS spans,
  asset-stats department scope, the transaction-number race, duplicate department codes,
  deactivated-employee revoke, the OI-06 notice, and the palette re-hue.
- ✅ **DEPLOYED — 2 Aug 2026, twice, both confirmed working.** This bullet said "NOTHING IS DEPLOYED"
  for five sessions; that is now false. Every security fix in §2 — the write-path gap, the read-scope
  gap, the removed super-admin signup, rate limiting, audit logging — **is live on TYJ's server**,
  along with sessions 13–17 (the audit remediation, the trial lock, the Checklist Library, dark mode,
  the Reports rebuild) and a same-day frontend follow-up. Full record: `HANDOFF.md` §12.8 + §12.11;
  the command-by-command runbook is `docs/TYJ_DEPLOY_2026-08-02.md`, now proven **four times**
  (2 Aug ×2, 5 Aug ×2).
  🔴 **Their server facts are MEASURED and written down in `HANDOFF.md` §3 — do not re-ask the owner
  for them.** Rollback tags on their box: `:pre-0802`, `:pre-0802c`, `:pre-0805b`.
  ✅ **SAP READ AND WRITE BOTH WORK IN PRODUCTION (5 Aug).** This bullet said "SAP write is blocked by
  a closed posting period" — TYJ opened 08/2026 for SG20 and it is no longer true. ⚠️ We send no
  `PostingDate`, so **every month boundary can close it again**; that is TYJ configuration, not our
  code.
- ✅ **SESSION 19 (6 Aug): the SAP reversal feature was fixed (5 defects), deployed, and IT-11 RAN
  LIVE AND PASSED.** The code was complete; everything an operator touches was not — a missing guard
  let `{action:'cancel'}` cancel a SAP document while FMMS still read `approved`; the `unknown`
  reversal state rendered NOTHING; a failed cancellation had no retry; no SAP action refreshed the
  panel; and `sapReversalDocumentYear` was returned by zero transforms. Detail: `HANDOFF.md` §14.
  Live frontend checksum **`88bb89c4…`**; rollback tag `:pre-0806`.
- ✅ **SESSION 20 (18 Aug): vendor delivery-note / invoice reference on Goods Receipt — SHIPPED AND
  PROVEN LIVE.** TYJ asked for it 6 Aug; their SAP team named the field (`MKPF-XBLNR`, "Reference"),
  which is the `ReferenceDocument` header property. Live: `ST26080019` → material document
  **5000276001/2026**, reference `DN-TEST-080`. Also added `@acelink-logistics.com` to the login
  allowlist for their SAP contact. Detail, review findings and release state: `HANDOFF.md` §14.8.
  ⚠️ **The email-domain list now lives in ONE place — `lib/constants/email-domains.ts`.** It was
  three divergent copies and opening only the login gate made account creation impossible. Never
  re-fork it.
  ⚠️ **`trialEndDate` was `2026-08-29`, not the 30 Sep this repo recorded** — it would have locked
  every user on the demo's final morning. Now `2026-08-31T15:59:00Z` (= 31 Aug 23:59 Singapore).
  **Read the real value every deploy; no document is authoritative for it.**
- 🔴 **ALL THREE SAP WRITE ACCEPTANCE TESTS ARE PROVEN LIVE — IT-09, IT-10, IT-11. Do not re-test.**
  28 Jul postings: **4900534088/2026** (issue) and **5000275983/2026** (receipt). 6 Aug reversal:
  **4900534090/2026** cancelled → **4900534094/2026**, at `2026-08-06T18:27:06.528Z`.
  ⚠️ **`49*` = goods ISSUE, `50*` = goods RECEIPT** — settled 6 Aug from FMMS's own records; older
  docs list the 28 Jul pair GI-then-GR, which implies the opposite and is **wrong**.
  ⚠️ A reversal is **itself a posting stamped today**, so a closed month-end period breaks reversals
  exactly as it breaks postings. Re-running IT-11 means another real write into TYJ's system for no
  new information — `HANDOFF.md` §14.3 has the numbers, commands and audit row.
  ✅ **5 Aug 2026: SAP WRITE WORKS IN PRODUCTION.** TYJ opened posting period 08/2026 for company
  code SG20 after the owner sent the drafted email. **The "write path is BLOCKED" warning that stood
  here is FALSE — nothing about SAP is blocked.** ⚠️ We still send no `PostingDate`, so SAP stamps
  today and **every month boundary can close it again** — if a movement fails on the 1st, that is
  why, and it is TYJ configuration, not our code. Phase 0 (`lib/sap/`, `/sap-parts`,
  `dev/sap-mock`) is built and runtime-verified. ⚠️ Its concurrency guards are **in-process**, so a
  second replica corrupts the mirror — see §5. Read `HANDOFF.md` before touching any of it.
- 🔴 **Going to production? Read `docs/ANNEXURE_BUILD_BACKLOG.md` FIRST** — the register of every
  commitment made to TYJ, each against its real build status. Full detail and its two traps: §5.

Nothing is committed — everything below lives in the working tree.
📄 **Three blocks were relocated to `docs/STATE_HISTORY.md` to shrink this always-loaded file: §4's
pass-by-pass P0–P9 narrative (25 Jul), §2's per-fix proof detail (31 Jul), and this header's
"Previously…" session chain (31 Jul). Nothing was deleted — every rule, trap, open item and security
note stays here. Read the history file when you need to know HOW a fix was demonstrated, or to
re-verify one.**
⚠️ **The repo HAS a git remote** (`origin` → `github.com/Karthick1242004/tyjdemo.git`, and this branch is
2 commits ahead of `origin/main`). Older doc lines claiming "git is local-only" are **false**, and they were
the basis for calling the leaked Atlas password contained — it is not. Rotate it.
⚠️ **`/server` is gitignored and untracked** (`.gitignore:5`) — there is **no `git checkout` safety net for
the Express tier**. A bad transform there must be repaired forward. The owner's backup zip is the only net.
⚠️ **GIT IS NOT PART OF THE OWNER'S WORKFLOW (owner reaffirmed 17 Jul 2026).** This is an on-prem local-server
project; the owner keeps **full local backups across multiple disks** — that is the safety net, not git.
**Do NOT prompt to stage, commit, or push, and do NOT frame "uncommitted work" as a pending task or a risk.**
When work is done, just report it done. (The standing rule still holds: never run `git commit`/`push` unasked.)
This is a WORKFLOW note only — it does **not** retract the security fact above: a git remote does exist in the
repo config and the leaked Atlas password is in its history, so that rotation item stands, separate from workflow.

---

## 0. THE FIVE THINGS THAT WILL BITE YOU

1. **The stock-approval flow is ATOMIC on purpose. Do not "fix" it.** Old docs said it commits before
   inventory and never rolls back. That was true; it isn't now. `app/api/stock-transactions/[id]/status/route.ts:111-130`
   applies inventory AND flips `status` inside ONE `session.withTransaction()`. Making it non-atomic loses stock.
2. **Mongo IS a replica set.** `docker-compose.yml:34` runs `--replSet rs0`. Transactions work. (A bare
   `mongod` you start by hand for a harness is standalone and WILL throw — see §6 for the recipe.)
3. **The TYPE gate is now ON (15 Jul, Pass 26) — but a green build still proves nothing about BEHAVIOUR.**
   `next.config.mjs` now sets `ignoreBuildErrors: **false**`, and **both tiers are at ZERO type errors**
   (root was 83, server 0). A type error now FAILS the build — demonstrated by injecting one and watching
   `npm run build` refuse. **Do not flip it back to `true`**; if you do, the build stops being able to fail.
   ⚠️ **`eslint.ignoreDuringBuilds` is still `true`** — lint is NOT gated, only types.
   ⚠️ And a passing typecheck still says nothing about runtime: **drive the changed path**.
4. **`lib/inventory-service.ts` does not exist.** It was deleted. The live inventory path is
   `applyInventoryForTransaction` in **`lib/inventory-db.ts`**. Several old doc lines still name the dead file.
5. **An `if (!user)` that doesn't `return` a 401 is a bug, and `if (user && ...)` scoping is the same bug.**
   That exact pattern let anonymous callers read and DELETE data (fixed 12 Jul — see §2).

---

## 1. DOC MAP — which file answers which question

| Question | File |
|---|---|
| What is the state of everything? (start here) | **`STATE.md`** ← you are here |
| How do I think/verify/communicate? | `THINKING.md` (binding) |
| The per-task reasoning protocol (nine moves + required artifacts, for ANY model incl. smaller ones)? | `REASONING.md` (binding; installed globally via `/fable5`, new 19 Jul) |
| How does THIS repo work — patterns, traps, what to ask the owner? | `PLAYBOOK.md` (binding) |
| Same, for non-Claude agents | `AGENTS.md` (Gemini CLI reads it via the `GEMINI.md` symlink; Copilot via `.github/copilot-instructions.md`) |
| What enforces the rules for EVERY tool, not just Claude? | `.git/hooks/pre-commit` (blocks staged secrets) + `pre-push` (owner-only: `ALLOW_PUSH=1 git push`). Installer for any project: `/fable5` or `~/.claude/add-rules.sh <dir>` (13 Jul) |
| The issue registry: original audit, phase order, per-item STATUS | `AUDIT_FINDINGS.md` |
| The 59 verified architecture findings (file:line) | `docs/ARCHITECTURE_FINDINGS.md` |
| Target structure, layer rules, UI system, phased migration | `docs/ARCHITECTURE_PLAN.md` |
| What each fix pass actually did + how it was verified + revert recipe | `docs/MED_FIXES_LOG.md` |
| The full P0–P9 pass-by-pass narrative **and** §2's per-fix proof detail (both relocated to keep this file small) | `docs/STATE_HISTORY.md` |
| The stock-atomicity campaign | `docs/CRITICAL_FIXES_PLAN.md` |
| The asset↔BOM campaign | `docs/ASSET_BOM_SYNC_FIX_PLAN.md` |
| SAP integration state (per-fact source of truth) | `docs/sap-integration/PLAN.md` + `RULES.md` |
| **SAP write or reversal suddenly failing?** Almost always a CLOSED POSTING PERIOD, not code — we send no `PostingDate` so SAP stamps today and **every month boundary can close it**. (It bit on 2 Aug; TYJ opened 08/2026 on 5 Aug and read, write and reversal have all worked since.) | `PLAN.md` §2 RESULT 2 Aug + RESULT 6 Aug · precedent email `docs/sap-integration/EMAIL_POSTING_PERIOD_AUG.md` |
| **How to run an offline VPN session** (the owner runs a script; the VPN cuts AI access) | `docs/sap-integration/SAP_RECON_RUNBOOK.md` + `sap-recon.sh` / `sap-extract.sh` |
| The SAP Parts module + mock (Phase 0) — **BUILT, not "next"** (25 Jul); read for its design, not as a task | `docs/sap-integration/PHASE0_PLAN.md` |
| 🔴 **GOING TO PRODUCTION — what we contractually promised TYJ, vs what is built** | **`docs/ANNEXURE_BUILD_BACKLOG.md`** (new 25 Jul). READ THIS FIRST before any production work: every annexure commitment, its build status, the acceptance tests (IT-01…IT-14, TC-01…), the air-gap ruling, the sizing decision, what is OUT of scope, and the decisions register |
| Corrections to apply to the annexures **before** they are issued to TYJ | `docs/ANNEXURE_CORRECTIONS_v1_6.md` (new 25 Jul) |
| **Deploying THIS build to TYJ — exact commands against their measured server** | **`docs/TYJ_DEPLOY_2026-08-02.md`** (new 2 Aug) + `HANDOFF.md` §3 for the server facts |
| Deploy runbook (local/compose) | `README.docker.md` |
| **TYJ release SOP + deployment history** (amd64/tar/bake rules; what the old build's pain taught) | **`docs/TYJ_RELEASE_RUNBOOK.md`** (new 18 Jul, distilled from the owner's ChatGPT deployment log — source files in `~/Desktop/ChatGPT context fmms/`) |
| The five CLIENT-FACING contract annexures (A–E) + our editing spec for them | **`~/Desktop/ChatGPT context fmms/`** — outside the repo, not in git. See `CLAUDE.md` §"External context that is NOT in this repo". Annexure A is the acceptance baseline and prevails on conflict; Annexure E holds the SAP scope and open items OI-01..OI-08 |
| Where we stopped last session | `HANDOFF.md` |

**Stale/untrustworthy:** `PROJECT_ANALYSIS.md` and the root analysis `*.md` files are point-in-time and drift.
`docs/client/*` describes a **cloud SaaS product we do not ship** (see §5). Verify against code, always.

---

## 2. FIXED AND VERIFIED — do not re-fix, do not revert

Each was demonstrated at runtime, not asserted. **The proof for every item below — probe counts, pasted
verification runs, the pass-by-pass narrative — was moved to `docs/STATE_HISTORY.md` §2 on 31 Jul so this
file stays small. Nothing was deleted.** Companion: `docs/MED_FIXES_LOG.md`. What stays here is the rule,
the trap, and the still-open action.

**Security — the write path**
- **SEC-1 privilege escalation CLOSED (29 Jul).** Any authenticated user could set their own
  `accessLevel` to `super_admin` and move themselves between departments via `PUT /api/employees/:id`.
  The gate is `canAccessEmployee` + `stripPrivilegedFields` in `server/src/services/employeeService.ts`.
  ⚠️ **One check covers BOTH tiers** — the Next routes forward the caller's own bearer token
  (`app/api/employees/[id]/route.ts:68,104`). **Do not add a second copy of the rule there.**
- **The whole write-path gap is closed — 19 leaks → `NO LEAKS` (29 Jul).** SEC-2/3/5/6/7/10: forged
  maintenance approvals (`adminVerifiedBy` now comes from the token, not the request body), the ticket
  `role === 'admin'` bypass and the `?department=` widening, the same `role` bug in daily-log and
  meeting-minutes, an unguarded asset update, and a shift department move. Detail: `HANDOFF.md` §6.5.
- ⚠️ **`accessLevel` is the scope key — `role` is NOT.** `app/api/auth/login/route.ts:98` maps **both**
  `super_admin` AND `department_admin` to the JWT claim `role: 'admin'`, so any `user.role !== 'admin'`
  check leaves every department admin fully unscoped. This was live in tickets and maintenance (13 Jul).
- **Unauthenticated super-admin creation — found and REMOVED (30 Jul).** `app/api/auth/signup/route.ts`
  had **no authentication** and took `accessLevel` from the request body: an anonymous POST created a
  `super_admin`. Proven live before removal — the second backdoor of this class after `create-demo-user`.
  **Owner ruling: no self-registration**; only super/department admins create employees. The route,
  `app/test-auth/`, the store's `signup()` and the dead signup tab are gone.
  ✅ **Shipped — the removal is live on TYJ's server** (deployed 2 Aug 2026). This line previously
  warned the backdoor was still live there; it no longer is.
- **Every API handler must return 401 without a valid user (12 Jul).** 25 handlers carried
  `// TEMPORARY: Allow access even without authentication` above an EMPTY `if (!user) {}`, and the
  department filters below were written `if (user && ...)` — so an anonymous caller was an unscoped
  super admin, able to read AND `DELETE /api/locations/{id}` (200, row destroyed). Fixed across 32 Next
  routes plus `validateJWT` on 6 Express routers (the first sweep locked 3 and MISSED
  `maintenanceRoutes`, `safetyInspectionRoutes` and `shiftDetailRoutes` — the last backed by the
  employee controller, i.e. names/emails/phones). **An `if (!user)` that doesn't `return` a 401 is a
  bug, and `if (user && ...)` scoping is the same bug.**
- **`?department=` was the whole cross-department exploit (12 Jul).** Proxy routes wrote the rule as
  default-only (`if (!searchParams.has('department'))`), so an explicit `?department=Other` passed
  through — a Production `normal_user` could read Maintenance employee records. `scopeParams()` in
  `lib/http/with-auth.ts` now **forces** the department.
- **P5 — `withAuth` on 103 of 111 route files; detail routes are department-checked too** (they had no
  check at all: `employees/:id`, `maintenance/:id`, `maintenance/schedules/:id`,
  `safety-inspection/schedules/:id`, `stock-transactions/:id`). ⚠️ The stock guard allows **department
  + sourceDepartment + destinationDepartment** on purpose — the two-party workflow needs the
  DESTINATION admin to open an incoming transfer.
- **Mongoose error mapping lives in `withAuth`** (`lib/http/with-auth.ts`), preserving the `details[]`
  array `lib/api.ts` unwraps. **Behaviour change (accepted):** ValidationError → **400** (was 500),
  duplicate key → **409**.
- Locking the Express routers required forwarding the caller's Bearer on **26 Next→Express proxy
  fetches** first (they sent `x-user-*` but not `Authorization`), or the app's own pages would have 401'd.

**Security — read scope, limits, logging**
- **A read-scope bug was serving WRONG NUMBERS to the client (29 Jul).** `dailyLogActivityController`
  filtered on `department` — a field the model does not declare (`departmentId`/`departmentName` are
  real; Mongoose strict mode strips the rest) — so the filter matched **zero documents**. Combined with
  the `role` bug: department admins saw **every** department's daily-log figures and normal users saw
  **zero**, both UI-visible via `/api/daily-log-activities/stats`. Now `accessLevel` + `departmentName`.
  ⚠️ `enforceDepartmentAccess` is **imported but never applied** in `dailyLogActivityRoutes.ts` —
  **do not assume an imported middleware is mounted.** ⚠️ Scope and `?search=` both assigned
  `filters.$or`, so searching **replaced** the access scope; they compose under `$and` now.
- **Rate limiting now exists — TYJ had NONE (30 Jul).** `middleware.ts` (10 logins/min — the Next route
  is the one users hit, it never reaches Express) and `server/src/index.ts` (`express-rate-limit`, auth
  10/min, api 100/s). `nginx.conf` held the only limits and **nginx does not run on their server**.
  ⚠️ **`TRUST_PROXY=1` is the switch**: trusting forwarded headers unconditionally made the limiter
  fully bypassable (measured 20 spoofed attempts, 0 blocked). Off by default = correct for TYJ; set it
  to 1 only if a proxy is put in front. Detail: `HANDOFF.md` §6.8.
- **Audit logging (30 Jul).** Auth events + 403 denials into the existing `logtrackings`, with a partial
  TTL (auth rows 400d, entity-change history never expires) and a role hierarchy: normal users and
  department admins see their own department and cannot widen it. New page `/activity-log`.
  🔴 **Pre-existing bug fixed on the way:** `userAccessLevel`'s enum lacked `'normal_user'`, so **every**
  audit write by that tier failed validation silently — all normal-user activity had been dropped across
  all 35 call sites.
- **Authorization no longer derives from a free-text job title (30 Jul)** — it derives from `accessLevel`
  alone. ⚠️ It was NOT exploitable (`requireAuth` checks roles AND accessLevels, and no route gates on
  roles alone), so earlier notes calling it a live vector were wrong. It was a trap, now closed.
- `create-demo-user` backdoor **deleted**; `JWT_SECRET || 'fallback-secret'` **0 occurrences**; hardcoded
  Atlas credentials gone (`server/src/config/database.ts` fails closed); regex injection fixed in 22
  files via `escapeRegex` (a user typing `seal (` used to 500 the endpoint).
  ⚠️ **Owner action still open: rotate the leaked Atlas password** (it is in git history).
- ✅ **DEPLOYED. This line used to read "NOT DEPLOYED TO TYJ" and that is now FALSE** — every fix in
  §2 shipped on 2 Aug 2026 and has been live since. Four deploys total (2 Aug ×2, 5 Aug ×2), all
  owner-confirmed working. Live frontend checksum `32fd330f…`; see `HANDOFF.md` §13.7.

**Auth UX**
- **Opening the Parts page LOGGED THE USER OUT (14 Jul).** `components/auth-guard.tsx` carries a global
  401 interceptor that turns ANY 401 into a logout; `lib/fetch-all-pages.ts` sent no `Authorization`
  header and left it to each caller, and two callers forgot (`app/parts/page.tsx` `fetchLocations`,
  `components/asset-creation-form.tsx`). Their `/api/locations` call 401'd → the interceptor fired →
  **the user was thrown to the login screen, every time they opened Parts or the asset creation form.**
  `fetchAllListPages` now attaches the token itself. ⚠️ **`page-smoke.js` was green throughout** — the
  redirect is client-side, so it only asserts HTTP 200 + no page errors and PASSES while sitting on the
  login page. **Do not trust page-smoke alone to prove a page renders.**

**Types — P3 COMPLETE (15 Jul). Root 83 → 0, server 0. The gate is ON** (`ignoreBuildErrors: false`,
proved by injecting a deliberate type error and watching the build refuse). Six of the 83 were real bugs,
not type noise. The two that are standing rules:
- **`LoadingSpinner` is a FULL-PAGE SPLASH** ("Loading FMMS 360" + progress bar + skeleton cards) and
  takes **no props**. The calendar was rendering it *inside a submit button*. Use the repo's `Loader2`
  inline idiom for anything smaller than a page/table splash.
- **`types/calendar.ts` typed `breakdown.activities` as `CalendarEvent[]`** but the API fills it from the
  daily-log-activities collection, so the report generator could not see `natureOfProblem`, `downtime`,
  `attendedByName` — the very fields it prints. Now `DailyLogActivity[]`.
  (The other four: an AI dialog reading a non-existent `ticketsClosed` and silently feeding a hardcoded
  `13` to the analysis; a maintenance-form reset dropping ticket assignment into the next record; a Next
  route illegally exporting non-handlers; a duplicated stale report type. Detail: `STATE_HISTORY.md` §2.)
⚠️ **`data/employees-sample.ts` was KEPT on the owner's ruling and its demo backdoor is STILL LIVE:**
`app/employees/[id]/page.tsx:100` and `employee-analytics-charts.tsx:108` special-case employee id
`689aad45e3d407a4e867a91e` ("Srinath VV") and serve sample analytics instead of the DB. If that id ever
exists in TYJ's data, that employee's page shows invented analytics.
(`data/parts-sample.ts` and `data/maintenance-sample.ts` were deleted, owner-approved.)

**Data integrity**
- **The Reports page was FABRICATING its numbers — the LIVE path, fixed 15 Jul.** Every fabrication lived
  in `lib/domain/reports/*`: `fallback.ts` returned invented maintenance costs, completion rates and asset
  counts as the `catch` of every internal fetch; `generateUptimeData` added a **sine wiggle** to look like
  telemetry and then **clamped itself to a floor of 85–92%**, so a fleet with every asset down still
  charted ~90%; `generateMaintenanceTypeData` **manufactured a "Predictive" pie slice** as 30% of the
  preventive count (there is no predictive record type in this system); MTTR defaulted to **4.2 hours** on
  empty history; the Parts stock trend **simulated six months** via `Math.sin(index * 0.5) * 50`. All
  removed. **Still open:** a truthful stock trend needs `inventory_history` plumbed into `inventory.ts`
  — it returns `[]` today and the page branches on `length > 0`.
  **LESSON: the first attempt fixed the WRONG FILE** — `app/api/reports/stats/route.ts`, which has ZERO
  consumers — because nobody grepped for who calls the endpoint. **Grep for the callers before you fix.**
- **A compliance endpoint was serving FABRICATED safety records (14 Jul).**
  `app/api/safety-inspection/records/schedule/[scheduleId]/route.ts` never touched the database: it held
  a hardcoded array at module scope and filtered/sorted/paginated that as its response, so the
  inspection-history panel on **every** safety schedule showed invented inspections, violations and
  compliance scores as real — always, not just on error. Now proxies to Express;
  `data/safety-inspection-sample.ts` (459 lines) is deleted.
- **Stock transactions were uncreatable for the first 8 hours of every day (13 Jul).**
  `models/StockTransaction.ts` validated `value <= new Date()`, but the form submits a **date-only**
  value which Mongoose casts to **UTC MIDNIGHT** — so in any timezone ahead of UTC the user's own
  "today" is a future *instant*. **In Singapore (UTC+8) that is a dead window 00:00–08:00, daily.** The
  client-side copy was worse: a saved date reads back as 08:00 SGT today, so reopening a transaction to
  edit left the form permanently invalid and Update silently did nothing. **Both halves now compare
  calendar days, not instants.**
- **Atomic stock approval** — one transaction, all-or-nothing; transfers move both legs or neither.
- **Two-party cross-department transfers** — source dept admin creates, destination dept admin approves.
  The form sends `sourceDepartment`/`destinationDepartment` and the list gives the destination admin the
  approve action. Root cause found late: **all 5 stock-transaction response transforms silently dropped
  both department fields.**
- **Asset↔BOM sync** — server-side, transactional, compensating delete; browser orchestration deleted.

**UI (P8)**
- **Unbounded pagination killed in BOTH places** — `stock-transaction-list.tsx` AND
  `app/shift-details/page.tsx:1292`, each rendering `Array.from({ length: pagination.totalPages })`,
  i.e. one `<PaginationLink>` per page with no cap (40,000 transactions at 20/page = **2,000 DOM nodes
  on one row**). Both use `components/common/table-pagination.tsx` (5-page window) now;
  `grep "length: pagination.totalPages"` → 0.
- Stock-transaction department filter uses `useDepartments()` instead of 5 hardcoded names.
- **Behaviour changes shipped (owner-approved in a grill session, all demonstrated):** `high` priority is
  **red** in the tickets list; ticket dates render `Mar 05, 2025` (was ambiguous `05/03/2025`); the 9
  native `confirm()` deletes are now in-app `AlertDialog`s; toasts all come from sonner (radix stack
  deleted); the tickets and assets tables show skeleton rows while loading instead of a text spinner.

**Performance**
- Page-size cap (`MAX_PAGE_SIZE = 100`) across 12 Express controllers + 11 Next routes; ~35 callers taught
  to page through first (`lib/fetch-all-pages.ts`).
- Whole-collection scans killed in `shift-details/stats` (→ `$facet`) and `departments/stats` (2N+2 → 2).
- Per-request auth DB lookup → 30s bounded in-process cache + `invalidateAuthCache()` on employee change.
- Connection pools capped (`maxPoolSize: 10`). **Audit 3.4 CLOSED (16 Jul): the Next tier runs ONE pool** —
  `lib/mongodb.ts` `connectToDatabase()` reuses mongoose's own client/Db
  (`mongoose.connection.getClient().db('cmms')`) instead of opening a second native `MongoClient`; same
  `{ client, db }` signature, all 38 consumers use only `db`.

**Two audit prescriptions were MEASURED AND REJECTED — do not "restore" them:**
- `$text` index for search: on 5,000 parts it returned 1 row where the regex returns 101 (part numbers are
  searched by fragment; `$text` can't match inside a token) **and** it scanned the whole collection anyway.
- "Drop the auth DB lookup, trust JWT claims": the lookup is what revokes a deleted/demoted user, and tokens
  live 7 days. Cached instead.

---

## 3. KNOWN LIVE BUGS — real, found, NOT yet fixed (don't re-discover these)

| ✅ **Safety stats endpoint — ALREADY FIXED (this row was STALE, corrected 16 Jul)** | The Next route now proxies to `/api/safety-inspection/schedules/stats` (not the unmounted `/stats`); Express mounts `getSafetyInspectionStats` at `safetyInspectionRoutes.ts:35` behind `validateJWT` + `enforceDepartmentAccess` | **Runtime-verified**: `/api/safety-inspection/schedules/stats` returns **200** with a valid token (part of the 12/12 stats sweep). Real server stats, not the local fallback. Do not re-report |

> ⚠️ **REFUTED 14 Jul (Pass 16): "the maintenance filters are inert" was FALSE.** Three docs asserted it.
> Proved in a browser before touching code: typing a nonsense term takes the schedules table 2 rows → 0 → 2.
> The nested `get().filterX()` calls inside `set()` recipes *are* discarded — but `app/maintenance/page.tsx`
> re-ran the filter from a `useEffect` **outside** `set()`, which is what made it work. The finding cited the
> store and never read the consumer. **Read one caller.**

| Bug | Where | Effect |
|---|---|---|
| 🔴 **Action menus stay STUCK OPEN and freeze the page** (found + browser-verified 19 Aug, session 21, deliberately NOT fixed) | `components/parts/parts-table.tsx`, `components/maintenance/maintenance-record-table.tsx`, `components/maintenance/maintenance-schedule-table.tsx` — every `DropdownMenuItem` handler calls `e.preventDefault()` before `e.stopPropagation()` | **Radix closes its menu from its own click handler and skips it when the event is defaulted.** Measured on `/parts`: after clicking any menu item the menu stays open and `body` keeps `pointer-events: none`, so every later click is swallowed. **This is LIVE on TYJ's server.** Fix = delete `e.preventDefault();` from each handler (keep `stopPropagation`). Session 21 hit the identical bug by copying this pattern into `stock-transaction-list.tsx`; `transfer-e2e` caught it there and it is fixed in that file only. Detail: `HANDOFF.md` §15.5 |
| ✅ **`auth-store` hard-reload token deletion — FIXED 16 Jul** (Pass 38; code+build verified — owner to confirm runtime, then move this to §2) | `stores/auth-store.ts` `else if (token)` branch | It ran `removeItem('auth-token')` when `auth-storage` wasn't readable yet (hard-reload race), bouncing logged-in users to `/login` on every hard refresh. **Fix: keep the token** — `components/auth-guard.tsx` is the single validator (validates against the server on mount, logs out ONLY on an explicit 401, and *waits* — no redirect — while a token exists but state isn't authenticated yet). Adding a second validator in the store was rejected as duplicate logic. Root+server tsc 0, `next build` ✓ Compiled successfully. The other two `removeItem('auth-token')` calls are correct (logout + genuinely-corrupted stored state) |
| **`DUPLICATE_TICKET_ID` retry is dead code** | `components/ticket-creation-form.tsx` retries 3× on that error code | **Nothing in the codebase ever emits it** (`grep` returns only the consumer). Behaviour preserved verbatim in Pass 22; delete it or emit the code |
| **`page-smoke.js` cannot prove a page rendered** | `scripts/dev-harness/page-smoke.js` asserts HTTP 200 + no page errors | A client-side redirect to `/login` still returns **200** with no errors, so the suite was **green for the whole campaign while the Parts page was logging users out** (see §2). Assert on page CONTENT, not status (found Pass 23) |
| ✅ **`/api/media/upload` — ALREADY FIXED (this row was STALE, corrected 16 Jul)** | `server/src/routes/media.ts:14,32` | Verified in the working tree: the route now has `router.use(validateJWT)` **and** a multer `fileFilter` (images/video only). The old "unauthenticated + any file type" hole is closed. Do not re-report it |
| ✅ **Safety-inspection performance rows — FIXED 16 Jul** | `storeSafetyInspectionPerformanceData` now forwards the caller's Bearer via `...authHeader(request)` on BOTH self-fetches (`/api/employees` GET + `/api/performance` POST) — they used to send only `Content-Type`, so the `withAuth` employee route 401'd and the write was skipped | **Runtime-proved (data-integrity bar):** created a safety schedule with `assignedInspector="Maint Admin"` → `db.performances` went **0 → 1** with a `safety-inspection` workHistory entry for that inspector — a write that had NEVER succeeded before. Root tsc 0. Now matches its P4-fixed maintenance twin |
| ✅ **RESOLVED — 5 stale entries verified-fixed & removed from this table (16 Jul)** | see fixes | (1) the 3 `https://undefined` self-origin writes — **fixed by P4 `getSelfOrigin`** (the 3 sites no longer contain the bug); (2) the inline `StockTransaction` schema in `stock-transactions/stats` — **fixed by P2** (`0` `new mongoose.Schema` there now); (3) `global.gc()` no-op — **P9 removed it**; (4) the `calendar/leaves`+`overtime` dead `accessLevel === 'user'` guard — **P3 fixed** (both now `'normal_user'`); (5) `reports/stats` hardcoding `localhost:3000` — **fixed** (and it has no consumers). Do NOT re-report any of these |
| ✅ **Express `partController.getAllParts` scopes on `role` — FIXED 17 Jul** | `partService.list` now keys on `accessLevel` (via `isSuperAdmin`), not `role`. A super_admin may filter by an explicit `?department=` (all when none); every non-super is pinned to their OWN department **in the service** — an explicit `?department=` cannot widen it, so the fix no longer depends on `enforceDepartmentAccess`. The old `manager`/`technician` branch is folded in; `userRole` removed. Server tsc 0 | **Runtime-proved** on :5001 harness (2 Maint + 1 Prod part): route probe — super=3, dept_admin=2 Maint, normal=1 Prod, widen `?department=Production` as dept_admin blocked (2 Maint), no-token 401. **Service-direct (no middleware):** `PartService.list({}, deptAdmin)` → 2 Maint (old code = all 3); `{department:'Production'}` → 2 Maint (widen blocked). Do not re-report |
| **A `super_admin`'s ticket LIST is scoped to their own department** | `TicketService.list` falls back to `user.department` when no `?department=` is passed, so the list shows 1 of 2 tickets while `/api/tickets/stats` counts both | Super admin silently sees a partial ticket list. Pre-existing; moved verbatim in Pass 15 |
| ✅ **Ticket DELETE 500-fallback — ALREADY FIXED (this row was STALE, corrected 16 Jul)** | `app/api/tickets/[id]/route.ts:368` | Verified in the working tree: the "delete the ticket locally on ANY Express 500" data-loss fallback was removed; the code now documents (lines 368-369) that it used to exist and why it was wrong. Do not re-report it |
| ⚠️ **THIS ROW IS STALE AND ACTING ON IT BREAKS THE TYJ DEPLOY (corrected 29 Jul)** — it says compose bakes `http://localhost:5001` at `docker-compose.yml:164` and prescribes "bake the nginx origin". Both are wrong now: `docker-compose.yml:196` hardcodes `NEXT_PUBLIC_SERVER_URL: ""`, and **TYJ's server has no nginx** — it serves the app on `:3000`, so the bake must be `http://10.65.28.101:5001`. An empty bake there gives a working login and dashboard, then 404s every media upload. Authority: `docs/TYJ_RELEASE_RUNBOOK.md` §2.1 + `HANDOFF.md` §3. The original claim is kept in the two cells to the right only so it is not "rediscovered" as new | The browser upload helper (`lib/cloudinary-config.ts`) posts to `${NEXT_PUBLIC_SERVER_URL}/api/media/upload` (an **Express** route), but compose still bakes the default `http://localhost:5001` (`docker-compose.yml:164`) — a port **no longer published** since P9 — and nginx has no `location` for `/api/media` (its `/api/` goes to the Next tier, which has **no** media route) nor for serving `/media/*` files | Issue-7-from-TYJ in a new disguise: a release built with compose defaults ships broken upload AND broken media display. Fix before the next release: nginx locations (`/api/media` → backend, `/media/` → backend) + bake the nginx origin, or route media through Next. Detail: `docs/TYJ_RELEASE_RUNBOOK.md` §4.1 |
| **`/media` rewrite breaks bare local dev** — code-read 18 Jul, NOT yet runtime-verified | `next.config.mjs:27` rewrites `/media/:path*` to `internalServerUrl.replace('localhost','backend')` **unconditionally**; in bare `npm run dev` nothing sets `SERVER_BASE_URL`, so the `http://localhost:5001` fallback becomes `http://backend:5001` — unresolvable outside Docker | Every locally-stored image 404s in dev while working in Docker. Make the replace conditional on actually running in Docker |
| **No image compression — raw originals stored and served** | `server/src/routes/media.ts` writes the raw buffer (the migration spec said sharp → webp 1920×1080 q80; sharp was never installed) and `next.config.mjs:14` has `unoptimized: true` | A 5 MB phone photo is stored at 5 MB and re-downloaded at 5 MB on every page view. ⚠️ Adding sharp = adding a native addon — revalidate the amd64 cross-build the same day (`docs/TYJ_RELEASE_RUNBOOK.md` §4.3) |
| ✅ **DARK MODE IS DONE AND THE TOGGLE IS MOUNTED — 1 Aug 2026. This row previously said the opposite; it was STALE and it blocked the work for two sessions.** | It claimed re-mounting `ModeToggle` needed ~188 files converted first or users would get "dark text on dark cards". **Measured before acting**: with `.dark` applied across six of the worst pages, **4 of 323** text nodes fell below 3:1 — not a wipeout. The reason is `app/globals.css:1030-1140`, a 33-rule `!important` block that already remapped `bg-white`, the grey text scale and light borders. The old entry had never been checked against it. | **Now**: 298 light-only classes across 47 on-screen files converted to semantic tokens; `--primary-foreground` fixed in dark (it was 98.7% white on a 62.7%-lightness blue — 3.6:1, the app's single most common failure, on every primary button and badge); globals.css §11b/11c added so the `-600` accent shade and its hover state are legible in dark. `ModeToggle` is **mounted** in `app-sidebar.tsx`. **Verified: 0 contrast failures in BOTH themes across 19 routes and 2,305 text nodes** (`scripts` probe pattern: set `cmms-theme` in localStorage then reload — toggling the class after load is silently reverted by next-themes). ⚠️ **The 18 print generators keep their light palette on purpose** — they render standalone HTML for white paper; a printed report must not go dark. ⚠️ The `!important` block STAYS: it is what carries any surface not yet tokenised. |
| ✅ **`parts/stats` + `assets/stats` 401 — ALREADY FIXED (this row was STALE, corrected 16 Jul)** | Both routes now forward the caller's Bearer via `authHeader(request)` (`lib/http/bearer.ts`); Express mounts `/stats` behind `validateJWT` + `enforceDepartmentAccess` | **Runtime-verified**: all **12** `/stats` proxy endpoints return **200** for super_admin AND normal_user (department-scoped), **401 without a token**, real data (`parts/stats` → `{totalParts, categoryBreakdown…}`). A grep found **0** proxy routes that send `x-user-*` without also forwarding the token (26 use `authHeader`). The "9 proxy routes share the flaw" is stale — P5 fixed them all. Client getters (`lib/parts-api.getStats`, `lib/assets-api.getAssetStats`, `hooks/use-parts.usePartStats`) route through `apiClient`, which attaches the token. Do not re-report |
| ✅ **`linkedAssets[]` unbounded on parts LIST rows (audit 3.2) — FIXED 16 Jul (Pass 38)** | `app/api/parts/route.ts:82`, `app/parts/page.tsx`, `components/parts/parts-table.tsx`, `types/part.ts` | The list now returns at most **2** `linkedAssets` + a `linkedAssetsCount`. ⚠️ The audit's naive `.select()` would have **lost data**: the edit form was fed from the list row and saved `linkedAssets` back, so a truncated list = wiped assets on the next save. Safe fix instead: `handleEdit` + `handleViewDetail` now **fetch the full part via `GET /parts/[id]`** so the round-trip stays complete; the table uses `linkedAssetsCount` for "+N more". **Verified (data-integrity bar):** seeded a part with 4 linked assets → list returns 2 (+count 4), single-GET returns 4, detail shows all 4, and **the real browser edit-save preserved all 4 in Mongo + saved the description** (INTEGRITY PASS). Both tiers tsc 0, `next build` ✓ |

Full detail with file:line: **`docs/ARCHITECTURE_FINDINGS.md`** (59 verified findings; 8 more were raised and
**refuted** on verification — they're listed at the bottom of `docs/ARCHITECTURE_PLAN.md`, **do not act on them**).

---

## 4. PENDING WORK — in order

**Architecture migration P0–P9 — ALL DONE.** The full pass-by-pass narrative (line counts, per-file
extraction logs, verification detail) is preserved in **`docs/STATE_HISTORY.md`** and `docs/MED_FIXES_LOG.md`.
Kept here: each phase's status, its **load-bearing rules / "do not" constraints**, its **still-open items**,
and its **security notes** — nothing rule-, project-, or security-bearing was moved out.

- ✅ **P0 — Docs fixed.** 12 Jul (this file, PLAYBOOK, AUDIT_FINDINGS, the guard hook).
- ✅ **P1 — Decoys deleted.** 19 zero-importer files / 3,633 LOC removed. ⚠️ **Do NOT delete
  `components/assets/excel-import/index.ts`** — it looks dead by filename but is imported **by directory**
  (`excel-import-dialog.tsx:10` → `from "./excel-import"`). (`components/parts-list-table.tsx` was later
  DELETED in P8 Batch 1 — a v0.dev mock that *fakes* persistence; do not resurrect it.)
- ✅ **P2 — Schema race KILLED.** **Zero `new mongoose.Schema` under `app/`, enforced by
  `npm run check:models`** — do not reintroduce inline schemas. Behavior change (accepted): the canonical
  `StockTransaction` schema now validates (description <10 chars → 400, off-enum `transactionType` → 400).
- ✅ **P3 — Type gate ON** (root 0, server 0, `ignoreBuildErrors: false`). ⚠️ **Still open:
  `eslint.ignoreDuringBuilds: true` — lint is NOT gated.** Do **not** flip `ignoreBuildErrors` back to true.
  Security fix shipped: `calendar/leaves`+`overtime` compared `accessLevel === 'user'` (not in the enum, so
  the "you may only create for yourself" guard had NEVER run) → fixed to `'normal_user'`; a `normal_user`
  creating leave/overtime for another employee now gets 403 (the 3 calendar UI components had the same bug).
- ✅ **P4 — One answer per question.** New `lib/http/`: `server-url.ts` (52 files onto one import),
  `self-origin.ts` (**killed the `https://undefined` bug** — `||` binds tighter than `?:`), `envelope.ts`,
  `buildPagination()`. ⚠️ Existing pagination shapes were **not** rewritten — the browser parses those keys by
  name, so changing them is a behavior change, not a refactor.
- ✅ **P5 — `withAuth` (106/111 files) + ONE department rule.** ⚠️ **5 hand-rolled handlers MUST stay
  hand-rolled:** `auth/login` POST, `auth/signup` POST, `auth/validate` GET (public), `profile` GET+PUT
  (Express authenticates it). ⚠️ **Scope on `accessLevel`, never `role`** — login maps BOTH `super_admin`
  AND `department_admin` to `role:'admin'` (`app/api/auth/login/route.ts:98`), so any `user.role !== 'admin'`
  check leaves every dept admin unscoped (was live in tickets + maintenance). The role gates / `normal_user`
  self-service / tickets multi-condition `$or` / stock **three-party** transfer rule (dept + source +
  destination — the destination admin MUST be able to open an incoming transfer) / super-only aggregation are
  DELIBERATELY not folded into the shared helper — each is a different rule. Verified: 375-probe sweep, 0 diffs
  on refactors, only intended cross-dept 403s on guards.
- ✅ **P6 — Service layer (both tiers).** ⚠️ `part-stock-sync.ts` self-HTTP DELETED;
  `shouldCreateStockTransaction`/`extractPartSyncData` KEPT (they document the deliberate disable). **If
  auto-stock is ever revived it MUST apply inventory via `lib/inventory-db.ts` inside the approval
  transaction, never by self-HTTP.** Behaviour changes (owner-approved): Mongoose ValidationError/CastError →
  400, duplicate key → 409 on every Express endpoint; `GET /api/employees/shift-details` + `/stats` are now
  department-scoped (were readable cross-dept on :5001). ❌ **EXP-1 (server models inline their enums) —
  SKIPPED**, blocked by `server tsconfig rootDir:./src` (can't import repo-root `lib/`); the drifted server
  `StockTransaction` model is dead (route unmounted). Needs an owner build decision, not a refactor — do not
  re-discover as new work.
- ✅ **P7 — State layer.** ZERO Zustand stores hold server data (React Query factory
  `hooks/use-entity-queries.ts` + `lib/query-keys.ts` + 14 hooks). ⚠️ `lib/api.ts` no longer forces
  `Content-Type: application/json` on a FormData body; **`encodeBody()` / `ApiError` (status+details[]+body) /
  `RequestInit` passthrough are load-bearing** — removing them breaks Excel import and ~15 status-branching
  call sites. `auth-guard.tsx` logs out ONLY on an explicit 401. Remaining raw fetches are deliberate:
  `auth-store` (2 — session bootstrap), `settings-store` (2 — **owner-blocked, see §5**).
- ✅ **P8 — UI system + god-file extraction DONE.** All queued god files decomposed (asset-edit-form,
  feedback, parts, maintenance-schedule-form, stock-transaction-form, shift-details, tickets/[id], reports).
  ⚠️ **DEFERRED (HIGHEST RISK): the `stock-transaction-form` Items field-array section** (`useFieldArray` +
  per-item part creation, ~440 lines) **and the brains of parts / maintenance-schedule-form** — later slices;
  verify anything STOCK-CRITICAL with `transfer-e2e` (22/22). Design decisions that are RULES — do not undo:
  - ❌ **`filter-card` NOT done, on purpose** — its justification (control height 40px→32px on 10 modules) is
    FALSE (every filter control is already `h-8`). Pure dedup across 13 heterogeneous modules with regression
    risk and zero user-visible benefit. Don't do it without a fresh reason.
  - ❌ **Print CSS NOT consolidated, on purpose** — the 7 CSS variants are **not** byte-identical, so folding
    them changes what TYJ actually prints. If ever done: per-report `extraCss`, verify by **string-diffing the
    generated HTML**, never by eyeballing a preview. (The `openPrintWindow` helper WAS adopted at 27 sites —
    the report HTML bodies are untouched.) Two sites deliberately NOT the shared helper —
    `employee-performance-report.tsx` (opens the window synchronously before an `await`) and
    `calendar-report-generator.tsx` (keeps a download fallback) — do not "unify" them.
  - ✅ Batch 3 shipped (owner-approved, all demonstrated): `high` priority is **RED** in the tickets list;
    ticket dates via `lib/date-utils` (`Mar 05, 2025`); 9 native `confirm()` → `confirm-dialog.tsx`; toasts
    consolidated on sonner (both radix copies deleted); new `table-states.tsx` + `table-pagination.tsx`.
- 🟡 **P9 — Hygiene. One owner command left.** ✅ nginx bypass closed — `docker-compose.yml` no longer
  publishes `3000`/`5001` (they let LAN callers skip nginx's 10-req/min auth rate limit, the only brute-force
  protection). ✅ Root scratch deleted — ⚠️ **`test_apis.js` held the super-admin password in PLAINTEXT
  (`tyjdemo@tyjfood.com` / `tyjdemo12345`); that password should be CHANGED — deleting the file did not rotate
  it.** ✅ `.gitignore` hardened (~635 MB of archives now ignored; NOT deleted — one may be the only backup of
  gitignored `/server`). ✅ Dead `global.gc()` removed (the 30s high-memory warning still runs). ✅ Canonical DB
  name RESOLVED: **`cmms`** — stop re-asking. ❌ **OWNER MUST RUN: `git rm --cached cookies.txt`** — a live
  session token is still tracked; the bash guard blocks the agent from naming that file, so this one is yours.
  The token is already in git history: treat it as burned regardless.

**Still open from the original registry (`AUDIT_FINDINGS.md`):** Phase 2 (duplication) and the rest of Phase 4.
Phase 0, 1, 3 and 4.1/4.4 are **done** (each carries a STATUS line).

---

## 5. OWNER DECISIONS — blocked until Karthick rules

- ✅ **MinIO default-credential fallback — RESOLVED (this entry was STALE, corrected 16 Jul).**
  Verified in the working tree: `docker-compose.yml` now uses **`:?` not `:-`** —
  `MINIO_ROOT_USER: ${MINIO_ROOT_USER:?...}` and `MINIO_ROOT_PASSWORD: ${MINIO_ROOT_PASSWORD:?...}` on both
  services — so it **fails closed** (compose refuses to start without the env vars) instead of falling back to
  the well-known `minioadmin/minioadmin123` defaults. A comment there notes 9001 should bind to loopback
  (`127.0.0.1:9001`) rather than `0.0.0.0`. The credential-fallback hole §7 forbids is closed. Do not re-report.
- **`stores/settings-store.ts` — the last 2 raw `fetch()` in the UI layer. BLOCKED, needs your call.**
  It calls **Express `:5001` directly from the browser** (`NEXT_PUBLIC_SERVER_URL` + `/api/settings/trial`),
  not the Next `/api` proxy — and **there is no `app/api/settings` route**. `apiClient` is bound to the `/api`
  base, so routing it through means **creating a new Next proxy route**: new backend surface, adjacent to the
  trial/licence area (which `.claude/hooks/guard-files.sh` gates). That is a scope expansion, not a refactor,
  so Pass 22 left it alone. **Decide: add the proxy route, or accept the direct-to-Express call as permanent?**
  (It is also the only browser→Express-direct caller left, i.e. a de-facto fourth serving pattern, and it
  throws CORS errors against any non-default origin.)
- **SAP — HOLD LIFTING: VPN access RESTORED 24 Jul, connectivity phase STARTING.** The operating model is
  now **offline batch VPN sessions** (the VPN cuts all outside access incl. the AI): prepare a script, owner
  runs it on TYJ's FMMS server over SSH, pastes output back for analysis. **Session 1 = read-only recon**
  (`docs/sap-integration/SAP_RECON_RUNBOOK.md` + `sap-recon.sh`): captures `$metadata` for the three services,
  entity lists, POC-material stock, the already-posted receipts on PO 4610002790 / 4610002947 (reveals the GR
  movement type without posting), and the CSRF handshake — **posts nothing**. **Session 2 = writes** (one
  GI/GR/reversal, qty 1, TYJ aware), designed only AFTER I analyse Session 1's metadata. ⚠️ The script's
  ONE-auth-call-then-abort gate is load-bearing — SAP locks the service user after a few failed logons
  (RULES §12).
  ✅ **SESSION 1 IS DONE (24 Jul) AND ANALYSED — the SAP read path is fully unblocked.** Every call
  returned 200; the archive was pulled and the payloads read. **Answers now in `PLAN.md` §2 RESULT A–F:**
  GR movement type **101 CONFIRMED** from a real posted document (5000264698/2026 on PO 4610002790);
  reversal is **`Cancel`/`CancelItem` FunctionImports — no movement type needed** (decision 8 vindicated,
  and it explains why TYJ never sent one); **OI-04 solved** (`MaterialDocumentHeaderText`); moving price =
  `A_ProductValuation.MovingAveragePrice` (206.10 SGD) ⚠️ **not** TYJ's `MBEW-VJVER` (prior-year) — ask
  them, never silently correct; full verified OData property mapping recorded. System **S4Q client 200**.
  ⚠️ Still to verify: how **blocked/QI stock** appears (live N95 read disagrees with TYJ's snapshot), and
  material/storage-location **descriptions** are not in either service.
  ✅ **SUPERSEDED — both of those are DONE.** Phase 0 (`lib/sap/` + mock) was built 25 Jul against these
  real shapes, and the write path was proven live against TYJ's SAP on 28 Jul (material documents
  5000275983/2026 and 4900534088/2026 — see the header). ✅ **IT-11 (reversal) followed on 6 Aug and
  PASSED** (`4900534090/2026` → `4900534094/2026`) — this line previously said it had not run live;
  that is now false. **The whole write set is proven; do not re-test it.**
  For any further SAP code work the edit-gate applies (`touch /tmp/claude-sap-gate-<session_id>` after
  re-reading RULES.md/PLAN.md + the chained stock flow). Historical note below — the "do not start on your own
  initiative" hold is now being lifted by the owner via this VPN work; still never post to SAP unasked/unaware.
  ⚠️ **Status check needed (18 Jul):** Annexures C + E (v1.0, dated 18 Jul, in `~/Desktop/ChatGPT context fmms/`)
  were issued to TYJ, and Annexure E records the SAP baseline as **CONFIRMED in writing** (QAS OData endpoints,
  SG20/5009 → one FMMS department, reversals via `API_MATERIAL_DOCUMENT_SRV`, movement type promised). The
  details HAVE largely landed (PLAN.md §2, 15+18 Jul entries) — the hold is now the owner's call to lift, not a
  fact about missing client input. Milestone 1 is 5–6 weeks with the SAP sandbox proof due end of week 3, so
  the build-ahead phase (mock server, `lib/sap/` skeleton) is where the schedule risk sits.
  ⚠️ **19 Jul intake: TYJ's 17 Jul email reply landed the write-path answers** (recorded in PLAN.md §2,
  17 Jul UPDATE): GI = movement type **201** + cost centre **20811401** (SG20/5009) confirmed in writing;
  GR is **PO-referenced** with two test POs supplied; **11 POC test materials** with stock snapshot; and a
  full FMMS↔SAP **field mapping table** (incl. a NEW read field, moving price `MBEW-VJVER`; stock value is
  computed qty×price). **Still missing: the explicit GR movement type and the reversal movement type**
  (the latter now absent from a THIRD consecutive exchange), OI-04 (reference field), OI-06 (Transfer/
  Adjustment/Scrap ruling), posting periods / QAS refresh schedule. Nothing SAP has been coded; `lib/sap/`
  does not exist.
  ✅ **19 Jul owner rulings (grill session — all recorded in PLAN.md banner + §3 decisions 7–9):**
  (1) **Two-stage model** — the current work is a DEMO handshake (demo FMMS ↔ SAP QAS demo data, read +
  GI + GR) and **the auto-lock APPLIES to it**; the contract annexures describe the PRODUCTION stage
  that follows the proven handshake. (2) **The hold STAYS** — 19 Jul was a plan-only session; Phase 0
  starts on the owner's explicit go (root `npm ci --legacy-peer-deps` first — root `node_modules` is
  empty). (3) Movement types = configuration + gated (GR seeded 101-UNCONFIRMED; live QAS posting on an
  unconfirmed value must throw). (4) Reversal designed cancellation-first. (5) OI-06 demo stance = soft
  warning on Transfer/Adjustment/Scrap forms for SAP-mirrored parts; the PROD ruling stays with TYJ.
  **Chase email to TYJ drafted** (`docs/sap-integration/CHASE_EMAIL_DRAFT.md`) — deliberately SHORT:
  one ask (**FortiClient VPN access renewal**, the only real blocker) plus a one-paragraph statement of
  intent they can correct (GR against their POs, quantity 1, reverse by cancelling the document).
  Rationale: none of the remaining items blocks us — GR movement type, reversal method and the OI-04
  reference field are all settleable empirically on first connection against a sandbox with test data,
  so waiting on answers would stall for nothing. Posting periods and window dates are deliberately
  deferred until access exists. ⚠️ That "we can work it out ourselves" judgement is INFERRED from
  standard SAP behaviour, not verified — first connection either confirms it or turns one back into a
  real question; say so plainly if that happens. Owner reviews and sends; nothing goes to TYJ except by
  the owner's hand.
- 🔴 **PRODUCTION COMMITMENTS — the annexures promise more than the code does today.** Full register:
  **`docs/ANNEXURE_BUILD_BACKLOG.md`**. The documents describe the **M1 target state** and the owner
  ruled 25 Jul that they are **NOT being reissued** — the gap is a build backlog, not a doc error.
  Headlines: 2 replicas + rolling updates, Prometheus/Grafana/Loki/Alertmanager, automated encrypted
  backup with hourly oplog + witnessed restore test, TLS 1.2+, container resource limits, audit
  logging of auth events and 403s, and image compression — **none of which exist in `docker-compose.yml`
  today**. Two items are more than "not built yet":
  1. ⚠️ **2 replicas would CORRUPT the SAP mirror as currently written.** The circuit breaker, rate
     limiter and in-flight sync dedupe in `lib/sap/` are in-process module state. Two Next instances
     = two sync engines; each one's mark-and-sweep can delete rows the other just wrote. Move the
     lock into Mongo (or pin the sync to one instance) BEFORE adding a second replica.
  2. ⚠️ **IT-06 assumes SAP data MERGES into the FMMS part record**; the demo module is standalone by
     the 25 Jul decision. Production must either merge (needs the `Part.materialCode` unique-index
     decision first) or raise a change request against Annexure E.
- ✅ **AIR-GAP RULING (owner, 25 Jul): the AI features are REMOVED for production; no internet access,
  TYJ internal network only.** This makes Annexure C's "no outbound dependency on the internet at
  runtime" claim true — but only once ALL of these go, not just the AI (audit in BACKLOG §8b):
  `app/api/ai/*` + the two dialogs + their buttons (OpenRouter, sends **employee** data to a
  free-tier cloud AI); the **login-page background image** loaded from `quantum-path.vercel.app`
  (`app/login/page.tsx:180` — fails silently on the first screen every user sees); and the legacy
  `res.cloudinary.com` / `images.pexels.com` URLs **stored as data** in `tickets.images[]` and
  `assets.imageSrc`, which no code change removes. Verified NOT a problem: the `fonts.googleapis.com`
  / `use.typekit.net` strings in the bundle are inside Next's font-optimisation guard, never fetched.
- **`docs/client/*` (5 files)** sell a cloud-only AWS/Atlas/Vercel SaaS and **explicitly deny on-prem in five
  places**, while TYJ is being asked to approve an **on-prem** SAP integration. Archive or rewrite — **never
  silently edit and re-send**; a version may already be in their hands.
- Rotate the leaked Atlas password; check the real DB for the `demoemployee@gmail.com` super-admin.
- Drop or firewall the published `3000`/`5001` ports (they bypass nginx's rate limits entirely).
- Fixing the dead `=== 'user'` auth guard and the schema race both **change
  behavior the client has accepted**. Correct, but they need sign-off.
- Canonical DB name (`lib/mongodb.ts:78` hardcodes `'cmms'`; it has flip-flopped before).

---

## 6. HOW TO VERIFY HERE (the standard, no exceptions)

Done = demonstrated with pasted output. Not "it should work."

- **Types:** `npx tsc --noEmit` (root) and `cd server && npx tsc --noEmit` — **both must stay 0**. The old
  "~138 baseline, gate on touched files" instruction is retired: P3 took root 83 → 0 and the gate is ON
  (§0.3), so any error is yours.
- **Runtime harness** (the transaction path needs a replica set):
  ```
  mongod --replSet rs0test --port 27018 --dbpath <scratchpad> --fork
  mongosh --port 27018 --eval "rs.initiate()"
  MONGODB_URI='mongodb://127.0.0.1:27018/cmms?replicaSet=rs0test&directConnection=true' npx next dev -p 3100
  ```
  **Use :3100 — :3000 is usually the owner's dev server.** Express needs `MONGODB_URI` + `JWT_SECRET` + `PORT=5001`.
- **Failure paths are mandatory:** no token → 401; wrong department as `normal_user` → 403/filtered; invalid body.
  **Test as a non-admin** — department bugs are invisible to `super_admin`.
- **Stock/inventory:** verify the DB, not the API response — `parts.quantity` on BOTH sides AND the
  `inventory_history` rows, via mongosh.
- Scratch files go in the job tmp dir, **never the repo root**.

## 7. HARD RULES

- **Never commit or push unless explicitly asked.** Never `git add -A` (the tree carries 200+ dirty files that
  are not yours). Stage explicit paths only.
- Never print, copy, or commit `.env*`, `backupenv.txt`, `Mac.env.txt`, `local.env.local.txt`, `cookies.txt`.
- No credential fallbacks in code, ever (`SECRET || 'default'`).
- Don't add a fourth serving pattern, a new Zustand store for server data, or a raw `fetch()` in the UI layer.
- Nothing SAP-technical (BAPI/OData/Z-names/movement types) in anything client-facing.
- Bugs you find outside your task get **listed in your summary**, not silently fixed.
