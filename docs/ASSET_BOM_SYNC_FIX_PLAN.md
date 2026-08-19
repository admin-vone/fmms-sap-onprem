# Asset ↔ Parts BOM Sync — Execution Plan (next critical fix)

**Scope:** audit finding **4.1 [HIGH]** — client-orchestrated, non-atomic asset+BOM multi-step writes — plus the adjacent defects found while verifying it against real code and real data (findings N4–N8 below, numbering continued from `CRITICAL_FIXES_PLAN.md`). This is the same defect class as the stock-approval bug fixed on 10 Jul (multi-step write glued together by the browser, no atomicity, no recovery), in the assets→parts flow.

**Why this is the next critical item:**
1. It is the last remaining data-integrity (as opposed to performance) HIGH in the audit.
2. Unlike transfers (which had zero records), this flow is **live**: 55 assets, 28 with non-empty BOMs — and the corruption is **already present** (N4).
3. It feeds the SAP integration directly: BOM sync auto-creates parts with **fabricated `materialCode` values**, and materialCode is the SAP↔FMMS merge key (SAP is master for parts). Every junk part this flow creates becomes a future SAP reconciliation problem.

All findings below were verified on 10 Jul 2026 against the working tree and the live `cmms` database.

---

## STATUS — implemented & verified 11 Jul 2026

