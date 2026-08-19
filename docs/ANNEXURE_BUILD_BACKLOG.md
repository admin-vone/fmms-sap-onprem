# Annexure commitments vs build status — the M1 gap register

**INTERNAL. Never send to TYJ.** Owner ruling, 25 Jul 2026: the annexures describe the **M1 target
state**, not today's state, so the documents are **not** being reissued. This register exists so
those commitments are tracked and built rather than discovered at the witnessed acceptance test.

**These commitments are in the version TYJ ALREADY HOLDS** (issued 18 Jul). Verified by diffing the
24 Jul update against the original: every item below appears identically in both, so none of this
was introduced by the update. Annexure C §M1 allows *"5–6 weeks from commencement"* covering
"application stack deployment · TLS · configuration and master data load · encrypted backup,
monitoring and alerting · witnessed restore test · full internal test cycle".

Status key: 🔴 not started 🟠 partial ✅ done

---

## 1. High availability — Annexure C §8.1, Table 18

| Commitment (verbatim) | Reality today | Status |
|---|---|---|
| "Frontend and backend each run **2 replicas**" | 1 of each in `docker-compose.yml` | 🔴 |
| "NGINX removes an unhealthy replica from rotation, so a single container failure is invisible to users" | `nginx.conf` has one upstream server per tier | 🔴 |
| "**Rolling updates** — releases applied one replica at a time with health gating, giving zero-downtime deployment" | Compose has no rolling-update primitive (that is Swarm/K8s) | 🔴 |
| "Graceful shutdown — in-flight requests complete before a container stops" | Express handles SIGTERM/SIGINT (`server/src/index.ts:453,460`) | ✅ |
| "Automatic restart… typically within 60 seconds" | `restart: unless-stopped` on every service | ✅ |
| "An unhealthy container is detected **within 30 seconds**" | interval × retries gives worst case: mongo 75 s, minio 100 s, backend 100 s, frontend 150 s | 🟠 |
| "**Every service** exposes a health endpoint" | nginx has **no** healthcheck; frontend polls `/` not a health route | 🟠 |

**⚠️ Blocker to fix first:** all six services carry `container_name:`. Docker Compose **refuses to
scale a service with a fixed container name**, so the replica work cannot start until those are
removed. Removing them changes how you address containers in ops commands (`docker compose exec
<service>` instead of `docker exec cmms-backend`) — update the runbook at the same time.

**Consequence if not built:** Annexure C §8.3 promises *"Single container failure | RPO 0 | RTO
< 2 min | automatic restart; **other replica serves traffic — no user impact**"*. With one replica
that row is false — a crash is a ~60 s outage, not a transparent failover.

---

## 2. Observability — Annexure C §9, Table 18; Annexure D §6

| Commitment | Reality | Status |
|---|---|---|
| "Prometheus collects metrics, Loki aggregates logs, Grafana provides dashboards, Alertmanager routes alerts to the nominated mailbox" | **Zero** references in `docker-compose.yml` | 🔴 |
| Annexure D handover: "Monitoring / Grafana access — read accounts provisioned for the TYJ team; admin access restricted to nominated IPs" | No Grafana to provision | 🔴 |
| "Backup jobs report success or failure to the monitoring system. A failed or missed backup raises an alert" | Depends on the above | 🔴 |

**Note:** Annexure C §10.1 lists *"Enterprise SIEM / monitoring federation, single sign-on, or
Active Directory integration"* as OUT OF SCOPE — so the commitment is a self-contained stack, not an
integration. That keeps it tractable.

⚠️ Annexure C also warns that Grafana must **not** be exposed on port 3000 (that is the app's own
internal port; editing-spec instruction C8 moved it to 3001). Honour that when adding the service.

---

## 3. Backup & disaster recovery — Annexure C §8.2, Table 19

| Commitment | Reality | Status |
|---|---|---|
| MongoDB compressed `mongodump`, **daily 02:00**, 30-day retention, AES-256 at rest | No backup service exists | 🔴 |
| MongoDB **oplog capture, hourly**, 7-day retention | Not built (feasible — the single-node replica set does have an oplog) | 🔴 |
| MinIO media `mc mirror`, daily incremental, 30-day retention | Not built | 🔴 |
| Config & secrets encrypted archive, on every change, 90 days / 12 versions | Not built | 🔴 |
| "Backup integrity verified by **checksum** after every run" | Not built | 🔴 |
| "Full restore test at go-live (**witnessed by TYJ IT**) and monthly thereafter" | Not done | 🔴 |
| "All backups written to the dedicated `/backup` mount on a **physically separate disk**" | No such mount in compose | 🔴 |
| Backup encryption keys handed to TYJ's nominated custodian at handover | Not applicable yet | 🔴 |

