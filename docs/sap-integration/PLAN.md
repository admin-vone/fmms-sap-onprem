# SAP S/4HANA ↔ FMMS Integration Plan (TYJ demo)

**INTERNAL — never share this file or its contents with TYJ.** Client-facing communication states WHAT we need only (see `CLIENT_QUESTIONS.md`, which is the shareable one). No BAPI/SOAP/Z/movement-type names go to the client.

Read `docs/sap-integration/RULES.md` before writing any integration code. Read `RISKS_AND_BLOCKERS.md` before each phase — it maps what will go wrong to what to do about it.

> ✅ **MISSION "MISMATCH" RESOLVED — owner ruling, 19 Jul 2026: this is a TWO-STAGE engagement.**
> **Stage 1 (NOW) = the demo handshake.** Demo FMMS connects to TYJ's SAP QAS (demo data, SG20/5009,
> the POC materials) to prove read + write (GI + GR) end-to-end. §1 below describes THIS stage, and
> the auto-lock (`DEMO_LOCK_DESIGN.md`, Phase 5) **applies to it**.
> **Stage 2 = production.** Only after the handshake is proven does the engagement move to production
> and SAP's real data — **the contract annexures (A–E) describe Stage 2**, not the demo. On any doc
> conflict, first ask "which stage is this about?".
> ⚠️ Two owner follow-ups remain: (a) the lock must still be disclosed in whatever signed document
> covers the demo window (`DEMO_LOCK_DESIGN.md` §7.4 — that requirement now attaches to the demo
> agreement, not the annexures); (b) the annexures should make the demo/prod split explicit at their
> next edit (client-facing — owner + doc team, via the editing spec, never a silent edit).

## 1. Mission

Demo to client TYJ that FMMS (deployed on their on-prem server) can integrate with their on-prem SAP S/4HANA 2020 (non-production system) over the internal network:

1. **Read**: fetch parts/stock data from SAP and display it in FMMS (SAP is master for parts).
2. **Write**: post Goods Issue (GI) when an FMMS *issue* stock-transaction is approved, and Goods Receipt (GR) when a *receipt* is approved. SAP returns a Material Document Number which FMMS stores and displays.
3. After integration is delivered, TYJ tests for **14–21 days**; at the end of that window the application **auto-locks** on their server (see `DEMO_LOCK_DESIGN.md`).

Access model: we connect by VPN to the FMMS on-prem server; TYJ will provide the path from that server to the SAP server (same premises, internal network). Client details (endpoints, credentials, samples) arrive the week of ~13 Jul 2026.

**Done looks like:** on TYJ's servers, the FMMS parts page shows live SAP stock; approving an issue transaction produces a Material Document Number visible in FMMS AND confirmed in SAP by TYJ; approving a receipt does the same; SAP-down and posting-failure paths behave as designed; the app locks itself after the agreed date.

## 2. Confirmed facts and pending details

CONFIRMED (June 2026, TYJ verbal + samples — do not re-litigate):
- SAP is master for parts. FMMS never creates parts in SAP. Scope = read + GI + GR. Do not redesign scope.
- TYJ SAP team: **standard APIs, explicitly NO OData**. Write path = standard `BAPI_GOODSMVT_CREATE` + `BAPI_TRANSACTION_COMMIT`, exposed as **SOAP**. GI = movement type **201**, GR = **101**.
- Read path: MB52-style stock data has no clean standard BAPI, so we asked TYJ for a thin **Z wrapper read-only service** (standard data, exposed as SOAP). Await their answer — they may instead offer something else; the adapter design below absorbs that.
- Read fields (MB52): Material, Material Description, Storage Location, Storage Location Description, Base Unit of Measure, Unrestricted Quantity, Currency (SGD), Value Unrestricted. Sample plant `SG20`, sample storage location `5009` (ASRS SP), sample material `5AS00ADT0000001`.
- Refresh model: live fetch on parts-page load / manual Refresh — no background scheduler. FMMS merges SAP fields with FMMS-only fields (picture, category, asset link, low-stock indicator) keyed by material code.
- Mapping: SAP Material ↔ FMMS `Part.materialCode`; SAP Storage Location ↔ FMMS Department.

UPDATE — 15 Jul 2026 (TYJ SAP-team email via owner). **The June "SOAP, no OData" position is SUPERSEDED**:
TYJ delivered **standard S/4HANA OData V2 APIs** on `tyjs4qapp01.tyjfood.com:8000` (QAS = their non-prod
sandbox; **plain HTTP, no TLS, no certificate**). Firewall FMMS-server → SAP QAS is opened; ping to
`10.10.240.23` from the FMMS host shows ~2 ms / 0% loss (their screenshot).
- Read stock: `/sap/opu/odata/sap/API_MATERIAL_STOCK_SRV/` — filterable (`$filter`); a material in two
  storage locations = two rows, TYJ wants both shown.
- Material master (match key): `/sap/opu/odata/sap/API_PRODUCT_SRV/` — SAP Material ↔ FMMS `materialCode`
  confirmed as the unique key.
- GI/GR **and reversals**: `/sap/opu/odata/sap/API_MATERIAL_DOCUMENT_SRV/` — "API can return result"
  (material document number). Sandbox test postings may be reversed; reversal movement type to be provided.
- Auth: **Basic auth** with an SAP service user. Credentials received 15 Jul by email — **env-only, never
  committed or printed** (RULES §16). No connection files needed per TYJ.
- No batch-managed materials. Keep the existing FMMS approval step; post to SAP **after** approval (their words).
- Field lists / samples: **none coming** — TYJ says "reference API reference from SAP", i.e. build from
  SAP's public API Business Hub specs for these three services.
- ⚠️ OData writes require the **CSRF token fetch** (RISKS §3 "[VERIFY if REST materializes]" — it has).
- ⚠️ Their answer to the idempotency question ("SAP will response immediately whether success or fail")
  does NOT address the drop-after-post case — our `unknown` + read-back design stands (RULES §8).

UPDATE — 18 Jul 2026 (Annexure E v1.0 issued to TYJ; file in `~/Desktop/ChatGPT context fmms/`,
extracted text confirms the following — the annexure itself is CLIENT-FACING, never edit it silently):
- The SAP baseline is now **CONFIRMED IN WRITING** by the TYJ SAP team (Annexure E marks each item
  CONFIRMED), including: Plant **SG20**, Storage Location **5009 maps to ONE FMMS department**;
  reversals are posted via `API_MATERIAL_DOCUMENT_SRV`; sandbox test postings can be reversed and
  cancelled; TYJ will provide the reversal movement type (still not delivered — see PENDING).
- **Timeline is now contractual:** the FMMS application POC (Sep 2025 – Jul 2026) is complete;
  the SAP interface proof against SG20/5009 is an **internal milestone inside Milestone 1, due end
  of week 3 of a 5–6 week build**. M0 prerequisites (Annexure E §10) gate the commencement date —
  "there is no slack in a 5–6 week build to wait for a movement type." Build-ahead (Phase 0: mock
  server + `lib/sap/` skeleton) is where the schedule risk sits.
