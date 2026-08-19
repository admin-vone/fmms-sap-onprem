# ARCHITECTURE_PLAN.md — clean-architecture plan for FMMS

**Analysis only. No code was changed to produce this.** Generated 12 Jul 2026 by a 6-auditor fan-out
(docs-truth, next-api, express, state-data, ui-consistency, components), every finding then adversarially
verified against the code; 67 raised, 59 confirmed, 8 refuted. Refuted items are listed at the bottom —
**do not act on them**, they were checked and are false.

Companion: `ARCHITECTURE_FINDINGS.md` (the 59 verified findings with file:line).
Issue registry stays `AUDIT_FINDINGS.md`. Method stays `PLAYBOOK.md`.

Client has ACCEPTED current product behavior. Anything marked **OWNER DECISION** changes what the user sees
and must be signed off, not slipped into a refactor.

---

# FMMS ARCHITECTURE PLAN

Finding IDs collide across the six auditors (four different "NEXT-1"s). Throughout this plan I re-namespace them: **DOCS-n** (docs-truth), **API-n** (next-api), **EXP-n** (express), **ST-n** (state-data), **UI-n** (ui-consistency), **CMP-n** (components). Original auditor id is given in parentheses on first use.

---

## 1. VERDICT

**It is not a time bomb. It is a working product with one live data-corruption fuse, one live broken code path, and a maintenance cost curve that goes vertical the moment a second developer touches it.**

Blunt version: nothing here is going to lose TYJ's data tomorrow. The atomicity campaign (10 Jul) fixed the thing that actually could. What is left is *cost*, not *catastrophe* — except for two items: the StockTransaction inline schema race (API-3/DOCS-6) which can silently strip `sourceDepartment`/`destinationDepartment` on writes depending on which endpoint a cold Node process serves first, and `https://undefined` (API-6) which means three internal writes have never worked in production. Everything else is a codebase that was built fast by AI, feature-by-feature, with no shared spine — 111 route handlers that each re-derive auth, department scoping, the backend URL, the error envelope and pagination from scratch, and a UI layer where the same button/badge/dialog/filter is written 10–50 times.

The dangerous thing is not the code. It's that **the map is wrong** (DOCS-1 through DOCS-10): the binding PLAYBOOK still tells every future agent that Mongo is standalone and transactions throw, which is an active invitation to revert the fix that made stock approval safe. Fix the docs before you fix anything else, or the next session undoes the last one.

### Scorecard

| Area | Grade | The one fact that drove it |
|---|---|---|
| **Data integrity** | **D** | `app/api/stock-transactions/stats/route.ts:7-49` still registers its own StockTransaction schema. Because both it and `models/StockTransaction.ts:230` use `mongoose.models.X \|\| mongoose.model(...)`, whichever loads first wins **process-wide** — and the stripped copy has 30 fewer fields, no enums, no `required`, and neither pre-hook (no auto `transactionNumber`, no computed totals). Cold-start order decides whether transfers move stock. Not D-minus only because the approval path itself is now correctly atomic (`.../status/route.ts:114,148`). |
| **Security** | **C** | The 401 layer is real now and the regex-hardening pass exists — but it was applied to `search` and not to the filter fields **in the same functions** (`server/src/controllers/assetController.ts:36,40,48,52` raw vs `:66-73` escaped), and `server/src/controllers/departmentController.ts:150,294` interpolate `req.body.name` straight into `new RegExp()`. Meanwhile the department-scoping rule — the actual authorization model — exists in 8 syntactic variants across 210 sites (API-2) and is simply **absent** from 5 Express list endpoints, where the department filter is whatever the caller passes (EXP-8). |
| **Architecture / layering** | **F** | There is no service layer in either tier. `app/api/reports/route.ts` is 1,252 lines with exactly **one export** and 20 module-private functions, including 15 pure analytics functions (MTBF, uptime, turnover) that feed client dashboards and **cannot be imported or tested by anything**. `server/src/controllers/*` is 9,868 lines of business rules welded to `req`/`res`; `server/src/` has no `services/` or `repositories/` dir at all. |
| **State management** | **D** | 21 Zustand stores (6,358 LOC), 18 of them for server data, each hand-splicing local arrays after mutations because there is no cache. `get().filterX()` is called **inside** an immer `set()` recipe at 23 sites — the nested write is discarded by `Object.assign({}, S1, S2)` (verified in `node_modules/zustand/vanilla.js:6-11`), which is why the **maintenance page's search box and status filters are inert today** (ST-1). Two complete, correctly-typed, entirely dead stores sit next to the live React Query hooks as decoys. |
| **API layer** | **D** | `next.config.mjs:4-9` sets `ignoreBuildErrors: true` **and** `ignoreDuringBuilds: true`, so `npm run build` cannot fail on the 139 type errors that exist — one of which (`TS2367` at `app/api/calendar/leaves/route.ts:199`) is the compiler telling you an **authorization branch is unreachable**: `user.accessLevel === 'user'` can never be true, so the "you may only create leave for yourself" check has never run. The compiler found a security bug and was told to be quiet. |
| **UI consistency** | **D** | Six different filter/toolbar idioms across 13 list modules, three pagination idioms across 14 implementations, two toast systems mounted at once, delete confirmation split exactly 10/10 between native `window.confirm()` and shadcn `AlertDialog`. `.glass-card` — with a working dark-mode variant — is defined at `app/globals.css:514` and used by **zero** pages, while the identical gradient is inlined as a `style={{}}` prop **139 times across 24 files**, so dark mode is broken on every card in the app. |
| **Component reuse** | **F** | The print/report engine is copy-pasted into 23 components (16,284 LOC) in 7 CSS variants. Status/priority badge logic is re-implemented ~49–59 times, and `completed` renders **four different ways** — including two different colours for the *same maintenance record* between its table (`default`) and its detail view (`bg-green-100`). 12 components (3,719 lines) have zero importers, including a 675-line parts table that `app/parts/page.tsx` re-implements inline. |
| **Types** | **D** | Type-checking is off at the gate (above). 19 dynamic route handlers across 10 files still read `params` synchronously — fine on Next 15, runtime-breakage on Next 16 — and two of those files **await `params` in some handlers and not others**, which is the signature of an abandoned migration. 7 entities are double-defined across tiers against the same collections, and `Part` has actively drifted (`minStockLevel`/`location` are `required` in Express, optional in Next). |
| **Performance / scale** | **C** | The bad ones were mostly killed (`limit=10000` is gone; `lib/fetch-all-pages.ts` + `capPageSize` are adopted in 21/27 files). What remains is structural: `app/api/reports/route.ts` fans out to its **own** API over HTTP (re-paying auth + JSON serialization + a network round-trip to reach a Mongo query in the same process), `components/stock-transactions/stock-transaction-list.tsx:673` renders one `<PaginationLink>` per page with no window (unbounded DOM in the module SAP will grow fastest), and `app/api/parts/route.ts:97` still projects the unbounded `linkedAssets[]` array on every row. |
| **Hygiene** | **D** | `git ls-files` still tracks **`cookies.txt`** (a live session cookie) and five dead `route-old/route-new/route-backup.ts` files. The repo root carries `test_apis.js`, `test_db.js`, `test_express.js`, four `.tar` archives, two `.gz` DB dumps and three `*.env*.txt` files with real secrets. `git status --porcelain` = 238 dirty files. The `.claude/hooks/guard-files.sh:41` gate that is supposed to protect goods-movement code guards **`lib/inventory-service.ts`, which no longer exists**, and does not guard `lib/inventory-db.ts`, which is the file that actually moves stock. |

---

## 2. WHEN IT BREAKS

