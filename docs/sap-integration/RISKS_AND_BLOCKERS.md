# SAP Integration — What will go wrong, and what to do about it

**INTERNAL — never share with TYJ.** Companion to `PLAN.md`. Read the section for your current phase before starting it; during the test window, use §10 as the symptom lookup table.

Provenance: compiled 7 Jul 2026 from model knowledge of SAP integration practice; web verification was cut short by session limits. Items marked **[VERIFY]** should be checked against SAP Help/Community docs or with TYJ's SAP team before you rely on the exact detail. The overall failure modes themselves are well-established.

## 1. Connectivity (Phase 2 — expect most of these)

| Symptom | Cause | Prevention / escape |
|---|---|---|
| Connection refused / timeout from FMMS server | Firewall between the two servers; SAP ICM not listening on the assumed port; wrong host | Ask TYJ for host+port in writing (CLIENT_QUESTIONS A1); test with `curl -v` from the FMMS host BEFORE any code; get the Basis contact on the first session |
| Works from FMMS host, fails from inside the Docker container | Container DNS can't resolve the internal SAP hostname; Docker network egress rules | Test from inside the container too (`docker exec … curl`). Fix with `extra_hosts:` in docker-compose or the IP instead of hostname |
| `SELF_SIGNED_CERT_IN_CHAIN` / `UNABLE_TO_VERIFY_LEAF_SIGNATURE` from Node | SAP endpoint uses HTTPS with an internal/enterprise CA | Get the CA cert from TYJ, mount it, set `NODE_EXTRA_CA_CERTS=/path/ca.pem` in compose. **Never** `NODE_TLS_REJECT_UNAUTHORIZED=0` — it silently disables TLS verification process-wide |
| Everything worked in session 1, dead in session 2 | VPN route/credential changed; SAP non-prod system restarted or refreshed | Keep a 5-line connectivity smoke script (`scripts/` or scratchpad) and run it at the START of every VPN session before debugging anything else |
| Very slow first call, fast after | ICM/app-server warm-up on a quiet non-prod box | Set client timeout ≥ 30s for the first smoke; don't tune retries against warm-up noise |

## 2. Auth and authorization

| Symptom | Cause | Prevention / escape |
|---|---|---|
| 401 on every call | Wrong credentials, or the service user is dialog-only / not enabled for the access type | Ask for a **service/communication user**, not a personal user (CLIENT_QUESTIONS C10) |
| Service user suddenly locked | SAP locks users after N failed logons — a bad password in our config plus retries can lock it within a minute | **Cap connection retries at 1 while credentials are unproven.** If 401, stop and verify the credential, don't loop |
| 200 on read, authorization error on post | User has display roles but not goods-movement authorizations (MM posting auths; RFC needs S_RFC) **[VERIFY exact objects]** | Include "permissions to read stock AND post both movement types" in the credential request; smoke-test BOTH in the first session |
| Password expires mid-test-window | Service user has a password policy | Ask C11 up front; calendar-reminder the rotation |

## 3. SOAP transport (the confirmed write path)

