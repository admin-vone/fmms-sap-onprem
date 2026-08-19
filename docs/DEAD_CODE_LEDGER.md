# DEAD_CODE_LEDGER.md — deleted dead code, kept for recovery

This repo's safety net is **local disk backups, not git** (owner ruling — see `STATE.md` top). So when dead
code is deleted, its logic is recorded here in enough detail to **recreate it** if a future need appears.

**Per-entry fields:**
- **What it did** — the behaviour/data the code provided.
- **Module** — the feature area it belonged to.
- **Live original exists?** — is the real thing still in the codebase (i.e. was this a stale *duplicate/mock* of
  something live), or was it the only copy?
- **Associated APIs** — endpoints/routes the code called or backed.
- **Recreate** — how to bring it back if needed.

Before deleting anything here, it was proven unused **at the symbol level** (grep of the exported names across
`app/ components/ hooks/ stores/ lib/ data/` returned 0 external references), not just by file-import grep.

⚠️ **Verification caveat for this pass:** root `node_modules` is currently empty, so these deletions were
**static-verified (0 references)**, not confirmed by `tsc`/`build`/browser. Restore root deps
(`npm ci --legacy-peer-deps`) before relying on a green build.

---

## Deleted — 23 Jul 2026 (PROD_HARDENING_PLAN Move 1)

### A. `scripts/populate-notice-board.ts`  (whole file)
- **What it did:** a standalone `tsx` seed script (`npx tsx scripts/populate-notice-board.ts`) that POSTed
  sample notices from `data/notice-board-sample` to `/api/notice-board` to populate the notice board.
- **Module:** Notice board (dev seed only).
- **Live original exists?** N/A — it was a one-off manual seeder, not wired into the app or `package.json`.
- **Associated APIs:** `POST /api/notice-board` (still live).
- **Why deleted:** its import target `data/notice-board-sample.ts` was deleted 17 Jul (see entry below), so the
  script no longer compiled. With the type gate ON (`next.config.mjs ignoreBuildErrors:false`) it broke
  `next build` → the frontend Docker image could not build (SEC-BUILD-1). 0 importers, not in `package.json`.
- **Recreate:** restore `data/notice-board-sample.ts` (entry below) and re-add the seeder, or seed via mongosh.

### B. `server/src/utils/Logger.ts`  (capitalized duplicate — DEDUP, not a feature deletion)
- **What it did:** byte-identical duplicate of `server/src/utils/logger.ts` (the `Logger` singleton: file logging
  to `logs/`, `info/warn/error/debug/critical`, `cleanOldLogs`). 0 importers (all imports use lowercase
  `./utils/logger`). On this **case-insensitive macOS filesystem** the two names resolved to ONE physical file.
- **Module:** Server logging util.
- **Live original exists?** YES — `server/src/utils/logger.ts` is the live file (2 importers: `index.ts`,
  `authMiddleware.ts`). CS-4 goal was one file, lowercase — now achieved.
- ⚠️ **Incident note (23 Jul):** because the FS is case-insensitive, `rm Logger.ts` deleted the ONLY file,
  taking `logger.ts` with it. Recovered by extracting the compiled `app/dist/utils/logger.js` from the
  `backend.tar` backup image and reconstructing a faithful `logger.ts` (server `tsc` 0 after restore). The
  original was TS with `any` meta/error params; the restore matches. Lesson: on a case-insensitive FS, never
  `rm` one case-variant of a filename — it removes the other too.
- **Recreate:** it is live at `server/src/utils/logger.ts`; no recreation needed.

## Deleted — 17 Jul 2026

### 1. `DUPLICATE_TICKET_ID` retry branch  *(code block, not a whole file)*
- **File:** `components/ticket-creation-form.tsx` (removed the `if (code === 'DUPLICATE_TICKET_ID')` branch in
  the create-error `catch`, and the now-unused `retryCount` param on `handleSubmit`).
- **What it did:** on a ticket-create response whose error code was `DUPLICATE_TICKET_ID`, it retried the submit
  up to 3× with a 1s delay (toast "Ticket ID conflict detected. Retrying…"), then gave up with a toast.
- **Module:** Tickets → ticket creation form.
- **Live original exists?** No live counterpart. **Nothing ever emitted the code** — grep across `app/` and
  `server/` finds only this one consumer; the server's ticket `create()` sets no such `code`. The retry never ran.