- **R-02 / OI-04 (duplicate-post risk):** TYJ confirmed SAP responds immediately success/fail but
  did NOT confirm a field where FMMS can store its own transaction reference — so the
  drop-after-post case stands, exactly as RULES §8 assumed. Annexure E §7.3 proposes a mitigation
  requiring no SAP-side development; our `unknown` + read-back design is that mitigation.
- **OI-06 / C2 (scope wrinkle, must be resolved BEFORE build):** Annexure-A §7 gives FMMS five
  stock transaction types (Receipt, Issue, Transfer, Adjustment, Scrap) but only GI/GR/read are
  synced. Transfer/Adjustment/Scrap move stock in FMMS, never reach SAP, and the next stock refresh
  **silently overwrites them** — the two systems diverge with no error. Annexure E flags this to
  TYJ; the FMMS-side design decision (block those types for SAP-managed parts? warn? local-only
  quantity split?) is an owner+client ruling. Do not start Phase 3 without it.

UPDATE — 17 Jul 2026 email exchange (recorded 19 Jul from the owner's screenshots; thread
"RE: Reg: NDA Agreement for Review and Execution"). We (Venkat J) confirmed connectivity from the FMMS
server is verified and working, and asked the two POC write-path questions: which cost centre for GI on
SG20, and whether GR posts against a PO. **TYJ (reply by Loo Hooi Khim) answered — the write-path
blockers are now largely CLEARED:**
- **GI CONFIRMED IN WRITING: movement type 201, Plant SG20, Sloc 5009, Cost Centre 20811401** (POC
  values; the June verbal "GI = 201" is now confirmed for this exact flow — OI-02 GI half + OI-03 CLOSED).
- **GR is PO-referenced** (OI-05 answered by example): they responded to "should GR be posted against a
  PO?" with test PO data — PO **4610002790** (doc date 30/12/2025) item **10** = `5AS13CS00001` DWF
  SPRAY 400 ML, EA, order qty 60 (the one PO line on a POC-list material); and PO **4610002947**
  (5/2/2026) items 10–70 = `5ASCNMS00014`–`5ASCNMS00020` (Retaining Ring D215 T5, Adjusting Washer
  Od215 Id185 T1, Hexagon Screw M16x60, Wedge Locking Disk D17.0, Bearing Housing Od370/Od295 Id215,
  SKF Bs2-2224-2rs5/Vt143 N158208, SKF Bs2-2224-2rs5/C3Gem N158207; PC; qtys 10/20/24/100/2/2/1) —
  those seven are NOT in the POC materials list, presumably additional GR candidates.
  ⚠️ **The GR movement type was NOT stated** (standard PO receipt is 101 and the June verbal said 101 —
  treat as unconfirmed for this flow; see PENDING). No explicit ruling either on whether unreferenced
  receipts are ever allowed — for the POC, assume PO-referenced only.
- **11 POC test materials** in SG20/5009, "intended for POC use only", with a stock snapshot (D13 CLOSED):
  `5AS13CS00026` 3M-5N11 N95 Particulate Filter 10pcs (BOX, unrestricted 1.000, **blocked 1.000**);
  `5AS00ADT0000001` 28231449 Interface Adapter USM21A (EA, 1); `5AS00KPD0000001` 28229150 Keypad
  DBG60B-10 (EA, 2); `5AS13CS00001` DWF SPRAY 400 ML (EA, 30); `5AS13CS00002` GREASE SPRAY 400 ML
  (EA, 50); `5AS13CS00003` CLEAN E SPRAY 400 ML (EA, 22); `5AS13CS00004` WD40-MUP-412 ML (EA, 15);
  `5AS13CS00005` THL (EA, 15); `5AS13CS00006` Gun For PU-90 Use (EA, 1); `5AS13CS00007` Weicon
  Easy-Mix PU-90 (EA, 2); `5AS13CS00008` CRC 5089 Brake Parts Cleaner (PC, 30). UoMs in play:
  BOX / EA / PC — echo verbatim (RULES §14). The N95 filter (unrestricted 1, blocked 1) is a good
  edge-case material: one GI zeroes its unrestricted stock, and it proves we read ONLY unrestricted.
- **Field mapping table supplied** (FMMS field → SAP technical name; partially answers B8, effectively
  answers OI-08): Material Code → `MARD-MATNR`; Material Description → `MAKT-MAKTX`; Storage Location →
  `MARD-LGORT`; Storage Location Description → `T001L-LGOBE`; Base Unit of Measure → `MARA-MEINS`;
  Unrestricted QTY → `MARD-LABST`; **Unit price (Moving Price) → `MBEW-VJVER`** (a NEW read field vs
  the June MB52 list); **Value Unrestricted = `MARD-LABST × MBEW-VJVER`** (COMPUTED — FMMS multiplies
  qty × price; it is not a field to read); Plant → `MARD-WERKS`.
  ⚠️ Implementation notes on this mapping (Phase 1 work, do not lose):
  (a) these are SAP **table fields**, not OData property names — map them to `API_MATERIAL_STOCK_SRV`
  / `API_PRODUCT_SRV` properties via `$metadata`;
  (b) **the moving price (MBEW) is likely NOT exposed by the stock service** — expect it via
  `API_PRODUCT_SRV`'s valuation navigation; verify at `$metadata` time and raise with TYJ if neither
  confirmed service carries it;
  (c) standard SAP's *current* moving price is `MBEW-VERPR` (`VJ…`-prefixed fields are prior-year) —
  record TYJ's `VJVER` verbatim, verify which value they mean against live QAS data, and never
  silently "correct" the client;
  (d) the stock snapshot shows Blocked / Quality-Inspection columns, but the mapping covers
  unrestricted only — read scope stays unrestricted stock.
- **PO-referenced GR has an FMMS data-model consequence:** the SAP payload needs PO number + PO line
  item. FMMS already holds `purchaseOrderNumber` on StockTransaction (`models/StockTransaction.ts:118`,
  surfaced in `transaction-details-section.tsx`) but has **no PO line-item field** — Phase 0 schema
  additions (§4) must grow `sapPurchaseOrderItem?` (or equivalent), and the receipt flow needs a way
  to capture it for SAP-mirrored parts.
- Our email commits POC postings to **qty 1, reversible after testing** — which makes the still-missing
  reversal movement type an immediate POC need, not a Phase-3 nicety (third exchange without it).

UPDATE — 24 Jul 2026: **VPN access RESTORED.** The operating model for SAP work is now **offline batch
sessions** — the owner connects to the FortiClient VPN (which severs all outside access, including the
AI), runs a prepared script on TYJ's FMMS server over SSH, saves the output, disconnects, and pastes it
back for analysis. So every VPN session must be **fully prepared before connecting**. Two-session model
(`SAP_RECON_RUNBOOK.md`): **Session 1 = read-only recon** (`sap-recon.sh` — `$metadata` + entity lists +
POC-material stock + the already-posted receipts on PO 4610002790 / 4610002947 + CSRF handshake test;
posts NOTHING); **Session 2 = writes** (one GI/GR/reversal, TYJ aware), designed only AFTER Session 1's
metadata is analysed. The recon session closes, by reading alone: the OData property mapping (Phase 1
blocker), the GR movement type (from posted receipts), the reversal cancel function, the OI-04 header
field, and moving-price reachability. **Awaiting the owner to run Session 1 and return the output.**
⚠️ Lockout guard is load-bearing: the script makes ONE auth call and aborts unless 200 (RULES §12).