This is the single most consequential group: Annexure C itself states that *"silent backup failure
is the single most dangerous failure mode in any backup design"*. It is also the one item on this
list where the failure mode is **permanent client data loss**, not degraded service.

⚠️ Use `mongodump --out` (folder mode) only. Archive mode once produced an 11 KB "successful" dump
of a full database on this project — see `docs/TYJ_RELEASE_RUNBOOK.md` issue 10.

---

## 4. TLS — Annexure C §6, §5.2, Table 18, TC-03

| Commitment | Reality | Status |
|---|---|---|
| "NGINX terminates **TLS 1.2+**, enforces HTTP→HTTPS redirect, applies security headers" | `nginx.conf` is `listen 80` only; zero TLS directives | 🔴 |
| "Minimum protocol TLS 1.2. TLS 1.3 enabled and preferred. SSLv3, TLS 1.0 and TLS 1.1 disabled" | Not configured | 🔴 |
| "Corporate LAN → FMMS host: only TCP **443** (application) and TCP 80 (redirect only)" | Only :80 published | 🔴 |
| TC-03 acceptance test: "TLS 1.2+ only; weak ciphers rejected; security headers present" | Would fail today | 🔴 |

**Dependency on TYJ:** the certificate comes from the TYJ internal CA (Annexure C prerequisite, due
M0). Cannot complete without it — raise early.

**Correctly scoped and worth preserving:** Annexure C §6 explicitly withdraws the earlier false
claim that FMMS→SAP runs over HTTPS, states the truth (plain HTTP :8000 + Basic auth), and ties it
to risk R-01. That disclosure is accurate — do not "tidy" it away.

---

## 5. Storage sizing depends on image compression that does not exist

Annexure C §4.1 assumes *"Media per work order ~3 images @ **~2 MB**… compressed on upload"* and
§4.4 projects Year-3 media at ~435 GB, total ~643 GB, *"1 TB provides ~35% free at Year 3"*.

**`sharp` is installed in neither `package.json`.** `server/src/routes/media.ts` writes the raw
buffer, and `next.config.mjs` sets `images.unoptimized: true`. `STATE.md` §3 records this as a known
open item ("No image compression — raw originals stored and served").

| Average image size | Year-3 media | Year-3 total | 1 TB data disk |
|---|---|---|---|
| 2 MB (as documented) | 422 GB | ~643 GB | 35% free ✅ |
| 4 MB (typical uncompressed phone photo) | 844 GB | **~1,052 GB** | **over capacity** 🔴 |
| 8 MB | 1,688 GB | **~1,896 GB** | **badly over** 🔴 |

Two ways to close it, and this is an **owner decision, not a build task**:
1. **Implement compression** (sharp → webp, ~1920×1080). Makes the documented number true.
   ⚠️ sharp is a **native addon** — this reopens the ARM64/AMD64 cross-build trap that already cost
   this project days. The amd64 image must be rebuilt and re-verified the same day it lands
   (`TYJ_RELEASE_RUNBOOK.md` §3).
2. **Size the disk at 2 TB** and restate §4.4 at a realistic per-image size.

---

## 6. Container resource limits — Annexure C §4.3, Table 9

**Commitment:** *"Each container is deployed with explicit CPU and memory limits so that no single
service can exhaust the host."*
**Reality:** zero `mem_limit` / `cpus:` / `deploy:` entries in `docker-compose.yml`. 🔴

**⚠️ Table 9 does not add up, and §4.1 explicitly invites TYJ IT to "validate the numbers
independently".** Summing the stated limits:

| | Table 9 total | Recommended host |
|---|---|---|
| vCPU | **11.5** | 8 |
| RAM | **34 GB** | 32 GB |

Over-allocated by 3.5 vCPU and 2 GB, while the text claims it "fits the recommended 8 vCPU / 32 GB
specification with deliberate headroom retained". CPU limits are ceilings so over-subscription is
survivable; **memory limits over-committed risk the OOM killer**, and the table reserves 8 GB it
describes as "never allocated".

### ✅ DECISION (owner, 25 Jul): keep Table 9 as written, raise the server so it fits with room