**Now — already broken, users just haven't reported it:**
- **Maintenance filters are inert.** `app/maintenance/page.tsx:27-28` renders `filteredSchedules`/`filteredRecords`; `stores/maintenance-store.ts:257` calls `get().filterSchedules()` inside a `set()` recipe, so the write is clobbered. Typing in the search box updates `searchTerm` in state and changes nothing on screen until an unrelated refetch happens to re-run the filter from outside a `set()`. (ST-1)
- **Three internal writes never succeed.** `app/api/maintenance/records/route.ts:57` and `app/api/maintenance/schedules/route.ts:64` build their base URL as `NEXTAUTH_URL || VERCEL_URL ? \`https://${VERCEL_URL}\` : 'http://localhost:3000'` — `||` binds tighter than `?:`. `docker-compose.yml:162` always sets `NEXTAUTH_URL`, `VERCEL_URL` is nowhere in the repo, so the URL is unconditionally the literal string `https://undefined`. The fetches are swallowed by `try/catch`, so `/api/performance` POST/PATCH and the safety-inspection employee lookup fail silently on every create. (API-6)
- **Stock-transactions department filter can't see most departments.** `components/stock-transactions/stock-transaction-list.tsx:448-453` hardcodes five department strings. Any department TYJ creates in the app is unreachable from that filter — while the stock-transaction *form* in the same module already fetches them from the API (`stock-transaction-form.tsx:302`). (UI-10)
- **Dark mode is broken on every card.** 139 inline gradients, `.dark .glass-card` never matches. (UI-1)

**At data scale (the first busy month of SAP goods movements):**
- `stock-transaction-list.tsx:673` renders every page link — 400 transactions at 20/page = 20 links; 40,000 = 2,000 DOM nodes on one row.
- `app/api/parts/route.ts:97` ships the full `linkedAssets[]` array per part row; a part linked to 200 assets pays that on every list page.
- `app/api/reports/route.ts` page-walks its own HTTP API (`fetchAllInternal`, :153-163) with a `?? 1` fallback on `totalPages` — because five pagination shapes exist and only `totalPages` is common to all of them, a single shape change silently truncates the report to page 1 with **no error**.

**At user scale:** low risk. Auth caches the Employee lookup for 30s (`lib/auth-helpers.ts:25`), nginx rate-limits at the edge (`nginx.conf:21,25`). The real user-scale hazard is that `docker-compose.yml:108,156` publishes `5001:5001` and `3000:3000` directly, so the nginx rate limits are **bypassable** by anyone on the LAN.

**When a new dev (or a fresh agent) touches it — this is the acute failure mode:**
- `PLAYBOOK.md:51` tells them "Mongo is standalone, `session.withTransaction()` throws at runtime while compiling green" and `:60` tells them "the approval flow commits `status:'approved'` BEFORE inventory processing and deliberately does not roll back." **Both are false and both are load-bearing.** A conscientious engineer following the binding playbook will rip out the atomic approval to "fix" it — reintroducing the exact stock-loss bug the last campaign paid to remove.
- `AUDIT_FINDINGS.md:55` sends them to read `lib/inventory-service.ts`. It does not exist. Nine fixed items carry no STATUS line, so the registry reads as OPEN.
- 12 dead components and 2 dead stores are complete, plausible, correctly-typed implementations. Grep for "how does this repo do departments" returns the dead Zustand store as readily as the live React Query hook.

---

## 3. TARGET FOLDER STRUCTURE

**The three serving patterns survive.** They are not the disease; they are how the repo grew. The plan makes each one *explicit and thin*, so a route is a 10-line adapter over a shared core, and there is exactly one place to add a fourth cross-cutting concern (SAP correlation id, audit log, rate limit) instead of 111.

```
/
├── app/                          # Next.js App Router — HTTP adapter only (frameworks layer)
│   ├── api/**/route.ts           # OWNS: HTTP shape (method, params, status). ~10-25 lines each.
│   │                             # MUST NOT: declare a mongoose.Schema, build a query filter,
│   │                             #           read process.env directly, hand-roll a 401/500 envelope,
│   │                             #           or call itself over HTTP.
│   │                             # Three permitted bodies, ALL wrapped in withAuth():
│   │                             #   (a) Next→Mongo direct (64 routes today): call a lib/<domain>/ service
│   │                             #   (b) Next→Express proxy (52 routes today): call lib/http/proxy.ts
│   │                             #   (c) hybrid (~5): both, in that order. No fourth.
│   └── (pages)                   # OWNS: layout + composition. MUST NOT: raw fetch(), localStorage token
│                                 #       reads, or inline business rules.
│
├── lib/
│   ├── domain/                   # PURE. No I/O, no Mongoose, no next/server, no React.
│   │   ├── stock/                #   transaction-types, outbound rules, quantity math
│   │   ├── access/               #   canAccessDepartment, getDepartmentFilter (already written,
│   │   │                         #   currently DEAD at auth-helpers.ts:145,159 — 0 callers)
│   │   └── reports/              #   the 15 pure analytics fns lifted from reports/route.ts
│   │                             # MUST NOT import: anything below it. This is the bottom of the graph.
│   ├── db/                       # Mongoose connection + persistence services (adapters)
│   │   ├── mongodb.ts            #   connectDB (mongoose) + connectToDatabase (native driver)
│   │   ├── inventory-db.ts       #   LIVE goods-movement path — applyInventoryForTransaction
│   │   ├── asset-bom-db.ts       #   transactional BOM sibling
│   │   └── <domain>-db.ts        #   new services extracted from fat routes
│   │                             # MAY import: lib/domain, models. MUST NOT import: app/, components/.
│   ├── http/                     # ONE answer per question, replacing 5 improvised ones
│   │   ├── with-auth.ts          #   withAuth(handler): getUserContext → 401 envelope → connectDB
│   │   │                         #   → try/catch → 500 envelope. Threads UserContext to the handler.
│   │   ├── envelope.ts           #   ok(data, message) / fail(message, status, { code, details })
│   │   ├── server-url.ts         #   THE Express base URL. Replaces 52 consts / 3 names / 2 chains.
│   │   ├── self-origin.ts        #   getSelfOrigin(request). Replaces 5 variants incl. https://undefined.
│   │   └── proxy.ts              #   the Next→Express proxy body, written once
│   ├── pagination.ts             #   + buildPagination(page,limit,total) — the ONE shape (5 exist today)
│   ├── schemas/                  #   zod request schemas, shared with the client forms
│   ├── clients/                  #   lib/*-api.ts — BROWSER ONLY. All 19 route through apiClient.
│   │                             # MUST NOT be imported from app/api/** (it is browser code).
│   └── utils/                    #   date-utils, escape-regex, status-colors, upload-validation
│
├── models/                       # Mongoose schemas — ONE registration per entity, process-wide.
│   ├── StockTransaction.ts       #   canonical; stats route must import it (API-3)
│   ├── ShiftDetail.ts            #   NEW — currently declared inline in 4 routes (API-11)
│   └── ...                       # MUST NOT: be re-declared anywhere under app/**. Enforce by grep gate.
│
├── hooks/
│   ├── use-entity-queries.ts     # NEW — the factory. Template: hooks/use-departments.ts (16 consumers)
│   └── use-<entity>.ts           # thin wrappers over the factory
├── lib/query-keys.ts             # ONE key registry (4 factories + 2 inline keys exist today)
│
├── stores/                       # UI STATE ONLY. Target: auth, navigation, settings, notification.
│                                 # MUST NOT hold server data. 18 stores retire into hooks/.
│
├── components/
│   ├── ui/                       # shadcn primitives — untouched
│   ├── common/                   # NEW shared layer (currently 3 files)
│   │   ├── filter-card.tsx  table-pagination.tsx  table-states.tsx
│   │   ├── confirm-dialog.tsx  search-input.tsx  status-badge.tsx
│   │   ├── stats-widget.tsx  media-upload.tsx  entity-picker.tsx
│   ├── <domain>/                 # feature-first; each < ~300 lines
│   └── layout/                   # PageLayout / PageHeader / PageContent (12 of 18 pages already use)
│
└── server/                       # Express tier — the 52 proxied routes land HERE
    └── src/
        ├── index.ts              # OWNS: app wiring, mounts, ONE global error handler (already exists
        │                         #       at :406-475 with ZERO callers). MUST NOT: hand-maintain a
        │                         #       route inventory (3 stale copies today, EXP-9).
        ├── routes/               # OWNS: path → middleware → controller. Nothing else.
        ├── controllers/          # OWNS: HTTP only — parse req, call service, map to envelope.
        │                         # MUST NOT: build a query filter, touch a Mongoose model directly,
        │                         #           or catch its own errors (throw → asyncHandler → :406).
        ├── services/             # NEW — business rules. Plain objects in, plain objects out.
        │                         # MUST NOT import express, req, or res. Unit-testable.
        ├── repositories/         # (optional) Mongoose models ARE the repository; introduce only if
        │                         #            a service needs to be swapped for SAP-backed reads.
        ├── models/               # MUST import enums from the shared constants module, not inline
        │                         # literals (server/src/models/StockTransaction.ts:133 has drifted).
        ├── middleware/           # auth, validation
        └── utils/                # asyncHandler (NEW), escapeRegex, pagination, logger
```