RESULT — 24 Jul 2026, **Session 1 recon EXECUTED on TYJ's FMMS server** (`sap-recon.sh`, owner-run over
VPN; HTTP codes read from the terminal capture — **file CONTENTS not yet transferred**, so everything below
is what the status codes prove, not yet what the payloads say):
- **Network/ICM CONFIRMED.** `ping 10.10.240.23` 3/3, ~1.6–2.9 ms. Port **8000 open** on BOTH the hostname
  `tyjs4qapp01.tyjfood.com` and the IP. Unauthenticated probe returns **401, not 404** — which proves the
  three OData service nodes are **ACTIVATED** in ICF (a 404 would have meant not activated, a TYJ-side fix).
- **Service user AUTHENTICATES.** Auth gate **HTTP 200** on first attempt — credential valid, no lockout risk
  for the rest of the session. (User name stays out of this repo; it is in the 15 Jul email — RULES §16.)
- **All three `$metadata` retrieved: 200 / 200 / 200** (`API_MATERIAL_STOCK_SRV`, `API_PRODUCT_SRV`,
  `API_MATERIAL_DOCUMENT_SRV`). ⚠️ `$metadata` retrieval by the technical user was a hard prerequisite NOT
  in Annexure E §8's access list (Phase 1 note) — **it works. That risk is closed.**
- **All three service roots: 200.** Entity sets enumerable.
- **Standard S/4 entity sets exist and respond 200** — the best-effort guesses were RIGHT, so the standard
  API shape holds (no Z-wrapper needed): `A_MatlStkInAcctMod` (+ `$filter=Material eq …` accepted),
  `A_Product('…')` **with `$expand=to_Valuation` accepted → moving price is reachable via API_PRODUCT_SRV**,
  and `A_MaterialDocumentItem` **with `$filter=PurchaseOrder eq '4610002790'/'4610002947'` accepted (200)**
  → the GR movement type is inside those two payloads, readable without posting.
- **CSRF write handshake WORKS:** `x-csrf-token` returned **YES**, **2** `set-cookie` headers. OData writes
  are viable; the RISKS §3 "[VERIFY if REST materializes]" item is settled.
- **Container egress WORKS:** the same probe from inside `cmms-backend` returned **401** (= reached SAP and
  was auth-rejected, exactly as designed with no creds passed). The classic container-DNS landmine
  (RISKS §1) **is not present on TYJ's server.**
- ⏳ **Outstanding from this session:** the captured files (`sap-recon-20260724-165501/`) are still ON TYJ's
  server — the `tar` step failed because the runbook used a literal `<timestamp>` placeholder (shell
  redirection); runbook corrected. Next VPN connection: tar + scp the archive back, then the payloads settle
  the OData property mapping, the GR movement type, the cancel function, and the OI-04 header field.

RESULT — 24 Jul 2026, **Session-1 payloads ANALYSED** (archive pulled to the owner's Mac and unpacked;
everything below is read from the actual JSON/EDMX, not inferred). System **S4Q, sap-client 200**.

**A. GR MOVEMENT TYPE = 101 — CONFIRMED from a real posted document (closes OI-02 GR half).**
Read from `A_MaterialDocumentItem` filtered on PO 4610002790:
`MaterialDocument 5000264698 / year 2026 / item 1`, `Material 5AS13CS00001`, `Plant SG20`,
`StorageLocation 5009`, **`GoodsMovementType 101`**, **`GoodsMovementRefDocType B`** (= PO reference),
`PurchaseOrder 4610002790`, `PurchaseOrderItem 10`, `QuantityInEntryUnit 30`, `EntryUnit EA`.
⚠️ `PurchaseOrderItem` comes back as **`10`, NOT zero-padded `00010`** — normalise on this, not on the
padded form TYJ's email used. **Promote GR 101 to CONFIRMED in `movement-types.ts`.**
⚠️ **PO 4610002947 has ZERO material documents** — nothing received against it yet, so it is the CLEAN
target for our test GR. PO 4610002790 is partially received (30 of the 60 ordered).

**B. REVERSAL = the cancellation path EXISTS — decision 8 was right (closes the reversal question).**
`API_MATERIAL_DOCUMENT_SRV` exposes FunctionImports **`Cancel`** (POST → `A_MaterialDocumentHeaderType`)
and **`CancelItem`** (POST → `A_MaterialDocumentItemType`). **No movement type is needed** — which is
almost certainly why TYJ never sent one across four exchanges. Cancellation is verifiable by read-back:
the item carries `GoodsMovementIsCancelled`, `ReversedMaterialDocument`, `ReversedMaterialDocumentYear`,
`ReversedMaterialDocumentItem`. Build the reversal hook against `Cancel`.

**C. OI-04 reference field — SOLVED, self-serve.** Header carries `MaterialDocumentHeaderText` and
`ReferenceDocument`; the item carries `MaterialDocumentItemText`. All are returned on read, so the
`unknown`-outcome reconcile design (RULES §8) works: write the FMMS transaction id into
`MaterialDocumentHeaderText`, read it back to resolve a dropped-after-post case. Tell TYJ what we write
there during the test session.

**D. MOVING PRICE — reachable, but TYJ's field name needs confirming (do NOT silently "correct" it).**
`$expand=to_Valuation` on `A_Product` works. For `5AS00ADT0000001`: `A_ProductValuation` returns
**`MovingAveragePrice 206.10`**, `Currency SGD`, **`PriceUnitQty 1`**, `InventoryValuationProcedure V`
(= moving average), `ValuationArea SG20`, `ValuationClass SP01`, `StandardPrice 0.00`.
⚠️ TYJ's mapping said **`MBEW-VJVER`**, which is the **prior-year** price; the field carrying a real
current value here is `MovingAveragePrice` (= `MBEW-VERPR`). Implementation note (c) anticipated exactly
this. **Use `MovingAveragePrice` and confirm with TYJ** — this is now a real question for them, not a
guess. ⚠️ Also honour **`PriceUnitQty`**: value = qty × price ÷ PriceUnitQty (it is 1 here, but must not
be hard-coded).

**E. VERIFIED OData property mapping (replaces the SAP table-field names for implementation).**

| FMMS field | TYJ's SAP name | VERIFIED OData property |
|---|---|---|
| Material Code | `MARD-MATNR` | `A_MatlStkInAcctMod.Material` |
| Plant | `MARD-WERKS` | `.Plant` |
| Storage Location | `MARD-LGORT` | `.StorageLocation` |
| Base Unit of Measure | `MARA-MEINS` | `.MaterialBaseUnit` (product: `BaseUnit`) |
| Unrestricted QTY | `MARD-LABST` | `.MatlWrhsStkQtyInMatlBaseUnit` where **`InventoryStockType = '01'`** |
| Unit price (Moving) | `MBEW-VJVER` | `A_ProductValuation.MovingAveragePrice` ⚠️ see D |
| Value Unrestricted | computed | qty × `MovingAveragePrice` ÷ `PriceUnitQty` |
| Material Description | `MAKT-MAKTX` | ❌ **NOT captured** — needs `A_Product?$expand=to_Description` |
| Storage Loc Description | `T001L-LGOBE` | ❌ **NOT in either service** — needs another source; raise with TYJ |

