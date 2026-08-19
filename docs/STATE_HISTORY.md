# STATE_HISTORY.md — the pass-by-pass detail relocated out of STATE.md §4

**This file exists only to keep STATE.md (auto-loaded every session) small.** It holds the FULL
completed-phase narrative of the P0–P9 architecture migration — line counts, per-file god-file
extraction logs, and verification detail — verbatim as it stood in STATE.md §4. **Nothing here was
deleted; it was moved so it loads on demand instead of every session.** STATE.md §4 keeps the phase
status, every load-bearing rule/"do not" constraint, every still-open item, and every security note.
Read this only when you need the history of HOW a phase was done. Companion: `docs/MED_FIXES_LOG.md`.

Relocated 25 Jul 2026.

---

## P0–P9 — full completed-phase detail (verbatim, as it was in STATE.md §4)

## 4. PENDING WORK — in order

**Architecture migration (`docs/ARCHITECTURE_PLAN.md` has the full phase detail):**
- ✅ **P0 — Fix the docs.** DONE 12 Jul (this file, PLAYBOOK, AUDIT_FINDINGS, the guard hook).
- ✅ **P1 — Delete the decoys.** DONE 12 Jul: **19 zero-importer files, 3,633 LOC** removed (2 dead stores, 6 dead
  hooks, 11 dead components — including `-new`/`-clean` copy-paste twins that exported the SAME symbol as the live
  file the pages actually import). Verified: root `tsc` 139→138, server `tsc` 0, `npm run build` green, and all
  10 affected pages + the employee detail page driven in a browser with zero page errors.
  **Two files deliberately KEPT:**
  - `components/assets/excel-import/index.ts` — looks dead by filename but is imported **by directory**
    (`excel-import-dialog.tsx:10` → `from "./excel-import"`). **Not dead. Do not delete it.**
  - `components/parts-list-table.tsx` (675 LOC, genuinely unimported) — kept on purpose: `app/parts/page.tsx`
    re-implements a parts table inline inside a 1,947-line god file. **P8 must decide whether to ADOPT this
    component instead of the inline table.** Do not delete it without making that call.
- ✅ **P2 — Schema race KILLED.** The inline `StockTransaction` schema is gone from
  `app/api/stock-transactions/stats/route.ts` (now imports `models/StockTransaction`), and the 4 byte-identical
  inline `ShiftDetail` schemas are now one `models/ShiftDetail.ts`. **Zero `new mongoose.Schema` under `app/`** —
  enforced by `npm run check:models`. Proved by cold-starting the server, hitting `/stats` FIRST, then creating a
  transfer: `sourceDepartment`/`destinationDepartment`/`priority` all persisted; approval moved stock 50→46 / 20→24.
  **Behavior change (accepted):** the canonical schema now validates, so payloads that used to save silently are
  rejected — description under 10 chars → 400, off-enum `transactionType` → 400.
- ✅ **P3 — COMPLETE (15 Jul, Pass 26). The compiler is fully back on: root 0, server 0,
  `ignoreBuildErrors: false`.** The paragraph below is the older, partial state — the 83 remaining errors it
  refers to are now zero, and the flag it says is "NOT flipped yet" **is flipped**. Detail in §2.
  ⚠️ Still open: `eslint.ignoreDuringBuilds: true` — lint is not gated.
  All **19 sync-`params` handlers across 10 files** converted to `Promise` + `await` (they break on Next 16;
  two used a semicolon-less destructure that a naive regex misses). All **41 `app/api` type errors fixed → 0**,
  which surfaced two real bugs: a duplicate `$ne` key in `assets/[id]/analytics` silently discarded a null-check,
  and the calendar guard below.
  **⚠️ `next.config.mjs` still has `ignoreBuildErrors: true` — NOT flipped yet.** 93 source errors remain
  (`data/` fixtures 42, components 27, lib 9, models 6, stores 5). Flipping the flag before those reach 0 would
  make `npm run build` fail and **the Docker image un-buildable**. Flip it only when the count is 0.
  **Behavior change (security fix):** `calendar/leaves` + `calendar/overtime` compared `accessLevel === 'user'` —
  a value not in the enum — so "you may only create for yourself" **had never run**. Fixed to `'normal_user'`
  (and the 3 calendar UI components had the same bug, so `isNormalUser` was always false). Verified: a
  `normal_user` creating leave/overtime **for another employee** now gets 403; admins unaffected.
- ✅ **P4 — One answer per question. DONE 12 Jul.** New `lib/http/`:
  - `server-url.ts` — **52 files** migrated off local `const SERVER_BASE_URL/SERVER_API_URL/API_BASE_URL` (3 names,
    2 drifting chains) onto one import. Zero local declarations left.
  - `self-origin.ts` — `getSelfOrigin(request)` replaced **9 sites across 5 files**. **This killed the
    `https://undefined` bug**: `NEXTAUTH_URL || VERCEL_URL ? ... : ...` mis-parses because `||` binds tighter
    than `?:`. **Proof:** creating a maintenance schedule with a technician now writes a `performances` row —
    a write that had NEVER succeeded on this stack (it failed silently inside a `try/catch`).
  - `envelope.ts` — `ok()/fail()/unauthorized()/forbidden()`; the 4 bare `{ error }` returns in
    `notice-board/[id]` now use `{ success, message }`.
  - `lib/pagination.ts` — added `buildPagination()` (the canonical shape) for NEW endpoints. Existing shapes
    were **not** rewritten: the browser parses those keys by name, so that is a behavior change, not a refactor.
- ✅ **P5 — FULLY DONE (Passes 10-14). Both halves.**
  **(a) `withAuth` on 106 of 111 route files (161 handlers).** The only 5 hand-rolled handlers left MUST
  stay that way: `auth/login` POST, `auth/signup` POST, `auth/validate` GET (public) and `profile` GET+PUT
  (pass-through — Express authenticates it); `auth-disabled` exports no handlers. `withAuth` owns
  auth→401, `connectDB`, try/catch→500 **and the Mongoose error mapping** (ValidationError→400 with a
  `details[]` array, duplicate-key→409) — that mapping lived in each route's own `catch`, so it had to move
  here or validation failures would 500.
  **(b) ONE definition of the department rule.** `scope()` / `scopeParams()` / `canAccess()` — or
  `getDepartmentFilter` / `canAccessDepartment` directly, where a module-level helper puts the closure out of
  reach — are used by **50 routes**. **Zero plain department-scoping predicates remain hand-rolled.**
  **Deliberately NOT folded in, because each is a DIFFERENT rule** (folding them changes behavior): role
  gates; `normal_user` self-service (calendar leave/overtime, daily-log verification); the tickets
  multi-condition `$or` (department OR assignedDepartments OR isOpenTicket OR assignedUsers); the stock
  **three-party** transfer rule (department + source + destination — the destination admin MUST be able to
  open an incoming transfer to approve it); the `!body.department || !super` write pins; and super_admin-only
  aggregation branches.
  **Scope on `accessLevel`, never on `role`** — login maps BOTH `super_admin` AND `department_admin` to
  `role: 'admin'` (`app/api/auth/login/route.ts:98`), so any `user.role !== 'admin'` scope check leaves every
  department admin unscoped. That bug was live in tickets and maintenance.
  Verified by a **375-probe sweep** (all 79 GET routes × 5 identities, every `[id]` resolved to a
  Maintenance-owned entity so each detail route is also an escalation probe): the refactor passes produced
  **zero diffs**; the guard passes produced only the intended cross-department 403s. Detail: MED_FIXES_LOG
  Passes 10-14.
