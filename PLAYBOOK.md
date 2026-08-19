# PLAYBOOK.md — How to work on this repo

This file is the working method for any AI model or engineer in this repo. It is not a rules file — it is HOW to think, decide, and verify here. Read it before writing code. **When in doubt, do the more careful thing on this list, not the faster thing.**

Context in one line: FMMS — a CMMS built feature-by-feature on v0.dev/AI (Next.js 15 + Express + MongoDB), deployed on-prem via Docker for client TYJ, currently being integrated with TYJ's SAP S/4HANA 2020.

Known issues + exact fixes live in `AUDIT_FINDINGS.md` (method lives here, current state lives there — do not duplicate). Fix in its phase order; Phase 0 + Phase 1 are prerequisites for the SAP work.

Architecture (12 Jul 2026): `docs/ARCHITECTURE_FINDINGS.md` = 59 verified findings with file:line; `docs/ARCHITECTURE_PLAN.md` = target structure, layer rules, UI system, phased migration order, and the owner decisions each phase needs. Read the plan before proposing any structural change — it already picked the canonical pattern for filters, pagination, badges, dialogs and toasts **from the best implementation already in this repo**, so migrations stay pixel-identical.

## 1. Session startup ritual

1. Read `CLAUDE.md` → **`STATE.md`** (what is fixed / broken / pending — read this before you plan anything) → this file. Then `README.docker.md` (the local/compose runbook) if you are deploying — and **`docs/TYJ_RELEASE_RUNBOOK.md` before building anything for TYJ's server** (it encodes the deployment history: every rule in it maps to days actually lost). Ignore the other root `*.md` analysis files unless the task names them — they are point-in-time and several are stale (`PROJECT_ANALYSIS.md` included; verify against code).
2. Run `git status` and `git branch --show-current`. The tree routinely carries 100+ uncommitted files that are not yours. Never `git add -A` or `git checkout .` — stage/revert explicit paths only.
3. Before any code, write one sentence: "Done looks like: ___" (e.g. "approved issue-transaction decrements `parts.quantity` AND writes an `inventory_history` row, verified via mongosh").
4. Version traps vs training data:
   - Next.js **15** App Router: route-handler `params` is a **Promise** — `const { id } = await params`. Dynamic APIs (`cookies()`, `headers()`) are async.
   - React **19**, Mongoose **8**, Tailwind **3.4** (not v4 syntax).
   - `server/` build script is a stub (`echo 'Skipping build'`). Type-check it with `cd server && npx tsc --noEmit` directly.

## 2. Decision hierarchy

**(a) Stop and ask the owner (Karthick) first:**
- Anything destructive on MongoDB data (drops, bulk updates, migrations, seed re-runs against non-empty DBs).
- Changing the DB name or connection topology (see §5 — it has flip-flopped before).
- Any content that goes to client TYJ (docs, emails). Team-lead rule: client docs state WHAT we need, never SAP-side technicals (no BAPI/OData/Z-anything names). **The five contract annexures A–E live OUTSIDE the repo in `~/Desktop/ChatGPT context fmms/`** (see `CLAUDE.md` §"External context"). Some are already with TYJ — never silently edit and re-send one; changes go through the internal editing spec in that folder. Annexure A is the acceptance baseline and prevails over the others on conflict. 🔴 **What those annexures commit us to, and what is actually built, is tracked in `docs/ANNEXURE_BUILD_BACKLOG.md` — read it before any production or deployment work, and before promising a client anything about backup, TLS, high availability, monitoring or SAP write-back.**
- SAP integration scope is client-locked: SAP is master for parts; FMMS posts Goods Issue + Goods Receipt at the approval step; standard SAP APIs only. Do not redesign it.
- Commits and pushes. Default is **no commit** unless the task says commit. Never push unless told.
- Anything touching `.env*` files or secrets.

**(b) Decide yourself (state the decision in your summary):** which existing pattern to copy, refactors inside a file, adding indexes, UI fixes, test additions.

**(c) Precedence when rules conflict:** owner's live instruction > CLAUDE.md/PLAYBOOK.md > the local pattern of the module you're editing > general best practice. "Best practice" never justifies adding a second way to do something this repo already does one way.

## 3. How to think