**All stages implemented; 22/22 runtime checks passed** against the real two-tier stack (Next :3000 → Express :5001, throwaway single-node replica set, seeded DB), including: atomic create with BOM (existing part linked with the REAL asset id, new part auto-created per owner decision D1 with unchanged legacy defaults); **failure atomicity** (sku collision → 400, asset compensated away, zero parts created — decision D2); edit with stale-link removal (dropping a BOM item unlinks the part, kept item's quantity updates); parts→asset mirror on part create + delete; asset delete cleaning all part links; manual sync endpoints (now transactional, direct-DB); 401 unauthenticated and 403 cross-department. Owner decisions taken 11 Jul: **D1 = keep auto-create exactly as today** (zero UI change; MAT-*/SKU-* cleanup deferred to SAP onboarding), **D2 = all-or-nothing create, edit commits + reports**.

`lib/asset-part-sync.ts` is deleted (zero importers); replaced by `lib/asset-bom-db.ts`. UI workflow unchanged — both forms and the parts page make the same single calls as before, minus the browser-side sync loops. TypeScript: zero errors in every touched file, both tiers (root pre-existing baseline now 144, down from 146; server 0).

**Stage 4 report (live cmms, read-only, 11 Jul):** 5 orphaned BOM entries remain on non-deleted assets — SRM1 (BE30/32, PAS124q1, PAS124q12), SRM8 (PAS13), DSC134 (CAT-1R-03221); the other 12 of the original 17 sit on soft-deleted/test assets. 0 dangling part→asset links. 1 part with fabricated keys: CAT-1R-032211 (sku SKU-AS22BE1, materialCode MAT-ASD22BE1, ASRS). **Owner disposition pending (D3/D4):** delete the junk BOM rows vs create the missing parts (per-asset call; the now-transactional Sync button can materialize them), and whether to correct the one MAT-* part now or at SAP onboarding. No auto-repair was performed.

---

---

## 1. Verified current behavior (the bug, precisely)

**Creation flow** (`components/asset-creation-form.tsx:369-403`): the browser calls `addAsset(...)` → `POST /api/assets` (Next) → **proxied to Express :5001**, which commits the asset. Then, still in the browser, `syncAssetBOMToParts(...)` (`lib/asset-part-sync.ts`) loops over BOM items making per-item HTTP calls: `GET /api/parts?search=` to find each part, then `POST /api/parts` (create) or `PUT /api/parts/[id]` (link). Failures produce `toast.warning('Asset created but parts sync failed. You can manually sync later.')` and nothing else — no persisted failure state, no retry queue.

**Edit flow** (`components/asset-edit-form.tsx:738-756`): same pattern — `updateAsset(...)` commits via the Express proxy, then browser-side `syncAssetBOMToParts`.

**Parts side** (`app/parts/page.tsx:1252,1396`): the mirror direction — after a part is created/edited with `linkedAssets`, the browser runs `syncPartLinksToAssetBOM` (per-asset `PUT /api/assets/[id]` calls), and part deletion runs `syncPartDeletion`.

**The "server-side" sync endpoints are not a fix:** `app/api/assets/[id]/sync-parts/route.ts` and `app/api/parts/[id]/sync-assets/route.ts` (used by `components/sync/asset-parts-sync-button.tsx`) just call the SAME `lib/asset-part-sync.ts` self-HTTP library server-side, with the header-derived `baseUrl` anti-pattern that was removed from the stock flow. Same non-atomicity, one hop further from the user.

### Findings (continuing N-numbering from CRITICAL_FIXES_PLAN.md)

- **N4 — the corruption is real and measured.** Live `cmms` DB, 10 Jul 2026: of 104 BOM entries across 28 assets, **17 (16%) reference part numbers that do not exist in the parts inventory** — assets whose BOM says they contain parts the inventory has never heard of (e.g. "The Cat® 416F2 Backhoe Loader" ×4, "SRM1" ×3). Maintenance planning against those BOMs silently fails. Conversely, 0 one-way links among parts that DO exist — i.e. when the sync loop ran it worked; when it didn't run (tab closed, error, pre-sync data), nothing ever repaired it. Exactly the failure mode the audit predicted.
- **N5 — removal is never synced, in either direction.** `syncAssetBOMToParts` only adds/updates; deleting a BOM item from an asset never removes the part's `linkedAssets` back-link. And `server/src/controllers/assetController.ts` never touches `linkedAssets`, so **deleting an asset leaves dangling links on every part that referenced it**.
- **N6 — SAP-key pollution.** `createPartFromBOM` (`lib/asset-part-sync.ts:350-372`) fabricates `materialCode: 'MAT-'+partNumber` and `sku: 'SKU-'+partNumber` for every auto-created part (1 already in live data). materialCode is the SAP merge key (`docs/sap-integration/PLAN.md` §2) — fabricated codes will silently fail to merge, or worse, collide.
- **N7 — junk-link writes.** The creation form passes `assetId: createdAsset?.id || 'unknown'` — if the store ever returns without an id, parts get `linkedAssets` rows pointing at the literal string `'unknown'`. Sync also reads the token straight from `localStorage` instead of the API layer.
- **N8 — fragile lookup and racy full-object PUT.** `findPartByNumber` finds parts via `GET /api/parts?search=<partNumber>` — an unescaped 9-field regex search — then exact-matches client-side; regex metacharacters in a part number break it. The link update then does a `PUT /api/parts/[id]` whose own comment ("CRITICAL FIX: Explicitly preserve quantity AND place during sync update") is the scar of a previous data-loss race with the edit flow. Direct, transactional `$set` of only `linkedAssets` eliminates the class.

### Architecture constraint that shaped the old design

Assets are the **Express-proxy pattern** (Next route forwards to :5001); parts are **Next-direct-to-Mongo**. The browser glue exists because the two writes live in different tiers. But both tiers write the **same MongoDB** (`cmms`), the Next tier now has the shared `models/Part` + replica-set transactions (Stage B/C of the previous plan), and Next already reads the `assets` collection directly (`critical-alerts` route). The fix orchestrates server-side in the Next route — no new serving pattern.

---

## 2. Binding rules

Same rules as `CRITICAL_FIXES_PLAN.md` §1 (stage order, non-breaking contract, tsc both tiers + runtime demonstration per stage, explicit-path staging, no commit unasked). Additional notes for this plan:
- `lib/part-stock-sync.ts` and `app/api/parts/*/inventory/` remain hook-gated; the files here (`lib/asset-part-sync.ts`, asset routes, forms) are not, but the read-before-edit rule still applies.
- Runtime verification needs **both tiers running** (asset create goes through Express) plus a replica-set Mongo — same throwaway-RS harness as last time, with `cd server && npm run dev` added.

---

## 3. Target design

One user action = one server round-trip = one consistent outcome:

1. **`POST /api/assets` (Next) becomes the orchestrator.** It proxies asset creation to Express exactly as today. If the asset has a BOM, the SAME request then runs the BOM→parts sync **server-side, in ONE Mongo transaction** (create-or-link every part, or none). On sync failure it **compensates: `DELETE` the just-created asset via Express** and returns a 400 with per-item details — all-or-nothing from the user's perspective, matching the owner's stock-approval decision. (Residual risk: a crash between asset-commit and compensation; see §6 failure modes.)
2. **New `lib/asset-bom-db.ts`** (sibling of `lib/inventory-db.ts`): `syncBOMToParts(asset, bomItems, user, session)` — for each BOM item, `Part.findOne({ partNumber })` (exact indexed query — kills the regex search), then either `$set` an updated `linkedAssets` entry or create the part; plus `removeStaleBOMLinks(assetId, keptPartNumbers, session)` so **removing a BOM item unlinks the part** (fixes half of N5). Direct model access, caller-supplied session, no HTTP, no baseUrl.
3. **`PUT /api/assets/[id]` (Next proxy) orchestrates edits** the same way: proxy the update to Express; if `partsBOM` was in the payload, run the transactional sync (including stale-link removal). Edit-sync failure does NOT roll back the asset edit (an edit has no clean compensation) — it returns `success: true` with a `bomSync: { success: false, errors }` block the UI must surface. This asymmetry (create = all-or-nothing, edit = report-and-retry) is deliberate and listed for owner sign-off.
4. **`DELETE /api/assets/[id]` (Next proxy) cleans up links**: after Express confirms deletion, `$pull` this assetId from all parts' `linkedAssets` (fixes the other half of N5).
5. **Browser sync dies.** The `syncAssetBOMToParts` calls in `asset-creation-form.tsx` and `asset-edit-form.tsx` are deleted (the server does it now); the manual sync button's endpoint `app/api/assets/[id]/sync-parts` is rewired to the new transactional helper (it stays useful for repairing legacy divergence like the 17 orphans).
6. **Auto-created parts stop fabricating SAP keys** — see owner decision D1 for the two options; the plan implements whichever is chosen.
7. **Parts→asset direction** (`app/parts/page.tsx` browser sync + `sync-assets` endpoint + `syncPartDeletion`) moves server-side into the Next parts routes in the same style: part write + asset-BOM mirror update in one transaction (Next already has direct access to both collections; the asset `partsBOM` update is a targeted `$set`/`$pull` of that one array — it does not bypass any Express business logic beyond what the sync already did via PUT).

What deliberately does NOT change: the Express asset controller (untouched — no second place that knows BOM semantics), the assets proxy pattern for everything else, the response envelopes, the sync button UX.

---

## 4. Stages

### Stage 1 — `lib/asset-bom-db.ts` + orchestrated create (~1 day)
- Build the helper (create-or-link + stale-link removal, one session, typed like `inventory-db.ts`).
- Rewire `POST /api/assets`: proxy → on 201 with BOM → `session.withTransaction(syncBOMToParts)` → on throw: `DELETE` compensation via Express, return 400 `{ success:false, message, details:[...] }`; on success include `bomSync: { syncedItems }` in the response.
- Delete the browser sync block from `asset-creation-form.tsx` (:372-403); the success toast now keys off the single response.
- **Verify (both tiers + RS):** create asset with 3-item BOM (1 existing part, 2 new) → one request; parts exist + linked, asset exists (mongosh both sides). Create asset with a BOM item that violates the chosen D1 rule → 400, **asset does not exist afterwards** (compensation proven), zero parts created. Kill-the-client-mid-request test: the server still completes both halves (the browser is no longer load-bearing).

### Stage 2 — edit + delete orchestration (~0.5–1 day)
- `PUT /api/assets/[id]`: run sync (with stale-link removal) when `partsBOM` present; response carries `bomSync` block. Remove browser sync from `asset-edit-form.tsx` (:742-770 region).
- `DELETE /api/assets/[id]`: `$pull` dangling `linkedAssets` after confirmed deletion.
- Rewire `app/api/assets/[id]/sync-parts/route.ts` to the helper (drop `lib/asset-part-sync.ts` usage + header-baseUrl).
- **Verify:** edit an asset removing one BOM item and adding another → part links reflect exactly the new BOM. Delete an asset → no part retains a `linkedAssets` row for it. Manual sync button still works against a deliberately-diverged asset.

### Stage 3 — parts→asset direction (~1 day)
- Move `syncPartLinksToAssetBOM` + `syncPartDeletion` server-side into the Next parts create/update/delete routes (targeted `$set`/`$pull` on `assets.partsBOM` in the part's transaction); rewire `app/api/parts/[id]/sync-assets`; delete the browser calls in `app/parts/page.tsx` (:1252, :1396).
- `lib/asset-part-sync.ts` should now have zero importers → delete it (grep-proven, like `inventory-service.ts`).
- **Verify:** create a part with a linked asset → asset BOM shows it (one request); delete a part → removed from all asset BOMs; both proven in mongosh.

### Stage 4 — legacy data repair (report-only, ~0.5 day)
- Script (scratchpad, not repo) reporting: the 17 orphaned BOM entries, dangling `linkedAssets` (deleted assets), `MAT-*`/`SKU-*` fabricated keys. Output goes to the owner; **no auto-repair** — several orphans are obvious test junk ("asdad", "3ASa") that should likely be deleted, not materialized into parts. Owner disposition per D3, then either the manual sync button (now transactional) or targeted deletes.

### Stage 5 — full verification runbook
Same harness as the previous plan's Stage D (throwaway RS on :27018, seeded employees/parts/assets, dev servers both tiers), all scenarios above run as a `department_admin`, plus: 401 with no token on every touched route, 403 for a department mismatch on sync, and `npx tsc --noEmit` clean both tiers for every touched file.

---

## 5. Owner decisions needed before Stage 1 (D-numbers)

- **D1 — Should asset BOMs auto-create parts at all?** Today a typo in the BOM tab silently births an inventory part with quantity 0 and a fabricated materialCode. Options: **(a) reference-only** — BOM items must match an existing part, unknown part numbers are a 400 (cleanest for SAP-is-master; needs the BOM tab to become a part-picker, small UI change); **(b) keep auto-create but require a real material code** in the BOM tab (new field) and mark such parts `autoCreatedFromBOM: true`. Recommendation: **(a)** — with SAP arriving, FMMS-side part fabrication is a liability.
- **D2 — Confirm the atomicity asymmetry:** create = all-or-nothing via compensating delete; edit = asset change commits, BOM-sync failure reported for retry (no destructive compensation on an edit). 
- **D3 — Disposition of the 17 existing orphaned BOM entries** after the Stage 4 report: delete junk BOM rows vs create the missing parts (per-asset call, likely mixed).
- **D4 — Auto-created `MAT-*` part in live data** (1 found): fix its materialCode now or leave for the SAP-onboarding cleanup?

---

## 6. Failure modes designed against

- Tab close / network drop mid-flow → impossible to half-complete: the browser makes one request; the server finishes or compensates.
- Sync throws after asset committed (create) → compensating `DELETE`; if the compensation itself fails (Express died in the window), the 500 response says the asset id and that it may exist without parts — surfaced, never silent. This is the one non-atomic window left; it requires a tier crash inside a single request.
- Duplicate `partNumber` race (two admins, same new BOM part) → unique index aborts the transaction → clean 400 + compensation; no partial parts.
- Regex metacharacters in part numbers → gone (exact `findOne`, no search endpoint).
- The old PUT-full-object race that once dropped `quantity`/`place` → gone (targeted `$set` of `linkedAssets` only, inside a transaction).
- `assetId: 'unknown'` junk links → gone (server uses the id Express returned; if Express returned none, that is a hard error, not a link).

## 7. Out of scope (tracked, not here)

Audit Phase 3 performance items (whole-collection scans 3.1, uncapped limits 3.2, per-request auth lookup 3.3, pool sizing 3.4, regex search 3.5, rate limiting 3.6), Phase 2 duplication, the remaining Phase 4 items (state stores 4.2, god components 4.3 — `parts/page.tsx` gets *smaller* here but is not restructured, type drift 4.4, virtualization 4.5), and the transfer-form UI carried over from the previous plan. The Express asset controller stays untouched.