**Dependency rule, one line:** `app/` and `server/src/routes|controllers` may import everything below them; `lib/db` and `server/src/services` may import `lib/domain` and `models`; `lib/domain` imports **nothing** from this repo. Arrows point one way, always inward.

**Where the three patterns land — no fourth:**
- **Next→Mongo direct** (64 routes): `route.ts` → `withAuth` → `lib/db/<domain>-db.ts` → `models/`. Parts, stock-transactions, inventory stay here. This is where SAP posting hooks in, **after** `session.withTransaction()` commits.
- **Next→Express proxy** (52 routes): `route.ts` → `withAuth` → `lib/http/proxy.ts` → Express controller → service → model. The proxy body is written **once**, not 52 times with 3 different const names.
- **Hybrid** (~5): both, explicitly, in that order.
- The thing that *would* be a fourth pattern is **a route calling its own API over HTTP** (15 files, 20 sites). That is not a pattern; it is the absence of one. It gets deleted by the service layer, not replaced.

---

## 4. CLEAN ARCHITECTURE BREAKDOWN

**Dependency direction: `frameworks → adapters → use-cases → domain`. Never the reverse. A file may not import a file from a layer above it.**

### Layer 1 — DOMAIN (pure; zero I/O)
**Belongs:** transaction-type enums and outbound rules (`lib/constants/stock.ts` — already correct); quantity/stock math; the department-access predicate; the 15 report analytics functions (records in → chart data out); date/format/status-colour mappings.

**Currently violating:**
- The 15 analytics functions are **module-private inside a route handler** — `app/api/reports/route.ts:167-1067`, one export (`GET`), 20 private fns. The highest-value, most-testable code in the tier is unreachable from a test. **(API-4)**
- ~~The access predicate is written 210 times in 76 route files in 8 syntactic variants, while `canAccessDepartment` / `getDepartmentFilter` sit in `lib/auth-helpers.ts:145,159` with **zero callers**.~~ ✅ **FIXED in the Next tier (13 Jul, Phase 5).** Those two helpers are now the single definition behind `scope()`/`scopeParams()`/`canAccess()` in `lib/http/with-auth.ts`, used by **50 routes**; zero plain department-scoping predicates remain hand-rolled. **The Express half (EXP-8) is still open** — `assetController`, `employeeController` (×2), `shiftDetailController`, `maintenanceController` were partly addressed by mounting `enforceDepartmentAccess` (Pass 10), but the controllers themselves still take the department filter from the caller. **(API-2 done, EXP-8 partial)**
- Enum truth is forked: `lib/constants/stock.ts:12` says `transfer`; `server/src/models/StockTransaction.ts:133` says `transfer_in`/`transfer_out`. **(EXP-1)**
- ~49 local `getStatusColor`/`getPriorityColor` helpers, ~35 local `formatDate` copies. **(UI-5, UI-6, CMP-2)**

**Rule:** imports nothing. If a "domain" file needs `NextRequest`, Mongoose, or `localStorage`, it is not domain.

### Layer 2 — USE-CASES / SERVICES (orchestration; owns transactions)
**Belongs:** `applyInventoryForTransaction` (`lib/inventory-db.ts` — this is the one correct example in the repo, and the SAP hook goes immediately after its `session.withTransaction()` commits); `lib/asset-bom-db.ts`; the new `lib/db/<domain>-db.ts` extractions; the new `server/src/services/*`.

**Currently violating:**
- `server/src/` has **no services dir at all** — 9,868 lines across 15 controllers, with a single handler mixing req-parsing, filter construction, pagination math, the Mongoose call and the envelope (`assetController.ts:11-162`). No business rule in the Express tier can be invoked without faking `req`/`res`. **(EXP-4)**
- The department rule is duplicated *within one file* — `dailyLogActivityController.ts:66-70` and `:569-573`, plus four more inline guards of a fourth form at `:256,314,465,507`, plus an `accessLevel`-based one at `:696`. One controller, two conventions. **(EXP-8)**
- `lib/part-stock-sync.ts:135,234` still calls the app's own API over HTTP to do what is a function call away. **(DOCS-4, partial 1.3)**

**Rule:** may import domain + models. May **not** import `express`, `next/server`, `req`, `res`, or React.