**Table 9's per-container limits do NOT change.** The recommended server specification goes up
instead, so the allocation fits with genuine headroom rather than being squeezed.

| Resource | Was (Recommended) | **Now (Recommended)** | Table 9 needs | Spare |
|---|---|---|---|---|
| vCPU | 8–12 cores | **12 cores, 2.4 GHz+** | 11.5 | +0.5 on top of the 1.5 already reserved |
| RAM | 32 GB ECC | **48 GB ECC** | 34 GB | +14 GB on top of the 8 GB already reserved |

Everything else in Table 8 is unchanged: 512 GB NVMe RAID 1 for OS, 1 TB NVMe RAID 10 for data,
1 TB separate backup disk, 1 Gbps redundant NIC, UPS-backed dual PSU. The 3-year growth column
(16 cores / 64 GB) already sits above this, so the progression stays coherent.

**The Minimum column keeps its meaning but gains a condition.** 8 vCPU / 32 GB remains viable *only
for a single-replica deployment* — one frontend, one backend, no application-level high
availability. It cannot host Table 9's two-replica allocation. State that explicitly so TYJ is
choosing between "cheaper box, no HA" and "recommended box, HA as designed", rather than discovering
the constraint after purchase.

**Edits required** (Annexure C §4.2, Table 8, page 12):
1. `vCPU | 8 cores | 8–12 cores, 2.4 GHz+ | 16 cores` → `vCPU | 8 cores (single-replica only) | **12 cores, 2.4 GHz+** | 16 cores`
2. `RAM | 32 GB | 32 GB ECC | 64 GB ECC` → `RAM | 32 GB (single-replica only) | **48 GB ECC** | 64 GB ECC`
3. §4.3 intro sentence → *"The allocation below consumes 11.5 of 12 vCPU and 34 GB of 48 GB on the recommended specification, leaving headroom for the host operating system and short-term burst."*
4. Table 9 caption → *"Table 9 - Container resource allocation against the recommended 12 vCPU / 48 GB host"*

⚠️ These are **client-facing numbers in a document already with TYJ**. Per the 25 Jul ruling we are
not reissuing the annexure. Annexure C §4.1 already promises *"Sizing will be recalculated and
re-issued before hardware is committed... A final sizing note is issued at M0"* — so this goes out
as **that M0 sizing note**, which is contractually anticipated and lands before TYJ buys hardware.

**Still to build:** the limits themselves. `docker-compose.yml` has zero `mem_limit` / `cpus:` /
`deploy:` entries, so the sentence *"Each container is deployed with explicit CPU and memory
limits"* is not yet true regardless of which host it runs on.

---

## 7. Audit logging — Annexure C §7.3

**Commitment:** *"Audit trail | User activity logging plus audit logging of **authentication
events, authorisation failures** and privileged data changes."*

| Element | Reality | Status |
|---|---|---|
| User activity logging | `activitylogs` collection, written from 8 files | 🟠 |
| Authentication events | `app/api/auth/login/route.ts` writes **no** log entry | 🔴 |
| Authorisation failures (403) | **Nothing** logs a denied request anywhere | 🔴 |
| Privileged data changes | Partially covered by activity logs | 🟠 |

⚠️ `activitylogs` also has **no model and no indexes** (`PROD_HARDENING_PLAN.md` IDX-1) — it is
written raw and read with a filter + sort, so it is a full collection scan today. Fix the index at
the same time as adding the missing event types.

---

## 8. What is already true — do not spend M1 effort re-proving

- **Performance targets are met with large margin.** §4.1 targets ~25 rps and <400 ms median API at
  20 peak concurrent users. Measured on the production build, 25 Jul: **20 concurrent → p95 49 ms,
  ~950 req/s, zero errors**; 50 concurrent → p95 89 ms. Caveat: measured on the SAP module against a
  small dataset; heavier modules (reports, dashboard) were not load-tested at that concurrency.
- **Single-host SPOF is disclosed honestly** (§8.1 "Honest statement of limitation").
- **The 98% vs 99.5% uptime contradiction between CTC §5 and Annexure B §3 is already flagged** as
  C1 and marked "must be corrected before signature" — that is an owner/contract action, not a build
  task.
- **RPO is correctly split** into contractual (24 h) vs design (≤1 h via hourly oplog).
- **2FA is cleanly out of all five annexures** — verified zero references across A, B, C, D and E.
- **Data sovereignty claim is accurate**: no runtime internet dependency, no client data leaves the
  TYJ network.