- ✅ **P6 — service layer. FULLY COMPLETE (Passes 10 + 15 + 27).** Leftovers closed 15 Jul — see the
  "P6 LEFTOVERS CLOSED OUT" note below.
  **Next tier (Pass 10):** `app/api/reports/route.ts` **1,252 → 262 lines**; the 17 pure analytics functions
  (MTBF, uptime, completion rate, cost trend) live in `lib/domain/reports/*`, importable and testable for the
  first time. Verbatim move, proved byte-identical across **72 report responses**.
  **Express tier (Pass 15):** `server/src/services/` now exists — `employeeService`, `ticketService`,
  `partService`, `userContext`. The 3 controllers are thin adapters (**1,215 → 133**, **867 → 170**,
  **816 → 82** lines). **The dead global error handler is WIRED: 0 callers → 87**, via `utils/asyncHandler.ts`
  (the 3 extracted controllers) and an `isMappedError(error) → next(error)` delegation in the other 12, which
  **preserves every existing 500 envelope byte-for-byte** and only re-maps genuine validation/cast/duplicate
  failures. All 18 unescaped user-input `$regex`/`new RegExp` sites now use `escapeRegex` (**0 left**).
  **⚠️ Behaviour changes (owner-approved, all demonstrated):** Mongoose ValidationError/CastError → **400**
  and duplicate key → **409** on every Express endpoint (was 500); `GET /api/employees/shift-details` and
  `/api/employees/stats` are **department-scoped for the first time** (they had no `enforceDepartmentAccess`
  mounted, so any authenticated caller could read another department's employee PII on :5001).
  **P6 LEFTOVERS CLOSED OUT (15 Jul, Pass 27):**
  - ✅ **`part-stock-sync.ts` self-HTTP (was 135, 234) — DELETED (owner-approved).** The two functions
    `createStockReceiptForNewPart` + `autoApproveInitialStockTransaction` created and auto-approved an
    initial stock-receipt by `fetch()`ing the app's OWN API (`/api/stock-transactions` then `/.../status`).
    The path was **dead** — reachable only behind `shouldCreateStockTransaction`, which hard-returns `false`
    (it doubled quantities). Removed with their two exclusive interfaces and the dead branch in
    `app/api/parts/route.ts` (which now just sets `stockSyncMessage = ''` — the created-part message is
    byte-identical). Unused imports stripped from both parts routes. **`shouldCreateStockTransaction` and
    `extractPartSyncData` KEPT** (per owner) — they document the deliberate disable and are ready for a
    correct re-enable. ⚠️ If auto-stock is ever revived it MUST apply inventory via `lib/inventory-db.ts`
    inside the approval transaction, never by self-HTTP. Proved: create a part with qty 25 → persists as
    **25 (not doubled)**, **0** auto stock-transactions created, no-token → 401; transfer-e2e 22/22,
    page-smoke 10/10, both tiers tsc 0.
  - ✅ **The Express route inventory — DERIVED, no longer hand-maintained.** `server/src/index.ts`'s 404
    handler listed ~60 endpoint strings by hand and covered only **7 of 16** mounted routers (tickets,
    parts, locations, chat, profile, media, settings, meeting-minutes, daily-log were all missing) and named
    dead endpoints. Now `availableRoutes` is built from `API_MOUNTS` — the same single source `/` uses — so
    it cannot drift. Runtime-verified: it returns all 16 mounts.
  - ❌ **EXP-1 (server models inline their enums) — SKIPPED, owner-approved, documented.** It is **blocked
    and low-value**, not forgotten: the server `tsconfig` has `rootDir: ./src` so the models **cannot** import
    the repo-root `lib/constants/stock.ts`; the drifted `StockTransaction` server model (which still says
    `transfer_in`/`transfer_out`) is **dead** — its route is imported but never mounted; and the server `Part`
    model's enums have **no** shared constant to import. Unifying would need a server build-config change or a
    second (non-shared) constants file. Do not "discover" this as new work — it needs an owner build decision,
    not a refactor. Detail: `docs/MED_FIXES_LOG.md` Pass 15.
- ✅ **P7 — State layer. COMPLETE (Passes 16–22).**
  **ZERO Zustand stores hold server data.** 4 stores DELETED outright (parts, locations, employees, assets,
  dashboard, activity-log — 1,540 lines); 10 reduced to UI state only (maintenance 669→126,
  safety-inspection 573→81, calendar 512→104, daily-log 506→140, chat 402→38, notice-board 379→68,
  meeting-minutes 317→46, stock-transactions 309→84, banner 304→35, notification 173→31).
  `hooks/use-entity-queries.ts` (the factory) + `lib/query-keys.ts` (one registry) + 14 per-domain hooks.
  The 3 bypassing clients (`tickets-api` 14 raw fetches, `assets-api` 8, `dashboard-api` 1) now route through
  `apiClient`, and **`lib/api.ts` no longer forces `Content-Type: application/json` on a FormData body.**
  The 13 remaining stores are session/UI only — `auth` (login/signup IS the session bootstrap; leave it),
  `navigation`, `settings`.
  **✅ STEP 7 DONE (14 Jul, Pass 22): 50 raw `fetch()` call sites across 31 files now go through `apiClient`.**
  What is left in the UI layer is deliberate: `stores/auth-store.ts` (2 — the session bootstrap) and
  `stores/settings-store.ts` (2 — **BLOCKED, owner decision**, see §5).
  **`lib/api.ts` gained three things the migration could not be done without:**
  - **`encodeBody()` — the FormData fix that Pass 16 only half-made.** `request()` skipped `Content-Type`
    for a FormData body, but `post()/put()/patch()` still called `JSON.stringify(data)` **unconditionally**,
    so the guard was unreachable and a FormData body serialized to the literal `"{}"`. Routing
    `excel-uploader.tsx` through `apiClient.post` **without this fix would have broken every Excel import**
    (the route does `formData.get('file')`, which would have been `null`). Proved by driving a real `.xlsx`:
    request went out as `multipart/form-data; boundary=…`, server answered `200 … totalRows=1`.
  - **`ApiError` (exported) — carries `status`, `details[]` and the parsed `body`.** `apiClient` **throws**
    on non-2xx, but ~15 call sites branched on `response.status` (403 → "no permission", 404 → "not found",
    409 → duplicate) or read fields off the error envelope (`errors[]`, `missingFields`, `code`, `type`).
    A naive swap silently degrades all of those to "Network error". **`message` is byte-identical**, so
    callers that only read `.message` are unaffected (transfer-suite check E2 proves the `details[]` reason
    still reaches the toast).
  - **`RequestInit` passthrough** on `get/post/put/patch` — needed for `cache: 'no-cache'` (parts list
    freshness) and the uploader's `AbortController` signal.
  Two sites fetch two sources and tolerate either failing (`maintenance-record-detail`,
  `safety-inspection-record-detail`); they now use **`Promise.allSettled`** so one failure cannot discard
  the other. **`auth-guard.tsx` now logs out ONLY on an explicit 401** — a network blip used to be able to
  reach the logout path. Detail: MED_FIXES_LOG Passes 16–22.
- 🟡 **P8 — UI system. Batches 1–4 DONE (Pass 23). God-file extraction UNDERWAY (Passes 28–33, 15 Jul).**
  **`stock-transaction-form.tsx` further split: 1,754 → 1,429 (Pass 37, STOCK-CRITICAL).** Three more SAFE
  pure-JSX sections extracted into `components/stock-transactions/form-sections/`:
  **`basic-transaction-info-section.tsx`** (138 — transaction type/date/priority), **`asset-information-
  section.tsx`** (228 — the asset + related-ticket comboboxes; the parent keeps the
  `watchedTransactionType === 'issue' || watchedRecipientType === 'asset'` guard around the call) and
  **`additional-information-section.tsx`** (83 — description/notes + the manager/admin-only internal-notes
  field). Extracted VERBATIM via `sed`, the whole `form` threaded as `form: any` (matching the two existing
  sections) plus the asset/ticket search state + handlers. Dead parent imports trimmed (CalendarIcon, Calendar,
  Textarea, Separator). **Runtime-proved (STOCK-CRITICAL bar): `transfer-e2e` 22/22** (full transfer
  create→approve→inventory lifecycle, receipt/issue creates, failure paths) **+ a browser probe** confirming
  all three sections render and the Asset section appears when transactionType=issue; both tiers tsc 0.
  ⚠️ **DELIBERATELY DEFERRED (HIGHEST RISK): the Items field-array section** (`useFieldArray` + per-item part
  creation, ~440 lines) + the ~600-line brain — the field-array is the riskiest block and needs its own careful
  pass driven by transfer-e2e.
  **`stock-transaction-form.tsx` split: 2,136 → 1,754 lines (Pass 33) — the biggest god file, STOCK-CRITICAL.**
  Two `react-hook-form` `FormField`-grid Card sections now live in `components/stock-transactions/form-sections/`:
  **`transaction-details-section.tsx`** (247 — material-code/PO/vendor/supplier/recipient auto-fill) and
  **`location-information-section.tsx`** (210 — source/destination location + **the two-party transfer dept
  flow**, STATE.md §2: destination admin must be able to open an incoming transfer). Extracted VERBATIM via
  `sed`; the whole `useForm` object is threaded as one `form: any` prop (so `form.control`/`setValue`/`getValues`
  stay verbatim), plus watched values + `typeLabels` + the recipient combobox's local state. Non-verbatim
  touches: `: any` on 3 `dept` map params, and 2 props widened to `string | undefined` (the `form.watch`
  results) — the type gate flagged both. ⚠️ Did NOT touch the Items field-array section (`useFieldArray` +
  per-item part creation) — highest-risk, a later slice. Runtime-proved (build + browser + suites): form opens,
  both sections render, switching type=transfer reveals From/To Department (the extracted transfer branch reacts
  to the watched-type prop), type=receipt shows Material Code; **0 page errors**; transfer-e2e **22/22**,
  page-smoke **10/10**; both tiers tsc 0.
  **`maintenance-schedule-form.tsx` further split: 1,081 → 755 (Pass 38, audit 4.3).** The big **Basic
  Information** field grid (Department, Asset, Maintenance Title, Frequency, Priority, Estimated Duration,
  Start Date, Location, Assigned Inspector) now lives in **`components/maintenance/schedule-form/
  basic-info-section.tsx`** (403). Extracted VERBATIM via `sed`; ~20 props threaded by identical name
  (form state + setters + fetched `assets`/`departments`/`locations`/`employees` data + `handleDepartmentChange`/
  `handleAssetChange` + the `decodeHtmlEntities` helper), `ScheduleFormData` aliased as `FormData` so the
  `(value: FormData["title"])` casts stay verbatim, and 7 `: any` annotations added on `.map`/`setState`
  callbacks whose inference was lost to the `any` data props (behaviour-identical). Dead parent imports trimmed
  (Command, Popover, `cn`, most duration-utils, 3 icons). Runtime-proved: built green + browser-drove the create
  form — all 9 field labels render, Start Date accepts input (setFormData binding), the duration field's
  formatDuration helper fires, 0 errors. Both tiers tsc 0. ⚠️ **Still LEFT in the form (755):** the ~580-line
  state/handlers brain (a later, higher-risk `useScheduleForm`-style slice).
  **`maintenance-schedule-form.tsx` split: 1,457 → 1,081 lines (Pass 32).** Three cohesive JSX sections now
  live in `components/maintenance/schedule-form/`: **`assignment-access-section.tsx`** (218 — open-ticket
  switch + dept/users comboboxes), **`parts-section.tsx`** (194 — asset-parts picker + selected-parts editor)
  and **`checklist-section.tsx`** (76), + `types.ts` (`ScheduleFormData`, structurally identical to the form's
  local `FormData`, so state passes through by structural typing). Extracted VERBATIM via `sed`; the only
  non-verbatim touch was adding `: any` to two `.map` params whose inference was lost when the fetched-data
  props were typed `any`. Dead imports trimmed (`Checkbox`, `Switch`, 5 icons). Runtime-proved (build +
  browser): the dialog renders all three sections (screenshot-confirmed), **0 page errors**, and both extracted
  sections' handlers fire — "Add Checklist Item" adds a row (0→1), the open-ticket switch reveals the Assigned-
  Department combobox. Both tiers tsc 0. ⚠️ **Playwright note:** this form's Radix Dialog + the nested
  DuplicationDialog cause pointer-interception that blocks normal `.click()`; use `page.evaluate(() => btn.click())`
  (DOM dispatch) to drive it. **LEFT in the form (1,081):** the ~580-line state/handlers brain + the Basic-info
  fields incl. the 200-line Asset-Selection combobox (most coupled — a later slice).
  **`app/parts/page.tsx` split: 1,871 → 865 lines (Passes 30–31).** Three big JSX blocks now live in
  `components/parts/`: **`part-form.tsx`** (700, the create/edit form — Pass 30), **`parts-table.tsx`**
  (268, the inventory table the P1 finding flagged as inlined — Pass 31) and **`parts-filters.tsx`** (156,
  the filter bar — Pass 31). All three extracted VERBATIM via `sed` with prop names matching the identifiers
  the JSX already used (byte-identical). The form was already props-only; the table/filters read page state
  threaded back through props. Dead page imports trimmed across both passes (`PartImageUpload`, `Textarea`,
  9 icons). ⚠️ **Parts is core CRUD** — verified hard (build + browser) across both passes: page loads (no
  login-bounce — the P0 stays fixed), 0 page errors; **a full create through the extracted form persisted to
  Mongo** (EXTRACT-TEST-1 with text inputs + native `<select>` category + linked-assets dialog: 1 asset);
  and the **extracted filters drive the extracted table** (search "Gearbox" 2→1 rows, clear→2, Show-Vendor
  adds the Supplier column, Clear-Filters resets). Both tiers tsc 0.
  **What's LEFT in the page (865 lines):** the ~600-line state/handlers "brain" (fetch/validate/submit/
  delete) + the small summary-cards JSX + the create/edit/report/history/detail dialogs. Extracting the brain
  into a `useParts`-style hook is a bigger, higher-risk refactor — a later slice, not done.
  **`app/feedback/page.tsx` split: 1,802 → 413 lines (Pass 29).** The 16 numbered survey-section Cards are now
  one module each under `components/feedback/sections/` (`section-01`…`section-16`, ≤143 lines each) +
  `types.ts`; the page is now imports + state/handlers + a shell that renders `<Section1…16>`. **Extracted
  VERBATIM via `sed` line-ranges (byte-identical — no manual transcription), each wired through a
  `{formData, handleInputChange, handleCheckboxChange}` prop bundle (Section 1 also `handleIndustryTypeChange`).**
  Section-only imports (Input, Textarea, Separator, 15 icons) moved out of the page. **Killed a dead handler:**
  `handleDeploymentTypeChange` was defined but never called (Section 14 toggles `deploymentType` inline via
  `handleInputChange`). Runtime-proved (build + browser, logged in as the feedback-gated `tyjdemo@tyjfood.com`):
  all 16 section headings render, 0 page errors, and a **full submit persisted to Mongo** with values from
  Section 1 (input + the industry multi-select) and Section 2 (a checkbox) — proving the props wire through.
  Both tiers tsc 0.
  **`components/asset-edit-form.tsx` split: 1,730 → 811 lines (Pass 28).** All 6 tabs are now modules under
  `components/asset-edit-form/` (basic 298, technical 112, financial 105, personnel 245, additional 261,
  + `types.ts` 97; the 6th tab "parts" already used the shared `PartsBOMTab`). The main file is now a state
  + handlers + tab-shell orchestrator. **Approach: extracted the edit form's OWN tabs VERBATIM (zero visual
  change).** Did NOT reuse `asset-creation-form/*`'s tabs — the plan's OWNER DECISION #8 is right that the two
  forms group fields into different tabs, so swapping would move fields between visible tabs. Dead imports
  trimmed. Runtime-proved (build + browser): all 6 tab triggers + signature fields render, and editing
  Cost Price → Save persisted to Mongo (costPrice 7777) — as super_admin, **0 page errors**; both tiers tsc 0.
  ⚠️ A `department_admin` save logs one handled 403 from `/locations/update-asset-counts` (super-admin-only) —
  **pre-existing, not from this change.**
  **`app/shift-details/page.tsx` split: 1,312 → 734 (Pass 34).** Three cohesive JSX blocks now live in
  `components/shift-details/`: **`shift-detail-form-dialog.tsx`** (458 — the add/edit dialog, incl. the
  super-admin cascading Department→Employee picker and the department-admin single-dept variant),
  **`shift-details-filters.tsx`** (170) and **`shift-details-table.tsx`** (211 — results summary + table +
  empty state). Extracted VERBATIM via `sed`; the ~500-line state/handlers brain stayed in the page and is
  threaded to the presentational sections as props (raw `useState` setters typed `Dispatch<SetStateAction<T>>`,
  fetched lists typed `any[]`, `SHIFT_TYPES`/`WORK_DAYS` passed down so they stay single-source). Dead page
  imports trimmed (Table/Dialog/Select/Command/Popover/Avatar/Badge/DropdownMenu/Label/Input/cn + 10 icons).
  Runtime-proved (build green + browser drive vs seeded replica set): as **super_admin** the table shows both
  departments' rows, the filters section opens (Shift Type + Status), and the Add dialog opens (title +
  Department + Work Days); as **normal_user** the page renders view-only and the Add button is correctly hidden
  (the `canManageShiftDetails` guard survived the split). Both tiers tsc 0. ⚠️ Left a pre-existing dead raw
  `Pagination` import block in the page (unused since the TablePagination refactor — not mine to remove).
  **`app/tickets/[id]/page.tsx` split: 1,303 → 690 (Pass 35).** Four cohesive Card blocks now live in
  `components/ticket/`: **`ticket-basic-info-card.tsx`** (321 — subject/description/priority/status/department/
  area/in-charge/linked-asset + the Time-Tracking panel), **`ticket-additional-info-card.tsx`** (214 —
  report-type checkboxes/solution/access-control/the edit-mode media-upload block/timeline),
  **`ticket-media-cards.tsx`** (115 — the Images + Videos display grids, wrapped in a fragment) and
  **`ticket-activity-log.tsx`** (115 — the activity tab's add-remark box + timeline). Extracted VERBATIM via
  `sed`; the state/handlers brain (`formData`, `ticket`, `handleSave`, `handleFormChange`, permission checks)
  stays in the page and threads to the presentational cards as props (`formData: any`, `ticket: Ticket`, the
  computed `statusInfo`/`formatStatus`/`formatPriority`/`formatDate` passed down). The time-tracking utils
  (`lib/ticket-time-utils`) and `getSchedulePriorityColor` are imported directly into the cards. Dead page
  imports trimmed (Card/Input/Textarea/Select/Checkbox/Label/Separator + 7 icons + the two upload components +
  4 unused time-utils). Runtime-proved (build green + browser drive vs seeded replica set): as
  **department_admin** all four cards render, **Edit Ticket flips to edit mode with an editable form** (Save
  Changes + textboxes — the `isEditing` branch works post-split), the Activity Log tab renders; as
  **normal_user** their own-department ticket renders and a cross-department ticket correctly redirects
  (scoping intact). Both tiers tsc 0.
  **`app/reports/page.tsx` split: 1,439 → 484 (Pass 36).** The five tab bodies now live in
  `components/reports/` alongside the pre-existing `overview-tab.tsx`: **`assets-tab.tsx`** (219),
  **`maintenance-tab.tsx`** (224), **`inventory-tab.tsx`** (204), **`parts-tab.tsx`** (238) and
  **`transactions-tab.tsx`** (252). Extracted VERBATIM via `sed`, each wrapped in a fragment and wired through
  the exact `OverviewTab` prop idiom already in the repo (`reportData`, the tab's own chart-type state + setter,
  `chartConfig`, `printTabContent`, + any sample array — `inventoryData`/`partsCategoryData`/`COLORS` — threaded
  so they stay single-source in the page). Each tab imports its own chart-renderer (`lib`→`components/reports/
  chart-renderers`) and its own recharts/UI/icons. The page keeps the header, the `<Tabs>`/`<TabsList>` shell,
  and each `<TabsContent value=…>` wrapper (rendering `<XxxTab/>` inside), exactly like the overview tab. Dead
  page imports trimmed (all recharts, all `ui/chart`, Badge, 3 Card sub-exports, 15 icons). Runtime-proved
  (build green + browser vs seeded replica set as super_admin): the 3 UI-reachable tabs (Assets/Inventory/Parts)
  each render their full content **including a live chart render on tab-switch**, zero console/page errors.
  ⚠️ The **maintenance + transactions** tabs have their TabsTriggers commented out in the TabsList
  (pre-existing), so they are unreachable via the UI and cannot be click-driven — they compile and were moved
  verbatim, but their runtime was not exercised (they weren't reachable before the split either). Both tiers
  tsc 0.
  **✅ P8 GOD-FILE EXTRACTION: the three big page god files the owner queued are DONE** — `shift-details`
  (1,312→734), `tickets/[id]` (1,303→690), `reports` (1,439→484), each verbatim-extracted and browser-verified.
  **Lower-priority remainders still inside already-split files** (each its own future slice, verify by DRIVING):
  the `app/parts/page` remainder (865), the
  `maintenance-schedule-form` remainder (1,081 — brain + Asset-Selection combobox), and the
  `stock-transaction-form` remainder (1,754 — brain + the Items field-array section + Basic-info/Asset/WorkOrder
  sections). (`asset-edit-form` and `app/feedback/page` fully DONE; `app/parts/page`, `maintenance-schedule-form`
  and `stock-transaction-form` substantially split — see above.)
  **The small-component P8 remainder was RE-SCOPED on verification (Pass 28) — mostly not worth doing:**
  `entity-picker` is REFUTED (0 hand-rolled dropdowns — all already shadcn Popover+Command);
  `status-badge` beyond batch 2 is DIVERGENT (the 21 remaining color helpers return different things —
  variants vs class strings, different keys — merging changes colors); `stats-widget` is 3 sites (trivial);
  `search-input` is 21 identical + 3 `text-gray-400` outliers (a shared component needs several className
  props to stay pixel-exact, so low real dedup). **What remains SKIPPED ON PURPOSE (see below):**
  Owner authorised the visible convergences in a grill session; three of the plan's claims were **REFUTED**
  on verification (below) and one of them would have shipped a regression.
  - **Batch 1 — correctness.** The stock-transaction department filter hardcoded 5 names, so any department
    TYJ creates was unreachable from it — while the form in the SAME module already used `useDepartments()`.
    Now uses it too (proved: a seeded `Warehouse` dept appears; the 3 phantom names that do not exist in the
    DB are gone). **`components/parts-list-table.tsx` DELETED** (675 LOC): P1 kept it wondering if it was the
    better parts table — it is a **v0.dev mock that fakes persistence** (`handleDeletePart` filters a local
    array, "removed locally for this session"; it never calls the API). Adopting it would have shipped deletes
    that do not delete.
  - **Batch 2 — invisible extractions.** 140 inline `style={{}}` gradients → **`.glass-card`** (zero pixel
    diff, verified by reading *computed styles* in a browser). 13 duplicated badge helpers →
    **`lib/constants/status-colors.ts`**, seeded verbatim and aliased on import so call sites are unchanged.
  - **Batch 3 — the visible convergences.** `high` priority is **RED** in the tickets list (it rendered
    neutral grey in the triage view and red on the detail page of the same ticket — in fact EVERY level
    disagreed, not just `high`). Ticket dates → `lib/date-utils` (`Mar 05, 2025`), killing the `dd/mm` vs
    `mm/dd` ambiguity before SAP dates land. **9 native `confirm()` → `components/common/confirm-dialog.tsx`**
    (every one guarded an irreversible delete, and `window.confirm` is suppressible in a kiosk/webview).
    **Toasts consolidated on sonner: 58 calls across 14 files; the whole radix stack DELETED** (there were
    **two** complete copies of it — `hooks/use-toast.ts` AND `components/ui/use-toast.ts`). New
    `components/common/table-states.tsx` (skeleton rows; tickets + assets tables had none) and
    `components/common/table-pagination.tsx` (the 5-page window).
  - ❌ **`filter-card` NOT done, on purpose.** The plan's justification is **false**: it claims adopting the
    canonical filter idiom "shrinks control height 40px→32px on 10 modules". Every filter control in the app
    is **already `h-8`**; the only `h-10` hits in the list modules are loading skeleton bars and an Avatar.
    So it is a pure dedup refactor across 13 heterogeneous modules with **zero** user-visible benefit and real
    regression risk on signed-off screens. Do not do it without a fresh reason.
  - ✅ **Batch 4 — print engine, the SAFE half DONE.** `lib/report-shell.ts` → **`openPrintWindow(html)`**,
    adopted at **27 call sites across 24 components**. The six copy-pasted lines
    (`window.open('about:blank','_blank')` → `document.write` → `document.close`) are now written once.
    **It also fixes a real bug:** only **1 of 25** sites handled a blocked popup — in the other 24 the user
    clicked "Export" and got **no window, no error, nothing**. Every report now says so.
    **The report HTML is untouched** — no `generateReportHTML` body was modified, so what TYJ prints is
    byte-identical. Proved at runtime: the parts inventory report opens a **9,581-char complete document**
    with its `<style>`, `@media print`, 4 tables, 15 rows and the real seeded parts.
    **Two sites are deliberately NOT the shared helper — do not "unify" them:**
    (a) `employee-performance-report.tsx` opens its window **synchronously inside the click handler, before
    an `await`** (chart capture) — a popup opened after an `await` is outside the user gesture and gets
    blocked; (b) `calendar-report-generator.tsx` keeps a real fallback that **downloads the HTML** when the
    popup is blocked (it now calls `if (!openPrintWindow(html)) { …download… }`).
  - ❌ **The print CSS is NOT consolidated, on purpose.** The 7 CSS variants are **not** byte-identical, so
    folding them into one stylesheet **changes what TYJ actually prints**. The duplication that remains is the
    per-report CSS + HTML builders. If you ever do it: per-report `extraCss`, and verify by **string-diffing
    the generated HTML**, never by eyeballing a print preview.
- 🟡 **P9 — Hygiene. Mostly DONE (Pass 23). One owner command left.**
  - ✅ **The nginx bypass is closed.** `docker-compose.yml` no longer publishes `3000:3000` or `5001:5001`.
    They meant anyone on the LAN could reach the app and the API **without nginx** — i.e. **without the
    10-req/min auth rate limit (`nginx.conf:25`), the only brute-force protection this stack has** — and
    Express serves employee PII. nginx reaches both by container name on `cmms-net`
    (`upstream fmms_frontend { server frontend:3000 }`), so nothing else changes. Only **nginx (:80)** and
    **MinIO** publish ports now. `docker compose config` validates; both tiers boot; suites green.
  - ✅ **Root scratch deleted:** `test_apis.js`, `test_db.js`, `test_express.js`, `test-image.jpg`.
    ⚠️ **`test_apis.js` held the super-admin password in PLAINTEXT** (`tyjdemo@tyjfood.com` / `tyjdemo12345`
    — the account `app/settings/page.tsx:47` gates the settings page on). It was gitignored so it never
    reached git, but **that password should be changed** — deleting the file does not rotate it.
  - ✅ **`.gitignore` hardened.** The repo root holds **~635 MB of un-ignored archives** (`mongo6.tar` 258M,
    `backend.tar`, `frontend.tar`, `minio.tar`, `tyjdemomainbnew-*.tar`, `cmms_dump.gz`) — a `git add -A`
    would have tried to commit a quarter-gigabyte Mongo image. Now ignored. **They are NOT deleted, on the
    owner's instruction: `/server` is gitignored, so one of these may be its only backup.**
  - ✅ **Dead `global.gc()` removed** (`server/src/index.ts`). It was guarded by `if (global.gc)` and nothing
    starts node with `--expose-gc`, so it never ran. ⚠️ The old doc line "the memory monitor does nothing" was
    **wrong** — the high-memory **warning works and still runs every 30s**; only the gc branch was dead.
  - ✅ **Canonical DB name RESOLVED: `cmms`.** It is consistent across `docker-compose.yml` (all 3 services)
    and `lib/mongodb.ts:78`. The only `construction` hits are an unrelated `constructionYear` asset field.
    **The long-standing TODO is closed — stop re-asking this.**
  - ❌ **OWNER MUST RUN: untrack the session-cookie file.** It is still tracked in git. The repo's own bash
    guard blocks any agent command that names it (correctly), so this is yours:
    `git rm --cached cookies.txt` — the pre-commit guard only blocks *adding* secrets (`--diff-filter=ACMR`),
    so a deletion passes. **The token is already in history: treat it as burned regardless.**

**Still open from the original registry (`AUDIT_FINDINGS.md`):** Phase 2 (duplication) and the rest of Phase 4.
Phase 0, 1, 3 and 4.1/4.4 are **done** (each carries a STATUS line).

---

## §2 FIXED AND VERIFIED — full proof detail (verbatim, as it was in STATE.md §2)

Relocated 31 Jul 2026, same rationale as the P0–P9 block above: STATE.md §2 had grown to 243 lines
of *how each fix was proved* — probe counts, pasted verification runs, pass-by-pass narrative. The
slimmed §2 in STATE.md keeps every rule, invariant, live warning and open owner-action; this holds
the evidence behind them. **Nothing was deleted.** Read it when you need to know how a fix was
demonstrated, or to re-verify one. Companion: `docs/MED_FIXES_LOG.md`.

## 2. FIXED AND VERIFIED — do not re-fix, do not revert

Each was demonstrated at runtime (pasted output in `docs/MED_FIXES_LOG.md`), not asserted.

**Security**
- **SEC-1 — PRIVILEGE ESCALATION CLOSED (29 Jul, session 10).** Any authenticated user could set
  their own `accessLevel` to `super_admin`, and move themselves between departments, via
  `PUT /api/employees/:id`. The gate now lives in `server/src/services/employeeService.ts`
  (`canAccessEmployee` + `stripPrivilegedFields`, mirroring `partService`'s 17 Jul fix), with
  `req.user` threaded through the controller, `requireAccessLevel` on the mutation routes, delete
  narrowed to `super_admin` on both tiers, and the Delete control hidden from department admins.
  ⚠️ **One check covers BOTH tiers** — the Next routes forward the caller's own bearer token
  (`app/api/employees/[id]/route.ts:68,104`). Do not add a second copy of the rule there.
  **Proved with `scripts/dev-harness/write-probe.js`** (new — the mutation counterpart to the
  GET-only `scope-sweep.js`; it asserts the DB field changed, not the status code): 8 SEC-1 leaks →
  0, "all legitimate writes still succeed", plus 8/8 named checks, `transfer-e2e` 22/22, both tiers
  tsc 0, and a browser check of the row menu.
- **THE WHOLE WRITE-PATH GAP IS CLOSED — 19 leaks → `NO LEAKS` (29 Jul, same session).** Pass 2 took
  SEC-2/3/5/6/7/10 as well: forged maintenance approvals (`adminVerifiedBy` came from the request
  body — now from the token), the ticket `role === 'admin'` bypass and the `?department=` widening,
  the same `role` bug in daily-log and meeting-minutes, an unguarded asset update, and a shift
  department move. Detail and the still-open read-scope lines: `HANDOFF.md` §6.5.
  Verified: probe 55/55 clean with "all legitimate writes still succeed", `transfer-e2e` 22/22,
  8/8 SEC-1 behaviour checks, both tiers tsc 0, and a ticket read-scope count showing a Production
  admin gets **0** rows for `?department=Maintenance` (was 1).
- **UNAUTHENTICATED SUPER-ADMIN CREATION — FOUND AND REMOVED (30 Jul).** `app/api/auth/signup/route.ts`
  had **no authentication** and took `accessLevel` from the request body: an anonymous POST created a
  `super_admin`. Proven live before removal. Same class as the `create-demo-user` backdoor deleted in
  July — a second one had survived. Owner ruling: **no self-registration**; only super/department admins
  create employees. Route, `app/test-auth/`, the store's `signup()`, and the dead signup tab are gone,
  along with a forgot-password control that had no handler and no backend.
  ⚠️ **Live on TYJ's server until the next build ships.**
- **RATE LIMITING NOW EXISTS — TYJ had NONE (30 Jul).** `nginx.conf` held the only limits and nginx does
  not run on their server. Now `middleware.ts` (10 logins/min — the Next route is the one users hit, it
  never reaches Express) and `server/src/index.ts` (`express-rate-limit`, auth 10/min, api 100/s).
  ⚠️ **`TRUST_PROXY=1` is the switch**: trusting forwarded headers unconditionally made the limiter fully
  bypassable (measured 20 spoofed attempts, 0 blocked). Off by default = correct for TYJ; set it to 1
  only if a proxy is put in front. Detail: `HANDOFF.md` §6.8.
- **AUDIT LOGGING (30 Jul).** Auth events + 403 denials into the existing `logtrackings`, with a partial
  TTL (auth rows 400d, entity-change history never expires) and a role hierarchy: normal users and
  department admins see their own department and cannot widen it; super admins filter by department,
  access level, person, module, action and date. New page `/activity-log`.
  🔴 **Pre-existing bug fixed on the way:** `userAccessLevel`'s enum lacked `'normal_user'`, so **every**
  audit write by that tier failed validation silently — all normal-user activity had been dropped across
  all 35 call sites.
- **Authorization no longer derives from a free-text job title (30 Jul).** Login mapped a `normal_user`
  titled "…Manager" to JWT `role: 'manager'`; it now derives from `accessLevel` alone. ⚠️ It was NOT
  exploitable — `requireAuth` checks roles AND accessLevels and no route gates on roles alone — so
  earlier notes calling it a live vector were wrong. It was a trap, now closed.
- **READ-scope sites closed too, and one of them was serving WRONG NUMBERS to the client (29 Jul).**
  `dailyLogActivityController` filtered on `department` — a field the model does not declare
  (`departmentId`/`departmentName` are real; Mongoose strict mode strips the rest), so the filter
  matched **zero documents**. Combined with the `role` bug this meant: department admins saw **every
  department's** daily-log figures, and normal users saw **zero**. Both are UI-visible via
  `/api/daily-log-activities/stats`, which proxies to Express. Now `accessLevel` + `departmentName`,
  mirroring `app/api/daily-log-activities/route.ts:35-59` (the Next tier was always correct).
  ⚠️ `enforceDepartmentAccess` is **imported but never applied** in `dailyLogActivityRoutes.ts` —
  do not assume an imported middleware is mounted. ⚠️ Also fixed: scope and `?search=` both assigned
  `filters.$or`, so searching **replaced** the access scope; they compose under `$and` now.
  Verified: `scope-sweep` 375 probes → 3 diffs, all on the proxied stats route, all intended, none
  for `super_admin` or `no_token`; `write-probe` `NO LEAKS`; `transfer-e2e` 22/22; both tiers tsc 0.
  ⚠️ **Not deployed to TYJ yet** — every one of these holes stays open on their server until the
  next batch ships.
- **P5 COMPLETE — every route file (13 Jul, Pass 12).** `withAuth` adoption **12 → 103 of 111**
  (149 handlers). A new **375-probe sweep** (all 79 GET routes × 5 identities, with every `[id]`
  resolved to a *Maintenance-owned* entity so each detail route is also an escalation probe) found a
  leak class the list-only differ could not see: **detail routes had NO department check** —
  `employees/:id` (+ `/work-history`, `/analytics`), `maintenance/:id`, `maintenance/schedules/:id`,
  `safety-inspection/schedules/:id`, and `stock-transactions/:id` (where `department_admin` was a
  **standalone** grant, so any dept admin could read any dept's transaction). All now 403
  cross-department. ⚠️ The stock guard allows **department + sourceDepartment + destinationDepartment**
  on purpose — the two-party workflow needs the DESTINATION admin to open an incoming transfer.
  Migration proved behaviour-identical (**0 diffs / 375**); guards added exactly 13 diffs, all
  cross-dept 403s, none touching super_admin or the owning department.
- **Mongoose error mapping now lives in `withAuth` (13 Jul).** Removing each route's outer `catch`
  also removed its `ValidationError → 400` / `duplicate-key → 409` mapping, so validation failures
  briefly returned **500**. Mapped once in `lib/http/with-auth.ts`, preserving the `details[]` array
  `lib/api.ts` unwraps. **Behaviour change (accepted):** routes that used to 500 on a ValidationError
  now consistently return **400**.
- **The `role === 'admin'` trap + 3 more cross-department leaks (13 Jul, Pass 11).**
  `app/api/auth/login/route.ts:98` maps **both** `super_admin` AND `department_admin` to the JWT claim
  `role: 'admin'`. So **any route scoping on `user.role !== 'admin'` left every department admin fully
  unscoped** — `/api/tickets` showed a dept admin every department's tickets. Also: `?department=` and
  `search` each **re-assigned `filter.$or`**, replacing the ticket scope (so `?search=x` returned every
  department's matches); `/api/performance?department=` was read before the scope, exposing another
  department's employee work history; and `POST /api/maintenance` let a dept admin write into another
  department. All fixed and runtime-verified. **`accessLevel` is the scope key — `role` is NOT.**
- **Unauthenticated Express routers, round 2 (12 Jul, Pass 10).** The first sweep locked **3** Express
  routers and missed **3**: `maintenanceRoutes`, `safetyInspectionRoutes` and `shiftDetailRoutes` had
  **no `validateJWT` at all**, and compose publishes `5001`, so an anonymous caller on the LAN got
  `200` on maintenance schedules, safety inspections, and shift-details — the last of which is backed by
  the **employee** controller, i.e. names/emails/phones. All three now `router.use(validateJWT)` → 401.
  Locking them required forwarding the caller's Bearer token on **26 Next→Express proxy fetches** first
  (they sent `x-user-*` but not `Authorization`), or the app's own pages would have 401'd.
- **Cross-department leak: `?department=` was the whole exploit (12 Jul, Pass 10).** Proxy routes wrote the
  rule as **default-only** (`if (!searchParams.has('department'))`), so an explicit `?department=Other`
  passed through. A Production `normal_user` could read Maintenance **employee records**. Fixed via
  `scopeParams()` in `lib/http/with-auth.ts`, which **forces** the department. Worse: **safety-inspection
  was not scoped at the DB level at all** — `safetyInspectionController` never read `department` from the
  query, so everyone saw every department's inspections. Now honoured, and `enforceDepartmentAccess`
  (the repo's own middleware, previously mounted on only 7 of 17 routers) is mounted on the rest.
  **⚠️ This changes what users see** — see `docs/MED_FIXES_LOG.md` Pass 10 §Behaviour changes.
- **Unauthenticated read AND write access across the API (12 Jul).** Anonymous callers could read
  locations/tickets/departments/maintenance/performance/reports across all departments — and
  `DELETE /api/locations/{id}` returned 200 and destroyed the row. Cause: 25 handlers had
  `// TEMPORARY: Allow access even without authentication` above an EMPTY `if (!user) {}`; `maintenance` POST
  fabricated a fake user (`test-user-123`); `reports`/`ai/asset-analysis` accepted any token *string* without
  verifying it. Fixed: 401 guards on **32 Next routes**, `validateJWT` on **3 Express routers**
  (`employeeRoutes`, `locationRoutes`, `departmentRoutes` — Express :5001 was serving employee PII unauthenticated).
  Deleted `app/api/test-performance/route.ts` (unauthenticated write of fabricated records into the live DB).
- Unauthenticated super-admin backdoor (`app/api/create-demo-user`) — **deleted**.
- `JWT_SECRET || 'fallback-secret'` — **0 occurrences**.
- Hardcoded Atlas credentials — gone; `server/src/config/database.ts` fails closed.
  ⚠️ **Owner action still open: rotate the leaked Atlas password** (it is in git history).
- Regex injection: raw `?search=` interpolated into `RegExp` in 22 files → `escapeRegex` (a user typing `seal (` used to 500 the endpoint).
- Rate limiting: now enforced at **nginx** (`nginx.conf` — it did not exist before). The Express limiter was
  dead code behind a log line that lied.

**Security**
- **OPENING THE PARTS PAGE LOGGED THE USER OUT (P0, FIXED 14 Jul, Pass 23).** `components/auth-guard.tsx`
  carries a **global 401 interceptor that turns ANY 401 into a logout**. `lib/fetch-all-pages.ts` sent no
  `Authorization` header — it left that to each caller, and two callers forgot (`app/parts/page.tsx`
  `fetchLocations`, `components/asset-creation-form.tsx`). So their `/api/locations` call 401'd → the
  interceptor fired → **the user was thrown to the login screen. Every time they opened Parts, or the asset
  creation form.** `fetchAllListPages` now attaches the token itself (a caller may still override it).
  Proved: before the fix all 6 probed routes bounced to `/login`; after it, all 6 stay authenticated.
  ⚠️ This was previously logged in this file as merely "the location dropdown is empty" — a serious
  under-read of the consequence. **`page-smoke.js` was green throughout**: the redirect is client-side, so it
  only asserts HTTP 200 + no page errors and PASSES while sitting on the login page. **Do not trust
  page-smoke alone to prove a page renders.**

**Types — P3 IS NOW COMPLETE (15 Jul, Pass 26). Root 83 → 0, server 0. The gate is ON.**
`next.config.mjs` `ignoreBuildErrors: false`. Proved by injecting a deliberate type error and watching
`npm run build` fail on it, then removing it and building green (exit 0). Runtime-verified afterwards:
transfer-e2e 22/22, page-smoke 10/10, and a **content-asserting** browser probe of the 5 touched pages
(calendar, maintenance, reports, locations, notice-board) — all render real content, zero page errors.
**Six of the 83 were real bugs, not type noise:**
- **`LoadingSpinner` is a FULL-PAGE SPLASH** ("Loading FMMS 360" + progress bar + skeleton cards), and the
  calendar rendered it **inside a submit button** and next to "Refreshing…" (`<LoadingSpinner className=…>`
  — it takes no props). 4 sites now use the repo's `Loader2` inline-spinner idiom. The other ~20 callers
  use it correctly as a page/table splash.
- **`employee-ai-analysis-dialog` read `performanceMetrics.ticketsClosed`, which does not exist** (the field
  is `ticketsResolved`), so it ALWAYS fell through to a hardcoded `13` and fed that to the AI analysis.
- **The maintenance record form's reset dropped `isOpenTicket`/`assignedDepartment`/`assignedUsers`**, so the
  previous record's ticket assignment carried into the next one.
- **`app/api/locations/route.ts` EXPORTED two non-handler functions** (a Next route may not), and
  `locations/update-asset-counts/route.ts` imported one **from the route module**. Both moved to
  **`lib/locations-db.ts`**; the route now exports only `GET`/`POST`. (`auth-disabled` likewise stopped
  exporting `authOptions`.)
- **`types/calendar.ts` typed `breakdown.activities` as `CalendarEvent[]`** but the API fills it from the
  **daily-log-activities** collection — so the calendar report generator could not see `natureOfProblem`,
  `downtime`, `attendedByName` etc., the very fields it prints. Now `DailyLogActivity[]`.
- **`calendar-report-generator` kept its own stale copy of the report type**, missing `moduleFilters`,
  `includeAllData` and 3 breakdown arrays the API returns. Deleted; it imports `CalendarReport` now.
**Two dead fixtures DELETED (owner-approved):** `data/parts-sample.ts` (the parts page imported `sampleParts`
and never used it; `sampleStockTransactions` modelled a StockTransaction shape that no longer exists) and
`data/maintenance-sample.ts` (zero importers). **`data/employees-sample.ts` was KEPT on the owner's ruling** —
it backs a hardcoded demo: `app/employees/[id]/page.tsx:100` and `employee-analytics-charts.tsx:108` special-case
employee id `689aad45e3d407a4e867a91e` ("Srinath VV") and serve sample analytics instead of the DB.
⚠️ **That demo backdoor is still live, by decision.** If that id ever exists in TYJ's data, that employee's
page shows invented analytics.

**Data integrity**
- **THE REPORTS PAGE WAS FABRICATING ITS NUMBERS — the LIVE path, fixed 15 Jul (Pass 25).**
  Pass 24 killed `generateFallbackStats()` in `app/api/reports/stats/route.ts` and logged it as the fifth
  fabrication. **That route has ZERO consumers** — the only references are its own log line and
  `scope-sweep.js`. The Reports page calls **`/api/reports?type=…`** (`app/reports/page.tsx:55,85`), whose
  analytics live in **`lib/domain/reports/*`** — and every fabrication was still there. All now removed and
  runtime-proved against a seeded replica set:
  - `fallback.ts` — returned `maintenanceCosts: 24685`, `completionRate: 87`, `assetUptime: 94.3`,
    150 assets, 45 tickets, 32 records, plus invented weekly rates and a 7-day uptime curve. It is the
    `catch` of every internal fetch in `app/api/reports/route.ts`. **Now zeros and empty arrays.**
  - `charts.ts` `generateUptimeData` — added "business hours" / day-of-week modifiers and a **sine wiggle**
    to make the line look like telemetry, then **clamped it to a floor of 85–92%**. ⚠️ **Uptime could not
    render below 90% no matter what the assets said** — a fleet with every asset down still charted ~90%.
    Now the measured value minus real maintenance impact, bounded only by 0–100.
  - `charts.ts` `generateMaintenanceTypeData` — **manufactured a "Predictive" pie slice as 30% of the
    preventive count.** There is no predictive record type in this system. Removed.
  - `maintenance.ts` — MTTR defaulted to **4.2 hours** on an empty maintenance history. Now 0.
  - `inventory.ts` — the Parts-tab stock trend **simulated six months of history** by adding
    `Math.sin(index * 0.5) * 50` to the *current* part count. Now `[]`; the page already branches on
    `length > 0`. **A truthful trend needs `inventory_history` plumbed into the function — not done.**
  Proved: seeded 2 assets / 2 tickets / 2 records → `assetUptime 100`, `totalAssets 2`, uptime series
  `[100,100,100,100]`, types `[{Corrective:2}]`; internal fetches forced to fail → **all zeros**;
  `normal_user` sees 1 asset (scoping intact); no token → 401. Root tsc **83** (baseline), server tsc **0**.
  **LESSON: the fix landed on the wrong file because nobody grepped for the endpoint's consumers. Grep for
  who CALLS it before you fix it.**
- **A compliance endpoint was serving FABRICATED safety records (FIXED 14 Jul, Pass 19).**
  `app/api/safety-inspection/records/schedule/[scheduleId]/route.ts` never touched the database: it held
  `let records = [...sampleSafetyInspectionRecords]` at module scope and filtered/sorted/paginated that
  hardcoded array as its response. `safety-inspection-schedule-detail.tsx:64` renders it, so **the
  inspection-history panel on every safety schedule showed invented inspections, violations and
  compliance scores as real** — always, not just on error. Now proxies to Express, which gained a
  `scheduleId` filter (`safetyInspectionController.ts:419`). **`data/safety-inspection-sample.ts` (459
  lines) is DELETED** — the other 3 routes imported it but never read it. Proved at runtime: the endpoint
  returns the real Mongo row, a Production user cannot read Maintenance history, no token → 401.
- **Stock transactions were uncreatable for the first 8 hours of every day (FIXED 13 Jul, Pass 12).**
  `models/StockTransaction.ts` validated `value <= new Date()`, but the form submits a **date-only**
  value which Mongoose casts to **UTC MIDNIGHT** — so in any timezone ahead of UTC the user's own
  "today" is a future *instant*. **In Singapore (UTC+8) that is a dead window 00:00-08:00, daily.**
  `stock-transaction-form.tsx:74` had the same check client-side, which was worse: a saved date reads
  back as 08:00 SGT *today*, so **reopening a transaction to edit left the form permanently invalid and
  the Update button silently did nothing.** Both halves now compare **calendar days, not instants**.
  Proved at 00:50 local: today -> accepted (was 400); tomorrow -> still 400. Transfer suite 22/22 at a
  time of day when it previously could not run at all.
- **Atomic stock approval** — one transaction, all-or-nothing, transfers move both legs or neither.
- **Two-party cross-department transfers** — source dept admin creates, destination dept admin approves.
- **Asset↔BOM sync** — server-side, transactional, compensating delete; browser orchestration deleted.
- **Transfer-form UI (12 Jul)** — the form now sends `sourceDepartment`/`destinationDepartment`; the list shows
  `source → destination` and gives the destination admin the approve action. Browser-verified 22/22.
  Root cause found late: **all 5 stock-transaction response transforms silently dropped both department fields**.

**UI (P8, Pass 23 — all runtime-verified)**
- **Unbounded pagination killed in BOTH places.** `STATE.md` logged it against one file; there were **two** —
  `stock-transaction-list.tsx` AND `app/shift-details/page.tsx:1292`, each rendering
  `Array.from({ length: pagination.totalPages })`, i.e. one `<PaginationLink>` per page with no cap
  (40,000 transactions at 20/page = **2,000 DOM nodes on one row**). Both now use
  `components/common/table-pagination.tsx` (5-page window). `grep "length: pagination.totalPages"` → 0.
- **Stock-transaction department filter** no longer hardcodes 5 names — uses `useDepartments()`.
- **Behaviour changes shipped (owner-approved in a grill session, all demonstrated):** `high` priority is
  **red** in the tickets list; ticket dates render `Mar 05, 2025` (was ambiguous `05/03/2025`); the 9 native
  `confirm()` deletes are now in-app `AlertDialog`s; toasts all come from sonner (radix stack deleted); the
  tickets and assets tables show skeleton rows while loading instead of a text spinner.

**Performance**
- Page-size cap (`MAX_PAGE_SIZE = 100`) across 12 Express controllers + 11 Next routes; ~35 callers taught to
  page through first (`lib/fetch-all-pages.ts`).
- Whole-collection scans killed in `shift-details/stats` (→ `$facet`) and `departments/stats` (2N+2 → 2 queries).
- Per-request auth DB lookup → 30s bounded in-process cache + `invalidateAuthCache()` on employee change.
- Connection pools capped (`maxPoolSize: 10`). **Audit 3.4 CLOSED (16 Jul, Pass 38): the Next tier now runs
  ONE pool.** `lib/mongodb.ts` `connectToDatabase()` no longer opens a second native `MongoClient` — it reuses
  mongoose's own client/Db (`mongoose.connection.getClient().db('cmms')`), same `{ client, db }` signature, all
  38 consumers use only `db`. Verified: 7/7 native routes OK, transfer-e2e 22/22, both tiers tsc 0, `next build`
  ✓, connection count consistent with the second pool gone.

**Two audit prescriptions were MEASURED AND REJECTED — do not "restore" them:**
- `$text` index for search: on 5,000 parts it returned 1 row where the regex returns 101 (part numbers are
  searched by fragment; `$text` can't match inside a token) **and** it scanned the whole collection anyway.
- "Drop the auth DB lookup, trust JWT claims": the lookup is what revokes a deleted/demoted user, and tokens
  live 7 days. Cached instead.

---

## Header "Previously…" chain — the running session log relocated out of STATE.md (verbatim)

Relocated 31 Jul 2026. STATE.md opened with a ~28-line chain of "Last updated… Previously… Previously…"
entries — sessions 10–11, the 25 Jul annexure/Phase-0 planning narrative, the Phase 0 build + load-test
numbers, and the 24 Jul VPN/Session-1 recon story. All of it was history, and every still-current fact
it carried (the SAP write-path proof, the production-backlog pointer, the in-process concurrency trap)
was kept in the slimmed header or already lived in §1/§5. **Nothing was deleted.** Verbatim below.

Previously (sessions 10–11: the entire write-path + read-scope security gap closed, rate limiting and audit logging added, an unauthenticated super-admin endpoint removed, UI/colour/dialog rework — **all verified, NONE deployed**; see `HANDOFF.md`). Previously: **25 Jul 2026** (🔴 **GOING TO PRODUCTION? READ `docs/ANNEXURE_BUILD_BACKLOG.md` FIRST** —
it is the register of every commitment made to TYJ in the five contract annexures, each against its
real build status, plus the acceptance tests, the air-gap ruling, the sizing decision and what is
explicitly OUT of scope. The annexures describe the M1 TARGET state; several commitments are not yet
built, and two are traps: 2 replicas would corrupt the SAP mirror as the code stands, and acceptance
test IT-06 assumes a merge the demo module deliberately does not do. Also **Phase 0 is PLANNED and ready to build** — see
`docs/sap-integration/PHASE0_PLAN.md`: a standalone **SAP Parts module** (`/sap-parts`, mirrors SAP stock
into Mongo with TTL + mark-and-sweep invalidation), the `dev/sap-mock` server built from the REAL
Session-1 payloads, an inert `StockTransaction` SAP-field scaffold, and the OI-06 soft warning. Demo lock
excluded by the owner. ✅ **PHASE 0 IS NOW BUILT (25 Jul)** — `lib/sap/` (12 modules), 3 models,
4 API routes, the `/sap-parts` page + 6 components, 3 hooks, and `dev/sap-mock/` all exist and are
runtime-verified: 11 rows rendered from the mock, hostile-input matrix all 400, `normal_user` sync
403, rate limit 429, SAP-down still serves mirrored rows, mark-and-sweep guard holds on a truncated
read, transfer-e2e 22/22, both tiers tsc 0, `next build` exit 0. Load-tested at 20 concurrent users:
p95 49 ms, ~950 req/s. ✅ **SUPERSEDED 28 Jul: the WRITE path now exists and is PROVEN against TYJ's
real SAP** — material documents **5000275983/2026** and **4900534088/2026** posted from FMMS
(GI movement 201 + cost centre 20811401; GR 101 against PO 4610002790 item 10). Annexure E **IT-09 and
IT-10 are satisfied**; **IT-11 (reversal) is built and mock-proven but has NOT run live**. Read
`HANDOFF.md` for the full state and the deployment workflow before touching any of it.
⚠️ Its concurrency guards are in-process, so a 2nd replica corrupts the mirror — see §5. Previous, 24 Jul: SAP
VPN access RESTORED; the operating model is **offline batch VPN sessions** (owner runs a prepared script
on TYJ's FMMS server while the VPN severs all outside access, then pastes output back —
`SAP_RECON_RUNBOOK.md` + `sap-recon.sh`). **Session 1 read-only recon is DONE and its payloads ANALYSED**
— every call 200; GR movement type **101 CONFIRMED** from a real posted document, reversal =
`Cancel`/`CancelItem` (no movement type), OI-04 solved, moving price = `MovingAveragePrice`; full
verified OData mapping in `PLAN.md` §2 RESULT A–F. Writes remain a later, TYJ-aware Session 2. Also
24 Jul: Docker stack validated end-to-end and the `localhost:3000`/`:5001` topology restored
(loopback-bound) — see §5.)
