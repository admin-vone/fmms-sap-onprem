# Fix log — 11 Jul 2026

Two passes, both uncommitted, sitting in the working tree alongside the ~146 dirty files that are not ours:

- **Pass 1 — audit 3.4, 4.4, 2.3** (below): pool caps, Employee type drift, date/format dedup. Hard rule: zero user-visible behavior change.
- **Pass 2 — audit 3.2** (page-size caps + paging callers): see the second half of this file.

Both runtime-verified on a throwaway replica set (:27018) with Next + Express, driven as a `department_admin`.

---

# Pass 1 — audit 3.4, 4.4, 2.3

## Files changed (the complete set — nothing else is ours)

| File | What changed |
|---|---|
| `lib/mongodb.ts` | 3.4 — `maxPoolSize: 10` on the mongoose pool (`:49`) and the native `MongoClient` pool (`:73`) |
| `hooks/use-employees.ts` | 4.4 — deleted the local `Employee` interface; imports canonical `types/employee` |
| `lib/log-tracking-shared.ts` | 2.3 — **NEW file**; single `getActionDescription` |
| `lib/log-tracking.ts` | 2.3 — re-exports it instead of defining a copy |
| `lib/log-tracking-client.ts` | 2.3 — same |
| `lib/ticket-time-utils.ts` | 2.3 — re-exports `isValidTimeFormat` (from `downtime-utils`) and `getCurrentTime` (from `date-utils`) instead of redefining |
| `components/safety-inspection/safety-inspection-record-table-enhanced.tsx` | 2.3 — local `formatDate` → `lib/date-utils` |
| `components/daily-log-activity/daily-log-activity-records-table.tsx` | 2.3 — local `formatDate` + one inline `format(...)` → `lib/date-utils` |
| `components/maintenance/maintenance-record-detail.tsx` | 2.3 — local `formatDate`/`formatDateTime` delegate to `lib/date-utils` (kept their `N/A` guards) |
| `components/ticket-records-table.tsx` | 2.3 — local fn was named `formatDate` but emitted date+time; 3 call sites repointed at canonical `formatDateTime` |

## Revert