Stock entity sets: `A_MaterialStock` and **`A_MatlStkInAcctMod`** (the one we read; 14 properties incl.
`Batch`, `InventoryStockType`, `InventorySpecialStockType`).

**F. OPEN / TO VERIFY next session (do not treat as settled):**
- ⚠️ **Unrestricted-vs-blocked semantics.** TYJ's 17 Jul snapshot said N95 `5AS13CS00026` = unrestricted
  **1.000** + blocked **1.000**. Live read returns **ONE row: `InventoryStockType '01'`, qty 2.00000 BOX**.
  Either the blocked unit was released between 17 and 24 Jul, or this entity set does not surface blocked
  stock as a separate row. **Our read scope is unrestricted only, so confirm how blocked/QI stock appears
  before trusting any quantity.** Query `A_MaterialStock` and an explicit `InventoryStockType` filter next time.
- **Batch-managed stock EXISTS in the wider system** — the unfiltered sample returned plant SG90 rows with
  populated `Batch` (e.g. `003668`). TYJ said "no batch-managed materials", which holds for the POC
  material (`IsBatchManagementRequired False`) but NOT for the system at large. Matters at production stage.
- Material description + storage-location description sources (row E above).
- Posting periods / QAS refresh — unchanged, surfaces at the first write.

UPDATE — 25 Jul 2026: **TYJ's ANNOTATED QUESTION SHEET received** (owner relayed; TYJ highlighted answers
inline on our §7/§8 question list). This is a **different document** from the 17 Jul email and carries
answers we did not have. Recorded verbatim before any code (RULES §18):
- **Match key — CONFIRMED.** SAP `Material` ↔ FMMS `Material Code` as the unique key. They also point at
  `API_PRODUCT_SRV` for it.
- **Department data — CONFIRMED, and it is a POST-POC activity:** "TYJ will enter the exact department
  data in FMMS after the POC, matched to SAP storage locations." → for the POC the Sloc→department map is
  **ours to configure**, not theirs to supply. Do not block on it.
- **Approval step — "For POC, pls keep current approval step."** Confirms decision 5; FMMS approval stays
  in front of any SAP posting.
- **Read filtering — "Yes. Please use API Filter."** ⚠️ An explicit client instruction that FMMS must NOT
  pull the whole catalogue. This settles the sync-scope question: filter to the agreed scope.
- **Multi-storage-location — "Show both storage location for different storage location."** Separate rows
  per storage location, never summed. Consistent with the 11-part composite key found in `$metadata`.
- **Payload field list — "Please reference API reference from SAP."** Confirms again that no field list is
  coming; we build from the metadata we captured.
- **Success/failure — "API can return result."** Consistent with the material-document number return.
- **Batch — "No Batch managed."** ⚠️ True for the POC materials (`IsBatchManagementRequired False`), but
  our recon found **populated `Batch` values in plant SG90**. The promise holds only INSIDE the POC scope
  — another reason the sync stays filtered.
- **Reversal — "We will provide reversal movement type"** + use `API_MATERIAL_DOCUMENT_SRV`. ⚠️ **This
  conflicts with what the service actually exposes:** `Cancel` / `CancelItem` FunctionImports need **no**
  movement type (RESULT §B). Keep BOTH paths configurable — cancellation-first per decision 8, with
  reversal-movement posting as a config-selectable fallback if they insist. Do not hard-code either.
  Sandbox reversal during the POC: **"Yes"** (permitted).
- **Duplicate-post reference field — NOT answered again.** They replied "SAP will response immediately
  whether success or fail", which does not address the drop-after-post case (third time). Irrelevant now:
  **we solved it ourselves** — `MaterialDocumentHeaderText` (RESULT §C).
- **Latency — "should not have long latency. Same network less than 5ms."** Matches our measured
  1.6–2.9 ms ping. Tune steady-state timeouts accordingly, but keep a generous FIRST-call allowance
  (RISKS §1 sandbox warm-up is still real).
- **Auth — "Basic authentication of username and password of SAP login."** Unchanged.
- Their POC stock table has **three** columns — Unrestricted / Blocked / **Quality Inspection** — which
  sharpens the N95 discrepancy in RESULT §F: read all `InventoryStockType` values so we can see how
  blocked/QI actually surface, and report on unrestricted only.

DECISIONS — 25 Jul 2026 (owner, for `PHASE0_PLAN.md`): sync scope = **plant SG20 + Sloc 5009, all
materials, env-configurable**; Sloc→department = **one env-configured FMMS department** (5009 → default
`ASRS`, per "ASRS SP" — owner to confirm the exact FMMS department name; it is config, not code); stock
types = **sync all, display unrestricted by default** with a filter; FMMS linkage = **display-only, no
seeding of client data**; material descriptions = **fetch via `to_Description` with graceful fallback**;
flag = **ON in the TYJ build** with a runtime off-switch; the `NEXT_PUBLIC_SERVER_URL=localhost` media
landmine = **fixed in the same build**.