---

## 8b. 🔴 Air-gap compliance — OWNER RULING 25 Jul: no internet access in production

**Ruling: the AI features are REMOVED entirely for production. The application runs only on TYJ's
internal network with no outbound internet access.**

This makes Annexure C §3's claims true — *"no outbound dependency on the internet at runtime"* and
*"No client data is transmitted to or stored in any public cloud service"* — but only once
**everything** below is cleared, not just the AI. An audit of runtime code and the built client
bundle found four categories. Two are real outbound fetches; two are not.

### MUST REMOVE — genuine runtime calls to the public internet

| # | What | Where | Why it matters |
|---|---|---|---|
| 1 | **OpenRouter AI calls** — `https://openrouter.ai/api/v1`, free-tier Grok / DeepSeek / Nemotron models | `app/api/ai/asset-analysis/`, `app/api/ai/employee-analysis/` (4 references) | Sends asset **and employee** data to a third-party cloud AI. Free tiers commonly retain and train on submitted data. **Not in Annexure A scope** — zero mentions of AI, analysis, predictive or machine learning in the scope document. Delete the routes, their UI entry points, and the `OPEN_ROUTER_API` / `GEMINI_API_KEY` env wiring |
| 2 | **Login page background image** — `https://quantum-path.vercel.app/_next/static/media/5707839.1bb0c80b.jpg` | `app/login/page.tsx:180` | An external image on the **first screen every user sees**. With no internet it silently fails and the login panel renders blank. Replace with a local asset in `public/`. This one is easy to miss because it is an inline style, not an `<Image>` |

### MUST MIGRATE — external URLs stored as DATA, not code

| # | What | Where | Why it matters |
|---|---|---|---|
| 3 | Legacy image URLs in the database: `res.cloudinary.com` (ticket images) and `images.pexels.com` (asset images) | `tickets.images[]`, `assets.imageSrc` — confirmed present in the real production dataset | These are rows, so no code change removes them. Offline they render broken. Before go-live either re-host them into MinIO/`/media` and rewrite the paths, or clear them. Decide deliberately — silently broken images look like a product defect |

### NOT a problem — verified, no action

| What | Verdict |
|---|---|
| `fonts.googleapis.com`, `use.typekit.net` in the client bundle | **Not fetches.** They appear inside Next.js's own font-optimisation guard: `["https://fonts.googleapis.com/css","https://use.typekit.net/"].some(t => e.props.href.startsWith(t))` — a string comparison against `<link>` tags. The app declares no external fonts and uses no `next/font` remote loader |
| `nextjs.org`, `react.dev`, `radix-ui.com`, `developer.mozilla.org`, `tailwindcss.com`, `scanapp.org`, `bit.ly` | Documentation URLs inside library error messages. Never fetched |
| Next.js telemetry | Already disabled — `NEXT_TELEMETRY_DISABLED=1` in `Dockerfile.frontend` |
| SAP endpoint `tyjs4qapp01.tyjfood.com:8000` | Internal to TYJ, and the only permitted outbound destination per Annexure C §5.2 |

### Verification before go-live

The claim is only credible if it is tested, not reasoned about:

```bash
# 1. no external host in the shipped client bundle
docker run --rm tyjdemomainbnew-frontend sh -c \
  "grep -rhoE 'https://[a-zA-Z0-9.-]+' /app/.next/static | sort -u"

# 2. the real test - run the stack with egress blocked to everything except SAP,
#    then drive login, dashboard, parts, tickets, assets and media upload.
#    Anything that hangs or renders blank is an undeclared dependency.
```

⚠️ **Removing the AI routes is a scope change to a built feature.** Annexure A never listed them, so
nothing contractual is lost — but confirm the AI analysis buttons are removed from the Asset and
Employee screens too, or users get a control that fails with no explanation.

---

## 8c. SAP interface — Annexure E acceptance tests IT-01 … IT-14

Annexure E §13 defines fourteen numbered integration tests. These are the contractual acceptance
criteria for the interface — TYJ signs against them, so they are the definitive "done" list.