Explicit paths only — never `git checkout .` (the tree carries other people's dirty files):

```bash
git checkout -- lib/mongodb.ts hooks/use-employees.ts lib/log-tracking.ts \
  lib/log-tracking-client.ts lib/ticket-time-utils.ts \
  components/ticket-records-table.tsx components/maintenance/maintenance-record-detail.tsx \
  components/safety-inspection/safety-inspection-record-table-enhanced.tsx \
  components/daily-log-activity/daily-log-activity-records-table.tsx
rm lib/log-tracking-shared.ts   # new file — checkout won't remove it
```

Each fix is independent: reverting 3.4 (`lib/mongodb.ts`) does not affect 2.3 or 4.4.

## Verification actually run

```
tsc root: 144 errors before, 144 after (unchanged baseline; the 2 hits inside touched files
          sit on lines never edited — pre-existing)
server tsc: 0
/api/employees (Express proxy)  200   count:1 accessLevel:department_admin status:active
/api/parts     (mongoose pool)  200
/api/tickets   (native pool)    200
/api/log-tracking               200
/api/employees, no token        401
pages /tickets /maintenance /safety-inspection /daily-log-activities /employees → 200, no compile errors
log row written by the shared module after a real part create:
  {"module":"parts","action":"create","actionDescription":"Created parts: Log Test Part"}
  (byte-identical to the deleted duplicate's output)
```

Date parity: old `new Date()` vs canonical `parseISO` matched on every ISO timestamp tested. One divergence exists — a **date-only** string through `formatDateTime` gives `05:30` (old, UTC-midnight artifact in IST) vs `00:00` (new). Every swapped call site takes a Mongoose `Date` field or a documented ISO string, so it is unreachable; canonical is the more correct of the two.

## Behavior differences that DO exist (invalid input only)

- `ticket-records-table`: on an unparseable date it used to echo the raw string; now returns `'Invalid date time'`.
- `maintenance-record-detail`: `'Invalid date/time'` → `'Invalid date time'`.

## Deliberately NOT done (still open in AUDIT_FINDINGS.md)

- 2.3 remainder: ~21 files whose local `formatDate`/`formatTime`/`formatDateTime` render **different** output (long month, un-padded day, 12h, `en-GB`, `'PPP'`; `ticket-report.tsx:28` even returns an object). Consolidating them changes what users see — needs an owner ruling on one app-wide date format first.
- `calculateDowntime` (downtime-utils) vs `calculateTicketDuration` (ticket-time-utils): identical algorithm, two names; badge/label helpers around them diverge deliberately.
- 3.4 remainder: Next.js still opens two pools (mongoose + native driver). Caps applied to both; collapsing to one driver is the larger half of the finding.
- `hooks/use-employees.ts` still uses raw `fetch()` + `localStorage` (that is audit 2.4).

---

# Pass 2 — audit 3.2 (uncapped page size / whole-collection fetches)

**The problem:** list endpoints passed the client's `limit` straight to `.limit()`. Callers asked for `limit=1000`/`limit=10000` to grab whole collections; on the 512 MB backend heap one such request can OOM the box.

**The order that mattered:** capping first would have silently truncated ~35 callers (dropdowns losing entries, reports/stats producing *wrong numbers*, Excel-import validation falsely rejecting valid rows). So every caller was taught to page through FIRST, and the cap landed LAST.

## ⚠️ The Express tier is not in git

`.gitignore:5` ignores `/server` — **zero files under `server/` are tracked**. The 12 controller edits below therefore have no git safety net; `git checkout --` cannot restore them. The revert recipe for that tier is spelled out at the bottom of this section.

## What changed

**New files (the mechanism):**

| File | Purpose |
|---|---|
| `lib/pagination.ts` | `MAX_PAGE_SIZE = 100` + `capPageSize()` for the Next tier |
| `server/src/utils/pagination.ts` | the same ceiling + `capPageSize()` for Express (the tiers must agree) |
| `lib/fetch-all-pages.ts` | `fetchAllPages()` (generic pager) and `fetchAllListPages()` (browser variant that merges every page into one response envelope) |

**Callers taught to page through (they need whole collections):**
- Hooks: `hooks/use-assets.ts`, `use-employees.ts`, `use-locations.ts` — the `fetchAll` path now walks pages. These three feed ~15 dropdowns, so they were the highest-leverage fix.
- New `useAllPagesQuery` in `hooks/use-query.ts` (React Query variant), used by `app/shift-details/page.tsx`.
- Stores: `assets-store.ts`, `employees-store.ts`, `maintenance-store.ts` (new explicit `fetchAll` flag, also in `types/maintenance.ts`), `safety-inspection-store.ts`, `daily-log-activities-store.ts`.
- API client: `lib/employees-api.ts` gains `getAllPages()`, used by the 3 calendar components + `daily-log-activity-form.tsx` + the employees store.
- Server routes: `app/api/reports/route.ts`, `app/api/reports/stats/route.ts`, `app/api/assets/excel-upload/validate-references/route.ts`, `app/api/locations/route.ts`, `app/api/locations/[id]/route.ts`, `app/api/daily-log-activities/assets/department/[departmentId]/route.ts`.
- Pages: `app/employees/page.tsx`, `app/assets/page.tsx`, `app/parts/page.tsx`, `app/locations/page.tsx`, `app/shift-details/page.tsx`.
- Components: `components/ticket/tickets-overall-report.tsx`, `components/shift-details/shift-details-report.tsx`, `components/maintenance/maintenance-overall-report.tsx`, `components/assets/asset-individual-report.tsx`, `components/asset-creation-form.tsx`, `components/calendar/{calendar-filters,add-overtime-dialog,add-leave-dialog}.tsx`, `components/daily-log-activity/daily-log-activity-form.tsx`.

**The cap itself (landed last):**
- Express (12 controllers): `part`, `asset`, `employee`, `stockTransaction`, `ticket`, `location`, `department`, `maintenance`, `shiftDetail`, `meetingMinutes`, `chat`, `dailyLogActivity`, `safetyInspection`, `noticeBoard`.
- Next-direct routes (11): `parts`, `stock-transactions`, `tickets`, `daily-log-activities`, `locations`, `activity-logs`, `log-tracking`, `meeting-minutes`, `banner-messages`, `feedback`, `shift-details`.

The capped value is used for `.limit()`, for `skip`, AND for the `totalPages`/`hasNext` metadata. That last part is what keeps paging callers correct — computing `totalPages` from the *requested* limit while serving the *capped* one would make page 2 skip rows.

## Verification (150 parts, 130 tickets, 120 employees seeded — all over the cap)

```
CAP ENFORCED
  /api/parts?limit=10000      -> rows: 100 | totalItems: 150 | totalPages: 2 | itemsPerPage: 100
  /api/tickets?limit=10000    -> rows: 100 | totalCount: 130 | totalPages: 2
  /api/employees?limit=10000  -> rows: 100 | totalCount: 120 | totalPages: 2   (Express tier)
PAGING INTACT (no skip drift)
  /api/parts?limit=100&page=2 -> rows: 50 | first: P-100 | last: P-149
NOTHING TRUNCATED
  reports internal log        -> "Data retrieved: 0 assets, 130 tickets, 0 maintenance records, 150 parts"
  fetchAllListPages(/api/parts)  -> 150 rows, 150 unique
  fetchAllPages(/api/tickets)    -> 130 rows, 130 unique
  paged employees (dropdown)     -> 120 rows, 120 unique
FAILURE PATHS
  no token /api/parts, /api/employees -> 401
  limit=abc -> 200 (default 50);  limit=-5 -> 50 rows (default, no crash)
TYPES: root tsc 144 errors before AND after (every "new" line is a pre-existing error shifted by an added import); server tsc 0.
```

## Revert

Next tier (tracked by git — explicit paths only, never `git checkout .`):

```bash
git checkout -- hooks/ stores/ types/maintenance.ts lib/employees-api.ts \
  app/api/reports/route.ts app/api/reports/stats/route.ts \
  app/api/assets/excel-upload/validate-references/route.ts \
  app/api/locations/route.ts "app/api/locations/[id]/route.ts" \
  "app/api/daily-log-activities/assets/department/[departmentId]/route.ts" \
  app/api/parts/route.ts app/api/stock-transactions/route.ts app/api/tickets/route.ts \
  app/api/daily-log-activities/route.ts app/api/activity-logs/route.ts app/api/log-tracking/route.ts \
  app/api/meeting-minutes/route.ts app/api/banner-messages/route.ts app/api/feedback/route.ts \
  app/api/shift-details/route.ts \
  app/employees/page.tsx app/assets/page.tsx app/parts/page.tsx app/locations/page.tsx app/shift-details/page.tsx \
  components/
rm lib/pagination.ts lib/fetch-all-pages.ts
```

Express tier (NOT in git — the edits are mechanical and exactly invertible):

```bash
cd server/src/controllers
# 1. restore the raw limit in the 12 capped controllers
perl -0pi -e 's/const cappedLimit = capPageSize\(limit, \d+\);\n\s*//g; s/cappedLimit/Number(limit)/g' \
  partController.ts assetController.ts employeeController.ts stockTransactionController.ts \
  ticketController.ts locationController.ts departmentController.ts maintenanceController.ts \
  shiftDetailController.ts meetingMinutesController.ts chatController.ts
perl -0pi -e 's/capPageSize\(limit, \d+\)/parseInt(limit as string)/g' \
  safetyInspectionController.ts noticeBoardController.ts
perl -0pi -e 's/capPageSize\(limit, \d+\)/parseInt(limit)/g' dailyLogActivityController.ts
# 2. drop the import from all of them
perl -0pi -e "s|import \{ capPageSize \} from '../utils/pagination';\n||" *.ts
rm ../utils/pagination.ts
cd ../../.. && cd server && npx tsc --noEmit   # must print nothing
```

## Bug found and fixed as a side effect (listed, not silent)

`app/api/assets/excel-upload/validate-references/route.ts` read parent-asset serials as `assetsData.data?.map(...)`, but `data` is `{ assets: [...] }` — not an array. `existingSerials` was therefore **always empty, so every parent serial in an Excel import was rejected**. The paged helper returns the real array, which fixes it.

## Found, NOT fixed (no scope creep)

- `app/api/reports/stats/route.ts` hardcodes `http://localhost:3000` for its internal fetches. On any other port every stat silently comes back 0. Pre-existing; left alone.
- The parts list still returns the full unbounded `linkedAssets[]` per row (audit 3.2 suggests projecting it away). Not done: `app/parts/page.tsx` reads `linkedAssets` straight off list rows for its edit dialog, and the controller derives `departmentsServed` from it — dropping the field is a response-shape change with real consumers, not a drive-by.
- `server/src/index.ts` memory monitor calls `global.gc()` without `--expose-gc` (the other half of audit 3.2). Untouched.

---

# Pass 3 — audit 3.1 (whole-collection scans in stats endpoints)

**The problem:** stats endpoints pulled whole collections into Node and counted them in JavaScript, or issued one query per row. Both grow with the data on a 512 MB heap.

Checked against code, not the audit doc: `critical-alerts` was already fixed in the Phase-0 security pass, and `employees/stats`, `parts/stats`, `meeting-minutes/stats` and `stock-transactions/stats` already aggregate correctly. Two genuine offenders remained.

## Files changed

| File | Before | After |
|---|---|---|
| `app/api/shift-details/stats/route.ts` | `ShiftDetail.find(query).lean()` loaded **every** shift doc, then 8 JS `.filter().length` passes + a Map loop | one `$facet` aggregation (totals + per-department breakdown) |
| `app/api/departments/stats/route.ts` | `find({})` over departments + **2 `countDocuments` per department** + 2 more (`2N+2`) | 2 queries: projected department list + one `$group` over employees |

## Verification (4 departments, 92 employees, 70 shift records seeded)

Golden-output diff — captured each endpoint's exact JSON from the OLD code, then compared the new one:

```
MATCH  shift-details/stats  super_admin
MATCH  shift-details/stats  department_admin (department-scoped)
MATCH  departments/stats    super_admin
departments/stats NO TOKEN -> 401  (was 200)
```

Mongo profiler (`setProfilingLevel(2)`), ops per request:

```
departments/stats   -> 2 data queries (+1 auth lookup, which is audit 3.3)
                       previously 1 + 2*N + 2 = 10 ops at 4 departments; 42 at 20
shift-details/stats -> aggregate ships 1 document to Node (was: all 70 full docs)
```

Types: root tsc 144 (unchanged baseline), 0 errors in either changed file; server tsc 0.

## Behavior changes (deliberate — flagging them)

- **`departments/stats` now requires auth.** It called `getUserContext()` and then never checked the result, so it served employee counts to anyone who could reach the URL. Unauthenticated now returns 401. Verified above: was 200, now 401. It has no UI consumer today (`useDepartmentStats` in `hooks/use-departments.ts` is defined but unused), so nothing in the app breaks.
- `departmentBreakdown` / `departmentStats` array **ordering** is now deterministic (count desc, then name) instead of "whatever order Mongo returned documents in". The contents are identical; the only consumer (`shift-stats-widget`) looks its department up by `_id`, so order is irrelevant to it.

## Decision made on your behalf

`departments/stats` still returns **all** departments to any authenticated user (no per-department scoping). Scoping it would change what a picker/report can see, and the endpoint has no consumer to validate against — closing the auth hole is the safe half. Say the word if you want it scoped like `critical-alerts`.

## Revert

```bash
git checkout -- app/api/shift-details/stats/route.ts app/api/departments/stats/route.ts
```

## Still open in Phase 3

3.3 (per-request `Employee.findById` on ~102 routes — visible as the extra auth op in the profile above), 3.5 (unindexed `$regex` search), 3.6 (rate limiter defined but never applied; the startup log claims it is enabled), and the `linkedAssets` projection + `global.gc()` remnants of 3.2/3.4.

---

# Pass 4 — audit 3.3 (per-request auth DB lookup)

**The problem:** `lib/auth-helpers.ts` ran `Employee.findById(...)` on **every authenticated request** across ~102 routes.

**Why not the audit's first suggestion.** The audit says "put department/accessLevel into the JWT claims and drop the DB call". Login *already* puts them there (`app/api/auth/login/route.ts:105-116`) — so the lookup is not redundant: **it is what revokes a deleted or demoted employee**, and tokens live **7 days**. Pure claims would mean a removed user keeps full access for up to a week. Took the audit's other option instead.

## Files changed

| File | Change |
|---|---|
| `lib/auth-helpers.ts` | 30-second in-process cache of the employee record, keyed by userId; bounded to 5,000 entries (oldest evicted); negative results cached too, so a deleted employee's token doesn't hit the DB on every request. Exports `invalidateAuthCache(userId)`. |
| `app/api/employees/[id]/route.ts` | PUT and DELETE call `invalidateAuthCache(id)` so a role/department change or a deletion takes effect **immediately**, not after the TTL. |

## Verification

```
10 authed requests -> employee auth lookups in the Mongo profiler: 0   (before: 10, one per request)
department scoping intact:
  department_admin (Maintenance) sees P-M1:Maintenance
  normal_user      (Production)  sees P-P1:Production
no token -> 401;  garbage token -> 401

REVOCATION
  delete employee THROUGH THE APP (DELETE /api/employees/:id):
    before 200 -> after 401 immediately (invalidateAuthCache)
  delete employee DIRECTLY IN THE DB (bypasses the route):
    before 200 -> still 200 immediately (cached) -> 401 after the 30s TTL
```

Types: root tsc 144 (unchanged baseline), 0 errors in changed files; server tsc 0.

## The tradeoff, stated plainly

If an employee record is changed **outside the app** (mongosh, a script, the Express API directly), their old authorization can survive for up to **30 seconds**. Changes made through the app's own employee routes are immediate. Raising `AUTH_CACHE_TTL_MS` lengthens that window — do not raise it without accepting that.

The cache is per-process. On the single on-prem container that is the whole app; if the frontend is ever scaled to multiple replicas, each keeps its own cache and the same 30s bound applies per replica.

## Revert

```bash
git checkout -- lib/auth-helpers.ts "app/api/employees/[id]/route.ts"
```

---

# Pass 5 — audit 3.5 (unindexed regex search)

## What the audit said, and why I did not do it

3.5 prescribes: "Add a MongoDB `$text` index to the searched collections and use `$text` search... Remove unanchored case-insensitive `$regex` on large collections."

**Measured against 5,000 real-shaped parts, that prescription is wrong for this app:**

```
regex (today, substring):  docsExamined=5000  returned=100   5ms
$text index, same term:    docsExamined=5000  returned=5000  4ms   <- no scan reduction
$text search "1004":       returned=1     <- mid-token substring matching DIES
regex search "1004":       returned=101
$text search "Pump":       returned=5000  <- matches every "Pump Seal N"
```

Part numbers here look like `CAT-1R-100447`, and people search by fragment. `$text` tokenizes on word boundaries, so it cannot match inside a token — switching would silently break the main way the parts search is used, **and** it examined the whole collection anyway. MongoDB has no substring index (no trigram), so full substring search cannot be index-backed at all; the choice is substring-with-scan or word-match-with-index. Keeping substring, escaped.

Scan cost today, for reference: super_admin search examines the whole collection (5,000 docs / 5ms at this size); a department_admin's search is already narrowed by the indexed `department` filter (1,000 docs / 2ms). No index was added — an unused index only costs write throughput.

## What WAS broken, and is now fixed

Raw `?search=` input was interpolated straight into `RegExp`/`$regex` in **22 files** (not the 4 the audit lists). Two consequences:

- **The endpoint 500s on ordinary input.** MongoDB rejects the malformed regex (error 51091). A user typing `seal (` in the search box breaks the parts list. Reproduced at the DB level, then fixed and re-verified through the API.
- **ReDoS surface**: a crafted term makes the regex engine backtrack.

| File | Change |
|---|---|
| `lib/escape-regex.ts` | **NEW** — `escapeRegex()` for the Next tier |
| `server/src/utils/escapeRegex.ts` | **NEW** — the same for Express (the tiers must stay in step) |
| 8 Next routes | `parts`, `tickets`, `stock-transactions`, `locations`, `daily-log-activities`, `meeting-minutes`, `shift-details`, `feedback` |
| 14 Express controllers | `part`, `asset`, `employee`, `ticket`, `stockTransaction`, `location`, `department`, `maintenance`, `meetingMinutes`, `noticeBoard`, `safetyInspection`, `shiftDetail`, `dailyLogActivity`, `chat` |

## Verification

```
BEFORE (at the DB): search "seal (" -> MongoDB error 51091 (query rejected -> route 500s)
AFTER  (through the API):
  ?search=seal (   -> HTTP 200, 0 rows (matched literally, as typed)
  ?search=a|b      -> HTTP 200
  ?search=1R-1004  -> 50 rows: CAT-1R-100447, CAT-1R-100439, ...   (substring search unchanged)
  ?search=Pump Seal 42 -> 50 rows: Pump Seal 4236, ...             (substring search unchanged)
grep: 0 unescaped `$regex: search` / `RegExp(search` sites left in either tier.
Types: root tsc 144 (unchanged baseline), server tsc 0.
```

## Revert

```bash
git checkout -- app/api/parts/route.ts app/api/tickets/route.ts app/api/stock-transactions/route.ts \
  app/api/locations/route.ts app/api/daily-log-activities/route.ts app/api/meeting-minutes/route.ts \
  app/api/shift-details/route.ts app/api/feedback/route.ts
rm lib/escape-regex.ts
# Express is gitignored — revert by hand:
cd server/src/controllers && perl -0pi -e "s/escapeRegex\(search\.toString\(\)\)/search.toString()/g; s/escapeRegex\(search as string\)/search as string/g; s/escapeRegex\(String\(search\)\)/search/g; s|import \{ escapeRegex \} from '../utils/escapeRegex';\n||" *.ts && rm ../utils/escapeRegex.ts
```

---

# Pass 6 — audit 3.6 (rate limiting: none, while the log claimed otherwise)

**The state before:** `server/src/index.ts` declared a rate limiter, declared a `createRateLimiter` factory, had the `app.use(...)` lines that would have applied them **commented out** — and then printed `🔒 Rate limiting enabled for ${NODE_ENV} environment` on every boot. So the app had **zero** rate limiting and a startup log that said it did. `lib/rate-limit.ts` (an in-memory `Map`) is used by exactly one route (`app/api/calendar/overtime`) and is untouched here.

Also found: **`nginx.conf` did not exist.** `docker-compose.yml` mounts `./nginx.conf` into the `nginx` service (profile `nginx`), so that profile could never have worked.

## Files changed

| File | Change |
|---|---|
| `nginx.conf` | **NEW** — the reverse proxy, and now the rate-limiting enforcement point |
| `server/src/index.ts` | deleted the unused limiter + the dead commented-out `app.use` block + the `express-rate-limit` import; the startup log now states what is actually true |
| `README.docker.md` | new "Rate limiting" section: how to enable, the limits and their rationale, how to tune, and the bypass warning |

## The limits, and why

| Path | Limit | Reason |
|---|---|---|
| `/api/auth/login` | 10 r/min per IP, burst 10, `nodelay` → 429 | Caps a password guesser at ~10 tries/min/IP; a human's retries still pass instantly. |
| `/api/*` | 100 r/s per IP, burst 300, `nodelay` → 429 | **Sized around our own paging.** `lib/fetch-all-pages.ts` fires every page of a list endpoint IN PARALLEL, so one report can legitimately burst 50-200 requests. A tighter limit would 429 our own reports. |
| connections | 50 per IP | Sockets opened and never finished. |
| `/health` | none | Must answer while a client is being throttled. |

## Verification (nginx run locally against a stand-in upstream)

`nginx -t` passes, and the limits were exercised for real:

```
25 rapid logins  -> 200 x11, then 429 x14   (brute force capped)
login after 8s   -> 200                     (legitimate user unaffected once budget refills)
600 rapid /api/* -> 200 x385, 429 x215      (limiter is live)
200 parallel /api/parts (our paging shape) -> 200 x200, zero 429   (app traffic untouched)
/health -> 200 (never limited)
server tsc 0; root tsc 144 (unchanged baseline)
```

**A bug my own first config had, caught by testing it:** I initially wrote `burst=5` on the login zone *without* `nodelay`. nginx then **delays** excess requests instead of rejecting them — 25 sequential attempts all returned 200 (each held ~6s), which both hands an attacker a way to tie up connections and makes a mistyped password feel like a hung app. Fixed to `burst=10 nodelay`, retested, now returns 429.

## NOT runtime-verified in the real stack

The Docker daemon is down on this machine, so I could not bring up the compose stack. nginx was validated with `nginx -t` and exercised live on port 8088 with a stand-in upstream, but the **compose wiring** (`frontend:3000` / `backend:5001` upstream names, the profile mount) is verified by inspection only. Run `docker compose --profile nginx up -d` on the target box and hit `:80` before trusting it.

## ⚠ The limits are bypassable as the compose file stands

`docker-compose.yml` publishes `3000:3000` and `5001:5001`. Anything that can reach those ports skips nginx and is not rate limited. On the client's server, drop those two `ports:` mappings (containers still talk over `cmms-net`) or firewall them, and serve from `:80`. **I did not make that change** — it alters how the deployment is reached, which is your call.

## Revert

```bash
rm nginx.conf
git checkout -- README.docker.md
# Express is gitignored — restore the old (dead) limiter block by hand if you want it back;
# it was never applied to any route, so removing it changed no behavior.
```

---

# Pass 9 — architecture P2 / P3 / P4 / P5 (12 Jul 2026)

## P2 — the schema race is dead

`app/api/stock-transactions/stats/route.ts` declared its OWN `StockTransaction` schema (30 fewer fields — no
`sourceDepartment`/`destinationDepartment`, no enums, no pre-hooks) and registered it with
`mongoose.models.X || mongoose.model(...)`. Mongoose's registry is **global per process**, so whichever route a
cold process served first defined the persistence contract for everything. Now it imports `models/StockTransaction`.
The 4 byte-identical inline `ShiftDetail` schemas became one `models/ShiftDetail.ts`.

**Zero `new mongoose.Schema` under `app/`**, enforced by `npm run check:models`.

**Verified the race specifically:** cold-started the server, hit `/api/stock-transactions/stats` **FIRST**, then
created a transfer through the same process — `sourceDepartment`, `destinationDepartment` and `priority` all
persisted (mongosh), and approving it moved stock 50→46 / 20→24 with both `transfer_out`/`transfer_in` history legs.

⚠️ **Behavior change (owner-accepted):** the canonical schema validates. Payloads that used to save silently are
now rejected — description under 10 chars → 400, off-enum `transactionType` → 400. Rejected payloads do not persist.

## P3 — the compiler is (mostly) back on

- `npm run typecheck` (both tiers) and `npm run check:models` added.
- **19 sync-`params` handlers across 10 files** → `Promise` + `await`. They work on Next 15 but break on Next 16;
  two used a **semicolon-less** `const { id } = params` that a naive regex misses — those would have silently
  destructured a Promise and yielded `undefined`. All 19 driven at runtime afterwards (a bad conversion 404s).
- **All 41 `app/api` type errors fixed → 0.** Two were real bugs, not type noise:
  - `assets/[id]/analytics`: `{ $exists: true, $ne: null, $ne: '' }` — a **duplicate key**, so `$ne: null` was
    silently discarded and null start-times leaked into downtime analytics. Now `$nin: [null, '']`.
  - `calendar/leaves` + `calendar/overtime`: `user.accessLevel === 'user'` — **not a value in the enum**, so the
    "you may only create for yourself" guard **had never run**. Any authenticated user could file leave/overtime
    for anyone. The same bug in 3 calendar UI components made `isNormalUser` permanently false.

⚠️ **Behavior change (security fix):** fixed to `'normal_user'`. Verified: `normal_user` creating leave **for
another employee** → 403; overtime → 403; admins unaffected (201).

⚠️ **`next.config.mjs` still has `ignoreBuildErrors: true`.** 93 source errors remain (`data/` fixtures 42,
components 27, lib 9, models 6, stores 5). Flipping the flag before that reaches 0 makes `npm run build` fail and
**the Docker image un-buildable**. Flip it only at 0.

## P4 — one answer per question

| New file | Replaces |
|---|---|
| `lib/http/server-url.ts` | **52 files** declaring the backend URL under 3 names with 2 drifting fallback chains |
| `lib/http/self-origin.ts` | **9 sites / 5 files** deriving the app's own origin 5 different ways |
| `lib/http/envelope.ts` | `ok()/fail()/unauthorized()/forbidden()`; the 4 bare `{error}` returns in `notice-board/[id]` |
| `lib/pagination.ts` → `buildPagination()` | the canonical envelope, for NEW endpoints only |

**The `https://undefined` bug is dead.** `NEXTAUTH_URL || VERCEL_URL ? \`https://${VERCEL_URL}\` : localhost`
parses as `(A || B) ? ...` because `||` binds tighter than `?:`. On this stack `VERCEL_URL` is never set and
compose always sets `NEXTAUTH_URL`, so the URL was the literal string `https://undefined` and the fetch failed
silently in a `try/catch`.

**Proof it was really broken and is really fixed:** creating a maintenance schedule with an assigned technician
now writes a `performances` row:
```
create schedule (technician=Maint Admin) -> 201
performances rows: 1   {"employeeName":"Maint Admin","workHistory":[{"title":"P4 self-origin verification schedule"}]}
```
That write had never once succeeded on this deployment.

Existing pagination shapes were deliberately **not** rewritten — the browser parses those keys by name.

## P5 — `withAuth` + department scoping (STARTED — reference slice only)

> ⚠️ **HISTORICAL — this is what Pass 9 left behind. P5 is now COMPLETE: see Passes 10-14 below.**
> `withAuth` is on 106/111 route files and there are zero hand-rolled department-scoping predicates.

`lib/http/with-auth.ts` owns the preamble every route copy-pastes (auth → 401, `connectDB`, try/catch → 500) and
exposes `scope()`, built on `getDepartmentFilter`/`canAccessDepartment` — helpers that already existed in
`lib/auth-helpers.ts:145,159` with **zero callers**. Someone wrote the security rule and nobody adopted it.

`app/api/parts/route.ts` GET is the migrated reference. Verified against the production build:

```
department_admin (Maintenance)          200  sees ['Maintenance']
department_admin (Production)           200  sees ['Production']
normal_user      (Production)           200  sees ['Production']
no token                                401
dept admin + ?department=Production     200  still ['Maintenance']  <- cannot widen scope
pagination envelope                     unchanged, byte-for-byte
```

**Remaining: 103 hand-rolled scoping sites across 63 route files.** Migrate per module; verify each slice as a
`normal_user`, never only as `super_admin`.

## Regression for all four phases

```
npm run build            : compiled successfully
root tsc                 : 93 source errors (unchanged baseline; app/api = 0)
server tsc               : 0
transfer suite (browser) : 22/22 PASS   (on the PRODUCTION build)
page smoke (browser)     : 10/10 PASS   (on the PRODUCTION build)
```
Note: the dev server intermittently threw `Invalid or unexpected token` on pages while files were being
hot-reloaded mid-edit. It does not reproduce on `next build` + `next start`, which is what ships.

## Revert

```bash
git checkout -- app/ lib/ models/ package.json    # explicit paths only — the tree carries other dirty files
rm -rf lib/http models/ShiftDetail.ts
```

---

# Pass 8 — architecture P1: delete the decoys (12 Jul 2026)

**Why this matters more than the LOC count:** a dead file that is *complete, plausible and correctly typed* is
worse than no file. `grep "how does this repo do departments"` returned the dead Zustand store as readily as the
live React Query hook, and two of the dead components **exported the same symbol name as the live component the
pages actually import** (`MaintenanceRecordTable`, `EmployeePerformanceReport`) — so a naive search told you the
wrong file was in use.

## Deleted — 19 files, 3,633 LOC (all had ZERO importers)

Stores (2): `departments-store.ts` (194), `shift-details-store.ts` (183).
Hooks (6): `use-glass-morphism` (83), `use-location-asset-counts` (42), `use-local-storage` (32),
`use-performance` (26), `use-optimistic-updates` (26), `use-shift-details` (1, empty stub).
Components (11): `employees/employee-performance-report-new` (668), `assets/asset-analytics-tab` (626),
`shift-details/employee-shift-history-dialog` (586), `ticket/ticket-status-dialog` (444),
`maintenance/maintenance-record-table-clean` (296), `sync/asset-parts-sync-button` (277, the browser BOM sync
killed by the BOM campaign), `trial-warning-dialog` (78, trial logic removed in `05e7ea4`),
`page-transition` (28), `auth-initializer` (15), `page-wrapper` (14), `session-provider` (14).
Plus the now-empty `components/sync/` directory.

## Two files the audit's list would have deleted — and why they were KEPT

- **`components/assets/excel-import/index.ts` — NOT DEAD.** Zero importers *by filename*, but it is imported **by
  directory**: `components/assets/excel-import-dialog.tsx:10` does `from "./excel-import"`, which resolves to
  `index.ts`. Deleting it would have broken the Excel asset import. **This is why deadness was re-verified by
  exported-symbol usage AND directory-import resolution, not by the audit's file list.**
- **`components/parts-list-table.tsx` (675 LOC)** — genuinely unimported, but `app/parts/page.tsx` re-implements a
  parts table inline inside a 1,947-line god file. Owner decision (taken: keep): P8 should decide whether to adopt
  this component rather than throw away what may be the cleaner implementation.

## Verification

```
root tsc:    139 -> 138 errors (one error lived in a deleted file; zero "Cannot find module")
server tsc:  0
npm run build: green
browser (Playwright, real login as department_admin), 10/10 pages, zero page errors:
  /maintenance   200   <- live twin of the deleted -clean file still renders
  /employees     200        /employees/{id} 200, renders EmployeePerformanceReport (twin of deleted -new)
  /shift-details 200   <- consumed the deleted shift-details-store
  /parts         200        /assets 200   /tickets 200   /stock-history 200
  /locations     200   <- consumed the deleted use-location-asset-counts
  /              200
```

## Revert

```bash
git checkout -- components/ hooks/ stores/   # all 19 were tracked; restores every deleted file
```

---

# Pass 7 — unauthenticated API access (NEW finding, 12 Jul 2026) — CRITICAL

**This was not in `AUDIT_FINDINGS.md`.** It was found by probing the running app, not by reading code, and it is worse than anything else the audit lists: **an anonymous caller could read and destroy data.**

## What was actually exploitable (demonstrated, not theorised)

Against the running stack with **no token at all**:

```
GET    /api/locations           200  -> 3 locations, BOTH departments
GET    /api/tickets             200  -> both departments' tickets
GET    /api/departments         200
GET    /api/maintenance         200      GET /api/maintenance/records   200
GET    /api/maintenance/stats   200      GET /api/performance           200
GET    /api/reports/stats       200  -> business aggregates

PUT    /api/locations/{id}      200  -> renamed a location to "HACKED LOCATION"
DELETE /api/locations/{id}      200  -> location deleted (DB went 3 rows -> 2)
```

Express on **:5001** (published by compose, so reachable directly on the host) additionally served
`/api/employees` (**PII**), `/api/locations` and `/api/departments` with no token.

## Root causes (three distinct patterns)

1. **`// TEMPORARY: Allow access even without authentication for testing`** — 25 handlers fetched the
   user, then ran an **empty** `if (!user) {}` block and carried on. Every department filter below was
   written `if (user && ...)`, so *no user meant no filter*: an anonymous caller was effectively an
   unscoped super admin.
2. **Fabricated fallback identity** — `app/api/maintenance/route.ts` POST *invented* a user when
   unauthenticated (`id: 'test-user-123'`, `accessLevel: 'technician'`) and wrote records as them.
3. **Token present but invalid was treated as authenticated** — `reports` and `ai/asset-analysis`
   checked that a token *string* existed, then proceeded when verification returned no user. A forged
   or expired token got unscoped report data (and free LLM calls).

## Files changed

- **32 Next route files** — real 401 guard (`getUserContext` → `{ success: false, message: 'Authentication required' }`, 401)
  on every handler. Existing department-scoping logic was left exactly as written; only the anonymous
  path changed.
- **3 Express route files** (gitignored tier): `employeeRoutes.ts`, `locationRoutes.ts`,
  `departmentRoutes.ts` now `router.use(validateJWT)` — copying `partRoutes.ts`, which already did.
- **`app/api/maintenance/records/route.ts`, `app/api/maintenance/schedules/route.ts`** — their internal
  employee lookups relied on Express being open (the comment said *"Use the backend server directly to
  avoid authentication issues"*). They now forward the caller's Bearer token, so they keep working.
- **`app/api/employees/[id]/route.ts`** — had **no auth at all** and proxied to Express without
  forwarding the Authorization header. Now: 401 unauthenticated, 403 for non-admins on PUT/DELETE,
  and it forwards the token.
- **Deleted:** `app/api/test-performance/route.ts` (an unauthenticated GET that injected a fabricated
  "Test Employee" performance record into the live DB) and the 0-byte `app/api/test-log/route.ts`.

## Verification

```
ANONYMOUS READS   15/15 endpoints -> 401   (were 200)
ANONYMOUS WRITES  POST /api/maintenance, /api/tickets, /api/performance -> 401
                  PUT + DELETE /api/locations/{id} -> 401   (were 200, and deleted the row)
GARBAGE TOKEN     /api/reports, /api/ai/asset-analysis, /api/locations -> 401
EXPRESS :5001     /api/employees, /api/locations, /api/departments
                  no-token=401, with-token=200   (were 200 with no token)
STILL WORKS       department_admin: locations/tickets/departments/parts/maintenance/reports -> 200
SCOPING INTACT    maint admin sees ['Maintenance']; prod admin + normal_user see ['Production']
NEW 403 RULE      normal_user PUT/DELETE /api/employees/{id} -> 403; GET -> 200
REGRESSION        transfer-form browser suite: 22/22 PASS
TYPES             root tsc: 138 (baseline 139, zero new); server tsc: 0
```

## Known pre-existing bug found (NOT caused by this pass, NOT fixed)

`/api/parts/stats` and `/api/assets/stats` return **401 for authenticated users too**. The Next proxy
sends `x-user-*` headers, but Express requires a Bearer token, so it 401s. Proved by calling Express
directly: `x-user-*` headers → 401 `NO_TOKEN`; `Authorization: Bearer` → 200. Nine proxy routes send
`x-user-*` without forwarding the token (`parts/stats`, `assets/stats`, `dashboard/stats`,
`dashboard/activities`, `notice-board/stats`, `notice-board/[id]`, `daily-log-activities/stats`,
`parts/sync`, `reports/stats`). Left alone — making them work is a behavior change (endpoints that
have always returned 401 would start returning data), which is the owner's call.

## Revert

```bash
git checkout -- app/api   # NOTE: the tree carries other dirty files — revert only the paths above
git checkout -- app/api/test-performance/route.ts app/api/test-log/route.ts   # restore the deleted routes
# Express (gitignored) — remove by hand from employeeRoutes.ts, locationRoutes.ts, departmentRoutes.ts:
#   import { validateJWT } from '../middleware/authMiddleware';
#   router.use(validateJWT);
```

---

# Pass 10 — architecture P5 (withAuth + department scoping) and P6 (service layer), 12 Jul 2026

## The headline: an anonymous caller on the LAN could read maintenance, safety and shift data

Found by probing the running stack, not by reading code. The 12 Jul security pass added `validateJWT` to
**3** Express routers (`employee`, `location`, `department`) and **missed 3 more**. Because
`docker-compose.yml:108` publishes `5001:5001`, these were reachable with **no token at all**:

```
BEFORE (Express :5001, no Authorization header)
  GET /api/maintenance/schedules        200   every department's schedules
  GET /api/safety-inspection/schedules  200   every department's inspections
  GET /api/shift-details                200   employee names, emails, phone numbers (PII)
AFTER
  all three -> 401
```

`shiftDetailRoutes` is backed by the **employee** controller, so it was serving PII.

## And an authenticated cross-department leak: `?department=` was the whole exploit

Every proxy route wrote its department rule as **default-only**:
`if (!searchParams.has('department')) searchParams.set('department', user.department)`.
An explicit `?department=Other` therefore passed straight through to Express. Demonstrated:

```
BEFORE  GET /api/employees?department=Maintenance   as normal_user(Production)
        -> 200, returned the Maintenance employees (name, email, phone)
AFTER   -> 200, returns Production employees only. The param cannot widen scope.
```

Same bug on `maintenance/schedules`, `maintenance/records`, `safety-inspection/records`.

**`safety-inspection/schedules` was worse: not scoped at all, at the database level.**
`safetyInspectionController.getSafetyInspectionSchedules` never destructured `department` from
`req.query`, so the filter was silently discarded and *every user saw every department's inspections*
regardless of what the Next tier sent. `getSafetyInspectionRecords` had the same hole.

## Root cause, and why the fix is small

The repo already had the right mechanism and had simply not mounted it. `enforceDepartmentAccess`
(`server/src/middleware/authMiddleware.ts:319`) **overwrites** `req.query.department` for non-super-admins.
It was mounted on 7 routers (asset, chat, dailyLogActivity, meetingMinutes, noticeBoard, part,
stockTransaction) — which is why assets/locations/meeting-minutes were correctly scoped all along — and
absent from the rest. Same story as `getDepartmentFilter`: the rule was written, nobody adopted it.

## Changed

**Next tier (git-tracked)**
| File | Change |
|---|---|
| `lib/http/with-auth.ts` | NEW `scopeParams(params)`. `scope()` builds a Mongo filter and is useless to the ~52 **proxy** routes, which forward a query string. `scopeParams` **forces** the department instead of defaulting it. |
| `lib/http/bearer.ts` | **NEW** — `getBearerToken` / `authHeader(request)`. |
| `app/api/employees/route.ts` | GET+POST on `withAuth`; GET now uses `scopeParams`. |
| `app/api/maintenance/**` (10 files) | `schedules` GET on `withAuth`+`scopeParams`; `records` GET forces department; **token forwarded on 12 proxy fetches**. |
| `app/api/safety-inspection/**` (6 files) | same; **token forwarded on 14 proxy fetches**. |

Locking Express *required* the token forwarding first: those proxies sent `x-user-*` headers but **not**
`Authorization`, so `validateJWT` would have 401'd the app's own maintenance and safety pages. (This is the
same defect that still breaks `parts/stats` + `assets/stats` — 9 proxy routes, listed as open.)

**Express tier (gitignored — no `git checkout` safety net; revert by hand)**
| File | Change |
|---|---|
| `routes/maintenanceRoutes.ts` | `router.use(validateJWT)` (had **none**) + `enforceDepartmentAccess` on `/schedules`, `/records`, `/stats` |
| `routes/safetyInspectionRoutes.ts` | `router.use(validateJWT)` (had **none**) + `enforceDepartmentAccess` on `/schedules`, `/schedules/stats`, `/records` |
| `routes/shiftDetailRoutes.ts` | `router.use(validateJWT)` (had **none**) + `enforceDepartmentAccess` on `/` |
| `routes/employeeRoutes.ts` | `enforceDepartmentAccess` on `/` (it had JWT, but the caller still chose the department) |
| `controllers/safetyInspectionController.ts` | **honour `department`** in the schedules AND records filters — it was never read |

## P6 — the service layer (Next tier)

`app/api/reports/route.ts`: **1,252 lines → 288**, one export → still one, but the 17 pure analytics
functions (MTBF, uptime, completion rate, cost trend, colours) are now importable and testable:

```
lib/domain/reports/{colors,time-ranges,charts,overview,assets,maintenance,inventory,fallback,index}.ts
lib/http/internal-fetch.ts   <- makeInternalAPICall + fetchAllInternal, next to lib/fetch-all-pages.ts
```

Verbatim move, computed from the call graph so the modules layer acyclically. `lib/domain/` imports
nothing from the app — it is the bottom of the graph.

## Verification (all runtime, production build, not `next dev`)

A golden-output differ (`before`/`after` JSON of **145 probes** = 29 endpoints × 5 identities:
super_admin, dept_admin(Maintenance), dept_admin(Production), normal_user(Production), no token) recorded
the exact rows each identity can see, including the escalation probe `?department=<the other one>`.

```
SCOPING DIFF (before -> after): 11 diffs, ALL of them the leak closing, ZERO collateral.
  parts, assets, tickets, locations, stock-transactions, daily-log-activities,
  shift-details, meeting-minutes, notice-board, departments -> byte-identical.
FINAL LEAK SWEEP: across all 145 probes, no Production identity can see ANY Maintenance row.
EXPRESS :5001 no token -> maintenance/safety/shift-details all 401 (were 200).
REPORTS (P6): 72 responses (6 types x 4 ranges x 3 identities) -> BYTE-IDENTICAL.
transfer-e2e : 22/22 PASS      page-smoke : 10/10 PASS
root tsc     : 93 source errors (unchanged baseline); app/api = 0.  server tsc: 0.
npm run build: compiled successfully.
```

## ⚠️ Behaviour changes (correct, but they change what users see — flagged, not slipped in)

1. A `normal_user` / `department_admin` can no longer read another department's employees, maintenance
   schedules/records, or safety inspections/records. **This is the security fix.** If any workflow relied
   on cross-department visibility, it will now be scoped.
2. Safety inspections become department-scoped **for the first time** — previously everyone saw everything.
   `super_admin`'s `?department=` filter on safety now actually filters (it used to be ignored).

## Revert

```bash
# Next tier
git checkout -- app/api/employees app/api/maintenance app/api/safety-inspection app/api/reports lib/http/with-auth.ts
rm -rf lib/domain lib/http/bearer.ts lib/http/internal-fetch.ts
# Express tier is NOT in git — remove by hand:
#   maintenanceRoutes.ts / safetyInspectionRoutes.ts / shiftDetailRoutes.ts:
#     delete the `import { validateJWT, enforceDepartmentAccess }` line, the `router.use(validateJWT)`,
#     and each `enforceDepartmentAccess,` argument
#   employeeRoutes.ts: drop `enforceDepartmentAccess,` from GET '/'
#   safetyInspectionController.ts: drop `department,` from both destructures and both `filter.department` blocks
```

## Found, NOT fixed (no scope creep)

- **`/api/media/upload` is unauthenticated** (`server/src/routes/media.ts` has no `validateJWT`, and multer
  has no `fileFilter`). Anyone reaching :5001 can write files to disk. I did **not** lock it: the browser
  reads its token via `Cookies.get('auth-token')` (`lib/cloudinary-config.ts:26`) and **nothing in this app
  ever sets that cookie** (it uses localStorage), so adding `validateJWT` would break every image upload.
  The fix is two lines — read the token from localStorage in `cloudinary-config.ts`, then mount `validateJWT`
  — but it is a frontend change, so it needs its own verification pass.
- `profileRoutes` has no `router.use(validateJWT)` but its handlers already 401 (verified). Left alone.
- **Safety-inspection performance rows never persist**: `storeSafetyInspectionPerformanceData`
  (`app/api/safety-inspection/schedules/route.ts:27`) calls `/api/employees` with **no** Authorization
  header, so the lookup 401s and the write is skipped inside a `try/catch`. Its maintenance twin forwards
  the token (P4 fixed that one). Same class as the `https://undefined` bug. One-line fix; not mine to make.

## Still open in P5/P6

- **P5 is NOT finished.** 4 of 82 route files are on `withAuth`. The `accessLevel` predicate still appears
  **235 times across 82 files** (the "103 sites" in the old notes counted only the `!== 'super_admin'`
  variant). What is done is the part that was *exploitable*; the rest is duplication, not exposure.
- **P6 Express half not started**: `server/src/services/` still does not exist; 9,868 lines of business
  rules remain welded to `req`/`res`. The dead global error handler (`index.ts:406-475`, 0 callers) is
  **not** wired — doing so turns Mongoose ValidationErrors from 500 into 400 on every endpoint, which needs
  owner sign-off.

---

# Pass 11 — P5 continued: the `role === 'admin'` trap, and three more cross-department leaks (13 Jul 2026)

## The root cause behind most of them

`app/api/auth/login/route.ts:98` maps **both** `super_admin` **and** `department_admin` to the backend
JWT claim `role: 'admin'`:

```ts
const backendRole = employee.accessLevel === 'super_admin' || employee.accessLevel === 'department_admin'
  ? 'admin' : ...
```

So **every route that scopes on `user.role !== 'admin'` leaves every department admin completely unscoped.**
The canonical rule is `accessLevel`. `role` is a *backend authorization* claim, not a scope key.

## Leaks found and fixed (all demonstrated at runtime, all as a Production user)

| # | Endpoint | Before | Cause |
|---|---|---|---|
| 1 | `GET /api/tickets` (as **department_admin**) | saw **every department's** tickets | scope gated on `user.role !== 'admin'` → false for all dept admins |
| 2 | `GET /api/tickets?department=Maintenance` | returned the Maintenance ticket | the `?department=` branch **assigned `filter.$or` again**, replacing the user's scope |
| 3 | `GET /api/tickets?search=maint` | returned **both** departments' tickets | `search` was spread INTO the scope's `$or`, making the filter "my department **OR** anything matching the search" |
| 4 | `GET /api/performance?department=Maintenance` | returned Maintenance employees' work history | `if (department) filter.department = department` ran **first**, and the scope was only in its `else` |
| 5 | `POST /api/maintenance` (as dept_admin) | could create maintenance work **in another department** | `if (!data.department \|\| user.role !== 'admin')` — false for dept admins, so the body's department won |

`app/api/tickets/route.ts` now builds its filter with `$and` of composable conditions, so a later filter can
only ever **narrow** the scope — it can no longer replace it. `performance` uses `scope()`.

**Verified:**
```
normal_user(Production):
  /api/tickets                          -> TKT-P-1          (own department only)
  /api/tickets?department=Maintenance   -> (none)           (was: TKT-M-1)
  /api/tickets?search=maint             -> (none)           (was: TKT-M-1, TKT-P-1)
  /api/performance?department=Maintenance -> Prod Admin/Production   (was: Maint Admin/Maintenance)
super_admin keeps full cross-department reach on all of the above.
POST /api/maintenance {department:'Maintenance'} as Production dept_admin
  -> stored with department = "Production"   (was: Maintenance)
```

## Also migrated to `withAuth` (pure refactor — required to produce ZERO behaviour diffs, and did)

`locations`, `shift-details`, `activity-logs`, `stock-transactions`, `daily-log-activities`, `meeting-minutes`.
The three native-driver routes (`stock-transactions`, `daily-log-activities`, `meeting-minutes`) take
`{ connect: false }` and keep their own `connectToDatabase()` — `withAuth`'s `connectDB` is the *mongoose* pool.

**`withAuth` adoption: 4 → 12 route files.**

## Verification

```
golden differ (145 probes, 29 endpoints x 5 identities):
  4 diffs — ALL of them /api/tickets, ALL the leak closing.
  The 6 withAuth migrations produced ZERO diffs.
atomic stock path (driven over the API, DB asserted):
  create transfer -> 201 ST26070001
  approve as DESTINATION admin (two-party rule) -> 200
  PT-M-001 50 -> 46 | PT-P-001 20 -> 24 | inventory_history: transfer_out, transfer_in
page-smoke: 10/10 PASS
root tsc: 93 source errors (unchanged baseline); app/api = 0; server tsc: 0; build green.
```

## ⚠️ FOUND, NOT FIXED — a live bug that blocks stock entry for hours every day

**`models/StockTransaction.ts:39` rejects today's date for any timezone ahead of UTC.**

```ts
validate: { validator: (value: Date) => value <= new Date(),
            message: 'Transaction date cannot be in the future' }
```

A date-only value (`"2026-07-13"`) casts to **UTC midnight**. At 00:17 IST on 13 Jul (= 18:47 UTC on 12 Jul),
`2026-07-13T00:00:00Z` is still **5 hours in the future**, so the transaction is rejected:

```
transactionDate=2026-07-13 -> REJECTED: "Transaction date cannot be in the future"
transactionDate=2026-07-12 -> CREATED  ST26070001
```

The stock-transaction **form defaults to today's local date**, so this is reachable from the UI.
**For TYJ in Singapore (UTC+8) this means no stock transaction can be created between 00:00 and 08:00 local,
every single day.** This is what made `transfer-e2e` fail (A4/A7/A8) — it is **not** a regression from this
pass: the same suite passed 22/22 twice earlier the same session, and the atomic transfer path is proven
intact above by driving it over the API with an accepted date.

Fix is one line (compare against end-of-day UTC, or normalize the incoming date), but it changes validation
behaviour, so it is the owner's call. **This should be fixed before go-live.**

## Revert

```bash
git checkout -- app/api/tickets app/api/performance app/api/maintenance/route.ts \
  app/api/locations app/api/shift-details app/api/activity-logs \
  app/api/stock-transactions app/api/daily-log-activities app/api/meeting-minutes
```

---

# Pass 12 — P5 FINISHED (all 111 route files) + the stock-transaction date bug (13 Jul 2026)

## Result

| | before | after |
|---|---|---|
| route files on `withAuth` | 12 / 111 | **106 / 111** |
| handlers migrated this pass | — | **161** (149 mechanical + 12 by hand) |
| cross-department leaks found by the sweep | 7 | **0** |
| stock transactions creatable at 00:00–08:00 local | **no** | yes |

**P5 IS COMPLETE.** Only **5 hand-rolled handlers** remain, and all five must stay that way:
`auth/login` POST, `auth/signup` POST, `auth/validate` GET (public by design) and `profile` GET+PUT
(a pass-through — Express authenticates it). `auth-disabled` exports no handlers.
Of the **83** files referencing `accessLevel`, **81** are on `withAuth`; the other 2 are login/signup.

The first automated pass migrated 149 handlers and **refused 12** whose shape did not match — a
comment or another statement sat between `const user = await getUserContext(request)` and
`if (!user)`, `let user` was declared before the `try`, or the route checked only that a token
STRING existed (letting Express verify it). Refusing beats half-editing: those 12 were left
byte-for-byte alone and then migrated by hand in a second pass, re-verified with the same sweep.

## The verification net (this is what made a 149-handler change safe)

The old 145-probe differ only covered **list** endpoints. A new sweep hits **every one of the 79 GET
routes** with 5 identities (super_admin, dept_admin×2, normal_user, no token) = **375 probes** — and
resolves every dynamic segment to a **Maintenance-owned** entity, so each `[id]` route doubles as a
cross-department escalation probe. Plus a method sweep asserting all 35 static write handlers 401.

The work was split into two phases so the diff stayed legible:
- **Phase A — the migration.** Pure refactor ⇒ the bar was ZERO diffs. Result: **NO DIFFS / 375**.
- **Phase B — the guards.** Result: **exactly 13 diffs, all cross-department 403s, ZERO diffs for
  super_admin or the owning department.**

## Leaks the wide sweep found (invisible to the list-only differ) — detail routes had NO scoping

A Production user could read a **Maintenance** entity by id on all seven:

| Endpoint | Was | Cause |
|---|---|---|
| `GET /api/employees/:id` | 200 — another dept's employee PII | Express serves by id with no dept check |
| `GET /api/employees/:id/work-history` | 200 | same |
| `GET /api/employees/:id/analytics` | 200 — perf metrics | same |
| `GET /api/maintenance/:id` | 200 | same |
| `GET /api/maintenance/schedules/:id` | 200 | same |
| `GET /api/safety-inspection/schedules/:id` | 200 | same |
| `GET /api/stock-transactions/:id` | 200 | `accessLevel === 'department_admin'` was a **standalone** grant — any dept admin could read any dept's transaction |

All now `403` cross-department; `super_admin` and the owning department unchanged at `200`.

⚠️ **The stock-transaction guard deliberately allows THREE parties** — `department`,
`sourceDepartment`, `destinationDepartment` — because the two-party workflow requires the
**destination** admin to open an incoming transfer in order to approve it (`canManageTransaction`,
`.../[id]/status/route.ts`). Verified: destination admin GET → 200, approve → 200, stock moved.
A naive `department`-only check here would have broken every cross-department transfer.

## The regression I introduced, caught by testing the FAILURE path

Removing each route's outer `catch` also removed its Mongoose error mapping (10 files mapped
`ValidationError` → 400, 7 mapped duplicate-key → 409). Validation failures started returning **500**.
The GET sweep could never have caught this. Fixed by moving the mapping into `withAuth` **once** —
which is the point of the phase — preserving the `details[]` array that `lib/api.ts` unwraps so the UI
shows *why* a save was rejected (the transfer suite's E2 check depends on it).

**Behaviour change (accepted, and an improvement):** routes that previously returned 500 for a
Mongoose ValidationError now return **400** consistently.

## The stock-transaction date bug — FIXED (both halves)

`models/StockTransaction.ts` validated `value <= new Date()`. The form submits
`format(date, 'yyyy-MM-dd')` — **date-only** — which Mongoose casts to **UTC midnight**. In any
timezone ahead of UTC the user's own "today" is therefore a future *instant*:

> **In Singapore (UTC+8) NO stock transaction could be created between 00:00 and 08:00 local. Every day.**

`components/stock-transactions/stock-transaction-form.tsx:74` had the **same** check client-side, and
it bit even harder: a saved date reads back as 05:30 (IST) / 08:00 (SGT) *today*, so **reopening a
transaction to edit it left the form permanently invalid and the Update button silently did nothing.**
The server fix alone would not have fixed editing — the e2e suite caught it.

Both now compare **calendar days, not instants** (server allows for the max real UTC offset, +14).

```
local 2026-07-13 00:50 IST  /  UTC 2026-07-12 19:20   <- the window that used to be dead
  2026-07-12 (yesterday) -> ACCEPTED
  2026-07-13 (TODAY)     -> ACCEPTED  (was 400 "cannot be in the future")
  2026-07-14 (tomorrow)  -> REJECTED  400 + details[]   (still correctly refused)
  2026-07-18             -> REJECTED  400
```

## Verification

```
Phase A sweep  : NO DIFFS / 375 probes  (79 GET routes x 5 identities)
Phase B sweep  : 13 diffs — all cross-dept 403; 0 affecting super_admin or the owning dept
write handlers : 35/35 still 401 without a token
transfer-e2e   : 22/22 PASS  (browser, production build) — including C1 (edit) and E2 (details toast),
                 run at 00:5x local, which was IMPOSSIBLE before the date fix
two-party xfer : destination admin GET 200 -> approve 200 -> 50→46 / 20→24, both history legs
page-smoke     : 10/10 PASS
root tsc       : 93 source errors (unchanged baseline); app/api = 0; server tsc 0; build green
```

## A near-miss worth recording

The first transformer used a **regex** to find each handler's outer `catch`. It cut into the middle of
a statement and corrupted files (`return NextResponse.json(data, { status: 200` — unterminated).
Caught immediately by `tsc`, restored from a pre-flight copy of `app/api`, and rewritten to locate the
try/catch by **brace matching**. It also now refuses any handler with an outer `finally` (discarding
one would drop `session.endSession()`). **Do not "simplify" that back to a regex.**

## Revert

```bash
git checkout -- app/api lib/http/with-auth.ts models/StockTransaction.ts \
  components/stock-transactions/stock-transaction-form.tsx
```


---

# Pass 13 — the last 12 handlers (13 Jul 2026)

The 12 handlers Pass 12's transformer deliberately refused are now migrated, so **P5 is finished**:
`assets` GET, `reports` GET, `notice-board` GET, `chat/department` GET, `departments` POST,
`departments/[id]` PUT+DELETE, `meeting-minutes` POST, `meeting-minutes/[id]` PUT,
`daily-log-activities/[id]` PUT, `calendar/overtime` POST, `tickets/[id]/activity` POST.

Four of them (`assets`, `notice-board`, `chat/department`, `reports`) had authenticated by checking
only that a **token string existed**, leaving verification to Express. They now go through
`getUserContext`, which verifies the JWT signature and loads the employee — a strengthening, not just
a refactor. The token itself is still extracted and forwarded to Express.

**withAuth adoption: 12 → 106 of 111 route files. Hand-rolled handlers: 17 → 5, all public/pass-through.**

## Verification

```
375-probe sweep vs pre-migration : NO DIFFS (79 GET routes x 5 identities)
write handlers, no token         : 35/35 -> 401
role gates preserved (departments, newly migrated):
  POST   /api/departments      super_admin -> 201 | normal_user -> 403
  PUT    /api/departments/:id  normal_user -> 403
  DELETE /api/departments/:id  super_admin -> 200
transfer-e2e : 22/22 PASS    page-smoke : 10/10 PASS
root tsc     : 93 (unchanged baseline) | app/api 0 | server tsc 0 | build green
```

---

# Pass 14 — P5 half 2: the department rule now has ONE definition (13 Jul 2026)

Pass 12/13 finished the `withAuth` half. This finishes the half the plan actually names:
*"adopt the already-written, zero-caller `canAccessDepartment` / `getDepartmentFilter`."*

| | before | after |
|---|---|---|
| routes using the canonical helpers | 11 | **50** |
| `scope()` / `canAccess()` / `scopeParams()` / `getDepartmentFilter()` sites | ~11 | **~62** |
| **plain department-scoping predicates still hand-rolled** | ~172 | **0** |

`scope()` gained an optional field name (`scope({}, 'departmentName')`) because calendar/dashboard
collections name the column `departmentName`, and `canAccess()` now accepts `string | undefined`
(several call sites reach it through optional chaining). Both are exactly the old semantics.

## What was converted (each provably identical, not "close enough")

- `!super_admin && x.department !== user.department` → `!canAccess(x.department)` — 27 sites.
  `canAccessDepartment` is *literally* `super ? true : user.department === target`, so the negation is
  the same boolean.
- `if (!super_admin) { q.department = user.department } else if (dep) { … }` → `Object.assign(q, scope({}))`
  plus a `super_admin && dep` narrowing — 11 sites. The else-branch only ever ran for a super_admin.
- `super_admin ? {} : { department: user.department }` (ternary/spread) → `scope({})` — 9 sites.
- `if (!super_admin) params.set('department', …)` → `scopeParams(params)` — 6 proxy sites.
- Two write paths: `meeting-minutes` POST pins the body department via `scope()`, `parts/[id]` PUT
  guards it via `canAccess()`.
- Two sites live in **module-level helpers** where `withAuth`'s closure is out of reach
  (`dashboard/*`, `ai/asset-analysis`) — they call `getDepartmentFilter(user)` / `canAccessDepartment(user, …)`
  directly, which is the same single definition. In `ai/asset-analysis` the helper's `user` parameter
  **defaults to null**, so the `user &&` guard is load-bearing and was preserved.

## What was deliberately NOT converted — these are DIFFERENT rules, not the department rule

Folding them into `scope()` would change behaviour. The plan's own finding (API-2) said as much:
*"the rules genuinely differ per route."*

- **Role gates** — "may a `normal_user` create an employee at all", "only super administrators can
  delete a department". Not department scoping.
- **`normal_user` self-service** — calendar leave/overtime, daily-log verification.
- **Multi-condition access** — `tickets` (`department` OR `assignedDepartments` OR `isOpenTicket` OR
  `assignedUsers`) and `stock-transactions` (the **three-party** transfer rule: department +
  sourceDepartment + destinationDepartment).
- **`!body.department || !super_admin` write pins** (`maintenance`, `shift-details`,
  `safety-inspection/records`): the extra `!body.department` disjunct means a super_admin who omits a
  department ALSO gets pinned — `scope()` would not do that. Not equivalent; left alone.
- **super_admin-only aggregation branches** (`employees/stats`, `stock-transactions/stats`) — these
  pick a different pipeline, not a filter.

## Verification

```
375-probe sweep (79 GET routes x 5 identities) : NO DIFFS   <- pure refactor, the bar was zero
write handlers, no token                       : 35/35 -> 401
cross-department writes:
  PUT  /api/parts/:maintPart          as normal_user(PROD) -> 403
  PUT  /api/parts/:prodPart {department:'Maintenance'}     -> 403  (cannot move a part out of its dept)
  POST /api/meeting-minutes {department:'Maintenance'} as PROD user
       -> stored department = "Production"   (pinned by scope())
transfer-e2e : 22/22 PASS      page-smoke : 10/10 PASS
root tsc     : 93 (unchanged baseline) | app/api 0 | server tsc 0 | build green
```

## One transformer bug, caught by tsc

A substitution replaced an `if (!super) {…}` block whose `else if` branch it did not consume, leaving
`Object.assign(...); else if (...) {` — invalid syntax. `tsc` caught it immediately; the else-branch was
restored as an explicit `super_admin && filters.department` narrowing. **This is the third time a
regex-shaped edit has bitten in this campaign — always gate on `app/api` tsc = 0 before building.**

## Revert

```bash
git checkout -- app/api lib/http/with-auth.ts
```

---

# Pass 15 — P6: the Express service layer + the dead error handler is now wired (13 Jul 2026)

## Result

**The Express tier has a service layer for the first time**, and the global error handler that had
**zero callers** since it was written now has **87**.

| | Before | After |
|---|---|---|
| `server/src/services/` | did not exist | employee, ticket, part (+ `userContext`) |
| `next(error)` callers | **0** | **87** across 12 controllers |
| Handlers reaching the global handler via `asyncHandler` | 0 | 30 (the 3 extracted controllers) |
| Unescaped user-input `$regex` / `new RegExp` sites | 18 | **0** |
| Root endpoint advertising the unmounted `/api/stock-transactions` | yes | no (derived from the mount table) |

## What changed

**New (`server/src/`)**
- `utils/appError.ts` — `AppError(status, message, errors?)`: how a service says "404" with no `res` to
  write to. Plus `isMappedError()` — the errors the global handler maps to a non-500 status.
- `utils/asyncHandler.ts` — Express 4 does **not** catch an async rejection; without this a throwing
  controller hangs the request. Wraps the 30 handlers of the 3 extracted controllers.
- `services/userContext.ts` — the caller as a plain object, so a rule can be invoked without faking a
  `req`. Carries the one-line reminder: **scope on `accessLevel`, never on `role`**.
- `services/{employeeService,ticketService,partService}.ts` — rules moved **verbatim**.

**Controllers → thin adapters.** `employeeController` 1,215 → 133 lines, `ticketController` 867 → 170,
`partController` 816 → 82. They parse the request, call the service, render the envelope. No try/catch.

**The other 12 controllers keep their own `catch`** and delegate ONLY the mapped errors:
```ts
if (isMappedError(error)) { next(error); return; }
res.status(500).json({ /* unchanged */ });
```
So every existing 500 envelope and message is preserved byte-for-byte, and only genuine
validation/cast/duplicate failures change status. That was the whole point of the owner sign-off.

## ⚠️ Behaviour changes (approved, and each one demonstrated)

1. **A Mongoose `ValidationError`/`CastError` now returns 400, and a duplicate key 409, instead of 500** —
   on every Express endpoint. Proved: `GET /api/tickets/not-an-objectid` → **400 "Invalid resource ID
   format"** (was 500); same for assets, locations, departments.
2. **`GET /api/employees/shift-details` and `/api/employees/stats` are now department-scoped.** They had
   **no** `enforceDepartmentAccess` mounted, so any authenticated caller could read another department's
   employee PII by asking for it on :5001. The scope now lives in the service, not in a middleware that
   may or may not be mounted.
3. **Employee stats are scoped** — a department admin's `departmentBreakdown` is now their own department
   only, where it used to be every department.

⚠️ **Consequence of (1) worth knowing:** `app/api/tickets/[id]/route.ts:369` treats an Express **500** as
"backend unavailable" and then deletes the ticket from the local DB as a fallback. A bad ObjectId used to
500 and trigger that local delete; it now returns 400 and does not. That is a correctness improvement, but
it is a live change to a delete path.

## Verification (all runtime, production build, not `next dev`)

```
Express probe   : 28/28 PASS  (auth 401s, CRUD, scoping, escalation, failure paths)
scope sweep     : 375 probes — 0 cross-department leaks, 0 anonymous 200s, ZERO 5xx
transfer-e2e    : 22/22 PASS  (the atomic stock path is intact)
page-smoke      : 10/10 PASS
server tsc      : 0        root tsc: 95, none in any file this pass touched; app/api still 0
```

## The transformer bug (fourth of the campaign — the pattern holds)

The guard-insert script emitted `}}` instead of `}` (a `.replace()` template mistaken for `.format()`),
corrupting 77 sites. `tsc` caught it instantly. **`/server` is gitignored and untracked, so there was no
`git checkout` to fall back on** — it had to be repaired forward with a second brace-matching pass.
The script's *refusal* logic was what saved `safetyInspectionController`: it writes `return res.status(500)`,
which the pattern did not match, so the script refused all 10 sites rather than half-editing them, and they
were done in a separate targeted pass. **Refusing beats half-editing — again.**

## Found, NOT fixed (no scope creep)

- **`partController.getAllParts` scopes on `role === 'admin'`, not `accessLevel`** — the Express twin of the
  trap Pass 11 fixed in the Next tier. It is **latent, not live**: `enforceDepartmentAccess` forces
  `req.query.department`, which the admin branch then applies, so a department admin currently sees only
  their own parts (verified on :5001). It becomes a real leak the moment that middleware is unmounted.
  Moved verbatim; changing parts visibility is a product decision.
- **A `super_admin`'s ticket LIST is silently scoped to their own department.** `TicketService.list` falls
  back to `user.department` when no `?department=` is given, so a super admin sees 1 of 2 seeded tickets in
  the list while `/api/tickets/stats` counts both. Pre-existing; moved verbatim.
- `server/src/models/{StockTransaction,Part}.ts` still inline their enum literals instead of importing the
  shared constants (EXP-1) — the two tiers can still drift. Not done: `server/` has its own `rootDir`, so a
  genuinely shared module needs a build-config change, which is not a refactor.
- `lib/part-stock-sync.ts:135,234` still calls the app's own API over HTTP.
- The `/api/docs` route inventory is still hand-maintained (only the root `/` one is now derived).

## Revert

```bash
# /server is NOT in git — there is no checkout to fall back on. By hand:
#   rm -rf server/src/services server/src/utils/{appError,asyncHandler}.ts
#   restore the 3 controllers from the owner's backup zip
#   in the other 12 controllers, delete each `if (isMappedError(error)) { next(error); return; }` block
#   and the `next: NextFunction` params + the two new imports
#   in server/src/index.ts, restore the literal app.use() list and the literal `endpoints` object
```

---

# Pass 16 — P7: the maintenance store, and a bug that was never real (14 Jul 2026)

## The headline: "the maintenance filters are inert" is FALSE

`STATE.md`, `HANDOFF.md` and `ARCHITECTURE_PLAN.md` (ST-1) all asserted that the maintenance search box
and status/priority filters **do nothing**. They work. Demonstrated in a browser against the production
build, BEFORE any code was changed:

```
schedule rows BEFORE search        : 2
schedule rows AFTER nonsense search: 0     <- it filters
schedule rows AFTER clearing       : 2
```

**Both halves of the old claim were half-right, which is how it survived three documents.** The nested
`get().filterSchedules()` calls inside `set()` recipes ARE discarded (`maintenance-store.ts:72,79,257,264,
271,277`) — that part was true. But `app/maintenance/page.tsx:73-80` ran a `useEffect`, keyed on the filter
values, that called `filterSchedules()`/`filterRecords()` from **outside** any `set()`. That effect is what
made the filters work. Nobody read the consumer.

**Consequence:** the "OWNER SIGN-OFF — maintenance filters start working" gate in ARCHITECTURE_PLAN §5.7 and
§8 was gating a behaviour change **that does not exist**. This pass therefore had to *preserve* working
filters, not switch them on. The doc rows have been deleted from STATE.md and HANDOFF.md.

**Method note:** the plan's own ST-1 finding cited `stores/maintenance-store.ts:257` and stopped there. The
rule "read every file you will change **plus one caller**" is exactly what would have caught it.

## What changed

| File | Before | After |
|---|---|---|
| `stores/maintenance-store.ts` | 669 lines: schedules, records, stats, filtered shadow arrays, 8 fetch/mutate actions | **126 lines, UI state ONLY** — filter selections, dialogs, selection |
| `hooks/use-maintenance.ts` | — | **NEW.** `useMaintenanceSchedules/Records/Stats` + 6 mutations, all invalidating `maintenanceKeys.all` |
| `lib/domain/maintenance/filters.ts` | — | **NEW, pure.** `filterSchedules` / `filterRecords` / `calculateStats`, moved **verbatim** out of the store's `set()` recipes |
| 7 consumers | store actions + `filteredX` from the store | React Query hooks; `filteredX` derived in a `useMemo` |

Deriving the filtered list in the consumer is the actual fix: a `useMemo` **cannot** have the nested-`set()`
bug, so the class of defect is gone rather than patched.

## Two real bugs found while migrating (both pre-existing, both now fixed)

1. **Duplicating a maintenance schedule never refreshed the list.**
   `maintenance-schedule-table.tsx:92` read `if (typeof refreshSchedules === 'function')` — and
   `refreshSchedules` **was never declared in that file**. `typeof` on an undeclared identifier is legal and
   yields `"undefined"`, so the guard was always false and the branch was dead. The new schedule only appeared
   after a page reload. Now calls `invalidateMaintenance()`.
2. **The overall report always rendered the PREVIOUS data on first open.**
   It did `await fetchRecords({fetchAll:true})` and then `setAllRecords(records)` — reading `records` from the
   stale closure captured before the await. React Query removes the pattern entirely.

## Verification (runtime, production build)

```
maintenance filter probe : 2 -> 0 -> 2 rows   (identical BEFORE and AFTER the migration)
transfer-e2e             : 22/22 PASS
page-smoke               : 10/10 PASS
root tsc                 : 89  (was 92 — the migration removed 3 pre-existing errors)
npm run build            : OK
```

## Revert

```bash
git checkout -- stores/maintenance-store.ts app/maintenance components/maintenance
rm hooks/use-maintenance.ts lib/domain/maintenance/filters.ts
```

---

# Pass 17 — P7: the assets store is gone (14 Jul 2026)

## Result

`stores/assets-store.ts` (402 lines) **deleted**. All 8 consumers now use React Query.

**Over half that store was dead code.** `filteredAssets`, `searchTerm`, `statusFilter`,
`conditionFilter`, `filterAssets()`, `setSearchTerm/setStatusFilter/setConditionFilter`, `setAssets`
and `setDialogOpen` had **zero consumers** — every asset page keeps its own local `searchTerm` and
passes `search` to the API, so **filtering was already server-side**. The `filterAssets()` calls nested
inside `set()` recipes (6 sites, part of ST-1's "23 nested-set sites") were therefore clobbered AND
unread: dead code inside dead code. Nothing rendered `filteredAssets`.

| File | Change |
|---|---|
| `stores/assets-store.ts` | **DELETED** (402 lines) — nothing UI-only was left in it |
| `hooks/use-assets-query.ts` | **NEW** — `useAssets` (list + pagination), `fetchAllAssets`, create/update/delete mutations, `useInvalidateAssets` |
| `lib/domain/assets/transform.ts` | **NEW, pure** — `assetDetailToAsset`, written **three times** in the store |
| `app/assets/page.tsx` | pagination → local state; debounce → `useDebounce`; refresh button → invalidation |
| `app/assets/{equipment,tools,facilities,products}/page.tsx` | fetch effect deleted — the query key carries the search term |
| `components/asset-{creation,edit}-form.tsx` | `useCreateAsset` / `useUpdateAsset` |
| `components/stock-transactions/stock-transaction-form.tsx` | `useAssets({ fetchAll: true })` |

## Three real bugs found while migrating (all pre-existing, all now fixed)

1. **The asset edit form reported success on failure.** The store's `updateAsset` caught its error and
   only `console.error`'d it — no rethrow. The form does `await updateAsset(...)` then
   `toast.success('Asset updated successfully!')`, so a failed update showed a green toast. (`addAsset`
   rethrew correctly; `updateAsset` and `deleteAsset` did not.) The mutations now throw.
2. **The assets report rendered stale data.** `generateAssetsReport()` did
   `await fetchAssets({fetchAll:true})` → `await new Promise(r => setTimeout(r, 100))` → read the store.
   Any request slower than 100ms reported the PREVIOUS page's assets. Now `await fetchAllAssets()`
   returns the rows directly; the 40-line "if the store method didn't work" fallback that existed to
   paper over this went with it.
3. **The `AssetDetail → Asset` transform had drifted.** Three copies (create, update, fetch); only the
   fetch copy carried `allocated`/`personnel`, so an asset created in the UI lost its personnel fields
   until the next refetch. One definition now.

## ⚠️ Behaviour change (small, worth knowing)

The store used `persist` with `partialize: { assets }`, i.e. it cached the asset list in
**localStorage**. On reload the old page painted stale assets instantly. React Query's cache is
in-memory, so a hard reload now shows the loading state for one request instead of stale rows. Correct
— but it is a visible difference on first paint.

## Verification (runtime, production build)

```
assets browser probe : 9/9 PASS  (rows render; search 2 → 0 → 2 rows server-side;
                                  refresh keeps rows; all 4 category pages load with no page errors)
transfer-e2e         : 22/22 PASS   (the stock form's asset dropdown is now this hook)
page-smoke           : 10/10 PASS
maintenance filters  : 2 → 0 → 2    (unchanged by this pass)
root tsc             : 89 (baseline 89)      npm run build: OK
stores               : 16 → 15
```

## Revert

```bash
git checkout -- app/assets components/asset-creation-form.tsx components/asset-edit-form.tsx \
  components/stock-transactions/stock-transaction-form.tsx stores/
rm hooks/use-assets-query.ts lib/domain/assets/transform.ts
```

---

# Pass 18 — P7: safety-inspection, and a compliance module serving fabricated records (14 Jul 2026)

## The headline: a LIVE endpoint returns invented safety records

`app/api/safety-inspection/records/schedule/[scheduleId]/route.ts` **never touches the database or
Express.** It holds `let records = [...sampleSafetyInspectionRecords]` at module scope and filters,
sorts and paginates that hardcoded array as its response. It is called by
`safety-inspection-schedule-detail.tsx:64` and `safety-inspection-record-detail.tsx:82`, so **the
inspection-history panel on every safety schedule shows fabricated inspections, violations and
compliance scores as if they were real** — not on error, but always.

**NOT FIXED — needs owner sign-off and spans both tiers.** Express has no records-by-schedule endpoint
and `getSafetyInspectionRecords` does not accept a `scheduleId` filter, so the fix is: add `scheduleId`
to the Express records filter, then make the Next route proxy to it like its siblings do.

Separately, the store itself fell back to those same 26 sample schedules/records whenever the API
failed (`safety-inspection-store.ts:405,498`). **Owner ruled 14 Jul: drop it.** A failed fetch now
surfaces as an error and an empty list. That fallback is gone.

## What changed

| File | Before → After |
|---|---|
| `stores/safety-inspection-store.ts` | **573 → 81 lines, UI state ONLY** (filters, page, dialogs, selection) |
| `hooks/use-safety-inspection.ts` | **NEW** — schedules/records/stats queries, 6 mutations, `fetchAllSchedulesForReport` |
| `lib/domain/safety-inspection/filters.ts` | **NEW, pure** — `filterSchedules`/`filterRecords`/`calculateStats`, moved verbatim |
| `app/safety-inspection/page.tsx` | derived lists via `useMemo`; search debounced through the query key |
| 5 components | mutation hooks instead of store actions |

**Note:** unlike maintenance/assets, this store was NOT immer — `filterSchedules()` ran *after* `set()`,
so it had no nested-set bug. Its filters worked. The duplication was real though: the same terms were
sent to the API as query params AND re-filtered client-side. Both layers preserved.

## Two findings while migrating

1. **The safety stats endpoint has never worked.** `GET /api/safety-inspection/schedules/stats` proxies
   to Express `/api/safety-inspection/stats` — a route Express does not mount. It 404s:
   `{"success":false,"message":"Route /api/safety-inspection/stats not found"}`. The store swallowed
   this and silently used its local `calculateStats()`. The new hook preserves exactly that fallback,
   so the tiles keep working — but the endpoint is dead and should either be mounted or deleted.
2. **A harness gap, not a product bug.** `record.actualDuration.toFixed(1)`
   (`safety-inspection-record-table-enhanced.tsx:206`) throws when the field is absent. `actualDuration`
   is `required` in the model, so real records always carry it — but `seed-multi-dept.js` inserts with
   the raw driver, which skips Mongoose validation, and omitted it. **The seed was fixed**, not the
   component. Worth knowing the render is unguarded.

## Verification (runtime, production build)

```
safety browser probe : 7/7 PASS  (schedules render; search 2 → 0 → 2; records tab clean;
                                  NO sample-data markers anywhere on the page; zero page errors)
assets probe         : 9/9 PASS
maintenance filters  : 2 → 0 → 2
transfer-e2e         : 22/22 PASS
page-smoke           : 10/10 PASS
root tsc             : 89 (baseline 89)      npm run build: OK
```

## Revert

```bash
git checkout -- app/safety-inspection components/safety-inspection stores/safety-inspection-store.ts \
  scripts/dev-harness/seed-multi-dept.js
rm hooks/use-safety-inspection.ts lib/domain/safety-inspection/filters.ts
```

---

# Pass 19 — the fabricated safety records are gone (14 Jul 2026)

## What was wrong

`app/api/safety-inspection/records/schedule/[scheduleId]/route.ts` **never touched the database.** It
held `let records = [...sampleSafetyInspectionRecords]` at module scope and filtered, sorted and
paginated that hardcoded array as its response. `safety-inspection-schedule-detail.tsx:64` and
`safety-inspection-record-detail.tsx:82` render it — so **the inspection-history panel on every safety
schedule showed invented inspections, violations and compliance scores as if they were real.** Always,
not only during an outage.

## The fix (spans both tiers)

| File | Change |
|---|---|
| `server/src/controllers/safetyInspectionController.ts:400,419` | records list now accepts a **`scheduleId`** filter — there was nothing here to ask before |
| `app/api/safety-inspection/records/schedule/[scheduleId]/route.ts` | 67 lines of fabrication → a **proxy**, same shape as its sibling `records/route.ts`. `scopeParams()` forces the department; the path segment is `set()` onto the query so a caller cannot override it |
| `app/api/safety-inspection/{records/[id],schedules/[id],schedules/stats}/route.ts` | dead `sampleSafetyInspection*` imports removed (declared, never read) |
| `data/safety-inspection-sample.ts` | **DELETED — 459 lines.** Zero importers once the above landed |

## Verification (runtime, production build)

```
records-by-schedule probe : 5/5 PASS
  · returns 200
  · returns the REAL record from Mongo          (1 row, notes="SREC-MAINT-1" — matched against the DB)
  · no fabricated sample rows                    (clean)
  · Production user cannot read Maintenance history (0 rows)
  · no token → 401

375-probe scope sweep : 0 cross-department leaks · 0 anonymous 200s · 0 5xx
safety page probe     : 7/7      assets probe : 9/9
transfer-e2e          : 22/22    page-smoke   : 10/10
root tsc              : 85 (was 89 — the deleted sample file carried 4)   app/api: 0   server: 0
npm run build         : OK
```

## Still open (recorded in STATE.md §3)

`GET /api/safety-inspection/schedules/stats` proxies to Express `/api/safety-inspection/stats`, which is
**not mounted** — it 404s, and the UI silently falls back to a local `calculateStats()`. Left alone: the
tiles work, and mounting-vs-deleting the endpoint is a product call.

## Revert

```bash
git checkout -- app/api/safety-inspection data/safety-inspection-sample.ts
# Express is gitignored — by hand: drop `scheduleId` from the destructure at
# safetyInspectionController.ts:400 and the `if (scheduleId)` filter block at :419
```

---

# Pass 20 — P7: daily-log activities (14 Jul 2026)

## Result

`stores/daily-log-activities-store.ts`: **506 → 140 lines, UI state ONLY.**

This module was the cleanest of the four so far: **all filtering was already server-side**, and the
store said so — `filterActivities()` was a documented no-op ("client-side filtering would shadow server
errors and only operate on the current page"). So there was no filter module to extract. The filter
values are UI selections that feed the query key, and the key drives the request.

| File | Change |
|---|---|
| `stores/daily-log-activities-store.ts` | **506 → 140** — filters, page, dialogs, selection |
| `hooks/use-daily-log.ts` | **NEW** — `useDailyLogActivities`, `useDailyLogStats`, `fetchAllActivitiesForReport`, `useDailyLogMutations`, `useInvalidateDailyLog` |
| `app/daily-log-activities/page.tsx` | 6 imperative `fetchActivities(...)` calls deleted; search debounced through the query key; Retry button → `refetch()` |
| 4 components | mutation hooks; `daily-log-activity-view.tsx` had a **dead store import** — removed |

**The mutations still resolve to a BOOLEAN, not a throw.** Every caller is written
`const success = await createActivity(data); if (success) { toast… }` — turning that into a rejection
would have converted every failure into an unhandled promise rejection. `useDailyLogMutations()`
preserves the contract exactly and invalidates on success.

## Harness gap fixed (not a product bug)

`seed-multi-dept.js` inserts daily-log activities with the **raw driver**, which skips Mongoose
validation, and omitted `assetId` — which is `required` in the model. The page renders
`activity.assetId.slice(-6)` unguarded, so the seeded rows crashed it with
`Cannot read properties of undefined (reading 'slice')`. Real records always carry the field. **The seed
was fixed**, not the component — but that render is unguarded, and so is the safety one from Pass 18.

## Verification (runtime, production build)

```
daily-log probe : 7/7 PASS
  · activities render (2 rows)
  · the search term REACHES THE API   (`search=` observed on the outgoing request — this is what
                                        proves the filtering is genuinely server-side, not local)
  · search narrows 2 → 0, clearing restores 2
  · a filter change refetches from the server
  · zero page errors

safety 7/7 · assets 9/9 · maintenance filters 2→0→2 · records-by-schedule 5/5
transfer-e2e 22/22 · page-smoke 10/10
root tsc: 85 (baseline 85)   npm run build: OK
```

## Revert

```bash
git checkout -- app/daily-log-activities components/daily-log-activity \
  stores/daily-log-activities-store.ts scripts/dev-harness/seed-multi-dept.js
rm hooks/use-daily-log.ts
```

---

# Pass 21 — P7: the last 9 stores (14 Jul 2026)

## Result: ZERO Zustand stores hold server data

| Store | Before | After |
|---|---|---|
| `dashboard-store` | 265 | **DELETED** |
| `activity-log-store` | 166 | **DELETED** |
| `chat-store` | 402 | **38** (which chat is open) |
| `stock-transactions-store` | 309 | **84** (filters, dialogs, selection) |
| `notice-board-store` | 379 | **68** |
| `meeting-minutes-store` | 317 | **46** |
| `banner-store` | 304 | **35** |
| `notification-store` | 173 | **31** (popup + session dismissals) |
| `calendar-store` | 512 | **104** (month, view, filters) |

New hooks: `use-dashboard`, `use-activity-log`, `use-chat`, `use-stock-transactions`,
`use-notice-board`, `use-meeting-minutes`, `use-banners`, `use-notifications`, `use-calendar`.
New pure module: `lib/domain/stock/filter-transactions.ts`.

**The remaining 13 stores hold no server data at all** — `auth` (session), `navigation`, `settings`,
and the ten reduced to UI state. `grep -l "Api\.\|apiClient\|fetch(" stores/*.ts` returns only
`auth-store` (login/signup, which IS the session bootstrap) and `settings-store` (the trial endpoint).

## Two more fabrications killed

1. **The dashboard invented recent activity.** On a failed `/api/dashboard/activities` fetch the store
   displayed three hardcoded events — "New HVAC Unit added to Building A", "Generator #3 requires
   scheduled maintenance", "Replacement filters for Air Handler #2" — as if they were real. Gone: a
   failed fetch now shows nothing. (The zeroed stat tiles are KEPT — an empty state is not a fiction.)
2. **`lib/dashboard-api.ts` (97 lines) DELETED.** Its `fetchRecentActivities()` returned that same fake
   list **unconditionally**, and the two hooks in `use-dashboard-query.ts` that called it had zero
   consumers. Only the key factory survives.

## Things the cache made redundant

- **The calendar hand-rolled a request cache**: a module-level `lastFetchedRange` plus an `isLoading`
  guard, both invented to stop the same month being fetched twice. The query key IS the range. Proved:
  clicking back through 5 months issues exactly 5 requests, one per distinct range, no duplicates.
- **The banner store polled every 60s** to see if 5 minutes had passed. That is `staleTime`.
- **13 imperative fetch-kickoff effects** deleted across the nine modules.

## ⚠️ KNOWN BUG, PRESERVED (not fixed — it is a behaviour change, not a refactor)

`markAsRead` on a notification persists the COMPOSITE id (`${relatedId}-${type}-${index}`), but the
read check compares against `alert.relatedId`. **The two never match, so a notification marked read
comes back UNREAD on the next load.** Moved verbatim into `hooks/use-notifications.ts` with the bug
documented at the call site. One-line fix; needs a decision.

## One regression I introduced and fixed

Meeting-minutes went into an infinite render loop (React #185): my `fetchMeetingMinutes`/`fetchStats`
returned a NEW function identity every render, and the page's `useEffect` depended on them. Fixed by
returning React Query's stable `refetch` and by removing the effect entirely — the query key already
carries the filters. **Caught by the browser probe, invisible to tsc and to the build.**

## Verification (runtime, production build)

```
batch1 (dashboard, chat)          : 6/6  — incl. "dashboard shows NO fabricated activities"
batch2 (notice, meeting, stock)   : 9/9  — incl. stock client-side search 2 → 1 rows
batch3 (calendar, notifications)  : 4/5  — the 1 FAIL was my probe's selector, not the app;
                                           month-nav re-proved separately: 5 clicks → 5 distinct
                                           ranges, 1 request each, no loop
assets 9/9 · safety 7/7 · daily-log 7/7 · maintenance filters 2→0→2 · records-by-schedule 5/5
transfer-e2e 22/22 (stock moved 50→45 / 20→25 in Mongo) · page-smoke 10/10
375-probe scope sweep: 0 cross-department leaks · 0 anonymous 200s · 0 5xx
root tsc: 83 (baseline was 85)   app/api: 0   server: 0   npm run build: OK
```

## Still open in P7

**Step 7 — raw `fetch()` in the UI layer: 72 → 59.** The nine stores accounted for 13 of them. The
remaining 59 sit in components (safety-inspection 3, maintenance 3, employees 2, assets 2, …) and are
their own sweep. `lib/api.ts` is ready for it: the FormData guard added in Pass 16 means the uploaders
can route through `apiClient` without breaking multipart.