RESULT — 27 Jul 2026: **FIRST LIVE DEPLOYMENT ON TYJ'S SERVER. The SAP read path is PROVEN against
real SAP**, not a mock. Deployed to `fmms@10.65.28.101` (`~/cmms-deployment`), app on `:3000`, owner-run
over VPN. Observed in the browser, not inferred:
- **`$expand=to_Description` WORKS.** Descriptions render for every row ("3M-5N11 N95 Particulate Filter
  10pcs", "28231449 (Inrterface Adapter USM21A)"). This was UNVERIFIED and designed to fail soft to bare
  material codes. It does not need to. **Close that risk.**
- **Moving price WORKS and the value is exact.** `5AS00ADT0000001` → **206.10 SGD**, identical to the
  24 Jul recon. `A_ProductValuation.MovingAveragePrice` is confirmed correct in situ (RESULT §D).
- **Every POC quantity matches TYJ's 17 Jul snapshot** — 1, 2, 30, 50, 22, 15, 15, 1, 2, 30 PC. Zero
  discrepancies. The mapping and the unit handling are right.
- **Scope filter holds on real data**: every row SG20/5009, **no SG90**.
- ⚠️ **SG20/5009 contains 967 materials, not 11.** The 11 were TYJ's nominated POC subset, not the
  contents of the storage location. The `$filter` is correct; the volume is 88× what the module was
  built against. **Ask TYJ whether the page should show all 967 or only the nominated set.**
- ⚠️ **Sync is slow at this volume — by design, not a defect.** Enrichment chunks at 20 materials with
  `minSpacingMs` 200 / `maxConcurrent` 2, so 967 materials ≈ 49 valuation + 49 description calls
  sequentially: 1–3 minutes. It completes and reports counts by toast. The deferred "make the sync
  endpoint async" item (`PHASE0_PLAN`) is what bites here. Raise `SAP_MAX_CONCURRENT` / lower
  `SAP_MIN_SPACING_MS` only with TYJ's agreement on load.
- **N95 `5AS13CS00026` — the open data question (RESULT §F) now has a consistent answer**: live read
  returns **ONE row, Unrestricted, 2.00000 BOX, 54.00 SGD**. Identical to the 24 Jul recon. TYJ's 17 Jul
  sheet said unrestricted 1.000 + blocked 1.000. Across the whole 967-row set **every** row is stock type
  01 — not one blocked or QI row anywhere. Two readings remain and we cannot separate them from our side:
  the blocked unit was released before 24 Jul, or this entity set does not surface blocked/QI stock at
  all. **Still a question for TYJ — do not present quantities as covering blocked/QI stock until they
  answer.**
- **Non-SAP regression check passed on their data**: stock approval `PUT .../status` → 200 with
  `inventoryUpdate {success:true, totalUpdated:1, totalFailed:0}`, i.e. the atomic
  `session.withTransaction()` path ran on TYJ's live database. Media upload and display work. Their data
  intact: 19 employees / 96 assets / 15 parts / 367 tickets.
- ⚠️ **Their MongoDB was STANDALONE and had to be converted to a single-node replica set** before this
  build could work — the atomic approval throws on standalone. Conversion preserved all data. Their
  MongoDB was also published on `0.0.0.0:27017` with **no authentication** for 3 months; now bound to
  `127.0.0.1`. Both fixed 27 Jul.

RESULT — 28 Jul 2026: **THE WRITE PATH IS PROVEN. FMMS HAS POSTED REAL GOODS MOVEMENTS INTO TYJ'S
SAP.** Both against plant SG20 / storage location 5009, material `5AS13CS00001`, quantity 1:

| Movement | Material document |
|---|---|
| Goods Issue (201, cost centre 20811401) / Goods Receipt (101, PO 4610002790 item 10) | **5000275983 / 2026** and **4900534088 / 2026** |

Annexure E **IT-09 and IT-10 are satisfied**. ✅ **IT-11 followed on 6 Aug 2026 — see the RESULT
entry below. All three write acceptance tests are now proven live.**
⚠️ The two numbers in the table above are listed GI-then-GR and that ordering is **wrong**: `49*` is
the issue and `50*` is the receipt (settled 6 Aug from FMMS's own records — see the RESULT).

⚠️ **The bug that blocked the first attempt, so it is never repeated: `$format=json` on the POST.**
OData V2 forbids **system query options on a create**, and TYJ's Gateway rejected every posting
before it read the payload — `"The Data Services Request contains SystemQueryOptions that are not
allowed for this Request Type"`. It was copied from the GET path, where it is correct. **Never put a
`$`-prefixed parameter on a POST.** `dev/sap-mock/server.js` now rejects one exactly as Gateway does,
so the mock can no longer pass something live SAP refuses.

⚠️ Second lesson, same incident: the failure originally read only `odata: SAP rejected the posting`
because `sapLastError` stored our error CATEGORY, not `SapError.detail`, which holds SAP's own
sentence. Both the transaction record and `sap_integration_log` now store SAP's text. A diagnosis
that should have taken one minute took a probe round trip.

✅ Also confirmed by this run: `GOODS_MOVEMENT_CODE_ISSUE '03'` and `GOODS_MOVEMENT_CODE_RECEIPT '01'`
were SAP-standard guesses, never stated by TYJ and never read back from a document. **Both are now
CONFIRMED empirically** — the postings succeeded with them. Update the comments in
`lib/sap/movement-types.ts`. Posting dates are NOT required: neither payload sent `PostingDate` or
`DocumentDate` and SAP defaulted them.

RESULT — 2 Aug 2026: **POSTING PERIOD 08/2026 IS CLOSED — both POC postings refused. Not a code
defect; the payloads were correct.** Deployed build re-tested on TYJ's server after the 2 Aug release:

```
ST26080001  issue    material 5AS13CS00001, SG20/5009, EA, qty 1                       -> failed
ST26080002  receipt  same + PurchaseOrder 4610002790, PurchaseOrderItem 10             -> failed
both: httpStatus 400, errorKind 'odata', endpoint API_MATERIAL_DOCUMENT_SRV/A_MaterialDocumentHeader
      'odata: Posting only possible in periods 2026/07 and 2026/06 in company code SG20'
same log window: fetchStock ok:true ~1s  -> THE READ PATH IS UNAFFECTED
```

This is the D14–D16 item that was **deliberately not chased** (owner ruling 19 Jul): *"a closed period
announces itself as the first failed test posting."* It did, exactly. The 28 Jul postings succeeded
because 28 Jul fell in period 07.

Two ways out, and the choice is TYJ's: (a) they open **08/2026 for company code SG20** — asked in
`EMAIL_POSTING_PERIOD_AUG.md`, August only, since the demo window closes 31 Aug; or (b) we send an
explicit `PostingDate` inside an open period, which is a code change **and** back-dating in their
system, so it needs their agreement rather than ours. Prefer (a).
⚠️ Note for production: we send no `PostingDate`, so SAP stamps today. Any month boundary reopens this.

⚠️ **Two FMMS defects this exposed, both fixed the same day** (the SAP call itself was correct):
1. `app/api/stock-transactions/[id]/sap/route.ts` returned a hardcoded `success: true`, so a refused
   posting came back **HTTP 200 + success** and the operator saw a GREEN toast over a failure. Now
   `success: !failed` with **422** — `unknown` is deliberately still a success, because reporting it
   as an error invites the retry that double-posts (RULES §8).
2. `post-transaction.ts` composed its message from `sapError.message` — our own CATEGORY label, the
   literal `'SAP rejected the posting'` — producing *"SAP rejected the posting: SAP rejected the
   posting"* and discarding SAP's sentence. Now `describeError(sapError)`, the same helper the record
   uses, so the toast and `sapLastError` finally say the same thing.
   This is the 28 Jul lesson (store SAP's text, not our category) recurring one layer up, in the
   response instead of the record.
   **Verified against `dev/sap-mock` in `post-reject` mode:** before = 200/`success:true`/doubled
   message; after = **422 / `success:false` / SAP's own sentence, identical to `sapLastError`**.

RESULT — 6 Aug 2026: **IT-11 REVERSAL IS PROVEN LIVE. THE ANNEXURE E WRITE SET IS NOW COMPLETE
(IT-09, IT-10, IT-11).** Owner-run against TYJ's real SAP after the 6 Aug frontend deploy.

```
transaction   ST26080003  (Stock Issue, "GI SAP write test by Vone automation team", qty 1)
material      5AS13CS00001 · plant SG20 · storage location 5009
original      material document 4900534090 / 2026     <- PRESERVED, never overwritten
reversal      material document 4900534094 / 2026     <- returned by SAP's Cancel FunctionImport
FMMS state    status 'cancelled' · sapReversalStatus 'reversed' · sapLastError null
audit row     sap_integration_log: correlationId ST26080003 · operation cancelMaterialDocument
              ok true · errorKind null · durationMs 2199 · requestSummary 'reversal 4900534094'
              createdAt 2026-08-06T18:27:06.528Z   (= 7 Aug 02:27 SGT)
```

How it was driven: **cancelling the FMMS transaction is the trigger** — Inventory Transaction →
ST26080003 → Update Status → Cancelled. There is no separate "reverse" button, by design: SAP is
reversed because FMMS was reversed (see the guard added 6 Aug, §3 decision 8 note below).
No FMMS stock moved — `partSource: 'sap'` transactions hold no local part quantity, so
`status/route.ts` skips `reverseInventoryForTransaction` entirely.

✅ **`Cancel` needs no movement type, no `PostingDate` and no `$` query option — confirmed live.**
Decision 8 (cancellation-first) is now empirically correct, not just metadata-derived. TYJ's
"we will provide reversal movement type" was never needed.
⚠️ The reversal is **itself a posting** and SAP stamps it TODAY. It succeeded because 08/2026 was
open. **Every month boundary can close this again**, for reversals exactly as for postings.

🔴 **GI/GR DOCUMENT-NUMBER PREFIXES — SETTLED 6 Aug, read from FMMS's own records.**
The 28 Jul entry below lists the two documents in the order "Goods Issue / Goods Receipt", which
reads as GI = 5000275983. **That is WRONG.** Queried on their server:

```
transactionType 'issue'    ST26070004 -> 4900534088     ST26080001 -> 4900534091
                           ST26080003 -> 4900534090
transactionType 'receipt'  ST26070005 -> 5000275983     ST26080002 -> 5000275993
```

**`49*` = goods issue, `50*` = goods receipt.** The older field notes were right and the ordering in
the 28 Jul table is misleading — the ambiguity `HANDOFF` §12.10 flagged as unverified is now closed.

ℹ️ Same query confirmed **ST26080001 and ST26080002 — the two that failed on 2 Aug with the closed
period — have since posted successfully** (4900534091 and 5000275993). SAP write in production is
corroborated by their own records, not just by the owner's report.

⚠️ Minor logging gap seen in the row above, not worth a fix on its own: `httpStatus` is `null` on a
SUCCESSFUL SAP call (only the error path sets it, from `SapError.httpStatus`), and `responseSummary`
is declared in the model but never written by `writeLog`.

RESULT — 18 Aug 2026: **VENDOR REFERENCE ON GOODS RECEIPT IS LIVE.** TYJ asked (6 Aug) that the
vendor's delivery note or invoice number be captured and fed back into SAP for their AP team. Their
SAP team named the target field themselves: **Table MSEG, field `XBLNR_MKPF` ("Reference")** — i.e.
`MKPF-XBLNR`, which is the header property **`ReferenceDocument`** already recorded in RESULT §C.
One field, either document ("the user only needs to enter one of the documents").

```
ST26080019  receipt · SAP parts · 5AS13CS00001 · SG20/5009 · qty 1
            PO 4610002790 line 10 · reference "DN-TEST-080"
  -> material document 5000276001 / 2026 · sapPostStatus posted · sapLastError null
     audit: postGoodsReceipt · ok true · errorKind null · 1865ms · 2026-08-18T11:19:00.144Z
```

✅ **`ReferenceDocument` is accepted by TYJ's live SAP on a goods receipt.** It is sent on the
HEADER, only for receipts, and only when non-empty. `buildGoodsIssue` is untouched.
🔴 **`MaterialDocumentHeaderText` is unchanged** — it still carries the FMMS transaction number and
remains the reconcile key (RULES §8). Two distinct fields; never write one into the other.

⚠️ **"Mandatory in SAP during GR" is a PROCESS rule, not an interface one.** `5000275983/2026` and
`5000275993/2026` posted with no Reference at all, so those two documents carry a blank one.

⚠️ **Length is capped at 16 (`SAP_REFERENCE_MAX_LENGTH`) on SAP-standard grounds — NOT read back
from their metadata.** The code now REFUSES a longer value rather than truncating, so a shorter real
limit surfaces as a clear error instead of silent divergence on the one field AP searches.
**Still to ask TYJ: the true maximum length.**

✅ **19 Aug 2026 — TYJ INFORMED. The email was SENT** covering this feature (material document
`5000276001/2026`, reference `DN-TEST-080`, 16-character cap) and the FMMS account issued to their
SAP contact. Draft retained at `docs/sap-integration/EMAIL_VENDOR_REFERENCE_AND_ACCOUNT.md`.
⚠️ **The two open questions below were DELIBERATELY LEFT OUT of that email** on the owner's
instruction — they remain unanswered and must be asked separately.

⏳ **Still to confirm with TYJ: that the value is visible in the Reference field of
`5000276001/2026`.** The posting succeeded with the property present and Gateway rejects unknown
properties, so it almost certainly landed — but payload-accepted and stored-in-XBLNR are different
claims. Full detail, review findings and release state: `HANDOFF.md` §14.8.

PENDING (record answers HERE when they arrive, one line each, dated):
- [x] Endpoint URLs / host / port / TLS — 15 Jul, see UPDATE (HTTP :8000, no cert)
- [x] Read service — 15 Jul: standard OData `API_MATERIAL_STOCK_SRV`, not a Z wrapper
- [x] Credentials + auth mechanism — 15 Jul: Basic auth, service user (password kept out of this repo)
- [x] Vendor delivery note / invoice reference — **built, proven live 18 Aug (`5000276001/2026`),
      and TYJ informed by email 19 Aug.** Open: their confirmation that the value displays in the
      Reference field, and the field's true maximum length (we cap at 16 and REFUSE longer)
- [ ] Sample payloads — TYJ will not send any; validate against SAP's published specs + live QAS in Phase 2
- [x] Read field list — 17 Jul: FMMS↔SAP mapping table supplied (see UPDATE; OData property mapping
      still ours to derive from `$metadata` in Phase 1)
- [x] Test materials — 17 Jul: 11 POC materials in SG20/5009 with stock snapshot (see UPDATE).
      "Confirmed postable" still needs the first VPN smoke (RISKS §6 — existing ≠ postable)
- [ ] Posting periods open; QAS refresh schedule; posting limits (D14–D16) — STILL OPEN.
      **Deliberately NOT chased yet** (owner ruling 19 Jul): handled once VPN access exists — a closed
      period announces itself as the first failed test posting
- [x] GI account assignment — 17 Jul: **cost centre 20811401** (SG20/5009, movement type 201, POC)
- [x] GI movement type — 17 Jul: **201 confirmed in writing** for this flow
- [x] GR with-or-without-PO — 17 Jul: **PO-referenced**; test POs 4610002790 (item 10 = POC material)
      and 4610002947 (items 10–70, non-POC materials) — see UPDATE
- [x] GR movement type — **CONFIRMED 101, 24 Jul**, read from real posted document 5000264698/2026 on
      PO 4610002790 (`GoodsMovementType 101`, `GoodsMovementRefDocType B`). See RESULT §A. The empirical
      approach worked exactly as the chase-email rationale predicted — no client answer was needed.
      Promote to CONFIRMED in `movement-types.ts`
- [x] Reversal method — **SETTLED 24 Jul: cancellation, no movement type needed.**
      `API_MATERIAL_DOCUMENT_SRV` exposes `Cancel` + `CancelItem` FunctionImports (POST). Decision 8
      (cancellation-first) is confirmed correct. This also explains why the reversal movement type never
      arrived across four exchanges — their process does not need one. See RESULT §B
- [x] OI-04 header/reference field — **SOLVED 24 Jul**: header exposes `MaterialDocumentHeaderText` and
      `ReferenceDocument`; item exposes `MaterialDocumentItemText`. All returned on read, so the
      unknown-outcome reconcile (RULES §8) is implementable. Write the FMMS transaction id into
      `MaterialDocumentHeaderText`; tell TYJ during the test session. See RESULT §C
- [ ] Exact evaluation window dates (drives the demo lock date) — STILL OPEN (the mismatch is RESOLVED
      19 Jul: two-stage model, the lock applies to the demo stage). **Deliberately NOT chased yet** —
      owner ruling 19 Jul: raise it after VPN access is restored, together with posting periods
- [ ] OI-06 ruling: what FMMS does with Transfer/Adjustment/Scrap on SAP-managed parts (see 18 Jul
      UPDATE — divergence is silent without this; owner + client decision) — STILL OPEN for
      PRODUCTION. 19 Jul demo stance decided: soft warning on those forms (§3 decision 9)
- [ ] OI-07 full plant/storage-location list at go-live — STILL OPEN (POC scope = SG20/5009 only)

## 3. Architecture decisions (made — owner can veto)

1. **Connector lives in the Next.js tier** (`lib/sap/`), NOT Express. Rationale: parts and stock-transactions are Next-direct-to-Mongo (PLAYBOOK §3); putting SAP calls in Express would force the proxy pattern onto modules that don't use it. Express is untouched.
2. **All SAP calls are server-side.** Nothing SAP-related in browser code, stores, or `NEXT_PUBLIC_*` env.
3. **Adapter interface first, protocol second.** `lib/sap/types.ts` defines `SapClient { fetchStock(filters): SapStockRow[]; postGoodsMovement(req): SapPostResult }`. ⚠️ **The implementation behind it is OData V2, NOT SOAP** (15 Jul supersession, §2) — and Annexure E §12.3 has now put **BAPI/RFC contractually OUT OF SCOPE**, so a SOAP/RFC client must not be written. If TYJ ever changes transport again, only the adapter changes.
4. **Feature flag** `SAP_INTEGRATION_ENABLED` (server env, default OFF). With the flag off or SAP unreachable, FMMS behaves exactly as today — the demo must never brick the base app.
5. **Write path is record-and-retry, not block-and-rollback.** NOTE (changed 2026-07-10): the Mongo side of approval is now ATOMIC — inventory changes + the status flip commit together in one transaction (`app/api/stock-transactions/[id]/status/route.ts`), so an insufficient-stock/partial failure rolls the whole approval back and leaves it `pending`. SAP posting still follows record-and-retry, but sits AFTER that Mongo transaction commits (outside it): attempt the SAP post; on failure mark `sapPostStatus: 'failed'` with the error, surface it in the UI, allow manual retry. A SAP failure must never roll back the already-committed Mongo approval, and the SAP post must never run inside the Mongo transaction. Approval UX is never blocked by SAP.
6. **Timeout on write = UNKNOWN, not failed.** A timed-out post may still have posted in SAP. Mark `sapPostStatus: 'unknown'`, and reconcile by read-back (or TYJ confirmation) before any retry. Never blind-retry a write.
7. **Movement types are configuration, never code (owner ruling, 19 Jul).** One constants module in `lib/sap/` (`movement-types.ts`) holds every movement type/code, each marked `CONFIRMED` or `UNCONFIRMED`. Seed: GI = **201 CONFIRMED** (TYJ in writing, 17 Jul); GR = **101 UNCONFIRMED** (June verbal + SAP standard for PO receipts — never confirmed for this flow). The client gates on it: an `UNCONFIRMED` value may post to the MOCK only — attempting a live QAS post with one must throw. No movement-type literal appears anywhere outside that module.
8. **Reversal is designed cancellation-first (owner ruling, 19 Jul).** Primary path: cancel the material document by document number + year — no movement type needed, SAP derives it (TYJ's own wording, "reversed and cancelled" via the same service, points here, and likely explains why the reversal movement type never arrives). Fallback path: reversal-movement posting, only if TYJ says that is their process (then the types land in the constants module as CONFIRMED). The chase email asks which. Phase 3's reversal hook builds against the cancellation interface.
9. **OI-06 demo stance = soft warning (owner ruling, 19 Jul).** Transfer/Adjustment/Scrap keep working unchanged in the demo; their forms show a short notice when the part is SAP-mirrored ("this change stays in FMMS and will be overwritten at the next SAP refresh"). The production behaviour (block / warn / quantity split) remains TYJ's OI-06 decision — do not pre-empt it.

## 4. Code touchpoints (verified 7 Jul 2026)

| What | Where |
|---|---|
| Part model (`materialCode` at line 7; required, **not unique** yet) | `models/Part.ts` |
| Approval flow — inventory + status flipped ATOMICALLY in one Mongo transaction (the `isApplying` branch of the PUT handler). **SAP posting hook goes AFTER that `session.withTransaction(...)` succeeds**, outside it (record-and-retry — never inside, or a SAP failure would roll back a committed goods movement's Mongo side). | `app/api/stock-transactions/[id]/status/route.ts` |
| Live inventory path — `applyInventoryForTransaction` (was `processEnhancedInventoryUpdates` in the now-DELETED `lib/inventory-service.ts`) | `lib/inventory-db.ts` |
| StockTransaction schema (defined inline in the status route + `types/stock-transaction.ts`) | see PLAYBOOK §3 chained-flow warning |
| Browser HTTP layer (all UI calls go through this) | `lib/api.ts` |

Schema additions (all optional fields — no migration of existing data):
- `Part`: `sapPlant?`, `sapLastSyncAt?`, `sapUnrestrictedQty?`, `sapStockValue?`, `sapCurrency?`, `sapBaseUom?`
- `StockTransaction`: `sapPostStatus?: 'pending'|'posted'|'failed'|'unknown'|'skipped'`, `sapMaterialDocumentNumber?`, `sapMaterialDocumentYear?`, `sapPostAttempts?`, `sapLastError?`, `sapIdempotencyKey?`, `sapPurchaseOrderItem?` (GR is PO-referenced per 17 Jul — the payload needs PO number + line item; `purchaseOrderNumber` already exists at `models/StockTransaction.ts:118`, the line item does not)
- New collection `sap_integration_log`: every request/response (sanitized), keyed by correlation id = FMMS transaction id.
- Unique index on `Part.materialCode`: **owner decision** — existing client data may contain duplicates; check first (`db.parts.aggregate` group-by count), report, and only then ask.

## 5. Phases

Each phase ends with its "Done looks like" demonstrated, not asserted. Do not start a phase with the previous one unverified.

### Phase 0 — Build-ahead (no client details needed) — ~2–3 days
> ✅ **DETAILED PLAN NOW EXISTS: `docs/sap-integration/PHASE0_PLAN.md` (25 Jul) — build from THAT file.**
> It supersedes the summary below with owner-answered decisions and the real payload shapes from
> Session 1: SAP stock lands in a **standalone `/sap-parts` module** backed by a **Mongo mirror**
> (`sap_stock_rows`, keyed on SAP's **11-part composite key**), not merged into `/parts`; viewing is open
> to all authenticated users while **Refresh is admin-only**; the demo lock is **excluded** from Phase 0.
> The items below remain accurate as scope; PHASE0_PLAN.md carries the caching/invalidation, rate-limiting,
> validation, security and build-order detail.
> ⚠️ Root `node_modules` was EMPTY when this line was written; it is **restored** as of 23 Jul.
1. `lib/sap/` skeleton: `types.ts` (adapter interface + domain types), `client.ts` (factory reading env/flag), **`odata-client.ts`** (stub — NOT `soap-client.ts`; includes the CSRF token-fetch handshake writes require), `material-number.ts` (single normalization helper: trim, uppercase, leading-zero handling — used EVERYWHERE a material code is compared), **`movement-types.ts`** (the CONFIRMED/UNCONFIRMED constants module — §3 decision 7; GI 201 CONFIRMED, GR 101 UNCONFIRMED, live-post gate), `errors.ts` (SapError with user-safe message + raw payload).
2. **Mock SAP server** in `dev/sap-mock/` (Express, runs on :5051, NOT shipped in Docker images): serves canned MB52-style stock rows for the sample materials and accepts GI/GR posts, returning fake sequential material-document numbers; switchable failure modes (period closed, material blocked, timeout, malformed XML) via a header or env. Every integration feature must pass against this mock before any VPN session.
3. Schema fields (incl. `sapPurchaseOrderItem?` — GR is PO-referenced) + `sap_integration_log` collection + posting-status UI elements (badge on transaction rows: Posted ✓ / Failed ✗ retry / Pending) behind the feature flag — **plus the OI-06 soft-warning notice** on the Transfer/Adjustment/Scrap forms for SAP-mirrored parts (§3 decision 9).
4. Demo lock (independent of SAP — build fully in this phase): see `DEMO_LOCK_DESIGN.md`. **CONFIRMED IN SCOPE 19 Jul** — the lock applies to the demo stage (two-stage ruling, banner above). Build the lock now; the lock DATE needs the demo-window dates, which are deliberately not being chased until VPN access exists (§2 PENDING) — so build it date-configurable and set the value when they land.
5. **Done looks like:** with `SAP_INTEGRATION_ENABLED=true` and mock running, parts page shows merged mock-SAP stock; approving an issue transaction writes `sapPostStatus: 'posted'` + a mock document number to Mongo (shown via mongosh output); with the flag off, `npm run build` + full app behavior identical to today.

### Phase 1 — Real adapter (client details arrived) — ~2–3 days
1. Record every answer in §2 PENDING. Update the mock to mirror the REAL payload shapes (the mock must never drift from reality once reality is known).
2. Implement `odata-client.ts` against the live QAS services: `$filter`/`$select` query construction, Basic auth, **the CSRF token fetch + session cookie replay for every write**, `$metadata`-driven field mapping (see RISKS doc for UoM/date/material-number traps), OData error-envelope parsing → `SapError`. ⚠️ `$metadata` retrieval by the technical user is a hard prerequisite and is NOT in Annexure E §8's access list — confirm it before M0 closes.
3. Unit tests for mapping both directions, including the failure samples TYJ provides.
4. **Done looks like:** `npm test`-level proof: real sample payloads from TYJ parse into our types and our generated requests byte-match the agreed samples (modulo credentials).

### Phase 2 — Connectivity on-prem — 1–2 VPN sessions (client-scheduled; days are elapsed, not effort)
1. From the FMMS server: DNS/IP reachability, port open, TLS trust (install TYJ's CA via `NODE_EXTRA_CA_CERTS` in the compose file — NEVER `NODE_TLS_REJECT_UNAUTHORIZED=0`).
2. Smoke read: fetch stock for the sample materials; compare against what TYJ sees in SAP.
3. Smoke write: ONE GI for quantity 1 of one agreed test material, with TYJ's SAP contact on the call confirming the material document in SAP. Then one GR. Then one deliberate failure (their choice) to verify our error surfacing.
4. **Done looks like:** pasted terminal output from the FMMS server of the successful read + both material document numbers + TYJ confirmation, recorded in this file under §2.
5. VPN/SAP sessions are scarce and in Singapore hours — arrive with everything pre-tested against the mock; a session spent debugging code we could have tested locally is a session wasted.

### Phase 3 — End-to-end in FMMS — ~3–5 days
1. Read/display: parts page merge, Refresh button, stale-data indicator (`sapLastSyncAt`), SAP-unreachable fallback to last-synced values with a visible warning.
2. GI on issue approval, GR on receipt approval, wired in `status/route.ts` AFTER the atomic approval transaction (`session.withTransaction` applying `applyInventoryForTransaction` from `lib/inventory-db.ts` + the status flip) COMMITS — outside it, never inside (§3 decision 5). The old reference to `processEnhancedInventoryUpdates` is dead — that function's file was deleted 10 Jul. Idempotency key = transaction id; check `sapPostStatus` before posting (re-approval must not double-post).
3. **Reversal posting** (NEW — contracted by Annexure E §6.3/C1, absent from earlier phase plans): cancelling a posted transaction reverses it in SAP referencing the original Material Document Number, retaining both numbers. Hook point exists and is clean — the `isReversing` branch of `status/route.ts` already reverses inventory atomically. **Design is cancellation-first (§3 decision 8):** primary = cancel the material document by number + year (no movement type needed); fallback = reversal-movement posting if TYJ confirms that is their process. Only the fallback is blocked on a movement type (§2 PENDING / chase email).
4. Failure paths (all demonstrated, per PLAYBOOK §4): SAP down at approval time; SAP rejects (period closed); timeout (→ `unknown` + reconcile); non-`super_admin` user in the right/wrong department; multi-item transaction where item 2 of 3 fails.
4. Retry UI for `failed` posts; `unknown` requires explicit reconcile action, not retry.
5. **Done looks like:** full lifecycle `draft → pending → approved` demonstrated with: FMMS UI state, Mongo `sapPostStatus` + document number (mongosh output), `sap_integration_log` rows, and SAP-side confirmation — for GI, GR, and each failure mode.

### Phase 4 — Test window support (14–21 days, TYJ-driven)
1. Before it starts: change freeze on everything outside `docs/` and bug fixes; deploy runbook updated (`README.docker.md` §SAP); error playbook (RISKS doc §symptom table) shared with the team.
2. During: check `sap_integration_log` + failed-post list at the start of each working day (India hours; TYJ tests in Singapore hours — their morning issues await us). Every TYJ-reported issue gets: log correlation id → RISKS table lookup → fix or documented workaround, same day where possible.
3. Track a simple issues list in `docs/sap-integration/TEST_WINDOW_LOG.md` (create when the window opens): date, reporter, symptom, correlation id, resolution.

### Phase 5 — Lock and handover — 1–2 days
1. Verify lock date matches the agreed window end (§2 PENDING). Test the lock by temporarily issuing a short-dated license on a local stack — never by changing clocks on TYJ's server.
2. On lock day: confirm lock engaged, deliver closing summary to owner (what worked, failure stats from the log, extension mechanics).

## 6. Session ritual for this integration (any model, every session)

1. Read `THINKING.md`, `PLAYBOOK.md`, this file, `RULES.md`. Skim `RISKS_AND_BLOCKERS.md` for the phase you're in.
2. Check §2 PENDING — if new client details arrived in the conversation, record them there FIRST, then code.
3. State "Done looks like" for today's slice before editing.
4. Mock first, VPN second. Never test writes against TYJ's SAP without an agreed test material and TYJ awareness — it's their system, non-prod or not.
5. Update §2/§5 checkboxes as facts land; this file is the single source of truth for integration state. The `.docx` at repo root is client-facing — never write technicals into it.