| Test | What it proves | Status | Evidence / gap |
|---|---|---|---|
| IT-01 | FMMS host reaches `…:8000`; no firewall block | ✅ | Recon 24 Jul: ping 1.6–2.9 ms, port open on host **and** from inside `cmms-backend` |
| IT-02 | Technical user authenticates; invalid credentials rejected **and logged** | 🟠 | Auth proven (gate returned 200). Rejection logs to `sap_integration_log`; the "and logged" half is built but unproven against a real 401 on QAS |
| IT-03 | `$metadata` retrieved for every service; entity sets resolved | ✅ | All three services returned 200; entity sets and the `Cancel`/`CancelItem` functions read from the EDMX |
| IT-04 | Only SG20 / 5009 returned; **full catalogue not pulled** | ✅ | `buildStockFilter` emits the `$filter`; verified against the mock that SG90 rows never enter the mirror |
| IT-05 | One row per material **+ storage location**; quantities **not summed** | ✅ | The mirror keys on SAP's 11-part composite key, so rows cannot collapse. This is the single most important design decision in the module |
| IT-06 | **FMMS-only fields** (min level, asset link, bin, price, supplier) survive a refresh unchanged | 🔴 | **See the gap note below — this is an architecture question, not a build task** |
| IT-07 | With SAP blocked, mirrored values shown **marked stale with a reason**, not as current | ✅ | Verified: SAP killed mid-session, 20/20 reads still served rows behind a staleness banner |
| IT-08 | Connectivity indicator reflects true state within the configured interval | ✅ | Banner surfaces `isStale`, `circuit`, `credentialsSuspect`, `lastFinishedAt` |
| IT-09 | **Goods Issue** posts; Material Document Number returned, stored, displayed | ✅ | **PROVEN LIVE 28 Jul 2026** against TYJ's SAP: material document **4900534088/2026** (movement 201, cost centre 20811401, SG20/5009, `5AS13CS00001`, qty 1). Stored on the transaction and shown in the SAP panel |
| IT-10 | **Goods Receipt** posts; document number returned, stored, displayed | ✅ | **PROVEN LIVE 28 Jul 2026**: material document **5000275983/2026** (movement 101, PO 4610002790 item 10). Re-proven 5 Aug after the posting period reopened (`5000275993/2026`) |
| IT-11 | **Reversal** posts against the original; both numbers retained | ✅ | **PROVEN LIVE 6 Aug 2026**: `4900534090/2026` cancelled → reversal **`4900534094/2026`**; the original is preserved on the record, which is the "both numbers retained" requirement. `Cancel` needs no movement type. Full record: `HANDOFF.md` §14.3 |
| IT-12 | Business error surfaced verbatim **and** in plain language; **no retry**; FMMS stock not deducted | 🟡 | Built and demonstrated in the field, not formally acceptance-tested. The 2 Aug closed-period rejection surfaced SAP's own sentence end to end after `describeError` replaced our category label; the endpoint now returns 422 + `success:false` (`HANDOFF.md` §12.10) |
| IT-13 | Timeout triggers **bounded** retry with backoff; **no duplicate document** | 🟡 | Outbound guard (concurrency, spacing, circuit breaker, auth-retry cap 1) built; the never-blind-retry rule is enforced — `retry` is refused unless `sapPostStatus === 'failed'`. **Claim-once proven under a real race**: `concurrency-probe` fires 4 simultaneous posts × 5 rounds → exactly 1 document, and the same for cancels. Against the mock, not live SAP |
| IT-14 | Connection dropped after post: FMMS verifies before retry, adopts the existing document or parks for review | 🟡 | **Implemented** — `reconcileTransaction` (`lib/sap/post-transaction.ts:283`) reads the document back by `MaterialDocumentHeaderText` and adopts it; the UI offers Reconcile for `unknown`/`pending` and withholds Retry there. Proven against the mock's `post-timeout` mode; the live drop-after-post case has never occurred |

### ⚠️ IT-06 is an architecture gap, not a missing feature

IT-06 assumes SAP stock **merges into the FMMS part record**, so that FMMS-only fields (minimum
level, linked asset, bin location, supplier) survive a refresh. That was the original PLAN §2 design:
*"FMMS merges SAP fields with FMMS-only fields… keyed by material code."*

**What was built for the demo is a standalone `/sap-parts` module** (owner decision, 25 Jul): the
existing Parts page is untouched, and the link between a SAP material and an FMMS part is
**display-only**. Nothing merges, so nothing can be overwritten — which is why IT-06 currently has
nothing to test.

That was the right call for the demo (zero regression risk to a working page), but **production has
to close it**, because IT-06 is a signed acceptance criterion. Two routes:

