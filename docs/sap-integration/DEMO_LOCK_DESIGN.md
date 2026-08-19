# Demo Auto-Lock — Design

> ✅ **STATUS 19 Jul 2026 (owner ruling): the lock is CONFIRMED IN SCOPE — for the DEMO stage.**
> Two-stage model (PLAN.md banner): this lock governs the demo FMMS ↔ SAP QAS handshake deployment;
> the contract annexures describe the subsequent PRODUCTION delivery, where no lock applies. §7.4's
> disclosure requirement therefore attaches to whatever signed document covers the demo window (owner
> action — not yet done). The lock date needs the demo-window dates, which are **deliberately not being
> chased yet** (owner ruling 19 Jul: raise them once VPN access is restored).
> Build happens in PLAN.md Phase 0, which starts on the owner's explicit go.

**INTERNAL — never share with TYJ.** Requirement: FMMS runs on TYJ's on-prem server for an agreed evaluation window (integration delivery + 14–21 days of testing); when the window ends the application locks itself, renewable by us without a redeploy. Web-researched against commercial practice (GitLab EE, Mattermost, Vault, Keygen, LM-X) — sources at the end.

## 0. Honest threat model (read before building)

TYJ has root on the server: they can read env vars, edit compose files, set/freeze the clock, restore DB dumps, and in principle patch JS inside our images. **On-prem locking is a deterrent and an evidence generator, not DRM.** Even GitLab's real cryptographic licensing has public forgery tooling; Sentry ships self-hosted with no technical enforcement at all and relies on contract. Our lock's job: make *casual or accidental* continued use impossible, and make *deliberate* circumvention unambiguous contract breach. The evaluation agreement (end date, no-circumvention, deletion obligation) is the real enforcement — flag to owner that it must say so.

Prior art in this repo: a **frontend-only trial dialog** was removed in commit `05e7ea4`. Do not resurrect it — a UI-only lock is bypassed with curl in one line. This design locks the API in both tiers.