### Layer 3 — ADAPTERS (translate HTTP ↔ use-case; translate DB ↔ domain)
**Belongs:** `models/*` (Mongoose = the persistence adapter), `withAuth`, the envelope helpers, `lib/http/proxy.ts`, `server/src/controllers/*` reduced to thin adapters, `lib/clients/*-api.ts` (the browser's adapter to HTTP).

**Currently violating:**
- **The schema is declared in the adapter's adapter.** `app/api/stock-transactions/stats/route.ts:7-49` and the four `app/api/shift-details/*` routes declare `new mongoose.Schema` inside route files. Mongoose's registry is global per process, so a *route file* now defines the persistence contract for the whole Node process. **(API-3, API-11, DOCS-6)**
- **The global error handler is dead.** `server/src/index.ts:406-475` maps `ValidationError`→400, `CastError`→400, `11000`→409 — and `grep "next(error)"` across `server/src/` returns **0**. All 15 controllers hand-roll 118 `res.status(500)` blocks instead, so a Mongoose ValidationError surfaces as a 500 from every endpoint. Two controllers even re-implement the `11000`→409 rule inline (`departmentController.ts:248,342`). **(EXP-5)**
- 3 of 19 `lib/*-api.ts` clients (`tickets` 14 raw fetches, `assets` 8, `dashboard` 1) bypass `apiClient` and re-implement the auth header — the shared client layer *is itself* the bypass. **(ST-6)**
- 4 error-envelope shapes plus `app/api/notice-board/[id]/route.ts:81,91,214,224` returning bare `{error}` with no envelope. 4 different 401 message strings (132 / 51 / 6 / 5 occurrences). **(API-9, API-7)**

**Rule:** adapters may import use-cases and domain. Use-cases may **never** import an adapter's HTTP types.

### Layer 4 — FRAMEWORKS / DELIVERY (thinnest layer; most files)
**Belongs:** `app/api/**/route.ts` (method + params + status only), `app/**/page.tsx`, `server/src/routes/*`, `server/src/index.ts`, `components/ui/*`, `docker-compose.yml`, `nginx.conf`.

**Currently violating:** essentially everything above. Plus:
- `next.config.mjs:4-9` disables the type gate, so the framework layer cannot enforce the layers below it. **(API-1)**
- 83 raw `fetch()` calls in `app/`/`components/`/`stores/` reconstruct the `Authorization` header from `localStorage` **63 times outside `lib/`** — the delivery layer re-implementing an adapter concern. `app/parts/page.tsx:857` fetches `/api/departments` with **no** auth header at all, and that route now 401s. **(ST-4)**
- 19 dynamic handlers read `params` synchronously; two files do it both ways. **(API-10)**

---

## 5. UI SYSTEM PLAN

Canonical patterns are **chosen from the best implementation that already exists in this repo**, so the majority of screens move pixel-identically.

| Concern | Canonical source (the best existing impl) | Extract to | Modules to migrate |
|---|---|---|---|
| **Surface / glass card** | `app/globals.css:514` `.glass-card` (+ `.dark` variant at :524) — byte-identical declarations to the inlined style | replace 139 inline `style={{}}` with `className="glass-card"` | 24 files |
| **Filter / toolbar** | `app/tickets/page.tsx:397-459` — idiom A: gradient Card + Collapsible + labeled cells + `grid-cols-2 md:3 lg:6` + `h-8` controls. Already duplicated 3× | `components/common/filter-card.tsx` (`<FilterCard>`, `<FilterField>`, `<FilterSearch>`) | tickets, parts, daily-log first (zero delta); then assets, safety, stock-transactions, shift-details, employees, locations, maintenance, meeting-minutes, notice-board |
| **Pagination** | `components/maintenance/maintenance-record-table.tsx:379` — the 5-page sliding window with near-start/near-end branches; the count string from `app/locations/page.tsx:833` (`Showing A to B of C`) | `components/common/table-pagination.tsx` with `variant: 'numbered' \| 'prev-next'`, `itemLabel`, `pageSize` props | 14 implementations across 3 idioms |
| **Table loading** | `components/stock-transactions/stock-transaction-list.tsx:328-333` — real shadcn `<Skeleton>` rows | `components/common/table-states.tsx` → `<TableSkeletonRows>` | 10 tables (2 have no loading state at all: `ticket-list-table.tsx`, `asset-list-table.tsx`) |
| **Table empty** | `components/stock-transactions/stock-transaction-list.tsx:503-508` — message row inside the table, TableHeader stays mounted, no layout jump | `<TableEmptyRow colSpan icon message />` | 5 tables |
| **Delete confirm** | `app/employees/page.tsx:1133` — AlertDialog driven by a `deleteTarget` state, title `Delete <Entity>` | `components/common/confirm-dialog.tsx` | 10 AlertDialog sites (no visual change), then 10 `window.confirm()` sites |
| **Toast** | **sonner** — `app/layout.tsx:93`. 53 files already use it vs 16 on the Radix stack | delete `hooks/use-toast.ts`, `components/ui/toaster.tsx`, `components/ui/sonner.tsx` (already dead) | 16 call sites |
| **Search input** | the 16-site majority variant: `left-3 / h-4 w-4 / text-muted-foreground`, debounce via `hooks/use-debounce.ts` | `components/common/search-input.tsx` with `debounceMs` | 24 sites |
| **Status/priority badge** | per-domain maps seeded with **exactly today's values** — no colour change | `components/common/status-badge.tsx` + `lib/constants/status-colors.ts` | ~30 files, ~49–59 helpers |
| **Page shell** | `components/page-layout.tsx` — `PageLayout/PageHeader/PageContent`. 20 of 33 pages already use it | adopt in the 13 hold-outs; drop the ad-hoc `px-0/px-2/px-3/px-6` gutters | employees, departments, locations, shift-details, reports, notifications, profile, settings, asset-types |
| **Print / report** | the 138-line CSS block shared byte-identically by 6 reports (md5 `23a065e4`) | `lib/report-shell.ts` → `REPORT_PRINT_CSS` + `openPrintWindow(title, body)` + per-report `extraCss` | 23 report components (16,284 LOC) |
| **File upload** | `components/ticket-image-upload.tsx:34-67` — size cap + explicit MIME allowlist + max count | `lib/upload-validation.ts` + `components/common/media-upload.tsx` | 5 uploaders |
| **Departments dropdown** | `hooks/use-departments.ts` (16 consumers), rendered per `app/tickets/page.tsx:495-506` incl. loading/error/empty states | — | `stock-transaction-list.tsx:448-453` (the 5 hardcoded literals) |

### OWNER DECISION — places where unifying CHANGES what the client already accepted

1. **OWNER DECISION — Filter idiom.** Adopting idiom A everywhere shrinks control height 40px→32px on 10 modules and adds a collapse chevron. *Alternative:* extract `<FilterCard>` but keep each module's current height/affordance behind props, and unify visuals later.
2. **OWNER DECISION — Dark mode on cards.** `className="glass-card"` is byte-identical in **light** mode, but adds blur, box-shadow, a `translateY(-2px)` hover lift, heading text-shadow and a mobile max-height clamp — and **dark mode starts working**, which is a visible change on 24 files. It is currently broken, so this is a fix, not a redesign — but it *is* visible.
3. **OWNER DECISION — Priority colours.** `high` is grey (`default`) in `components/ticket-list-table.tsx:120` and red (`destructive`) in maintenance and safety. Worse, it is **grey in the ticket list and red on the ticket detail page** (`app/tickets/[id]/page.tsx:419`) — same entity, same value. Converging on red-for-high changes the tickets list.
4. **OWNER DECISION — Date format.** `components/ticket-list-table.tsx:142` renders `en-GB` day-first (`05/03/2025, 14:30`); maintenance renders `MMM dd, yyyy`. `01/02` vs `02/01` is genuinely ambiguous. Converging on `lib/date-utils.ts` defaults changes the tickets list date string.
5. **OWNER DECISION — Native `confirm()` → AlertDialog** on 10 sites: OS-chrome modal becomes an in-app one. (Also worth knowing: `window.confirm` is a no-op inside some kiosk/webview shells — an on-prem risk.)
6. **OWNER DECISION — Pagination edge behaviour.** 4 of the 7 window implementations use the same ladder and migrate pixel-identically. Safety-inspection, meeting-minutes, employees and shift-details use different clamp formulas and show **different page numbers at the edges**. Notice-board and activity-log gain numbered links they don't have today.
7. **OWNER DECISION — Maintenance filters start working** (ST-1). Today they are inert. Fixing the nested-`set()` bug means the search box and the status/priority/frequency selects begin filtering. That is the correct behavior and almost certainly what the client thinks they already have — but it is a change to accepted behavior and must be signed off, not slipped in.
8. **OWNER DECISION — Asset create vs edit tab strips.** Creation has 5 tabs, edit has 6, and the extracted tab components group fields differently. Reconciling them moves fields between visible tabs. *Recommendation: don't.* Keep edit's 6-tab strip and have those tabs render the shared field-group components — zero visual change.
9. **OWNER DECISION — Table loading/empty states.** Pages that currently show a "Loading FMMS 360" full-page splash inside a table CardContent, or nothing at all, will start showing skeleton rows.

---

## 6. MIGRATION ORDER

Ordered by **leverage ÷ risk**. Phases 0–3 are mechanical-safe and should be done back-to-back before anything else.

---

### PHASE 0 — Fix the map (MECHANICAL-SAFE, do first, blocks everything)
**Goal:** stop the docs from actively causing regressions. **Zero code.**
- Rewrite `PLAYBOOK.md:40,51,60,83`: the compose stack runs a **single-node replica set** (`docker-compose.yml:34`), transactions **work**, approval is **atomic** in one `session.withTransaction` (`.../status/route.ts:114,148`). Keep one trap sentence: a local `mongod` started **without** `--replSet` still throws, so a standalone dev Mongo is not a valid harness. Delete the "commits before inventory, deliberately no rollback" note — it is now the opposite of the truth. **(DOCS-3)**
- Delete the 5 dead "hard-won facts" from PLAYBOOK §5 **clause-by-clause** (do not delete whole bullets — you would destroy the live `shouldCreateStockTransaction` and no-credential-fallback invariants). Promote the real traps in: `https://undefined`/`localhost:3000` self-origin, `global.gc()` without `--expose-gc`, nginx-is-the-only-rate-limiter-and-3000/5001-are-published, the 30s auth cache. **(DOCS-5, DOCS-9)**
- Add STATUS lines to the 9 silently-fixed items in `AUDIT_FINDINGS.md` (0.1, 0.2, 0.3, 1.1, 1.2, 1.4, 1.5, 4.1) and rewrite the Phase 1 header at `:55`, which currently points at the deleted `lib/inventory-service.ts`. Re-measure the drifted counts in 2.1/2.2/2.4/4.3/4.5. **(DOCS-4, DOCS-8, DOCS-10)**
- Fix `.claude/hooks/guard-files.sh:41` — it guards `lib/inventory-service.ts` (deleted) and does **not** guard `lib/inventory-db.ts` (the file that moves stock) or `lib/asset-bom-db.ts`. *(The hook file is itself governance-gated — needs owner approval to edit.)* **(DOCS-2)**
- **OWNER SIGN-OFF:** `docs/client/*` sells a cloud-only AWS/Atlas/Vercel SaaS and **explicitly denies on-prem** in five places, while asserting security controls (AWS WAF/Shield, Atlas point-in-time recovery) that do not exist in the delivered stack. TYJ is being asked to approve an on-prem VPN SAP integration. Archive or rewrite — **do not silently edit and re-send**. **(DOCS-1)**

**Verify:** re-read `PLAYBOOK.md` §3/§4/§5 against `docker-compose.yml:34` and `app/api/stock-transactions/[id]/status/route.ts:114`. **Rollback:** `git checkout` the doc paths.

---

### PHASE 1 — Delete the decoys (MECHANICAL-SAFE, zero consumers by definition)
**Goal:** shrink the surface everything else must reason about.
**Files:** `stores/departments-store.ts` (194L), `stores/shift-details-store.ts` (182L), 6 dead hooks incl. the 0-byte `hooks/use-shift-details.ts`, 12 unimported components (3,719L incl. the 675-line `components/parts-list-table.tsx`), `components/ui/glass-wrapper.tsx`, `components/ui/sonner.tsx`. ~4,300 LOC.
**Free wins:** removes 4 raw `fetch()` violations and 4 of the 23 nested-`set()` sites.
**Verify:** `npx tsc --noEmit` (root) stays green — nothing imports them, so it must.
**Rollback:** `git revert`. **(ST-7, CMP-11, UI-13)**
**One check first:** ask the owner whether `app/parts/page.tsx`'s inline table was meant to *replace* `parts-list-table.tsx` — if the dead file is the better one, adopt it rather than delete it.

---

### PHASE 2 — Kill the schema race (SMALL DIFF, HIGHEST DATA-INTEGRITY LEVERAGE)
**Goal:** one Mongoose registration per entity, process-wide.
**Files:** delete the inline schema at `app/api/stock-transactions/stats/route.ts:7-49`, import `models/StockTransaction`; create `models/ShiftDetail.ts` from the byte-identical block the 4 shift-details routes each declare, import it in all four. Add a grep/lint gate: **no `new mongoose.Schema` or `mongoose.model(` under `app/**`** — the model header comment already tried to enforce this in prose and failed.
**Verify:** cold-start the dev server, hit `/api/stock-transactions/stats` **FIRST**, then create and approve a transfer and assert `sourceDepartment`/`destinationDepartment` survive to Mongo (`mongosh`, not the API response).

⚠️ **OWNER SIGN-OFF REQUIRED.** This is not purely behavior-neutral. If the stats schema currently wins registration in the running on-prem process, then today's writes bypass `required`/`enum`/`minlength` validation and skip the `pre('save')` auto-numbering and computed totals. Making the canonical schema deterministically win means (a) payloads that save fine today start being **rejected** (description under 10 chars, transactionType outside `TRANSACTION_TYPES`, missing supplier on a receipt), and (b) transfers start actually moving stock. Both are correct; both are user-visible. **(API-3, API-11, DOCS-6)**

---

### PHASE 3 — Turn the compiler back on (MECHANICAL, then one owner call)
**Goal:** the build gate can fail again.
**Step 3a (safe):** add a `typecheck` script (`tsc --noEmit` root + `cd server && npx tsc --noEmit`) as a **non-blocking** pre-commit report to freeze the count at 139/41.
**Step 3b (safe):** convert the 19 sync `params` handlers across 10 files to `params: Promise<...>` + `await params` — a no-op on Next 15, required for Next 16. Start with the two files that already do it both ways.
**Step 3c (safe):** burn down the 41 `app/api` errors — they cluster in 3 files (`maintenance/records/[id]` 7, `calendar/leaves` 7, `performance/[employeeId]` 6).
**Step 3d:** flip `next.config.mjs:8` `ignoreBuildErrors: false`.

⚠️ **OWNER SIGN-OFF inside 3c.** `app/api/calendar/leaves/route.ts:199` and `app/api/calendar/overtime/route.ts:260` compare `accessLevel === 'user'`, which is not in the enum — the guard is **dead code**, so the "you may only create leave/overtime for yourself" check has never run. Repairing it to `'normal_user'` activates a currently-dormant 403: a `normal_user` who can today create a leave request for another employee starts getting "Access denied". That is a permissive security hole, not accepted product behavior — but it *is* a live behavior change. **(API-1, API-10)**

---

### PHASE 4 — One answer per question (MECHANICAL-SAFE, unblocks everything downstream)
**Goal:** delete the 5 improvised answers to "what is my backend URL / my own origin / my error shape".
**Files:**
- `lib/http/server-url.ts` — one constant, reproducing today's Chain-A semantics **exactly**. Replaces 52 consts / 3 names / 2 fallback chains. *(Fail-fast-on-missing-env is a separate, owner-approved change — today it silently falls back to loopback.)* **(API-5)**
- `lib/http/self-origin.ts` — `getSelfOrigin(request)` using the `x-forwarded-proto`/`x-forwarded-host` form that 15 of 20 sites already use (the only one that works behind the on-prem nginx). This **deletes `VERCEL_URL` and `NEXTAUTH_URL` from the API tier entirely.** **(API-6)**
- `lib/http/envelope.ts` — `ok()` / `fail(message, status, { code, details })`. Fold in the 4 shapes + the 4 bare-`{error}` returns at `app/api/notice-board/[id]/route.ts:81,91,214,224`. **(API-9)**
- `lib/pagination.ts` + `buildPagination()` — canonical shape 1 (9 endpoints already emit it). Migrate the 5 outliers **additively** (add canonical keys, keep the old ones); the removal pass is separate. **(API-8)**

⚠️ **OWNER SIGN-OFF (narrow):** fixing the `https://undefined` precedence bug at `safety-inspection/schedules:23`, `maintenance/records:57`, `maintenance/schedules:64` turns three currently-failing internal writes into working ones. `/api/performance` POST and PATCH will start persisting. That is a defect repair, but the client has been running without it. **(API-6)**

**Verify:** grep must return zero for `SERVER_API_URL`, `API_BASE_URL` (in app/api), `VERCEL_URL`, `localhost:3000` outside `lib/`. Drive a maintenance-record create and confirm a `Performance` row now appears in Mongo.

---

### PHASE 5 — `withAuth` + department scoping — ✅ **DONE (13 Jul 2026, Passes 10-14)**

> **COMPLETE. Both halves.** Do not re-plan this phase; the paragraphs below are the ORIGINAL plan, kept
> for history. What actually shipped (`docs/MED_FIXES_LOG.md` Passes 10-14, `STATE.md` §2/§4):
>
> - **`withAuth` on 106 of 111 route files (161 handlers).** It owns auth→401, `connectDB`, try/catch→500
>   **and the Mongoose error mapping** — ValidationError→400 with a `details[]` array, duplicate-key→409.
>   That mapping had to move into `withAuth`: it lived in each route's own `catch`, so removing the catch
>   made validation failures 500. The 5 hand-rolled handlers left are public/pass-through
>   (`auth/login`, `auth/signup`, `auth/validate`, `profile`) and **must stay that way**.
> - **One definition of the department rule.** `canAccessDepartment`/`getDepartmentFilter` went from
>   **zero callers** to being the single definition behind `scope()`/`scopeParams()`/`canAccess()`,
>   used by **50 routes**. **Zero plain department-scoping predicates remain hand-rolled.**
>   `scope()` takes an optional field name (`scope({}, 'departmentName')`); `scopeParams()` exists because
>   the ~52 **proxy** routes forward a query string and cannot use a Mongo filter — and they must FORCE the
>   department, not default it (`if (!params.has('department'))` was the exploit).
> - **The "210 predicate sites" target below was not literally achievable, and should not be retried.**
>   Many of those sites are *different rules*, exactly as this document's own API-2 finding said
>   ("the rules genuinely differ per route"). Deliberately NOT folded into `scope()`: role gates;
>   `normal_user` self-service (calendar); the tickets multi-condition `$or`; the stock **three-party**
>   transfer rule (the destination admin must be able to open an incoming transfer to approve it); the
>   `!body.department || !super` write pins; super_admin-only aggregation branches.
> - **Scope on `accessLevel`, NEVER on `role`.** `app/api/auth/login/route.ts:98` maps BOTH `super_admin`
>   and `department_admin` to `role: 'admin'`, so a `user.role !== 'admin'` scope check leaves every
>   department admin unscoped. That was live in tickets and maintenance.
> - **Verification harness:** a 375-probe sweep (79 GET routes × 5 identities, every `[id]` resolved to a
>   Maintenance-owned entity so each detail route doubles as a cross-department escalation probe). Refactor
>   passes → zero diffs; guard passes → only the intended 403s. Use it for any future scoping change.

**Goal:** one definition of "who may see and write which department's rows."
**Files:** `lib/http/with-auth.ts` (getUserContext → canonical 401 → `connectDB` → try/catch → canonical 500). Then adopt the **already-written, zero-caller** `canAccessDepartment` / `getDepartmentFilter` (`lib/auth-helpers.ts:145,159`) at the 210 predicate sites across 76 files.
**Order:** vertical slices — parts, then tickets, then assets, then employees. **Exclude the 2 calendar `=== 'user'` sites** (Phase 3's owner call).
**Verify per slice, non-negotiable:** no token → 401. Wrong department as `normal_user` → 403 or filtered. **Test as `normal_user`, not as `super_admin`** — department bugs are invisible to admins.
**Rollback:** per-module revert; each slice is independent.
**Standardize on** `{ success: false, message: 'Authentication required' }` (the 132-occurrence majority) — 62 sites currently return one of 3 other strings. Grep each module's consumers for message-text matching before switching. **(API-2, API-7, API-9)**

---

### PHASE 6 — The service layer (LARGE, STAGED, one domain per commit)
**Goal:** business rules callable without an HTTP request.
**Next tier — start where the payoff is highest:** lift the 15 **pure** analytics functions out of `app/api/reports/route.ts` into `lib/domain/reports/*`. They take arrays and return objects; it is a verbatim move with zero behavior risk, and it makes MTBF/uptime/turnover testable for the first time. Lift `makeInternalAPICall` (`:113`) into `lib/http/internal-fetch.ts` next to `lib/fetch-all-pages.ts`, which `fetchAllInternal` already delegates to. Then repeat for `parts/[id]` (571L), `daily-log-activities/[id]` (563L), `calendar/overtime` (555L). **Extend the existing `lib/*-db.ts` idiom — do not invent a new one.**
**Express tier:** introduce `server/src/services/<domain>Service.ts` (plain objects in/out, never `req`/`res`), starting with employee, ticket, part. **Do not change a rule while moving it.**
**Also in this phase (Express, each independently shippable):**
- `server/src/utils/asyncHandler.ts` → route the 118 hand-rolled `res.status(500)` blocks to the **already-existing, zero-caller** global handler at `index.ts:406-475`. ⚠️ **OWNER SIGN-OFF:** a handler that returns 500 for a Mongoose ValidationError today would start returning the correct **400**. Stage per controller and re-verify failure-path status codes. **(EXP-5)**
- Apply `escapeRegex` at the 22 unescaped `$regex` sites — including `departmentController.ts:150,294`, which interpolate `req.body.name` straight into `new RegExp()`. Escaping is behavior-preserving for every input without regex metacharacters, i.e. every legitimate one. **(EXP-7)**
- Make `server/src/models/{StockTransaction,Part}.ts` import enums from the shared constants module instead of inline literal arrays; add a compile-time assertion so drift breaks the **build**, not the **data**. **(EXP-1)**
- Delete the 3 stale hand-maintained route inventories in `index.ts` (one advertises `/api/stock-transactions`, which is **not mounted**). **(EXP-9)**

⚠️ **OWNER SIGN-OFF, separate and explicit:** 5 Express list endpoints (`assetController:38`, `employeeController:29` and `:1059`, `shiftDetailController:25`, `maintenanceController:53` — the last under a comment literally reading `// CRITICAL FIX: Add department filtering for access control`) apply **no** server-side scoping; the department filter is whatever the caller passes. Adding scoping changes what non-admin users can see. **Do not bundle this into the extraction.** **(EXP-8)**

---

### PHASE 7 — The state layer (LARGE, PERFECTLY STAGEABLE)
**Goal:** one browser data layer. This is the single biggest duplication kill in the repo.
1. Fix the 3 bypassing clients — `lib/tickets-api.ts` (14 raw fetches), `lib/assets-api.ts` (8), `lib/dashboard-api.ts` (1) — to call `apiClient`, keeping every signature and return shape **byte-identical**. ⚠️ Needs a per-function `try/catch` shim: `apiClient` **throws** where these two currently resolve with `{success:false}`; and `dashboard-api` uses `credentials:'include'`, which `apiClient` does not set. **Do this first — it unblocks everything else.** **(ST-6)**
2. `lib/query-keys.ts` — one registry re-exporting the 4 existing factories unchanged; delete the dead `queryKeys` (`hooks/use-query.ts:166`, zero dereferences); move the 2 inline keys onto factories. Key arrays preserved exactly ⇒ cache behavior byte-identical. **(ST-8)**
3. `hooks/use-entity-queries.ts` — copy `hooks/use-departments.ts` **verbatim** as the template (16 consumers, key factories + invalidation both already correct).
4. Migrate **one store per PR**, starting with the six that have exactly **1 consumer** (parts, locations, employees, chat, activity-log, dashboard). Filtering moves to `useMemo` in the consumer, which deletes the shadow arrays and makes the nested-`set()` bug structurally impossible.
5. High-consumer stores last: maintenance (8), assets (8), safety-inspection (7).
6. Delete the 7 zero-reader `filteredX` shadow arrays outright — provably behavior-neutral, nothing renders them.
7. Route the remaining 83 raw `fetch()` calls (and all 63 out-of-`lib` `localStorage.getItem('auth-token')` reads) through the clients. ⚠️ `lib/api.ts:20` hardcodes `Content-Type: application/json` — **multipart/FormData upload sites will break** if routed through `apiClient` as-is. Fix `apiClient` to skip the header for `FormData` before migrating the uploaders.
**Enforce:** `grep -rn 'fetch(' app/ components/ stores/` should only ever match inside `lib/`.

⚠️ **OWNER SIGN-OFF:** React Query's `staleTime` / refetch-on-mount / refetch-on-focus changes list freshness and loading-state timing the client has accepted; and fixing the 6 maintenance nested-`set()` sites makes currently-inert filters start working. **(ST-1, ST-2, ST-3, ST-4, ST-5)**

---

### PHASE 8 — The UI system (LARGE, MECHANICAL, module-by-module)
Execute §5's table in this order — cheapest and most behavior-neutral first:
1. `lib/report-shell.ts` — extract only `openPrintWindow()` first (byte-neutral across all 23 sites). CSS consolidation across the 7 variants is **not** byte-neutral; use `extraCss` per file to preserve output exactly. Verify by **string-diffing `generateReportHTML()` output**, not by eyeballing.
2. `components/common/status-badge.tsx` seeded with **each module's current values verbatim** — removes ~49 helpers with zero pixel change. Unifying the colours is a later, one-line, owner-approved edit.
3. `lib/date-utils.ts` adoption (~30 local copies).
4. `search-input.tsx` (16 pixel-identical sites), `table-states.tsx`, `table-pagination.tsx` (4 pixel-identical sites), `confirm-dialog.tsx` (10 pixel-identical sites).
5. sonner consolidation (16 call sites; delete 3 files).
6. `stock-transaction-list.tsx:448-453` — hardcoded departments → `useDepartments()`. **This is the one UI fix that produces a correct result rather than a consistent look; do it early.**
7. `.glass-card` class adoption — **OWNER DECISION** (dark mode starts working).
8. `filter-card.tsx` — **OWNER DECISION** (control height changes on 10 modules).
9. God-file extraction (`stock-transaction-form.tsx` 2,121L, `app/parts/page.tsx` 1,947L, `app/feedback/page.tsx` 1,889L, `asset-edit-form.tsx` 1,730L, `app/reports/page.tsx` 1,565L) — follow the precedent that already exists: `components/asset-creation-form/*` (tabs + `validation.ts` + `types.ts`). One file per commit; verify by **driving the create/edit/approve flow**, not by build.
10. Add an eslint `max-lines` check on **changed** files with a grandfather list of the existing 94 offenders, and update `PLAYBOOK.md:74` to say the 300-line rule applies to new **and touched** files.

---

### PHASE 9 — Hygiene (OWNER-RUN)
- `git rm --cached cookies.txt` (a live session token, tracked) and the 5 dead `route-old/route-new/route-backup.ts` files still in the index. **Treat any token inside `cookies.txt` as burned.** Git is local-only with no remote, which lowers the blast radius but does not remove it from history.
- Remove the root scratch clutter: `test_apis.js`, `test_db.js`, `test_express.js`, `*.tar`, `*.gz` dumps, `test-image.jpg`.
- Decide `global.gc()` (`server/src/index.ts:535`): either add `--expose-gc` to the start script or delete the call. Today it is a silent no-op.
- Decide whether `docker-compose.yml:108,156` should stop publishing `5001`/`3000`, since doing so is the only thing that makes the nginx rate limits (`nginx.conf:21,25`) non-bypassable on the LAN.
- Resolve `PLAYBOOK.md:56`'s open `TODO(owner)`: the canonical DB name. `lib/mongodb.ts:78` hardcodes `.db('cmms')` and it has flip-flopped before.

---

## 7. WHAT IS GENUINELY GOOD

Calibration matters — this list is not padding. These are real, and several are **better** than what a typical hand-built CMMS ships with:

1. **The atomic approval path is correct, and it is the highest-stakes code in the app.** `app/api/stock-transactions/[id]/status/route.ts:114-123` sets `status: 'approved'` **inside** the same `session.withTransaction()` that applies inventory via `lib/inventory-db.ts`. All-or-nothing. The compose stack runs a real single-node replica set (`docker-compose.yml:34`, `mongo-init` at `:57`) to support it. Whoever did the 10 Jul campaign knew exactly what they were doing. **Do not let a future agent undo this** — which is precisely why Phase 0 is first.
2. **`lib/inventory-db.ts` is the model for the whole service layer.** It takes a transaction, an actor and a session; it returns applied results; it has no HTTP in it. Every extraction in Phase 6 should look like this file. The idiom already exists — it just needs to be extended rather than reinvented.
3. **`hooks/use-departments.ts` is a correct, complete React Query module** — key factory, `staleTime`, mutation invalidation, 16 consumers. It is the template for retiring 18 Zustand stores, and it means the migration is a *copy*, not an *invention*.
4. **The security invariants that were paid for have held.** Zero `mongodb+srv` in `server/src`, zero `fallback-secret`, `server/src/config/database.ts:6-12` throws if `MONGODB_URI` is missing rather than defaulting, and the demo-user backdoor is gone. Auth caches the Employee lookup for 30s with a proper `invalidateAuthCache()` on employee mutation. The 401 sweep across ~32 routes + 3 Express routers is real.
5. **The utility layer is small and correct where it exists.** `lib/escape-regex.ts` (23 consumers), `lib/pagination.ts` with `capPageSize`/`MAX_PAGE_SIZE` (11 routes, mirrored in `server/src/utils/pagination.ts`), `lib/fetch-all-pages.ts` (21 consumers), `lib/constants/stock.ts` as an enum single-source. These are the right shape; there are just too few of them.
6. **`components/asset-creation-form/*` proves the team can decompose a god file.** 10 modules, 1,975 lines, clean tab/validation/types split — and the edit form already reuses 4 of them. The pattern is in-house; it just was not finished.
7. **`components/page-layout.tsx`** is a real shell abstraction with correct inner-scroll semantics, adopted by 20 of 33 pages.
8. **The Express pagination envelope has NOT drifted** — all 6 controllers emit shape 1 uniformly. The Express tier is more internally consistent than the Next tier.
9. **The on-prem Docker stack is sound**: replica set, MinIO for media, nginx edge with real rate limits, no cloud dependency. `README.docker.md` is an honest runbook. The *product* is on-prem-correct; only the *client documentation* pretends otherwise.
10. **`.claude/hooks/guard-files.sh` exists at all.** A repo that gates goods-movement edits behind a forced doc-read is doing something most teams never do. It just needs to point at a file that exists.

---

## 8. OWNER DECISIONS REQUIRED

- **`docs/client/*` (5 files, ~2,500 lines) — archive or rewrite?** They sell a cloud-only AWS/Atlas/Vercel SaaS, **explicitly deny on-prem in five places** (`CLIENT_IT_INFRASTRUCTURE_SECURITY_DOCUMENT.md:16,63,751,1225,1245`), and assert security controls that do not exist in the delivered stack (AWS WAF/Shield, Atlas point-in-time recovery). TYJ is being asked to approve an on-prem VPN SAP integration. **Tradeoff:** archiving is honest and cheap but leaves you with no client-cleared doc during the SAP engagement; rewriting costs a session but gives you a document that survives an IT/security review. **Either way: do not silently edit and re-send** — a cloud-only version may already be in TYJ's hands, and they may have relied on it.
- **Stock-transactions schema race (Phase 2).** Fixing it makes the strict canonical schema deterministically win. **Tradeoff:** transfers start reliably carrying `sourceDepartment`/`destinationDepartment` (correct, and probably what the client thinks they bought) — but payloads that save fine today (short descriptions, off-enum transaction types, receipts with no supplier) start being **rejected**, and auto-numbering/computed totals start firing. Leaving it means a latent, cold-start-order-dependent data-corruption fuse sits directly under the SAP goods-movement work.
- **The two dead authorization guards** (`calendar/leaves:199`, `calendar/overtime:260`). **Tradeoff:** repairing `=== 'user'` → `=== 'normal_user'` closes a permissive hole — a `normal_user` who can currently create a leave/overtime record **for another employee** starts getting a 403. It is a security fix; it is also a live behavior change on accepted product behavior.
- **Maintenance filters (ST-1).** They are inert today. **Tradeoff:** fixing 6 nested-`set()` sites makes the search box and status/priority/frequency selects begin filtering — almost certainly the intended behavior, but a visible change. Leaving them broken keeps a documented bug in the product.
- **The 5 unscoped Express list endpoints (EXP-8).** `assetController`, `employeeController` (×2), `shiftDetailController`, `maintenanceController` accept the department filter from the caller with no user check. **Tradeoff:** adding scoping is the correct authorization model but **reduces what non-admin users currently see** — potentially breaking a workflow TYJ relies on. Must be a deliberate product decision, not folded into a refactor.
- **`server-url.ts` fail-fast vs silent loopback.** **Tradeoff:** throwing at module load when no backend env var is set means a misconfigured container fails **loudly** at boot instead of silently proxying to `localhost:5001` and half-working. Safer to operate, but it turns a currently-starting misconfiguration into a hard startup failure.
- **UI convergence — the visible ones.** (a) `.glass-card` adoption fixes dark mode on 24 files but adds blur/shadow/hover-lift in light mode. (b) Priority `high` grey→red in the tickets list (today it is grey in the list and red on the detail page of the *same ticket*). (c) Ticket dates `05/03/2025, 14:30` → `Mar 05, 2025 14:30`. (d) Filter control height 40px→32px on 10 modules. (e) Native `confirm()` → styled dialog on 10 delete sites. **Tradeoff on all five:** consistency and correctness vs. changing screens the client has signed off on. My recommendation: take (b), (c) and (e) — they fix genuine ambiguity and a kiosk/webview risk. Stage (a) and (d) as a single announced visual pass rather than smuggling them in.
- **Express error-handler adoption (EXP-5).** **Tradeoff:** routing controller errors to the global handler means Mongoose ValidationErrors start returning **400 instead of 500** — correct, but it changes the status code the client's UI has been handling for every validation failure across 15 controllers.
- **Asset create/edit tab reconciliation (CMP-5).** **Tradeoff:** unifying to one tab set moves fields between visible tabs on an accepted screen. My recommendation: **don't** — keep edit's 6-tab strip and have it render the shared field-group components, which is zero-visual-change and still kills the duplication.
- **`cookies.txt` and the 5 dead route files are still in the git index.** **Tradeoff:** `git rm --cached` is trivial, but the session token is already in history. Git here is local-only with no remote, which caps the blast radius — but the token should be treated as burned regardless.
- **The canonical DB name** (`PLAYBOOK.md:56` TODO). `lib/mongodb.ts:78` hardcodes `.db('cmms')`; the name has flip-flopped `cmms` ↔ `construction` before. Declare it before anyone touches connection code.

---

## REFUTED — checked, false, do not act

- **NEXT-2** Part.stockStatus is a persisted, indexed field in the Next tier but a computed virtual in Express — Express writes leave it absent or stale
  - Why refuted: The cited file:line evidence is accurate (Next persists+indexes stockStatus at models/Part.ts:116/:129 with a pre-save at :131-146; Express models it as a virtual at server/src/models/Part.ts:259 with a pre-save at :272-275 that writes only totalValue), and partRoutes IS mounted at server/src/index.ts:302. But the finding's PROBLEM — the load-bearing claim that "the Next tier's low-stock queries filter on the indexed persisted field, so those parts are invisible to low-stock/out-of-stock filters and dashboards" — is factually false. I grepped every occurrence of stockStatus across app/, lib/, 

- **NEXT-3** stockTransactionRoutes is imported but never mounted (1 of 17 routes dead); Express /api/parts is mounted but orphaned — both keep drifted schemas alive and compiling
  - Why refuted: Half the finding is fabricated and its fix would break production. The stockTransactionRoutes half is TRUE and verified (server/src/index.ts:26 imports it; the mount block at index.ts:291-306 has 16 app.use calls covering 16 of the 17 files in server/src/routes/, none for stockTransactionRoutes; grep -rn "stockTransactionRoutes" server/src/ returns only that one import line; index.ts:330 advertises stock_transactions: '/api/stock-transactions'). But the parts half is FALSE: the claimed grep result ("zero SERVER_URL references across all 7 Next parts routes") does not hold — app/api/parts/stats

- **NEXT-6** Pagination duplicated at 19 sites in 2 incompatible conventions, and the hasNext calculation has already drifted
  - Why refuted: Both load-bearing claims are false. (1) "Convention B (4 sites) does NOT use capPageSize at all" is wrong: noticeBoardController.ts:110, dailyLogActivityController.ts:59, safetyInspectionController.ts:52 and :377 each call `capPageSize(limit, 10)` (they use `parseInt` only for `page`, not for `limit`). So the stated PROBLEM — "noticeBoard, dailyLogActivity and both safetyInspection list endpoints accept an uncapped limit ... unbounded-query risk" — does not exist; every one of them is clamped to MAX_PAGE_SIZE=100. (2) "the hasNext calculation has already drifted / the two formulas disagree at 

- **NEXT-9** 9 dependencies pinned to "latest" — including zustand and immer, the two packages NEXT-1 depends on for its semantics
  - Why refuted: Evidence lines and the count of 9 are correct (verified: package.json:15,16,17,18,67,70,80,96,100; grep returns exactly those 9, none in devDependencies), and immer is genuinely used by 15 Zustand stores. But the finding's load-bearing claim — "a rebuild of the image can silently pull a new major of zustand or immer... builds are not reproducible" — is false. Dockerfile.frontend:15-16 does `COPY package.json package-lock.json ./` then `RUN npm ci --legacy-peer-deps`. package-lock.json is git-tracked (git ls-files confirms; .gitignore has no lock entry), and npm ci installs the locked tree verb

- **UI-9** Search behavior is inconsistent: `hooks/use-debounce.ts` exists but only 3 pages use it, with 3 different delays — and the two pages that hit the SERVER on every keystroke are not among them
  - Why refuted: The headline claim and the stated PROBLEM are factually false. (1) "only 3 pages use it" — wrong by more than 3x: `grep -rn "useDebounce" app hooks components` returns 10 consumer files, not 3: app/locations/page.tsx:116 (200), app/parts/page.tsx:744 (300), app/meeting-minutes/page.tsx:66 (300), app/departments/page.tsx:65 (300), app/shift-details/page.tsx:73 (500), app/assets/equipment/page.tsx:15 (300), app/assets/facilities/page.tsx:15 (300), app/assets/products/page.tsx:15 (300), app/assets/tools/page.tsx:15 (300), app/employees/page.tsx:113 (500). (2) "the two pages that hit the SERVER on

- **UI-12** Three table-container idioms wrap the same `<Table>`, so tables have different borders, radii, and horizontal-scroll behavior module to module
  - Why refuted: The cited lines exist verbatim, but the finding's central mechanic and its taxonomy are both wrong, and its counts are wrong.

(1) The "corners differ" claim is FALSE. `app/globals.css:805-815` defines `.glass-table` with `border-radius: 1rem !important` (plus `border` and `box-shadow` also `!important`). Tailwind's `rounded-lg` is `border-radius: 0.5rem` with no `!important`, so it is a NO-OP on every `.glass-table` div. All glass-table containers render an identical 1rem radius whether or not `rounded-lg` is present. Adding `rounded-lg` to `components/asset-list-table.tsx:126` would change n

- **NEXT-3** 21 local formatDate copies rendering 5 different date formats; lib/date-utils.ts exists but only 6 files import it
  - Why refuted: Facts hold up but the finding is refuted as framed: it is a re-report of an already-triaged, partially-fixed, deliberately-deferred item. AUDIT_FINDINGS.md:114-119 (item 2.3, rated MED) and docs/MED_FIXES_LOG.md:70 already document these exact ~21 remaining local formatDate copies, state that consolidating them changes what users see, and block the remainder on an owner ruling for one app-wide date format. The auditor's headline evidence ("only 6 files import lib/date-utils.ts") is actually the OUTPUT of the completed Pass 1 remediation — docs/MED_FIXES_LOG.md:23-27 names 5 of those 6 files as

- **LOW-12** Entity-picker dropdowns hand-rolled in 10 files despite components/ui/command.tsx existing; ui/multi-select.tsx used exactly once
  - Why refuted: The central claim ("hand-rolled entity-picker state machines re-solving click-outside, keyboard nav, filtering") is false. All 9 files containing show*Dropdown state use that variable purely as the controlled `open` prop of a shadcn <Popover> wrapping <Command> (cmdk) — the accessible primitive is already fully adopted for every entity picker. Verified: safety-inspection-schedule-form.tsx Popover :785 / Command :798, daily-log-activity-form.tsx Popover :589 & :744, shift-details/page.tsx Popover :730 & :830, maintenance-schedule-form.tsx Popover :943, asset-edit-form.tsx Popover :1315, meeting