1. **Merge into the Parts page for production** — SAP fields become read-only columns on the FMMS
   part; FMMS-only fields stay editable and must survive every sync. This satisfies IT-06 literally
   and needs the `Part.materialCode` unique index decision (IDX-4) settled first, because the merge
   key must be unique.
2. **Keep the modules separate and re-word IT-06** — a change request against Annexure E. Cheaper to
   build, but it is a client-facing scope change, so it goes through the owner, not the code.

**This must be decided before the production build starts.** It changes where SAP data lives.

---

## 8d. What is explicitly OUT of scope — do not build these

Annexure E §12 excludes the following. Recorded here so nobody gold-plates the integration or
"helpfully" adds one during the build:

- Direct read/write of SAP database tables, including custom Z tables (a Z table, if exposed, is
  still consumed through a controlled OData service — never by direct query)
- **BAPI / RFC, IDoc, or file-based integration** — contractually out of scope. Never write a SOAP
  or RFC client
- External middleware (SAP CPI, PI/PO or similar)
- Creating or modifying material master, vendor master or purchase orders in SAP from FMMS
- **Stock Transfer, Adjustment and Scrap postings to SAP** — unless TYJ selects Option B at OI-06,
  which is a change request. The demo stance is a soft warning on those forms (owner decision 9)
- Batch or serial number handling (TYJ confirmed no batch-managed materials — but note our recon
  found batch-managed stock in plant SG90, so this holds only inside the POC scope)
- ABAP development, SAP configuration or SAP authorisation work — stays with TYJ's SAP team
- SAP-initiated push into FMMS (TYJ confirmed SAP does not call FMMS)
- Integration with any system other than SAP S/4HANA
- Migration of historical stock movement history from a legacy system

From Annexure C §10.1, also out of scope: enterprise SIEM / monitoring federation, single sign-on,
Active Directory integration, and procurement of physical hardware, network equipment or storage.

---

## 8e. Decisions register — settled, do not re-litigate

| Date | Decision | Consequence |
|---|---|---|
| 19 Jul | Two-stage engagement: demo handshake now, production under the annexures after | On any doc conflict, ask "which stage?" first |
| 19 Jul | 2FA and multi-language removed from A and C | Verified: zero references across all five annexures |
| 19 Jul | Movement types are configuration, gated CONFIRMED/UNCONFIRMED | `lib/sap/movement-types.ts`; GI 201 and GR 101 both now CONFIRMED |
| 19 Jul | Reversal designed cancellation-first | Vindicated — `Cancel`/`CancelItem` exist and need no movement type |
| 25 Jul | SAP Parts is a **standalone module**, `/parts` untouched | Demo-safe. ⚠️ Production must revisit for IT-06 — see §8c |
| 25 Jul | Viewing SAP stock open to all authenticated users; **refresh admin-only** | Enforced server-side, not just hidden in the UI |
| 25 Jul | Sync scope = plant SG20 + storage location 5009, env-configurable | Honours TYJ's written "use API Filter" instruction |
| 25 Jul | Storage-location→department map is **our** config until TYJ supplies it post-POC | `SAP_SLOC_DEPARTMENT_MAP`, default `5009:ASRS` — **owner to confirm the FMMS department name** |
| 25 Jul | Table 9 unchanged; **server raised to 12 vCPU / 48 GB** | Issued as the M0 sizing note, not an annexure reissue |
| 25 Jul | **AI features removed entirely for production; no internet access** | Makes Annexure C §3 sovereignty claims true — see §8b for the full removal list |
| 25 Jul | Training completion certificates **ARE** issued | Restore in Annexure C; Annexure D already correct |
| 25 Jul | Annexures are **not** being reissued; the gap is a build backlog | This document is the tracker |

---

## 9. Suggested order

1. **Backup + restore test** — the only item whose failure mode is permanent data loss.
2. **TLS** — blocks acceptance test TC-03; needs the TYJ CA certificate, so raise the dependency now.
3. **Resource limits + the Table 9 arithmetic** — cheap, and it decides the hardware TYJ buys.
4. **Observability** — required before backup alerting can be honest.
5. **Replicas + rolling updates** — largest change; remove `container_name` pins first.
6. **Image compression or a 2 TB disk** — owner decision; do it before hardware is committed.
7. **Audit logging of auth events and 403s** — smallest, pairs with the IDX-1 index fix.