**Prerequisite (blocking):** the lock is worthless while unauthenticated bypasses exist. `AUDIT_FINDINGS.md` Phase 0/1 items — the `app/api/create-demo-user/route.ts` backdoor and the 4 legacy routes with `JWT_SECRET || 'fallback-secret'` — must be fixed first (they're already prerequisites for SAP work per PLAYBOOK).

## 1. License format

- **Ed25519-signed JWT** (`alg: EdDSA`) using `jose` (works in both Next and Express, zero custom crypto).
- Claims: `jti` (license id, monotonically comparable), `sub: "TYJ-evaluation"`, `iat`, `nbf`, `exp` (the lock date = agreed window end + any grace we choose), optional `graceDays`.
- Keypair generated ONCE, offline, by the owner. **Private key never enters this repo, any image, or the client site** — it lives with the owner (e.g. a local `~/tyj-license/` folder + backup). A ~10-line signing script lives there too, NOT in this repo.
- **Public key: hardcoded constant in source, compiled into both images.** Never an env var (root can edit env in seconds; patching baked JS is a deliberate act).

## 2. Storage and renewal (GitLab/Mattermost pattern — no redeploy)

- `license` collection in Mongo holds the current license string. First boot seeds it from a compose-provided initial value; thereafter the DB copy wins.
- `POST /api/license` (super_admin only; on the lock allowlist): accepts a pasted license string; verifies signature, `exp > now`, and `jti` newer than current; stores it; clears the in-memory lock immediately.
- **Extension flow:** owner signs a new JWT with a later `exp`, sends the string to TYJ's admin (or applies it ourselves over VPN), admin pastes it in Settings → License. No rebuild, no internet, no site visit.

## 3. Enforcement points (both tiers, or it's theater)

FMMS has two trust models (PLAYBOOK §5): Next route handlers and Express :5001. A check in only one tier is bypassed by calling the other directly.

1. **Boot check, fail closed:** both processes verify the license at startup (DB, falling back to seed). Missing/invalid signature → serve nothing but the lock allowlist.
2. **Runtime check:** in-memory verdict recomputed every ~60s and on license upload (long-running containers must flip to locked mid-flight — Vault's startup-only check is the known-bad example).
   - Express: one middleware, mounted before all routes.
   - Next: one guard call at the top of `lib/auth-helpers.ts`'s verification path — every authenticated route already flows through it, so we inherit coverage of the ~60 direct routes without touching each one. **Not** Next edge middleware (Ed25519 support in the edge runtime is unreliable).
3. **Locked response:** HTTP **423** with `{ success: false, code: 'LICENSE_EXPIRED', message: 'Evaluation period ended <date>. Contact <owner> to extend.' }`.
4. **Frontend:** `apiClient` in `lib/api.ts` (the single browser HTTP layer — another reason the no-raw-fetch rule matters) intercepts `LICENSE_EXPIRED` globally and hard-redirects to a full-screen lock page. The lock page is messaging/UX only.
5. **Allowlist under lock:** login, `GET /api/license/status`, `POST /api/license`, static assets, the lock page. Everything else 423s. **Hard lock, not read-only** — read-only requires classifying every endpoint; wrong effort for a demo.
6. **Warning banner** last 5 days ("Evaluation ends in N days"), driven by `GET /api/license/status` — good UX and a nudge toward the commercial conversation.

## 4. Clock-tampering defense (proportionate, offline-capable)

A 1-minute heartbeat (Express process) upserts a single HMAC'd doc (HMAC key baked into the image) in Mongo, mirrored to a file on a Docker volume (second copy raises the cost of the restore-old-DB trick):

- `highWaterMark = max(now, stored)` — time never goes backwards.
- `runtimeMinutes += 1` — wall-clock-independent budget.
- `expiredLatched = true` once `highWaterMark > exp` — never unlatched by later clock games.

**Lock when ANY of:** `now > exp` · `expiredLatched` · `now < highWaterMark − 24h` (rollback beyond LM-X-style skew tolerance — generous to avoid DST/timezone false positives) · license `iat > now + 24h` · `runtimeMinutes > windowDays × 1440 × 1.2` (defeats clock-freeze, blunts DB restores).

If outbound internet happens to exist, network time may only ever *advance* the high-water mark — never a hard dependency (air-gap must not brick a paid-up client, and a hostile one just firewalls it).

## 5. Implementation map (~1–2 days, buildable NOW — Phase 0 of PLAN.md)

| Piece | Where |
|---|---|
| Shared verify logic + baked public key + claims types | `lib/license/` (Next) mirrored minimally in `server/src/license/` (Express) — small enough that duplication beats a cross-tier package |
| Next enforcement | guard inside `lib/auth-helpers.ts` verification path |
| Express enforcement | new middleware in `server/src/middleware/`, mounted in `server/src/index.ts` before routes |
| Heartbeat | Express interval; writes Mongo + volume file |
| License endpoints | `app/api/license/route.ts` (GET status, POST upload; POST checks super_admin) |
| Lock page + banner | `app/locked/page.tsx`; banner via existing layout; interceptor in `lib/api.ts` |
| Signing script + private key | **owner's machine only — never this repo** |

## 6. How to verify (never on TYJ's server)

On the local Docker stack: (1) short-dated license (exp in +5 min) → watch app flip to locked mid-flight without restart; UI redirects; direct curl to a Next route AND an Express route both 423. (2) Paste a renewal license → unlocks without restart. (3) Roll the LOCAL VM clock back a day → rollback lock trips. (4) Restore a pre-lock Mongo dump with the volume file intact → still locked (latch/mirror). (5) Missing license doc + seed → fail-closed. (6) Login and license upload still reachable while locked. Never test by touching TYJ's server clock.

## 7. Owner decisions needed (list, don't assume)

1. Exact lock date once TYJ confirms the window (PLAN §2 PENDING) and grace days (recommend 0–3 for a demo).
2. Post-lock behavior confirmation: hard lock (recommended) vs read-only export of their data — has contract implications.
3. Where the private key + signing script live, and who besides the owner may sign extensions.
4. The evaluation agreement language (end date, auto-lock disclosure, no-circumvention, data deletion). Locking their server without disclosure is a relationship risk — the contract should state the app locks itself.

## Sources (from 7 Jul 2026 research)

Keygen offline-license + Ed25519 docs (keygen.sh/docs/choosing-a-licensing-model/offline-licenses, /docs/api/cryptography) · keygen-sh discussion #25 (offline clock reality) · GitLab license file docs (docs.gitlab.com/administration/license_file) + Lakr233/GitLab-License-Generator (forgery reality) · Vault license lifecycle-event checks (developer.hashicorp.com/vault/docs/license) · Mattermost expiry/grace (support.mattermost.com #360058881951) · CockroachDB throttle-on-expiry (cockroachlabs.com/docs/stable/licensing-faqs) · Sentry no-enforcement (open.sentry.io/licensing) · LM-X 24h clock-skew tolerance (docs.x-formation.com LMX system clock check) · MDN HTTP 423.