> ⚠️ **SUPERSEDED 15 Jul (this section's header is historical):** the transport is **OData V2**, not
> SOAP (PLAN §2), and Annexure E §12.3 puts BAPI/RFC contractually out of scope — §11 below is moot.
> What carries over unchanged: the two-layer error rule (a transport-level 2xx can still carry an
> application-level posting error — parse the payload, never trust HTTP status), and the CSRF note
> below, which is now LIVE: every OData write needs the `x-csrf-token: fetch` GET + token/cookie
> replay on the POST.

- **WSDL quirks:** SAP-generated WSDLs are large and namespace-heavy; the npm `soap` library usually copes, but if it chokes on the WSDL, build the envelope by hand with a template string + `fast-xml-parser` for responses — for two operations, hand-rolled XML is less code than fighting a client library. Decide once, in the adapter only.
- **SOAP faults vs application errors are different layers.** A SOAP fault (HTTP 500, `<soap:Fault>`) means transport/service-level failure. A *successful* SOAP response can still carry posting errors inside the BAPI `RETURN` structure. Parse both; never treat HTTP 200 as "posted".
- **No CSRF dance for SOAP** — the x-csrf-token fetch ritual is an OData/ICF-REST thing. If TYJ instead hands us a REST endpoint, budget for it: GET with `x-csrf-token: fetch` + session cookie, reuse both on the POST **[VERIFY if REST materializes]**.
- **Endpoint activation:** SOAP services must be activated/bound on the SAP side (SICF node + SOAMANAGER binding). A 404 or HTML error page instead of XML usually means the service isn't activated for the client/system we're pointed at — that's a TYJ-side fix, not ours.
- **Stateless assumption:** treat every call as independent; do not rely on SAP-side session state between calls.

## 4. Goods-movement posting semantics (the demo-killer section)

- **The commit trap (top of the list):** `BAPI_GOODSMVT_CREATE` does NOT commit by itself — without `BAPI_TRANSACTION_COMMIT` the document number is returned but the posting **silently vanishes**. If TYJ wraps the BAPI in a SOAP service, the wrapper must call the commit internally. **Ask them explicitly to confirm the wrapper commits** (phrase client-safe: "please confirm a successful posting response means the document is final in SAP"). Symptom if broken: we get a document number, TYJ finds no document in SAP an hour later.
- **Movement type 201 = goods issue to cost center** — it requires an account assignment (cost center; G/L usually auto-derived). If TYJ's wrapper doesn't default the cost center, every GI fails with an account-assignment error. Get the cost center value(s) per plant/department, or confirmation that the wrapper defaults them. (261 = issue to maintenance order, would need an order number instead — TYJ's sample used 201.) **[VERIFY which fields their wrapper actually exposes]** → **ANSWERED 17 Jul: cost centre 20811401 for the SG20/5009 POC, movement type 201 confirmed in writing (PLAN §2).**
- **GR movement type/fields:** TYJ sample used 101 (receipt against PO). 101 normally requires a **purchase order reference**; a free receipt without PO is 501/561. If FMMS receipts have no PO number, the wrapper must handle that — ask what a receipt request must contain. This is a likely scope wrinkle; surface it to the owner as soon as samples arrive. → **PARTIALLY ANSWERED 17 Jul: GR IS PO-referenced (two test POs supplied), but the GR movement type itself is still unstated (PLAN §2 PENDING). FMMS holds a PO number field but no PO line-item field — schema gap noted in PLAN §2.**
- **Quantities are positive** in the request; the movement type determines direction. TYJ's sample report showed GI as negative — that's report formatting, don't send negative quantities. **[VERIFY against their sample request]**
- **Required per item (typical):** material, plant (`SG20`), storage location, movement type, quantity, unit. Batch-managed materials additionally require a batch number — ask whether any demo materials are batch-managed; if yes, FMMS needs a batch field or the wrapper must default it.
- **Posting date:** send the current date in SAP's format (`YYYYMMDD` in raw BAPI/SOAP payloads). If TYJ's system date/period differs from real-world date (non-prod!), posting date must fall in an open period — see §6.

## 5. Data formatting traps (cause silent mismatches, not errors)

- **Material number leading zeros:** SAP stores numeric MATNRs zero-padded (18 chars classic; S/4 supports 40-char). `5AS00ADT0000001` is alphanumeric so likely stored as-is, but any numeric material will come back padded (`000000000000123456`). **One normalization function** (`lib/sap/material-number.ts`) used for every comparison and every outbound payload; never compare raw strings. A mismatch here = parts silently failing to merge on the parts page.
- **Units of measure:** SAP internal codes ≠ ISO codes (internal `ST` = ISO `PCE`, "each" is `EA`) **[VERIFY which convention their payloads use]**. Store what SAP sends, display it verbatim, send back exactly what we received for that material. Never translate UoM ourselves.
- **Decimals and quantity fields:** BAPI quantity fields reject more than 3 decimals for most UoMs; send plain `123.5` (dot separator, no thousands separators).
- **Currency/value fields** are display data for us — never do arithmetic that feeds back into SAP.
- **Trailing-space / case sensitivity:** SAP char fields are fixed-width; trim everything inbound at the adapter boundary, uppercase material codes before compare.

## 6. Non-production environment traps (expect at least two of these)

- **Posting period not open:** THE classic non-prod blocker. Error text like "Posting only possible in periods X and Y". Non-prod systems drift because nobody runs period close (MMPV) on them. Prevention: CLIENT_QUESTIONS D14 — TYJ keeps periods open for the whole window; escape: they open the period, or agree a posting date inside the open period.
- **Material not maintained for plant/storage location:** the material exists but lacks the plant/SLoc-level master data, so movements fail. Prevention: D13 — test materials confirmed *postable*, not just existing. Verify all of them in the first VPN session, not lazily.
- **Material/stock locked:** someone has the material open in a SAP GUI session → posting fails with a lock error. Transient; retry after their session closes. This is a `failed` + manual-retry case, not a bug.
- **System refresh:** non-prod systems get refreshed from prod or rebuilt; our test materials, stock levels, and the service user can vanish mid-project. Prevention: D15; escape: re-run the Phase 2 smoke after any refresh before believing any other symptom.
- **Empty/weird master data:** non-prod stock quantities may be zero or nonsense; the parts page must render zero-stock and missing-field rows gracefully (this is a Phase 0 mock scenario).

## 7. Idempotency and the unknown-outcome problem

- SAP does **not** deduplicate goods movements. Every accepted post creates a new material document. A blind retry after a timeout = double-posted stock. This is the single most embarrassing possible demo bug — stock in SAP drifting from FMMS because of retries.
- Rules (also in RULES.md): timeout/ambiguous response → `sapPostStatus: 'unknown'`, never auto-retry. Reconcile first: put the FMMS transaction id into a reference/header-text field of the posting **[VERIFY which field their wrapper exposes — ask for one]** so an unknown outcome can be resolved by asking TYJ (or a read service) whether a document with that reference exists. Only a confirmed-absent post may be retried.
- Guard the hook itself: the approval route must check `sapPostStatus` before posting — a re-fired approval (double-click, re-run, status flip-flop) must be a no-op.

## 8. Performance and availability

- Live-fetch-on-page-load (the confirmed refresh model) means the parts page inherits SAP's latency and downtime. Mitigations, in order: server-side cache with short TTL (~60s) so navigation doesn't hammer SAP; persist last-good values + `sapLastSyncAt` on the Part and render those with a "stale as of…" indicator when SAP is unreachable; a circuit breaker (after N consecutive failures, stop calling for M minutes) so one dead SAP box doesn't add 30s timeouts to every page view.
- The whole app must stay usable with SAP down — that IS one of the demo's failure-path demonstrations, not an edge case.

## 9. People/process risks

- **Scarce access:** SAP sessions need TYJ people, Singapore hours (we're India, −2.5h). A wasted session costs days of calendar. Mitigation: mock-first discipline (PLAN Phase 0), written agenda for every session, connectivity smoke first.
- **Answer latency:** client details "next week" can become three. Phase 0 and the lock are deliberately independent of TYJ — build them while waiting.
- **Client-doc leakage:** SAP technicals must never appear in TYJ-facing docs (team-lead rule). These internal docs stay internal; `CLIENT_QUESTIONS.md` is the only shareable file in this directory.
- **Scope wrinkles surfaced late:** the GR/purchase-order question (§4) and cost-center question (§4) are the two most likely "actually, we need to talk" items. Raise them the day samples arrive, not during the test window.

## 10. Test-window symptom lookup (print this mentally each morning)

| TYJ reports | First check | Likely section |
|---|---|---|
| "Posting failed" with period message | Posting date vs open period | §6 |
| "Posting succeeded but SAP has no document" | Wrapper commit behavior | §4 commit trap |
| "Stock numbers differ between FMMS and SAP" | Double posts (`sap_integration_log` duplicates), then material-number merge mismatches | §7, §5 |
| "Parts page slow/empty" | SAP reachability from container, circuit breaker state, `sapLastSyncAt` | §8, §1 |
| "Some parts missing from FMMS" | Material-number normalization on the merge key | §5 |
| "Nothing works today" (worked yesterday) | Non-prod refresh/restart; service user locked; VPN | §6, §2, §1 |
| Login/auth errors in FMMS itself | Not SAP — check demo-lock state and JWT config before blaming integration | `DEMO_LOCK_DESIGN.md` |

## 11. Fallback: if the transport turns out to be RFC, not SOAP

Direct BAPI-over-RFC from Node needs the `node-rfc` package, which requires the **SAP NetWeaver RFC SDK** — downloadable only from SAP's support portal with an S-user (TYJ must supply it; redistribution/licensing constraints apply **[VERIFY current terms]**), and it's a native binding (no Alpine images; build stage needs the SDK present). This is materially more setup than SOAP. If TYJ says "RFC directly", push back gently via the owner: a SOAP or REST wrapper on their side keeps the demo timeline; raw RFC likely adds a week and an SDK-licensing conversation.
