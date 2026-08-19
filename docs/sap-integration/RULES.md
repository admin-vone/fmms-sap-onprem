# SAP Integration — Binding Rules

**INTERNAL.** Read order for any SAP-related session: `THINKING.md` → `PLAYBOOK.md` → `PLAN.md` (this directory) → this file. Skim the current phase's section of `RISKS_AND_BLOCKERS.md`. These rules are binding; on conflict, owner's live instruction > PLAYBOOK > this file.

## Scope (locked with the client — never redesign)
1. SAP is master for parts. Read stock/master data; post GI on approved *issue*, GR on approved *receipt*. Nothing else. FMMS never creates or edits parts in SAP.
2. Standard SAP APIs as provided by TYJ. ⚠️ The June "SOAP, no OData" position is **SUPERSEDED** (PLAN §2, 15 Jul): TYJ delivered standard **OData V2** services on their QAS sandbox (`API_MATERIAL_STOCK_SRV`, `API_PRODUCT_SRV`, `API_MATERIAL_DOCUMENT_SRV`, Basic auth, plain HTTP :8000). OData writes need the CSRF token fetch. Don't propose alternative SAP-side designs to the client; route any "they should change X" through the owner.
3. Nothing SAP-technical (BAPI/SOAP/Z/movement-type numbers/WSDL) in ANY client-facing text — docs, emails, commit messages that TYJ might see, or the `.docx` at repo root. `CLIENT_QUESTIONS.md` is the only shareable file in this directory.

## Architecture
4. All SAP code lives behind the adapter in `lib/sap/`. **One OData V2 client implementation** (`odata-client.ts`) — SOAP/BAPI/RFC are superseded (§2) and now contractually out of scope per Annexure E §12.3; do not write a SOAP client. No SAP calls from Express, from browser code, from stores, or inline in route handlers.
5. Feature flag `SAP_INTEGRATION_ENABLED` (server env, default off). Flag off or SAP down ⇒ FMMS behaves exactly as today. Every PR-sized change must keep `npm run build` and the base app green with the flag off.
6. The posting hook goes in `app/api/stock-transactions/[id]/status/route.ts` AFTER the atomic approval transaction commits (`session.withTransaction` runs `applyInventoryForTransaction` from `lib/inventory-db.ts` + the status flip together — `processEnhancedInventoryUpdates` is a dead name, its file was deleted 10 Jul). Record-and-retry, OUTSIDE the Mongo transaction, never inside — a SAP failure must never roll back a committed goods movement, and approval UX is never blocked by SAP. Read the full three-file chained flow (PLAYBOOK §3) before touching it.
7. Do not add a Zustand store for SAP data; do not bypass `apiClient` in `lib/api.ts`; do not add a fourth serving pattern.