- Read the files you will change **plus one caller** before editing. For anything in parts/stock, read the full chained flow first: `app/api/stock-transactions/[id]/status/route.ts` → `lib/inventory-db.ts` → `app/api/parts/[id]/inventory/route.ts`. The approval path runs as one atomic Mongo transaction in `lib/inventory-db.ts`; `lib/part-stock-sync.ts` still calls self-HTTP. A change in one breaks the others silently.
- This repo has **three** serving patterns across 111 Next routes: Next route → MongoDB direct (~64), Next route → proxy to Express :5001 (~52), hybrid (~5). Do not introduce a fourth. Copy the pattern of the module you're editing. Parts and stock-transactions are **Next-direct-to-Mongo**; the Express stock code exists but `stockTransactionRoutes` is never mounted — leave it unmounted. A route that calls the app's **own** API over HTTP is not a fourth pattern, it is a bug (15 files do it) — call the service directly.
- State management: if the page already uses React Query, extend that. Do **not** create new Zustand stores for server data (21 exist, ~80% duplicated boilerplate, several dead). Zustand is for UI state only.
- All browser HTTP goes through `apiClient` in `lib/api.ts`. No raw `fetch()` in components/stores/pages.
- Multi-file changes: write the file list and order first, then edit.
- Before implementing your first idea, list its failure modes against THIS stack: multi-item partial failure, non-`super_admin` department scoping (test as a normal user, not just admin), missing/expired JWT, a Mongo started without `--replSet` (see §4), `NEXT_PUBLIC_SERVER_URL` baked at image build time.
- Enum trap: the canonical enums live in `lib/constants/stock.ts` — a transaction's `transactionType` is `'transfer'`; `'transfer_in'`/`'transfer_out'` exist ONLY as `inventory_history` leg directions. Import the constants; never hand-write a type comparison.

## 4. How to verify

"It should work" is banned. Done = demonstrated with pasted command output.

- Always: `npx tsc --noEmit` (root) and `cd server && npx tsc --noEmit`. Both must be clean. For frontend-visible changes: `npm run build`. Lint: `npm run lint`. Server tests: `cd server && npm test`.
- Runtime smoke needs BOTH processes: `npm run dev` (:3000) and `cd server && npm run dev` (:5001), with Mongo up. Auth first: `POST /api/auth/login`, then send `Authorization: Bearer <token>`.
- API changes: test the failure paths, not just 200 — no token (expect 401), wrong department as `normal_user` (expect 403/filtered), invalid body.
- Stock/inventory changes: run the full lifecycle `draft → pending → approved`, then verify **both** `parts.quantity` changed AND an `inventory_history` row exists (mongosh or the history dialog). Verifying only the API response is not done.
- Trap: transactions need a **replica set**. `docker-compose.yml:34` runs mongo as a single-node replica set (`--replSet rs0`, `rs.initiate()` by the `mongo-init` service), so `session.withTransaction()` works on the real stack. But a bare `mongod` you start by hand for a test harness is **standalone** and will throw `Transaction numbers are only allowed on a replica set member or mongos` while compiling green. Harness recipe: `mongod --replSet rs0test --port 27018 --dbpath <scratchpad> --fork` + `rs.initiate()`, and connect with `?replicaSet=rs0test&directConnection=true`.
- Trap: `NEXT_PUBLIC_SERVER_URL` is baked at build. Env changes to it require rebuilding the frontend image with `--build-arg` (see `README.docker.md`).
- Trap: **a green build proves nothing about BEHAVIOUR.** The type gate is ON: `next.config.mjs:11` sets `ignoreBuildErrors: **false**` and both tiers are at **zero** type errors, so a type error now fails the build and root `tsc --noEmit` must come back **0**. (This bullet used to say `ignoreBuildErrors: true` with "a pre-existing ~139-error baseline — gate on touched files only". Both were true before 15 Jul; acting on them now licenses you to ship type errors as "baseline".) ⚠️ `eslint.ignoreDuringBuilds` is still `true`, so lint is NOT gated. And a passing typecheck still says nothing about runtime — **drive the changed path**.
- Trap: don't run your dev server on **:3000** — that is usually the owner's. Use :3100. Note `app/api/reports/stats/route.ts` hardcodes `http://localhost:3000` for internal fetches, so on another port its stats silently read 0 (pre-existing bug).

## 5. Non-obvious repo facts (learned the hard way)