- **Associated APIs:** `POST /api/tickets` (create) → proxied to Express `TicketService.create`
  (`server/src/services/ticketService.ts`). Client reads the code from `ApiError.body.error`.
- **Recreate:** only if the server is changed to return `{ error: 'DUPLICATE_TICKET_ID' }` on a `ticketId`
  collision. Then re-add a branch in the create `catch` that re-submits (a fresh `ticketId` is generated
  server-side per attempt) with a bounded retry count.

### 2. `data/users-sample.ts`
- **What it did:** nothing — **empty file (0 lines)**, no exports.
- **Module:** (users — vestigial). **Live original exists?** N/A. **Associated APIs:** none. **Recreate:** N/A.

### 3. `data/notice-board-sample.ts`  (176 lines)
- **What it did:** hardcoded mock notice-board entries + helpers `sampleNoticeBoardEntries`,
  `createNoticeWithEmployee`, `getAllSampleNotices` (with baked-in sample employees).
- **Module:** Notice Board.
- **Live original exists?** Yes — real notices are DB-backed; this was mock-only test data.
- **Associated APIs:** `/api/notice-board` (+ `/api/notice-board/[id]`), consumed via the notice-board hook/store.
- **Recreate:** not needed for production; if a fixture is wanted again, rebuild a `NoticeBoardFormData[]` array
  from `types/notice-board`.

### 4. `data/shift-details-sample.ts`  (147 lines)
- **What it did:** hardcoded `shiftDetailsSample: ShiftDetail[]` (e.g. "John Smith", day shift) mock rows.
- **Module:** Shift Details.
- **Live original exists?** Yes — real shift details come from the API; this was mock-only.
- **Associated APIs:** `/api/shift-details` (Next proxy → Express, employee/shift controller).
- **Recreate:** rebuild a `ShiftDetail[]` from `types/shift-detail` if a fixture is needed.

### 5. `data/assets-sample.ts`  (1286 lines)
- **What it did:** **nothing live — the entire file was commented out** (`// import type { AssetDetail }`,
  `// export const sampleAssetDetails = [ … ]`). A large dead mock of asset detail rows.
- **Module:** Assets.
- **Live original exists?** Yes — real assets are DB-backed via the assets API.
- **Associated APIs:** `/api/assets` (+ `/api/assets/[id]`).
- **Recreate:** not needed (it was already inert comments); rebuild an `AssetDetail[]` from `types/asset` if a
  fixture is ever wanted.

### 6. `lib/asset-analytics-api.ts`  (54 lines)
- **What it did:** an `assetAnalyticsApi` client object (`getAssetAnalytics`, etc.) wrapping `apiClient` for
  asset analytics.
- **Module:** Assets → analytics.
- **Live original exists?** **Yes — this was a dead DUPLICATE.** The live analytics path is `lib/assets-api.ts`
  + `hooks/use-assets.ts` / `hooks/use-assets-query.ts` against the analytics route; nothing imported this wrapper.
- **Associated APIs:** `GET /api/assets/[id]/analytics` (`app/api/assets/[id]/analytics/route.ts`); types in
  `types/asset-analytics`.
- **Recreate:** use `lib/assets-api.ts` / the analytics route directly. Re-add a standalone client only if a
  dedicated analytics API object is genuinely wanted (it wasn't).

---

## Flagged dead by scan, but RETAINED on purpose (do NOT delete / re-flag)

- **`components/mode-toggle.tsx`** (`ModeToggle`) — 0 importers, but **deliberately unmounted** pending an
  app-wide dark-mode sweep (`STATE.md` §3). Re-mount after ~188 files gain `dark:` variants. Keep.
- **`lib/part-stock-sync.ts`** (`shouldCreateStockTransaction`, `extractPartSyncData`, `PartStockSyncData`) —
  0 importers, but **owner-decision keep + edit-gated** (`.claude/hooks/guard-files.sh`). Documents the
  deliberately-disabled auto-stock path, ready for a correct re-enable (`STATE.md` P6 leftovers). Keep.
- **`components/header.tsx`** — was a scan false-positive; it **is live** (imported by
  `components/client-layout.tsx`). Not dead.

## Not covered by this pass
This pass removed one dead branch + top-level **zero-importer files** only. It did **not** hunt unused *exports*
or dead *members* inside live files (`next.config` has `noUnusedLocals: false`, so those don't surface). A full
sweep needs root deps restored + a detector (`knip`), then batched, build-verified deletion.