## Writes to SAP (the dangerous part)
8. **Never blind-retry a write.** Timeout or ambiguous response ⇒ `sapPostStatus: 'unknown'` ⇒ reconcile (read-back / TYJ confirmation via the FMMS-transaction-id reference field) before any retry. Only confirmed-absent posts may be retried. SAP does not dedupe goods movements — a double post corrupts client stock.
9. Idempotency guard at the hook: if `sapPostStatus` is already `posted` or `pending`, approving again is a no-op for SAP.
10. HTTP 200 ≠ posted. Parse the application-level RETURN/error structure; success means a Material Document Number came back (and TYJ's wrapper commits — confirmed in PLAN §2).
11. Never post to TYJ's SAP outside agreed test materials, and never without TYJ awareness of the testing session. Non-prod is still their system. Reversals/cancellations in SAP are owner-approval only.
12. Cap auth retries at 1 until credentials are proven — SAP locks service users after a few failed logons (RISKS §2).
    ⚠️ **19 Jul ruling — movement types are configuration, never hard-coded:** every movement type/code
    lives in the one constants module (`lib/sap/movement-types.ts`), each marked CONFIRMED or
    UNCONFIRMED. An UNCONFIRMED value (currently GR = 101) may reach the MOCK only — posting to live
    QAS with one must throw. Reversal is cancellation-first (PLAN §3 decision 8): cancel by material
    document number/year; reversal-movement posting only if TYJ confirms that is their process.

## Data handling
13. Every material-code comparison and outbound payload goes through the single normalization helper (`lib/sap/material-number.ts`). Never compare raw strings.
14. Store and echo SAP's units/currency verbatim; never convert UoM or do value arithmetic that flows back to SAP.
15. Log every SAP request/response to `sap_integration_log` with correlation id = FMMS transaction id, **credentials and auth headers stripped**. No SAP payloads in `console.log`; no `[SAP DEBUG]`-style noise (PLAYBOOK bans the pattern).
16. SAP endpoints/credentials: server-side env only. Never `NEXT_PUBLIC_*`, never committed, never printed in output or logs, never hardcoded fallbacks.

## Process
17. **Mock first:** every feature works against `dev/sap-mock/` (including its failure modes) before it is tried over VPN. Arrive at VPN sessions with tested code and a written agenda; run the connectivity smoke before debugging anything.
18. New client details land in PLAN §2 PENDING (dated) BEFORE coding against them. Update the mock to match real payloads the same day samples arrive.
19. Every phase ends with its "Done looks like" demonstrated — pasted command output, mongosh state, and (for writes) SAP-side confirmation. Green `tsc`/build alone is never done (the repo has a compiles-green-fails-at-runtime precedent).
20. Test failure paths as a `normal_user` in a department, not just `super_admin` (PLAYBOOK §4). SAP-down, SAP-reject, timeout-unknown, and partial multi-item failure are required demonstrations, not stretch goals.
21. TLS to SAP: `NODE_EXTRA_CA_CERTS` with TYJ's CA; `NODE_TLS_REJECT_UNAUTHORIZED=0` is banned, including "temporarily". ⚠️ **The confirmed QAS endpoint is PLAIN HTTP on :8000 with Basic auth** — so there is nothing to configure and this rule currently gives false comfort. Restated: plain HTTP is permitted **only** for the QAS sandbox under Annexure E risk R-01; production requires TLS or a written owner-level risk acceptance. Credentials crossing the LAN unencrypted must be rotated before production.
22. During the 14–21 day test window: change freeze outside bug fixes; check `sap_integration_log` + failed posts at the start of each working day; log issues in `TEST_WINDOW_LOG.md`.
23. The demo lock (`DEMO_LOCK_DESIGN.md`): lock changes and lock-date values are owner-approval only; the private signing key never enters this repo or any image; never test the lock by changing clocks on TYJ's server.

## Offline VPN sessions (the operating model since 24 Jul 2026)
24. SAP work runs as **offline batch sessions**: the FortiClient VPN severs all outside access (incl. the AI), so every session must be a **self-contained prepared script** the owner runs on TYJ's FMMS server over SSH, saving output to paste back. Prepare fully BEFORE connecting; nothing is figured out mid-session. Procedure: `SAP_RECON_RUNBOOK.md`.
25. **Read before write, across two sessions.** Session 1 is **read-only** (`$metadata`, entity lists, stock, already-posted receipts, CSRF handshake — no POST). Write commands (GI/GR/reversal) are designed only AFTER Session 1's `$metadata` is analysed, and run in a later TYJ-aware session (§11). Never hand the owner a write command before the payload shape is confirmed from real metadata.
26. **Lockout guard is mandatory in every script:** exactly ONE authenticated call as a gate, abort unless HTTP 200 (§12). If it returns 401/403, STOP — do not re-run with a guessed password; a few failed logons lock the service user for everyone.
27. **Credentials and outputs:** the service-user credential is entered at a hidden runtime prompt on the server, never written to the script, the repo, shell history, or this chat (§16). Scripts must not use `curl -v` on authenticated calls (it prints the Basic-auth header). Returned output files must contain no request headers — bodies, response headers, and status codes only. A returned SAP session cookie is ephemeral, not a credential.
