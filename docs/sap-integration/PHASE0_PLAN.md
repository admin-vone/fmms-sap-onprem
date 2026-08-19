# PHASE 0 PLAN — SAP Parts module (read path), mock, and inert write scaffold

**INTERNAL — never share with TYJ.** Created 25 Jul 2026. Companion to `PLAN.md` (integration state),
`RULES.md` (binding rules), `RISKS_AND_BLOCKERS.md` (what goes wrong). Read order for any session
working this plan: `THINKING.md` → `REASONING.md` → `PLAYBOOK.md` → `PLAN.md` → `RULES.md` → this file.

> **Status: PLAN ONLY. No code written yet.** Phase 0 is build-ahead: everything here is proven against
> the mock, never against TYJ's live SAP. The first live posting is Session 2, TYJ-aware (RULES §11).

---

## 0. GOAL

**Goal (one sentence):** ship a self-contained, secure, fast **SAP Parts module** in FMMS that mirrors
TYJ's SAP stock into MongoDB, serves it with real filtering/sorting/pagination, refreshes itself on a
TTL with explicit invalidation, and degrades gracefully when SAP is unreachable — while the rest of
FMMS behaves exactly as it does today.

**Done looks like (observable, demonstrated — not asserted):**

1. With `SAP_INTEGRATION_ENABLED=true` and `dev/sap-mock` running on :5051, navigating to `/sap-parts`
   shows the 11 POC materials with quantity, unit, plant, storage location, moving price and computed
   value; searching, filtering, sorting and paging all work; `mongosh` shows the matching rows in
   `sap_stock_rows` with a `syncedAt` and a `syncRunId`.
2. Killing the mock mid-session and reloading still renders the last-synced rows with a visible
   "stale as of …" banner and an error toast — **not** an empty page and not a crash.
3. Restarting the mock and pressing Refresh re-syncs; a row deleted in the mock disappears from FMMS
   after the sync (mark-and-sweep), and `mongosh` confirms it is gone.