- **DB name has flip-flopped** `cmms` ↔ `construction` (commit `86a7b58`; `lib/mongodb.ts:78` currently hardcodes `'cmms'`; `README.docker.md` says do not change). Before touching connection code, verify which DB the actual data lives in. TODO(owner): declare the canonical DB name here.
- `lib/inventory-service.ts` was DELETED (10 Jul 2026 atomicity campaign). The live inventory path is `applyInventoryForTransaction` in `lib/inventory-db.ts`, called inside the approval transaction at the status route. Older docs mentioning `processEnhancedInventoryUpdates`/`processInventoryUpdates` are historical.
- **Deployment is local/on-prem ONLY (owner ruling, 12 Jul 2026):** repo is private; **do not push**. ⚠️ But the repo **does have a remote** (`origin` → `github.com/Karthick1242004/tyjdemo.git`) — an earlier version of this line claimed git was local-only with no remote, which is **false** and was used to bound the blast radius of the leaked Atlas password. The safety net is the owner's local backup zip, not git. **`/server` is gitignored (`.gitignore:5`), so the Express tier has no `git checkout` to fall back on** — a bad transform there must be repaired forward. Docker builds from the local tree (untracked `server/` changes ship).
- `lib/part-stock-sync.ts`: `shouldCreateStockTransaction` hard-returns `false` — the auto-stock path is deliberately disabled. Do not silently re-enable it. Known bug nearby: `updateStockReceiptForPartUpdate` builds `adjustmentTransactionRequest` then ignores it (line ~331).
- **The approval flow is ATOMIC — do not "fix" it back.** (This bullet used to say the opposite; that was the pre-10-Jul world and following it would reintroduce stock loss.) Today `app/api/stock-transactions/[id]/status/route.ts:111-130` opens ONE `session.withTransaction()`, applies every item's inventory via `applyInventoryForTransaction` (`lib/inventory-db.ts`), and flips `status` to `approved` **inside the same transaction** — so a partial failure rolls the whole thing back and the transaction stays `pending`. Transfers run both legs (`transfer_out` + `transfer_in`) in that one session. The SAP posting hook goes **after** that transaction commits, outside it (record-and-retry) — never inside, or a SAP failure would roll back a committed goods movement.
- ✅ **FIXED by P4 — do not re-report as live.** Three self-HTTP call sites used to build their base URL as `NEXTAUTH_URL || VERCEL_URL ? \`https://${VERCEL_URL}\` : 'http://localhost:3000'`; `||` binds tighter than `?:`, so the URL was the literal string `https://undefined` and the fetch failed silently inside a `try/catch`. All three now go through `getSelfOrigin()` (`lib/http/self-origin.ts`) — `grep VERCEL_URL` over `app/api/maintenance/records/route.ts`, `app/api/maintenance/schedules/route.ts` and `app/api/safety-inspection/schedules/route.ts` returns nothing. The `||`-vs-`?:` precedence trap itself is still worth knowing. See `docs/ARCHITECTURE_FINDINGS.md`.
- Auth has two trust models: Next (`lib/auth-helpers.ts`) verifies JWT **and** loads the Employee from DB; Express (`server/src/middleware/authMiddleware.ts`) trusts claims only. A proxied request authenticates twice, differently.
- **Security invariants already paid for — never regress.** All of these are CLEAN today; keep them clean: no credential fallbacks in code (`server/src/config/database.ts` throws if `MONGODB_URI` is missing — it once shipped live Atlas creds as a URI default); zero `JWT_SECRET || 'fallback-secret'` anywhere; the unauthenticated super-admin backdoor (`app/api/create-demo-user`) is **deleted** — never recreate it; the `route-old/route-new/route-backup.ts` files are **deleted** — never pattern-match off a resurrected one.
- **Every API handler must return 401 without a valid user.** 12 Jul: 25 handlers carried `// TEMPORARY: Allow access even without authentication for testing` above an EMPTY `if (!user) {}`, and because the department filters below were written `if (user && ...)`, an anonymous caller was an unscoped super admin — readable AND deletable (`DELETE /api/locations/{id}` → 200). Fixed across 32 Next routes + `validateJWT` on 3 Express routers. **An `if (!user)` branch that does not `return` a 401 is a bug, not a style. Department scoping written `if (user && ...)` is the same bug.**
- **Rate limiting is IN-PROCESS now, not nginx-only** (30 Jul). `middleware.ts` limits the login POST (10/min — the Next route is the one users hit, it never reaches Express) and `server/src/index.ts:319,327` runs `express-rate-limit` (auth 10/min, api 100/s). `nginx.conf` still carries its own limits, but **nginx does not run on TYJ's server** — that is exactly why the in-process limiters were added. ⚠️ `TRUST_PROXY=1` is the switch: trusting forwarded headers unconditionally makes the limiter fully bypassable via spoofed `X-Forwarded-For` (measured: 20 spoofed attempts, 0 blocked). Off by default is correct for TYJ; set it to 1 only behind a real proxy. (This bullet used to say "there is no in-process limiter" and that `docker-compose.yml:108,156` publishes `5001:5001`/`3000:3000`. Both are stale — P9 removed those port mappings.)
- Auth caches the Employee lookup for **30s** (`AUTH_CACHE_TTL_MS`, `lib/auth-helpers.ts:25`). A role/department change made *through the app's own employee routes* is immediate (`invalidateAuthCache`); one made directly in the DB takes up to 30s to bite.
- `server/src/index.ts:536` calls `global.gc()` without `--expose-gc` — a silent no-op. The memory monitor around it does nothing. TODO(owner): add the flag or delete the call.
- `.env`, `backupenv.txt`, `Mac.env.txt`, `local.env.local.txt`, `cookies.txt` in the tree contain real secrets/sessions. Never print, commit, or copy them.
- Employee is typed 3 ways with incompatible `accessLevel` enums (`types/employee.ts` vs `hooks/use-employees.ts` vs `models/Employee.ts`). The runtime truth is `super_admin | department_admin | normal_user` (what `lib/auth-helpers.ts` uses).
- SAP integration state (client TYJ) lives in `FMMS_SAP_Integration_Approach_and_2-Week_Plan.docx` at repo root — that document is client-facing; keep SAP technicals out of it.
- **TYJ releases have their own physics** (full detail + history: `docs/TYJ_RELEASE_RUNBOOK.md`). The non-negotiables, each paid for in days: build `--platform linux/amd64` from the M4 (ARM64 images fail on TYJ's AMD64 server); `rm -rf .next` + `--no-cache` before release builds (both caches independently shipped stale code); prove the baked URL by grepping `/app/.next` inside the image before shipping; `invalid tar header` = corrupt tar (re-save), `pull access denied` = the `docker load` never happened (there is no registry); `mongodump` in folder mode (`--out`) only — archive mode once produced an 11 KB "successful" dump of a full DB.
- **The Express body-parser order is load-bearing** (`server/src/index.ts:144-183`): `express.json()`/`urlencoded` are wrapped to skip `multipart/form-data` so multer receives the stream. Registering a parser earlier, or moving the media route later, silently breaks every upload with an empty-buffer 500 — the exact bug branch `fix/media-multipart-stream` exists to fix.
- **No native addons is a live invariant, not a fact of nature.** `bcryptjs` is pure JS and sharp is NOT installed — that is the only reason Alpine images cross-build safely for AMD64. Adding sharp (or any native module) reopens the ARM64/AMD64 trap; revalidate the TYJ build the day one lands.
- **Debug data-loss like the `place` bug taught us:** verify request payload, DB document, and API response as three INDEPENDENT observations. The old build lost days because a correct write masked a wrong response (Next standalone had cached divergent Mongoose schemas — the root cause `npm run check:models` now guards against; do not reintroduce inline schemas under `app/`).

## 6. How to write

- Match the file you're in: strict TS both tiers. `server/tsconfig.json` has `noUncheckedIndexedAccess` + `exactOptionalPropertyTypes` — guard index access, don't assign `undefined` to optional props.
- Comments state constraints the code can't show. Do not add narration comments, and do not add emoji/tagged debug logs (`[PART UPDATE DEBUG]`-style noise is legacy — never extend it).
- API responses use `{ success, data, message }`. Pagination: copy the exact shape the endpoint's consumers already parse (**five** shapes exist — never invent a sixth). TODO(owner): pick the canonical pagination shape for new endpoints (see `docs/ARCHITECTURE_PLAN.md` Phase 4).
- New files: pages/components have god-file history (2,000+ lines). Keep new components under ~300 lines; extract before you exceed it.
- Commits: imperative summary ≤72 chars + short body. Stage explicit paths only. No push unless asked. TODO(owner): confirm PR-to-`main` flow vs direct commits to feature branches.
- Summaries to the owner: outcome first, failures at the top (never buried), decisions you made on their behalf listed. Explain SAP/enterprise jargon in simple terms — the owner has said repeatedly to keep it simple-but-technical.

## 7. Anti-patterns — do none of these

- Editing parts/stock code without reading the full three-file chained flow first.
- Adding a fourth data-access pattern, a new Zustand store for server data, or a raw `fetch()` in the UI layer.
- `git add -A` (142 dirty files are not yours), committing without being asked, committing secrets, pushing.
- Declaring done off a green `tsc`/build alone. The type gate is ON now, so a build *can* fail on types — but green still proves only that the code compiles, never that it behaves. Run the changed path.
- Testing only the happy path or only as `super_admin` — department-scoping bugs hide from admins.
- Re-enabling `shouldCreateStockTransaction` (deliberately inert) as "cleanup".
- Making the approval flow non-atomic — §5 used to tell you to. It is atomic on purpose now; reverting it loses stock.
- Writing an auth check as `if (user && ...)` or an `if (!user)` block that doesn't `return` a 401.
- Trusting the root `*.md` analysis docs as current state — verify against code.
- Putting SAP-side technical prescriptions (BAPI/OData/Z names) into anything client-facing.
- Silent scope creep: fixing bugs you find outside the task without listing them in your summary instead.
- Leaving the tree dirtier than you found it: delete your scratch files (use the scratchpad dir, not the repo root — `test_apis.js`-style root scripts are exactly the clutter this repo suffers from).