4. A `normal_user` can view the module; a `normal_user` pressing Refresh gets **403** and no SAP call is
   made (verified in the mock's request log). No token → **401**.
5. Hostile input is rejected with **400** and a readable message, never a 500 and never a Mongo error:
   a 1,000-digit quantity, a 5,000-char search string, `{"$ne":null}` as a filter value, a regex bomb
   (`(a+)+$`), and `?sort=;db.dropDatabase()`.
6. With `SAP_INTEGRATION_ENABLED` **off**: `/sap-parts` is absent from navigation, its API returns a
   clean disabled response, `npm run build` is green, and the existing app is byte-for-byte unchanged in
   behaviour (transfer-e2e 22/22).
7. Both tiers `tsc --noEmit` = 0, `next build` exit 0.

**Explicitly NOT in this phase:** any live SAP call; any write to SAP (the posting hook is scaffolded but
inert); any change to `/parts`, to `lib/inventory-db.ts`, or to the atomic approval transaction; the demo
auto-lock (owner excluded it, 25 Jul).

---

## 1. DECISIONS (owner-answered 25 Jul, plus ones I took — veto any)

| # | Decision | Answer | Consequence |
|---|---|---|---|
| D1 | Where SAP data lives between requests | **Mongo mirror + TTL** | New `sap_stock_rows` collection; filtering/sorting/paging run in Mongo, not against SAP; survives SAP downtime |
| D2 | Relationship to existing Parts page | **Standalone `/sap-parts` + read-only match display** | `/parts` is **not touched**. Match on `materialCode` is display-only (Linked / Not in FMMS) |
| D3 | Who can open the module | **All authenticated users, read-only** | View = any valid token. ⚠️ Deviates from this repo's department-scoping norm — deliberate, owner's call |
| D4 | Phase 0 scope | Parts module + **mock server** + **inert schema/posting scaffold** + **OI-06 soft warning** | Demo lock **excluded** |
| D5 | *(mine)* Manual **Refresh** is admin-only | `super_admin` / `department_admin` | Refresh sends outbound load to TYJ's sandbox — it is not a read. Viewing stays open per D3. **Veto if you want it open to all** |
| D6 | *(mine)* Numeric fidelity | Store SAP decimals **verbatim as strings**, plus a parsed `Number` used only for sort/filter | OData V2 returns `'206.10'`, `'2.00000'`, `'1'`. Display the string; never round-trip a float |
| D7 | *(mine)* No Mongo TTL index on the mirror | TTL index on `sap_integration_log` only | A TTL index would **delete** mirror rows, leaving nothing to show when SAP is down — the opposite of what D1 is for |
| D8 | *(mine)* zod at the API boundary | Adopt here first | `zod` is already a dependency with **0** API-route consumers (`PROD_HARDENING_PLAN.md` STD-1). This module establishes the pattern |
| D9 | *(mine)* One in-process rate limiter, scoped to the sync endpoint | Documented exception | The repo's rule is "rate limiting lives at nginx only". nginx cannot see *which user* triggered an expensive SAP sync. Justified, narrow, and logged in `PLAYBOOK.md` when built |

---

## 2. WHAT THE REAL SAP DATA FORCES (read from Session-1 payloads, 24 Jul)

Everything in this section was read from the captured archive, not inferred. It is the reason several
"obvious" designs are wrong.

**2.1 The stock entity has an 11-part composite key.**
`A_MatlStkInAcctModType` key = `Material, Plant, StorageLocation, Batch, Supplier, Customer,
WBSElementInternalID, SDDocument, SDDocumentItem, InventorySpecialStockType, InventoryStockType`.
→ **One material legitimately yields many rows.** Keying the mirror on `materialCode` would silently
collapse rows and under-report stock. The mirror's unique key is a deterministic hash of all 11.

**2.2 Every property is `filterable=true` and `sortable=true`** on the stock entity set, and both stock
entity sets are `creatable=false / updatable=false / deletable=false` — the read service is read-only by
construction, which is a useful safety property to state to TYJ.

**2.3 All numbers are strings.** `MatlWrhsStkQtyInMatlBaseUnit` came back as `'1'`, `'2.00000'` and
`'0.00000'` for different rows; `MovingAveragePrice` as `'206.10'`. Same concept, inconsistent format.
→ D6. Also `PriceUnitQty` is `'1'` here but **must not be hard-coded**: value = qty × price ÷ PriceUnitQty.

**2.4 The write path is a deep insert.** In `API_MATERIAL_DOCUMENT_SRV`, `A_MaterialDocumentHeader` is
`creatable=TRUE` but `A_MaterialDocumentItem` is `creatable=false`. → A goods movement is posted as a
header with nested items; items cannot be POSTed standalone. Phase 3 must build it that way. (Scaffolded
only in Phase 0.)

**2.5 Reversal is `Cancel` / `CancelItem`** — both `POST` FunctionImports, no movement type required.
Confirms decision 8. Read-back verification fields exist on the item: `GoodsMovementIsCancelled`,
`ReversedMaterialDocument`, `ReversedMaterialDocumentYear`, `ReversedMaterialDocumentItem`.

**2.6 GR movement type 101 confirmed from a real document** (`5000264698`/2026, PO 4610002790,
`GoodsMovementRefDocType B`). `PurchaseOrderItem` returns **`10`, not `00010`** — normalise on the
unpadded form. PO **4610002947 has zero material documents** → it is the clean target for the test GR.

**2.7 Two data gaps remain open — the UI must not pretend otherwise.**
- **Material description** is not on the stock entity and was not captured; it needs
  `A_Product?$expand=to_Description`. Until proven, the module shows the material code as the primary
  label and description as "—".
- **Storage-location description** (`T001L-LGOBE`) is in **neither** service. Raise with TYJ.
- ⚠️ **Blocked/QI stock semantics are unresolved.** TYJ's 17 Jul snapshot: N95 `5AS13CS00026` =
  unrestricted 1.000 + blocked 1.000. Live read: **one** row, `InventoryStockType '01'`, qty
  **2.00000**. Either the blocked unit was released, or this entity set does not separate them.
  **Until settled, every displayed quantity carries an "unrestricted only" qualifier**, and the module
  stores `InventoryStockType` per row so the answer is visible the moment we can re-query.

**2.8 Batch-managed stock exists in the wider system** (plant SG90 rows carry `Batch` values like
`003668`) even though the POC material is not batch-managed. The mirror keeps `Batch` as part of the key
so this cannot bite later.

---

## 3. ARCHITECTURE

Serving pattern: **Next-direct-to-Mongo** — the same pattern `parts` and `stock-transactions` already
use (PLAYBOOK §3). Express is not touched. No fourth pattern is introduced.

```
Browser (/sap-parts)
  │  apiClient (lib/api.ts, Bearer token)          ← no raw fetch, no Zustand for server data
  ▼
Next API  /api/sap/stock          GET   list: filter/sort/paginate     (withAuth: any authenticated)
          /api/sap/stock/stats    GET   summary tiles                  (withAuth: any authenticated)
          /api/sap/stock/sync     POST  force refresh                  (withAuth + admin + rate limit)
  │            │
  │            └─ reads/writes ──► MongoDB:  sap_stock_rows · sap_sync_state · sap_integration_log
  │                                              ▲
  └─ never calls SAP directly ───────────────────┘
                                   lib/sap/stock-sync.ts  (the ONLY thing that talks to SAP)
                                        │  outbound guard: concurrency + spacing + circuit breaker
                                        ▼
                                   lib/sap/odata-client.ts ──► SAP QAS  (or dev/sap-mock :5051)
```

**Invariants.** No SAP call happens on a user's read path — reads hit Mongo only. SAP is contacted by the
sync engine alone, from server-side code, behind the feature flag. Nothing SAP-related reaches browser
code or `NEXT_PUBLIC_*` (RULES §4, §16).

### 3.1 File plan (every file under the repo's ~300-line rule)

| File | ~Lines | Purpose |
|---|---|---|
| `lib/sap/types.ts` | 120 | Adapter interface + domain types (`SapStockRow`, `SapSyncResult`, `SapPostRequest`) |
| `lib/sap/config.ts` | 70 | Server-only env: base URL, credentials, flag, timeouts, TTL. **Fails closed**, no fallbacks |
| `lib/sap/errors.ts` | 80 | `SapError` (kind, user-safe message, raw payload, correlationId) |
| `lib/sap/material-number.ts` | 50 | The single normalisation helper (RULES §13) |
| `lib/sap/movement-types.ts` | 60 | CONFIRMED/UNCONFIRMED gate. GI 201 CONFIRMED; **GR 101 now CONFIRMED** (§2.6) |
| `lib/sap/odata-client.ts` | 260 | OData V2: Basic auth, `$filter`/`$select`/`$top`/`$skip` builder, CSRF fetch, error-envelope parse |
| `lib/sap/outbound-guard.ts` | 130 | Concurrency cap, min-interval spacing, circuit breaker, auth-retry cap of 1 |
| `lib/sap/mapping.ts` | 140 | OData row → `SapStockRow`, using the **verified** property names (PLAN §2 RESULT E) |
| `lib/sap/stock-sync.ts` | 240 | Mark-and-sweep sync into Mongo + `sap_sync_state` bookkeeping |
| `lib/sap/query-schema.ts` | 130 | zod schemas + bounds for every API input |
| `models/SapStockRow.ts` | 110 | Mirror collection + indexes |
| `models/SapSyncState.ts` | 60 | Per-scope sync bookkeeping |
| `models/SapIntegrationLog.ts` | 70 | Sanitised request/response log + TTL index |
| `app/api/sap/stock/route.ts` | 150 | GET list |
| `app/api/sap/stock/stats/route.ts` | 90 | GET summary |
| `app/api/sap/stock/sync/route.ts` | 120 | POST refresh (admin + limiter) |
| `app/sap-parts/page.tsx` | 160 | Page shell only — `PageLayout > PageHeader > PageContent` |
| `hooks/use-sap-stock.ts` | 140 | React Query: list, stats, sync mutation |
| `hooks/use-sap-parts-filters.ts` | 110 | Filter state, 300 ms debounce, page-reset-on-change |
| `components/sap-parts/sap-parts-filters.tsx` | 170 | Modelled on the canonical `parts-filters.tsx` |
| `components/sap-parts/sap-parts-table.tsx` | 220 | Memoised table + `TableSkeletonRows` / `TableEmptyRow` |
| `components/sap-parts/sap-stock-stats.tsx` | 110 | Summary tiles |
| `components/sap-parts/sap-sync-banner.tsx` | 120 | Freshness, staleness, Refresh, circuit state |
| `components/sap-parts/sap-row-detail-dialog.tsx` | 150 | Full row incl. the composite key |
| `components/sap-parts/sap-mirror-notice.tsx` | 60 | OI-06 soft warning (reused by 3 forms) |
| `dev/sap-mock/server.js` | 280 | Mock SAP replaying **real** shapes + failure modes |
| `dev/sap-mock/fixtures/*.json` | — | Payloads derived from the Session-1 archive |

---

## 4. DATA MODEL

### 4.1 `sap_stock_rows` — the mirror (the durable cache)

```ts
{
  rowKey: string,          // sha1 of the 11 key fields, lowercased+trimmed — UNIQUE
  material: string,        // normalised via material-number.ts
  materialRaw: string,     // exactly as SAP sent it
  plant: string,
  storageLocation: string,
  batch: string,           // '' when not batch-managed — part of the key, never dropped
  supplier: string, customer: string, wbsElementInternalID: string,
  sdDocument: string, sdDocumentItem: string,
  inventorySpecialStockType: string,
  inventoryStockType: string,   // '01' unrestricted | '02' QI | '03' blocked  (see §2.7)

  baseUnit: string,             // 'EA' | 'BOX' | 'PC' — echoed verbatim, never converted (RULES §14)
  quantityRaw: string,          // '2.00000' exactly as SAP sent it     → displayed
  quantity: number,             // parsed, for sort/filter ONLY          → never displayed

  movingPriceRaw: string | null,   // '206.10'
  movingPrice: number | null,
  priceUnitQty: number | null,     // NEVER assume 1
  currency: string | null,         // 'SGD'
  stockValue: number | null,       // qty × price ÷ priceUnitQty — DERIVED, display only, never sent to SAP

  description: string | null,      // null until to_Description is wired (§2.7)

  syncRunId: string,               // the run that last wrote this row  → mark-and-sweep
  syncedAt: Date,
  sourceSystem: string,            // 'S4Q-200' — so demo/prod data can never be confused
}
```

**Indexes** (all additive, none on a user-supplied field name):

| Index | Backs |
|---|---|
| `{ rowKey: 1 }` **unique** | Idempotent upsert; makes double-sync impossible to duplicate |
| `{ plant: 1, storageLocation: 1, material: 1 }` | The default scope + material lookup/sort |
| `{ material: 1 }` | Anchored prefix search (`^ABC`) uses this; substring search cannot — see §7.3 |
| `{ syncRunId: 1 }` | Mark-and-sweep delete |
| `{ syncedAt: -1 }` | Staleness queries |
| `{ inventoryStockType: 1, plant: 1 }` | Stock-type filter |
| `{ quantity: 1 }` | Zero-stock / range filters |

⚠️ **No TTL index here (D7).** Rows must outlive SAP outages.

### 4.2 `sap_sync_state` — one doc per scope `{plant, storageLocation}`

`lastRunId`, `lastStartedAt`, `lastFinishedAt`, `lastStatus` (`success|partial|failed`), `rowsUpserted`,
`rowsSwept`, `durationMs`, `lastError`, `circuitState`, `consecutiveFailures`.
This is what the UI reads to render "synced 3 minutes ago" and the staleness banner.

### 4.3 `sap_integration_log` — every SAP request/response, sanitised

Correlation id, direction, endpoint, HTTP status, duration, truncated request/response bodies,
`Authorization` **stripped** (RULES §15). **TTL index on `createdAt`, 90 days** (the retention story
`PROD_HARDENING_PLAN.md` IDX-5 asks for).

### 4.4 Inert scaffold on `StockTransaction` (no behaviour change)

Optional fields only, so no migration: `sapPostStatus?: 'pending'|'posted'|'failed'|'unknown'|'skipped'`,
`sapMaterialDocumentNumber?`, `sapMaterialDocumentYear?`, `sapPostAttempts?`, `sapLastError?`,
`sapIdempotencyKey?`, **`sapPurchaseOrderItem?`** (§2.6 — GR is PO-referenced and the line item is
required; `purchaseOrderNumber` already exists at `models/StockTransaction.ts:118`).
**Nothing reads or writes these in Phase 0** beyond a status badge that renders only when the flag is on.
The approval route is **not modified in this phase.**

---

## 5. CACHING AND AUTO CACHE-CLEARING

Three layers, each with an explicit invalidation rule.

**Layer 1 — Mongo mirror (durable).** Written only by the sync engine.
- **TTL:** `SAP_STOCK_TTL_SECONDS` (default **300**). A scope is *stale* when
  `now - sap_sync_state.lastFinishedAt > TTL`.
- **Stale-while-revalidate:** a read on a stale scope returns the current rows **immediately** and fires a
  background sync (fire-and-forget). The user never waits on SAP.
- **In-flight dedupe:** a module-level promise map means ten concurrent readers trigger **one** sync, not
  ten. Without this, a stale cache + a busy page is a self-inflicted denial of service on TYJ's sandbox.
- **Mark-and-sweep (the auto-clear that matters):** each run gets a `syncRunId`; rows are upserted with
  it; after a run that completes **fully**, rows in that scope with a different `syncRunId` are deleted.
  ⚠️ **Sweep only on `lastStatus === 'success'`.** Sweeping after a partial fetch would delete good rows
  because SAP returned less, not because stock vanished. This is the single most dangerous line in the
  module and it gets its own test.
- **Manual clear:** `POST /api/sap/stock/sync` (admin) forces a run regardless of TTL.

**Layer 2 — React Query (client).** `staleTime` 60 s, `gcTime` 5 min, `placeholderData: keepPreviousData`
so paging doesn't blank the table, `refetchOnWindowFocus: false`. A successful sync mutation invalidates
`sapKeys.all` so list + stats + banner refresh together, in one place.

**Layer 3 — HTTP.** `Cache-Control: private, no-store` on all three endpoints. The data is
per-tenant and freshness is already modelled server-side; an intermediary cache would only lie.

---

## 6. RATE LIMITING AND RESILIENCE

**6.1 Outbound (protects TYJ's SAP — the one that matters).** `lib/sap/outbound-guard.ts`:
- **Concurrency cap:** max 2 in-flight SAP requests process-wide.
- **Spacing:** ≥ 200 ms between requests.
- **Page size:** `$top` 200 per page, `$skip` paging, hard ceiling of 50 pages per run (10,000 rows) —
  a runaway loop stops itself and logs that it truncated (never silently).
- **Timeouts:** 30 s on the first call of a run (RISKS §1 warm-up), 15 s after.
- **Circuit breaker:** 5 consecutive failures → open 60 s → half-open single probe. While open, reads
  serve mirror data with a clear banner and **no** SAP call is attempted.
- **Auth-retry cap of 1 (RULES §12):** a 401/403 from SAP marks credentials suspect, opens the circuit,
  and stops. **No loop can ever lock TYJ's service user.**
- **Reads may retry once** on a network error; **writes never auto-retry** (RULES §8) — not applicable in
  Phase 0, but the guard is written with the distinction baked in.

**6.2 Inbound (protects us).** `POST /api/sap/stock/sync`: token bucket, **1 sync per user per 30 s** and
**20 per hour process-wide**, returning `429` with `Retry-After`. This is the documented D9 exception to
"rate limiting lives at nginx only" — nginx cannot tell which authenticated user triggered an expensive
sync. An nginx `location = /api/sap/stock/sync` with a tighter zone is recommended alongside, for defence
in depth. GET endpoints inherit nginx's existing 100 r/s zone and additionally cap `limit` at 100.

---

## 7. API SURFACE AND INPUT VALIDATION

All three routes use `withAuth` (`lib/http/with-auth.ts`) — which already maps Mongoose
ValidationError→400 and duplicate-key→409, and returns the `{success, data, message}` envelope
`lib/api.ts` unwraps. Validation is **zod at the top of every handler** (D8).

### 7.1 `GET /api/sap/stock`

| Param | Rule | Rejects |
|---|---|---|
| `search` | trimmed string, **1–60 chars**, no control chars | 5,000-char strings, regex bombs (length-capped before compile) |
| `material` | ≤ **40** chars (S/4 MATNR max), `[A-Za-z0-9._/-]` only | injection payloads |
| `plant` | exactly 4, `[A-Za-z0-9]` | `SG20'; DROP…` |
| `storageLocation` | exactly 4, `[A-Za-z0-9]` | — |
| `batch` | ≤ 10, alphanumeric | — |
| `stockType` | enum `01\|02\|03` | anything else |
| `linked` | enum `all\|linked\|unlinked` | — |
| `qtyMin` / `qtyMax` | finite number, **0 … 1e12**, ≤ 15 chars, `qtyMin ≤ qtyMax` | **a 1,000-digit number** (fails both length and range) |
| `sort` | **enum allowlist**: `material\|plant\|storageLocation\|quantity\|stockValue\|syncedAt` | `?sort=;db.dropDatabase()` — an arbitrary field name can never reach Mongo |
| `dir` | enum `asc\|desc` | — |
| `page` | int **1 … 10000** | `1e999`, `-1`, `NaN` |
| `limit` | int **1 … 100** (repo's `MAX_PAGE_SIZE`) | `limit=999999` response-size attack |

Response: `{ success, data: { rows, pagination, sync: { lastFinishedAt, isStale, circuitState } } }`,
pagination in the shape this repo's consumers already parse (never invent a sixth shape — PLAYBOOK §6).

### 7.2 `GET /api/sap/stock/stats`
Aggregation (`$facet`, one round trip): row count, distinct materials, zero-stock count, total value by
currency, last sync time. Same auth as the list. No user-supplied field ever enters the pipeline.

### 7.3 Filtering semantics (honest about the trade-off)
- `search` matches material **or** description via `escapeRegex(term)` (the repo's existing helper — a
  user typing `seal (` used to 500 endpoints before it existed).
- **Anchored prefix** (`^term`) uses the `{material:1}` index. A leading-wildcard substring match cannot
  use an index — the UI therefore does prefix-first and the plan does **not** add a `$text` index, which
  this repo already measured and rejected (`AUDIT_FINDINGS.md` 3.5).
- Filters compose with AND; `$or` is used **only** inside the search clause and is never re-assigned
  elsewhere in the filter object — the exact bug that leaked tickets cross-department (STATE §2).

---

## 8. SECURITY — threat by threat

The request was "100% secure". No system is; here is every threat I can name for this module and what
closes it. Anything I cannot close is stated as residual.

| # | Threat | Control |
|---|---|---|
| S1 | **NoSQL / Mongo operator injection** (the real analogue of SQL injection here — `{"$ne":null}`, `{"$where":…}`) | Handlers never spread request data into a query. Every value is zod-validated to a **primitive**, then placed by hand into a field we name. A `$`-prefixed key can never reach `find()`. Objects/arrays in scalar positions are rejected 400 |
| S2 | **Sort/field injection** | `sort` is an **enum allowlist** mapped to a fixed internal field name; an unknown value is 400, never interpolated |
| S3 | **Regex injection / ReDoS** | `escapeRegex()` + a 60-char cap **before** the RegExp is constructed, so a catastrophic pattern cannot be built |
| S4 | **Oversized input** (1,000-digit numbers, giant strings) | Length caps *and* range caps on every field; body size capped; `limit` ≤ 100 |
| S5 | **Response-size / enumeration abuse** | Hard page cap 100, `page` ≤ 10,000, stats are aggregates not dumps |
| S6 | **Broken authz** — the SEC-1 class already live in this repo | `withAuth` on all three routes (401 without a token). Sync additionally requires `accessLevel ∈ {super_admin, department_admin}` checked **server-side in the handler**, not in the UI. Viewing is open to all authenticated **by owner decision D3** |
| S7 | **SSRF** | The SAP base URL comes from server env **only** and is never influenced by request data. No user-supplied URL is ever fetched |
| S8 | **Credential leakage** | Credentials are server-only env, never `NEXT_PUBLIC_*`, never logged, never in an error surfaced to the browser. `Authorization` is stripped before anything reaches `sap_integration_log` (RULES §15, §16). `SapError` carries a **user-safe** message separate from its raw payload |
| S9 | **Service-user lockout** (the highest-consequence SAP risk) | Auth-retry cap of 1, circuit opens on 401/403, no retry loop anywhere (RULES §12) |
| S10 | **Stored XSS** from SAP-controlled strings | React escapes by default; **no `dangerouslySetInnerHTML` anywhere in this module**. Values render as text |
| S11 | **CSRF on our own API** | Auth is a Bearer token from `localStorage` via `apiClient`, not a cookie, so a cross-site form cannot authenticate. (SAP's own CSRF token is a separate, outbound concern) |
| S12 | **Log injection / noise** | No `console.log` of SAP payloads (RULES §15); structured rows only; newline-stripped |
| S13 | **Accidental live posting during Phase 0** | The write path is inert; `movement-types.ts` throws if an `UNCONFIRMED` type is used against a live target; the mock is the only endpoint configured in dev |
| S14 | **Demo/prod data confusion** | Every mirror row carries `sourceSystem` (`S4Q-200`) so QAS data can never be silently shown as production |
| S15 | **Feature-flag bypass** | The flag is checked in `lib/sap/config.ts` at the single entry point; with it off, routes short-circuit before any DB or SAP work |

**Residual risks (cannot be closed in Phase 0, stated plainly):**
- **Transport is plain HTTP** to SAP (`:8000`, Basic auth) — permitted for QAS only under Annexure E
  risk R-01; production needs TLS or written owner acceptance, and the credentials must be rotated
  (RULES §21). Nothing in this module changes that.
- **The service-account credentials arrived by plain-text email** and are burned; rotation is an owner
  action.
- **Quantities are only as trustworthy as §2.7** until blocked/QI semantics are settled.
- This module does **not** fix the repo's existing `SEC-1` privilege escalation — that is a separate,
  already-planned task and remains open.

---

## 9. FRONTEND

**Shell.** `app/sap-parts/page.tsx` uses `PageLayout > PageHeader > PageContent` (the canonical shell —
`UI-CANON-3`) with **one gutter on both the loading and loaded branches**, so nothing shifts horizontally
on load. The page is a thin composition; all logic lives in hooks.

**State (optimised, no duplication).**
- Server data: **React Query only** — no Zustand store for server data (PLAYBOOK §3).
  `hooks/use-sap-stock.ts` exposes `useSapStock(filters)`, `useSapStockStats()`, `useSyncSapStock()`.
- Query keys live in `lib/query-keys.ts` (not a local key factory — `ST-4` flags 12 hand-rolled ones as
  the next drift risk; this module does not add a 13th).
- Filter state: `hooks/use-sap-parts-filters.ts` — search + plant + storage location + stock type +
  linked + qty range + sort + page, with **page auto-reset on any filter change** and a **single 300 ms
  debounce** (the repo currently has 200/300/500 across 13 sites for no reason; this standardises).
- Render performance: `React.memo` on the table row, `useMemo` for derived display values, `useCallback`
  for handlers, `keepPreviousData` so paging doesn't unmount the table.

**Components.** Filters follow the canonical `parts-filters.tsx` idiom (extracted `*-filters.tsx`,
`glass-card`, titled header, explicit **Clear Filters**, typed props) so the module looks native to the
app rather than like a bolted-on demo. Loading uses the shared `TableSkeletonRows`; empty uses
`TableEmptyRow` (currently used by zero pages — this adopts it); paging uses the shared
`TablePagination` 5-page window. Dates render through `lib/date-utils` `formatDate`/`formatDateTime`.

**Toasts (sonner — the repo's single toast system).**

| Event | Toast |
|---|---|
| Sync started | info, "Refreshing from SAP…" |
| Sync succeeded | success, "Updated N materials · M rows removed" |
| Sync failed | **error**, user-safe reason + Retry action; dialog/state preserved |
| SAP unreachable / circuit open | warning, "Showing last synced data from {time}" |
| Rate limited (429) | warning with the `Retry-After` seconds |
| Forbidden (403) | error, "Only administrators can refresh SAP data" |
| Validation rejected (400) | error, listing `details[]` from the envelope |

Every mutation has an `onError` — no silent failure. This is deliberate: `CS-5` counted **258**
error-swallowing catch blocks and `DATA-1` is a live bug where a form closes on failure looking like
success. This module does not add to that count.

**Client-side input validation** mirrors §7.1 exactly — `maxLength` on text inputs, numeric inputs with
`min`/`max`/`step`, inline field errors — for UX only. **The server is the real gate**; the client is
never trusted.

**Accessibility & polish.** Labelled inputs, keyboard-navigable filters, `aria-live` on the sync banner,
visible focus rings, tabular numerals for quantities so columns align, unit shown next to every quantity
(`EA`/`BOX`/`PC` verbatim), and the "unrestricted only" qualifier on the quantity column header (§2.7).

---

## 10. MOCK SAP SERVER (`dev/sap-mock/`)

Mandatory before any VPN session (RULES §17). Express on **:5051**, never shipped in a Docker image.
Fixtures are derived from the **real** Session-1 archive, so the mock cannot drift into fiction:
- `A_MatlStkInAcctMod` with the **11-part composite key**, `InventoryStockType`, string decimals in
  mixed formats (`'1'`, `'2.00000'`), the POC materials, plus SG90 batch rows to exercise §2.8.
- `A_Product` + `$expand=to_Valuation` returning `MovingAveragePrice`, `PriceUnitQty`, `Currency`.
- `A_MaterialDocumentItem` filtered by PO, returning `GoodsMovementType 101` and `PurchaseOrderItem 10`.
- CSRF handshake (`x-csrf-token: fetch` → token + cookies) and a **deep-insert** write endpoint (§2.4)
  returning a fake sequential document number — used by the scaffold only.
- **Switchable failure modes** via header/env: `500`, `401`, timeout, malformed body, OData error
  envelope, period-closed, partial page (to prove the mark-and-sweep guard), and slow-first-call warm-up.

---

## 11. OI-06 SOFT WARNING (owner decision 9)

`components/sap-parts/sap-mirror-notice.tsx` — a short inline notice shown on the **Transfer**,
**Adjustment** and **Scrap** forms when the selected part is SAP-mirrored: *"This change stays in FMMS
and will be overwritten at the next SAP refresh."* Behaviour is otherwise unchanged — the forms keep
working exactly as today. Production behaviour (block vs warn vs split) remains TYJ's OI-06 ruling and is
**not** pre-empted.

---

## 12. BUILD ORDER (each slice ends demonstrated, not asserted)

| # | Slice | Done looks like |
|---|---|---|
| 1 | `lib/sap/` foundation: `config`, `errors`, `types`, `material-number`, `movement-types` | Unit-level proof: normaliser handles padding/case/trim; `movement-types` **throws** on an UNCONFIRMED live post; config **fails closed** with no env. Both tiers `tsc` 0 |
| 2 | `dev/sap-mock/` + fixtures from the real archive | `curl` the mock returns byte-shapes matching the Session-1 payloads, incl. composite keys and string decimals; every failure mode togglable |
| 3 | `odata-client.ts` + `outbound-guard.ts` against the mock | Pasted output: paging works; a forced 401 stops after **one** attempt; circuit opens after 5 failures and self-heals; concurrency never exceeds 2 |
| 4 | Models + indexes | `mongosh` shows the collections and every index from §4.1; a duplicate `rowKey` insert is rejected |
| 5 | `stock-sync.ts` (upsert + mark-and-sweep) | Sync → N rows in Mongo; delete a row in the mock → next sync removes it; **force a partial failure → sweep does NOT run and no row is lost** |
| 6 | The three API routes + zod | The full §7.1 hostile-input matrix returns 400 with readable messages; 401 without a token; 403 on sync as `normal_user`; 429 on the second sync inside 30 s |
| 7 | Hooks + page + components | Browser drive: rows render with real values, filters/sort/paging work, Refresh updates the banner, kill the mock → stale banner + error toast, not a blank page |
| 8 | Inert schema scaffold + status badge + OI-06 notice | Fields exist and are ignored; badge renders only with the flag on; notice appears on the three forms; **transfer-e2e 22/22 unchanged** |
| 9 | Flag-off regression + gates | Flag off: no nav entry, clean disabled response, app identical, `next build` exit 0, both tiers `tsc` 0, transfer-e2e 22/22 |

**Rough effort:** 3–4 focused days. Slices 1–5 are the substance; 6–9 are mechanical but are where the
security and regression proof actually happens.

---

## 13. VERIFICATION PROTOCOL

Per `THINKING.md` and `RULES.md` §19, a green `tsc`/build proves nothing about behaviour.
- **Runtime harness:** replica-set Mongo on :27018, Next on **:3100** (never :3000 — the owner's), mock on
  :5051 (`HANDOFF.md` §"HOW TO VERIFY ANY CHANGE").
- **Three independent observations** for anything that persists: API response, `mongosh` document, and
  rendered UI — the discipline that cracked the `place` bug (`TYJ_RELEASE_RUNBOOK.md` §2).
- **Test as `normal_user`**, not only `super_admin` (PLAYBOOK §4) — D3 makes viewing open, which makes the
  sync 403 the important negative test.
- **Failure paths are required, not optional:** SAP down, SAP 401, timeout, malformed payload, partial
  page, empty result set, rate-limited, flag off.
- **Regression gate:** `transfer-e2e` 22/22 before and after, since the scaffold touches
  `models/StockTransaction.ts`.

---

## 14. WHAT THIS PLAN DELIBERATELY DOES NOT DO

- **No live SAP call.** Everything is mock-first (RULES §17). Session 2 is separate and TYJ-aware.
- **No write to SAP**, and **no edit** to `app/api/stock-transactions/[id]/status/route.ts` or
  `lib/inventory-db.ts` in this phase. (When that day comes, the hook goes **after** the atomic
  transaction commits, never inside it — decision 5.)
- **No change to `/parts`** (D2), so the existing page cannot regress.
- **No demo lock** (D4).
- **No unique index on `Part.materialCode`** — `IDX-4` requires checking TYJ's real data for duplicates
  first, and it is an owner decision. This module surfaces duplicates as *data* (the Linked/Not-in-FMMS
  column) rather than forcing the decision now.
- **No `$text` index** — measured and rejected already.
- **No new serving pattern, no Zustand store for server data, no raw `fetch` in the UI.**

## 15. OPEN QUESTIONS FOR TYJ (carry into the next session, not blockers)

1. **Moving price field.** Their mapping says `MBEW-VJVER` (prior-year); the field with a real current
   value is `MovingAveragePrice` (= `MBEW-VERPR`, 206.10 SGD). Confirm which they mean — **never silently
   "correct" a client**.
2. **Blocked/QI stock** — how it surfaces (§2.7). Affects whether any displayed quantity is right.
3. **Storage-location description** (`T001L-LGOBE`) is in neither service — where should it come from?
4. **Material description** — confirm `to_Description` is the agreed source.
5. Posting periods / QAS refresh schedule (deferred by owner ruling until the write session).
