# HANDOFF.md

**Last updated: 19 Aug 2026 (session 21).** Continuation notes for the next session.

🔴 **WHERE WE LEFT OFF — read this paragraph first.**
Session 21 (18–19 Aug) fixed **five owner/TYJ-reported UI defects**, rebuilt both tiers, and the
owner **deployed and confirmed it working**. The headline fix: a stock-transaction validation error
that reported on the **wrong field** — one refinement checked two things and reported both at
`purchaseOrderNumber`, so a blank PO line item put the error under an already-filled field. Also:
the Clear filter button (TYJ-reported), row-click on the transaction table, two new Daily Log
downtime filters, USD→SGD across the app, and required-field asterisks. Full record: **§15**.
Sessions 18–20 are §13–§14 and remain accurate.

✅ **THE CLIENT HAS BEEN TOLD. The email to Hooi Khim was SENT on 19 Aug 2026.** It covers the
vendor delivery-note / invoice feature (material document `5000276001/2026`, reference
`DN-TEST-080`) and her new FMMS account with credentials. Draft kept at
`docs/sap-integration/EMAIL_VENDOR_REFERENCE_AND_ACCOUNT.md`. This bullet replaced one saying the
demo had not started and the client had not been told — **that is now false.**

✅ **All four SAP operations are proven live: read, Goods Issue, Goods Receipt, reversal**
(IT-09/10/11) — plus the vendor reference on a receipt. **Do not re-test any of them**; each run is
a real goods movement in TYJ's system.

✅ **DEPLOYED — 2 Aug (×2), 5 Aug (×2), 6 Aug, 18 Aug, 19 Aug.** Sessions 13–20 were frontend-only;
session 21 rebuilt BOTH tiers (see §15.6 — the backend change is inert, so a frontend-only ship was
also valid). Session-21 artifacts:
`frontend.tar` **`d4a3f4a9…`** · `backend.tar` **`02919505…`**.
⚠️ **The rollback tag the owner used on their box was not reported back — confirm it before relying
on it.** Previous live artifacts preserved on the Mac: `frontend-0818-live.tar` (**`ad12c061…`**,
the 18 Aug build) and `backend-prev.tar` (`c73be71d…`).

⚠️ Still no `PostingDate` is sent, so **every month boundary can close posting** — reversals
included, since a cancellation is itself a posting stamped today. **The demo runs past 31 Aug only
if TYJ opens period 09/2026 for SG20.**

**The next session's job, in order:**
1. **Ask the owner what is next.** The release is deployed, the client has been told, and nothing
   is half-built. There is no queued work on our side.
2. 🔴 **A pre-existing stuck-menu bug is LIVE on their server and was deliberately NOT fixed**
   (§15.5): on `/parts` and the two maintenance tables, any action-menu click leaves the menu open
   over the page with `body { pointer-events: none }`. Measured in a browser, not inferred. It is a
   one-word deletion per handler in three files. **Offer this first.**
3. **Two questions remain open with TYJ** — confirm the Reference field on `5000276001/2026` reads
   `DN-TEST-080`, and its true maximum length (we cap at 16 and refuse longer). **Deliberately left
   out of the 19 Aug email on the owner's instruction**; they are still unanswered.
4. **Do NOT re-test IT-09/10/11 or the vendor reference.** All proven; each re-run is a real write.
5. **Redeploying?** `docs/TYJ_DEPLOY_2026-08-02.md`, proven seven times — but read §15.7 first: two
   of its blocks were stale and have now been corrected. ⚠️ **Preserve the repo-root `frontend.tar`
   before overwriting it** — it is the live artifact, not a leftover. Re-tag the rollback each time.
6. ⚠️ **`trialEndDate` is `2026-08-31T15:59:00Z` (= 31 Aug 23:59 Singapore), for a demo ending
   30 Aug.** It was found at `2026-08-29` on 18 Aug while this file claimed 30 Sep. **Read the real
   value every deploy; no document is authoritative for it** (§14.8).
7. ⚠️ **`FMMS360_SAP_Integration_Implementation_v1.0.docx`** (owner's Desktop, not in the repo)
   still says posting is blocked and IT-11 outstanding. **Both false.** Regenerate before sharing.

---

# 1. GOAL

Deliver FMMS 360 to client TYJ (Tee Yih Jia Food Manufacturing, Singapore) on their on-prem server,
integrated with their SAP S/4HANA 2020 over OData V2.

**Two-stage engagement** (owner ruling, 19 Jul — do not conflate):
- **Stage 1, NOW — the demo handshake.** Demo FMMS ↔ TYJ's SAP QAS sandbox (plant SG20 / storage
  location 5009): prove **read**, then **Goods Issue + Goods Receipt write**, end to end.
- **Stage 2 — production**, under the five signed annexures A–E. Only after the handshake is proven.

**The commercial filter every triage decision is made against (owner, 31 Jul):** TYJ will run the demo
with **10 users for 15–20 days**. The question is always *"will 10 trusted users on an air-gapped LAN
hit this in three weeks?"* — never raw CVSS severity.

---

# 2. SAP STATE — READ **AND** WRITE ARE BOTH PROVEN LIVE

⚠️ **Nothing in sessions 13 or 14 touched `lib/sap/`.** The state below is unchanged since 28 Jul.

## 2.1 ✅ The write path works against TYJ's real SAP (28 Jul 2026)

| | Material document |
|---|---|
| Goods Issue (movement 201, cost centre 20811401) and Goods Receipt (101, PO 4610002790 item 10) | **5000275983 / 2026** and **4900534088 / 2026** |

Both plant SG20, storage location 5009, material `5AS13CS00001`, quantity 1.
**Annexure E IT-09 and IT-10 are satisfied.**

Confirmed free by that run, recorded in `lib/sap/movement-types.ts`:
- `GoodsMovementCode` **`03`** (issue) and **`01`** (receipt) — previously SAP-standard *guesses*.
- **Posting dates are NOT required.** Neither payload sent them; SAP defaulted them.

## 2.2 ✅ Read path (proven 27 Jul, still running)

967 materials mirrored from SG20/5009 with descriptions, units and SGD values. Quantities match
TYJ's own POC snapshot exactly. Moving price `206.10 SGD` matches the recon.

## 2.3 ✅ IT-11 reversal — PROVEN LIVE, 6 Aug 2026

This section said "the one write test never run live" for six sessions. **That is now false.**
`4900534090/2026` was cancelled from FMMS and SAP returned reversal `4900534094/2026`.
Full record with commands and the audit row: **§14.3**. Do not re-run it.

⚠️ **`49*` = goods ISSUE, `50*` = goods RECEIPT.** Settled 6 Aug from FMMS's own records; §2.1's
ordering implies the opposite and is wrong. The "unverified, do not label them" warning in §12.10 is
now closed.

## 2.4 The SAP module is OFF by default — and that is a release decision

`SAP_INTEGRATION_ENABLED` is a **runtime** env var on the **frontend** service
(`docker-compose.yml:240`, default `false`). `/api/sap/enabled` only reads that flag — no SAP call, no
credential validation — and the sidebar hides the "SAP Parts" entry when it is false.

Session 14 proved this by starting the local container with `SAP_INTEGRATION_ENABLED=true`:
`/api/sap/enabled` → `{"enabled":true}`, `/sap-parts` → 200, nav entry visible. With no
`SAP_BASE_URL`/credentials the page still renders its full layout and an empty/error state, which is
enough to demo the UI.

⚠️ **It is NOT persisted.** It was passed on the command line, so a plain `docker compose up -d` turns
it back off. To keep it: add `SAP_INTEGRATION_ENABLED=true` to the repo-root `.env` (compose reads it
automatically). **No rebuild needed.** Decide deliberately whether the TYJ release ships it on.

---

# 3. TYJ'S SERVER — MEASURED, not assumed (recon run 2 Aug 2026)

Everything here was read off their box on 2 Aug. **Do not re-ask the owner for it** — re-run the
recon block in §3.4 only if something contradicts this table.

## 3.1 Host and topology

| | Value |
|---|---|
| Host | `fmms@10.65.28.101` (`tyjfmms01`) — Ubuntu 24.04.4 LTS, **x86_64** |
| Docker | 29.3.0 · Compose **v5.1.0** (so `docker compose`, not `docker-compose`) |
| Deploy directory | `/home/fmms/cmms-deployment` |
| App URL users open | **`http://10.65.28.101:3000`** |
| Disk | 58 G total, **42 G free** (25% used) |
| nginx | **Confirmed NOT running.** It is in their compose but `profiles:`-gated, and nothing listens on `:80` |
| `db_seed` | Also `profiles:`-gated — never starts |

**Running containers** (4, all `Up … (healthy)`):

| Container | Service | Image | Published |
|---|---|---|---|
| `cmms-frontend` | `frontend` | `tyjdemomainbnew-frontend:latest` | `3000:3000` |
| `cmms-backend` | `backend` | `tyjdemomainbnew-backend:latest` | `5001:5001` |
| `cmms-mongo` | `mongo` | `mongo:6` | **`127.0.0.1:27017`** — closed to the LAN |
| `cmms-minio` | `minio` | `minio/minio:latest` | `9000:9000`, `9001:9001` |

⚠️ **Container name ≠ service name.** `docker compose exec` takes the SERVICE (`mongo`), `docker logs`
takes the CONTAINER (`cmms-mongo`).

## 3.2 Storage — where the data actually is

| What | Where |
|---|---|
| MongoDB | named volume **`cmms-deployment_mongo-data`** → `/data/db` |
| MinIO | named volume **`cmms-deployment_minio-data`** → `/data` |
| **Media** | ⚠️ a **BIND MOUNT**, not the volume: `./media:/app/media` — i.e. `/home/fmms/cmms-deployment/media`. **499 MB** already (`misc/`, `tickets/`, plus a stray `test.txt`). A named `fmms-media` volume is declared but the backend does not use it |
| `nginx.conf` | bind-mounted `./nginx.conf:/etc/nginx/conf.d/default.conf:ro` — irrelevant while the profile is off |

Media being a bind mount is good news: it can be `tar`'d directly from the host, no container needed.

## 3.3 Runtime environment — already correct, do not "fix" it

Read from the running containers (names only, no secrets):

```
frontend  NEXT_PUBLIC_SERVER_URL=http://10.65.28.101:5001   SERVER_BASE_URL=http://backend:5001
          SAP_INTEGRATION_ENABLED=true   NODE_ENV=production   PORT=3000
backend   SERVER_BASE_URL=http://10.65.28.101:5001   NEXT_PUBLIC_SERVER_URL=http://10.65.28.101:5001
          SAP_INTEGRATION_ENABLED=true   NODE_ENV=production   PORT=5001
```

- ✅ **The baked URL question is settled**: `http://10.65.28.101:5001` is what is live and what we bake.
  Empty would 404 every media upload — there is no nginx to route it.
- ✅ **`SAP_INTEGRATION_ENABLED=true` is ALREADY ON** on their server. §2.4's "decide before shipping"
  is answered: it ships on. `/sap-parts` and the nav entry are visible to their users today.

## 3.4 Data baseline — 2 Aug 2026, before the session-13–17 build

```
employees 19 · assets 96 · tickets 370 · parts 16
maintenanceschedules 15 · maintenancerecords 249
safetyinspectionschedules 8  (3 carry NO department -> §7.3 command still required)
stocktransactions 73
departments: ASRS, Demo, Facility          <- THREE, not two
```

⚠️ **`Demo` is a real third department.** Docs that say "TYJ has two departments" are wrong.

🔴 **`settings.trialEndDate` was `2026-04-14T18:29:00Z` — over three months EXPIRED.** Harmless on the
28 Jul build (cosmetic trial); **on the session-17 build it locks all 19 employees to the Dashboard**,
with only `tyjdemo@tyjfood.com` able to get in. Fix the date BEFORE starting the new images.

## 3.5 Rollback targets — capture these before every load

The 28 Jul images, both tagged `:latest`, so **`docker load` steals the tag**. Retag first.

```
frontend  5f02d2643cdf   sha256:5f02d2643cdfabec8a0407ddbe4313c166a70da4c3c91f20f214b0ed8439d8a7
backend   91fac00850a1   sha256:91fac00850a113f6ac7833660476a9c114c85f12a88f5512efcd84d225d8816d
```

## 3.6 What is already on their box

- `backup-2026-07-27/cmms/` — a **real** `mongodump` (5.1 MB, populated `.bson` + `.metadata.json`).
  Stale relative to current data (tickets were fewer then).
- `sap-recon-20260724-*` — the July SAP recon archives and scripts.
- `tyjdemomainbnew-{frontend,backend}.tar`, `mongo6.tar`, `minio.tar`, `cmms-images.tar.gz` — **March**
  artifacts, 800 MB combined. Reclaimable if disk ever gets tight.

## 3.7 Re-running this recon

The read-only recon block that produced §3.1–§3.6 prints no secrets (it greps specific env keys by
name). It lives in the session-17 transcript; regenerate it only if a fact here is contradicted.

⚠️ **Compose changes never travel with the tars.** `.dockerignore` excludes `docker-compose.yml`, so
anything added to the repo's compose must be applied as a **surgical edit to their file**, backed up first.

# 4. THE DEPLOYMENT WORKFLOW — follow exactly

⚠️ **The `FMMS_Deployment_Guide_Mac_to_TYJ_Server.md` is partly wrong** (it says backend context `.`;
it must be `./server`). It lives in `~/Desktop/ChatGPT context fmms/`, not on the Desktop root. Use this section.

⚠️ **Always rebuild and re-run `shasum`; never reuse a root tar on the strength of what a doc says
about it.** This paragraph used to state that `backend.tar` / `frontend.tar` at the repo root were
dated **31 Jul 16:03** and stale. **That was false and acting on it destroys the live artifact:**
measured 6 Aug, `frontend.tar` was dated **5 Aug 21:38** and its checksum was `32fd330f…` — i.e. it
was the image *then running on TYJ's server*. It is preserved as `frontend-0805-live.tar`
(gitignored). The current `frontend.tar` is the 6 Aug build, `88bb89c4…` (§14.4).

## Step 1 — verify before building

```bash
cd /Users/karthicks/Desktop/tyjfmms
./node_modules/.bin/tsc --noEmit                 # root, must be 0
cd server && ../node_modules/.bin/tsc --noEmit   # server, must be 0
```

Plus the harness in §9 and `transfer-e2e` **22/22**. A green typecheck proves nothing here.

## Step 2 — build amd64 images

```bash
cd /Users/karthicks/Desktop/tyjfmms
rm -rf .next            # ⚠️ kills any running `next dev` — see §8

docker buildx build --platform linux/amd64 --no-cache --load \
  -t tyjdemomainbnew-backend -f server/Dockerfile.backend ./server

docker buildx build --platform linux/amd64 --no-cache --load \
  --build-arg NEXT_PUBLIC_SERVER_URL=http://10.65.28.101:5001 \
  -t tyjdemomainbnew-frontend -f Dockerfile.frontend .
```

Every flag is load-bearing. **Backend context is `./server`, not `.`**.

ℹ️ Session 14 note on `rm -rf .next`: `.dockerignore:12` excludes `.next` from the build context, so a
stale host `.next` **cannot** reach the image and the rm is not what protects the release — `--no-cache`
is. The rm is still in the runbook and costs nothing once you are done iterating; just know it kills a
running dev server (§8).

## Step 3 — prove the build before it leaves the Mac

```bash
docker image inspect tyjdemomainbnew-backend  --format '{{.Architecture}}'   # amd64
docker image inspect tyjdemomainbnew-frontend --format '{{.Architecture}}'   # amd64

docker run --rm --platform linux/amd64 tyjdemomainbnew-frontend sh -c \
  "grep -rl 'localhost:5001' /app/.next/static | wc -l"      # must be 0
docker run --rm --platform linux/amd64 tyjdemomainbnew-frontend sh -c \
  "grep -rl '10.65.28.101:5001' /app/.next/static | wc -l"   # must be > 0
```

⚠️ Grep **`/app/.next/static`**, never `/app/.next` — ~45 server route bundles legitimately contain
`localhost:5001`. The second check is the one that catches a silently dropped `--build-arg`.

## Step 4 — export and transfer

```bash
docker save tyjdemomainbnew-backend  -o backend.tar
docker save tyjdemomainbnew-frontend -o frontend.tar
tar -tf backend.tar >/dev/null && tar -tf frontend.tar >/dev/null
shasum -a 256 backend.tar frontend.tar
scp backend.tar frontend.tar fmms@10.65.28.101:~/cmms-deployment/
```

## Step 5 — load and start on the server

```bash
ssh fmms@10.65.28.101
cd ~/cmms-deployment
sha256sum backend.tar frontend.tar     # must match the Mac
docker load < backend.tar
docker load < frontend.tar
docker images                          # both listed BEFORE the next line
docker compose down                    # ⚠️ NEVER -v — that destroys TYJ's data
docker compose up -d
docker ps
```

⚠️ **Never** `docker compose down -v`, `docker volume prune`, or `docker system prune -a`.

## Step 6 — while on their server

1. **Run the safety-schedule data command (§7.3).** It does not ship with the images.
2. **Apply the Docker log limits to THEIR compose file.** Back it up first.
3. **Run the index report**: `MONGODB_URI=<theirs> node scripts/dev-harness/ensure-indexes.js` — read it
   before ever passing `--create`. It now also covers the new `checklists` compound index (§6.3).

## Step 7 — verify on the server

1. Login, old data present, approve a normal FMMS transaction, upload an image.
2. Browser network tab: **zero** requests to `localhost:5001`.
3. SAP Parts renders rows (only if you shipped `SAP_INTEGRATION_ENABLED=true` — see §2.4).
4. Only then, anything that posts to SAP.

---

# 5. SESSION 13 — audit CRITICAL/HIGH items (all fixed, runtime-proven)

From `docs/AUDIT_2026-07-30.md`. A failing baseline was captured first (14 of 25 probe cases failed on
the pre-fix code), so each fix closed a demonstrated defect.

| ID | Defect | Fix |
|---|---|---|
| T0-2 | `POST /api/departments` (Express) minted a `super_admin` from the request body | `requireAccessLevel(['super_admin'])` on POST/PUT/DELETE |
| T0-3 | `shiftDetailRoutes` was an ungated second door onto `EmployeeController` — a `normal_user` could **reset a colleague's password** | Gates copied verbatim from `employeeRoutes.ts:76-98` |
| — | **Owner ruling:** a department admin must not reset another admin's password | `assertMayResetPassword` in `employeeService.ts` — 403, never silently strips |
| T1-1 | Stock transaction POST/PUT spread `...body`, so `status`, approval fields and `sap*` were client-writable | Shared whitelist `pickClientWritableTransactionFields` in `lib/constants/stock.ts` |
| T1-5 | Any `department_admin` could write any department's transaction | Reuses the GET's `parties` array |
| T3-1 | Safety-inspection module had **no authorization at all** | Route gates **+ row-level department rule**; `adminVerifiedBy` from the token |
| T3-5 | `locationRoutes`, `maintenanceRoutes` were authentication-only | Gates derived from what the UI already exposes |
| T3-8 | A live NextAuth **Google OAuth** route behind a misleading filename | Deleted, with `models/User.ts` |
| T1-4 | A `normal_user` could rewrite `parts.quantity` with **no inventory history** | Admin gate + `inventory_history` row written atomically |
| T3-3 | `/api/performance` — PATCH destructured `canAccess` and never called it | Admin gate + the missing call |
| **T2-1** | **Stored XSS in all 23 report generators**, with access to the JWT in `localStorage` | Central sanitisation in `lib/report-shell.ts` |

Session 13 also ran a four-agent functional audit (19 modules, ~150 flows, three roles) and fixed 41
demo-blocking defects across three rounds — stock integrity (editing an approved transaction then
cancelling **invented stock**), safety-inspection checklist-id churn, ticket delete logging the user
out, calendar runaway navigation, Reports export saying *"please upgrade to full version"*, and more.
Full per-fix detail is in this file's git history and `docs/AUDIT_2026-07-30.md`.

---

# 6. SESSION 14 — the Checklist Library module + a UI consistency pass

## 6.1 ✅ NEW MODULE: the Checklist Library (`/checklists`)

**Problem it solves.** Every checklist line was retyped by hand on every schedule, in two places:
maintenance (`components/maintenance/schedule-form/checklist-section.tsx`, flat list of
`description` + `isRequired`) and safety inspection
(`safety-inspection-schedule-form.tsx`, categories → items with `riskLevel`).

**What it does.** A department-scoped library of reusable lines. In either form you open a picker,
tick lines, and they are added as items. Anything still typed by hand is **harvested** into the
library when the schedule saves, so it fills itself from real use.

**Owner decisions taken at plan time (do not silently reverse these):**

| Question | Decision |
|---|---|
| What the library stores | **Individual lines**, not named multi-item templates. Only shape where auto-harvest has anywhere to go. |
| Sharing across modules | **Separate pools.** Each line is tagged `maintenance` or `safety`; each picker shows only its own. |
| Permissions | **Anyone adds** (implicitly, by typing in a form). Only `department_admin` / `super_admin` rename or delete. |
| Scope | Per department, using the **schedule's** department — not the logged-in user's. |
| Tickets | **Out of scope.** `models/Ticket.ts` has no checklist field; there is nothing to pick into. |

**Files (new):** `models/Checklist.ts` · `lib/constants/checklists.ts` ·
`app/api/checklists/route.ts` · `app/api/checklists/[id]/route.ts` · `lib/checklists-api.ts` ·
`hooks/use-checklists.ts` · `components/checklists/checklist-picker.tsx` ·
`components/checklists/checklists-table.tsx` · `app/checklists/page.tsx` ·
`scripts/dev-harness/checklist-probe.js`

**Files (wired into):** `hooks/use-maintenance-schedule-form.ts`,
`components/maintenance/maintenance-schedule-form.tsx`, `.../schedule-form/checklist-section.tsx`,
`components/safety-inspection/safety-inspection-schedule-form.tsx`, `data/navigation.ts`,
`utils/icons.ts`.

**Data model.** One document per line: `text`, `key` (lowercased dedupe key), `module`, `department`,
`createdBy`. Unique compound index `{ department: 1, module: 1, key: 1 }`.

## 6.2 The module-selector bug the owner caught (fixed)

The `/checklists` **Add Item dialog had no module field**. `handleAdd` reused the **page filter's**
module, which defaults to "Maintenance" — so every line anyone added silently became a maintenance
line, and the safety picker stayed empty no matter how many were added.

Fixed: the Add dialog now has its own **"Used in"** selector (Maintenance / Safety Inspection /
**Both**), pre-set to the module being viewed. The Edit dialog can **move** a line between pools
(`PUT /api/checklists/[id]` accepts an optional `module`, validated, with the duplicate check run
against the *destination* pool). "Both" writes one row per pool.

## 6.3 🔴 Three traps this module already hit — do not re-learn them

1. **The unique index is not guaranteed to exist when a write happens.** Mongoose builds indexes
   lazily on first model use, so a collection created or dropped after the process started has no
   index until a restart. Measured: after a harness reseed, a rename returned 200 and **created a
   duplicate**. The harvest path was never affected (it dedupes through its upsert *filter*), only
   the rename. `app/api/checklists/[id]/route.ts` now checks the collision explicitly **and** keeps
   the index as the concurrency guard. Both states are probe-covered.
2. **`ensure-indexes.js` could not see compound indexes** and **skips absent collections**. Extended
   for compound keys; `checklists.department+module+key` is now in its register. It will still report
   `skip (collection absent)` until the feature is used once — that is expected, and a **fresh
   container builds the index itself** (proven in isolation, then confirmed in the running Docker DB:
   `department_1_module_1_key_1 unique=true`).
   ⚠️ While extending it, a **pre-existing bug** was fixed: its duplicate-detection `$match` wrote
   each field as a sibling key of one object, so all but the last were silently dropped — it could
   report "no duplicates — safe to create" on a collection that had them.
3. **A Next route file may only export handlers plus a fixed config list.** Exporting
   `CHECKLIST_MODULES` from the route was a **build error**, not a style issue. Constants live in
   `lib/constants/checklists.ts` and are imported by the route, the model and the API client.

## 6.4 ✅ UI consistency pass (owner-directed, all modules)

**a) Dialog padding — one root cause, one file.** `sticky top-0` resolves against the **padding box**,
not the border box. `DialogContent` had `p-6`, so a stuck header parked 24px below the dialog's top
edge and scrolled content stayed visible in that strip — content appearing to run over the header and
under the footer. Fixed in `components/ui/dialog.tsx` alone, covering **all 69 dialogs**: vertical
padding moved off `DialogContent` onto the slots; header `pt-6 pb-4`, footer `pt-4 pb-6`, so the
perimeter is an even **24px on all four sides**, matching `px-6`.

⚠️ **`:last-child` does NOT work on `DialogContent`** — the close (X) button is rendered *after*
`{children}`, so it is the real last element. A `last-child` margin rule landed on an
absolutely-positioned button and did nothing; dialogs still sat flush at the bottom. The rule is
`[&>*:nth-last-child(2):not([data-dialog-footer])]:mb-6`. There is a matching
`[&>*:first-child:not([data-dialog-header])]:mt-6` for the 2 headerless dialogs. Slots carry
`data-dialog-header` / `data-dialog-body` / `data-dialog-footer` markers for those selectors.

**b) Fixed page headers.** Audited all 16 module pages. Nine were already correct; **eight were fixed**
— safety-inspection, calendar, meeting-minutes, employees, locations, departments, shift-details,
daily-log-activities. Two causes: `PageHeader` nested *inside* the scrolling wrapper, or **no page
shell at all** (a bare `div.space-y-3 animate-fade-in px-2` — the "unnamed second layout" `DESIGN.md`
§2.1 names). The rule: **`PageHeader` must be a direct child of `PageLayout`, a sibling of
`PageContent`.** `components/calendar/calendar-main.tsx` owns the shell for `/calendar` because the
title lives in that component; `app/calendar/page.tsx` must NOT wrap it in a second `PageLayout`.

**c) Shared search/filter bar.** New `components/common/filter-bar.tsx`, layout lifted verbatim from
`/employees` (search left, "Filters" toggle beside it, controls in a collapsible panel). **11 modules
converted**: parts, tickets, maintenance, safety-inspection, assets, notice-board, meeting-minutes,
daily-log-activities, stock-transactions, checklists, sap-parts. Locations and shift-details already
matched and were untouched.
⚠️ `STATE.md` P8 records filter-card consolidation as **rejected**. That rejection was on dedup grounds
with a justification that was false. This was done for a different reason — the owner asked for one
consistent layout — and that is noted in the component.

**d) Smaller items.** Stock-history heading now sits above the tab strip (its page title was
commented out, so the only heading was an `h2` *inside* the list, below the tabs) · daily-log table
cells `px-2` → `px-3` with a gutter and `min-w-[1100px]` · `ClipboardList` added to `utils/icons.ts`
so Daily Log Activities stops showing a fallback box · the `border-l-4 border-l-teal-500` side accent
replaced with tokenized `border-l-2 border-l-primary` at **all 10 sites** · `ConfirmDialog`'s action
now `preventDefault()`s so its pending state can render and a failed delete leaves the dialog open.

**e) Two dialog outliers fixed by the final audit.** `maintenance-schedule-detail` set `p-0` on
`DialogContent`, but `DialogHeader` carries `-mx-6` — with no padding to cancel, the header stuck out
**24px past each edge**. And `ticket-creation-form`'s root was `max-w-5xl mx-auto` inside a `max-w-6xl`
dialog, giving a **64px** gutter instead of 24.

## 6.5 Demo accounts created in the local Docker DB

Four disposable accounts, password `DemoPass!2026`:

| Email | Access level | Department |
|---|---|---|
| `fmmsprobe.super@gmail.com` | super_admin | ASRS |
| `fmmsprobe.asrs@gmail.com` | department_admin | ASRS |
| `fmmsprobe.facility@gmail.com` | department_admin | Facility |
| `fmmsprobe.user@gmail.com` | normal_user | Facility |

Inserted **straight into Mongo, not via any API** — this repo has twice shipped an unauthenticated
user-creation endpoint (`create-demo-user`, then `auth/signup`) and that shape must not return.
Passwords are bcrypt-hashed at 12 rounds to match `EmployeeSchema.pre('save')`, because a direct
insert bypasses the hook.

Remove with: `docker compose exec -T mongo mongosh --quiet cmms --eval 'db.employees.deleteMany({email:/^fmmsprobe\./})'`

🔴 **Delete them before any `mongodump` that could reach TYJ.** A known-password super_admin travelling
in a dump is the `tyjdemo12345` problem in a new wrapper. The `fmmsprobe.` prefix was chosen after
verifying zero collisions — note there is a **real** `demovone@gmail.com` super_admin in that database.

⚠️ **The login route enforces an email-domain allowlist** (`app/api/auth/login/route.ts:38`): only
`@gmail.com` and `@tyjfood.com`. The first four accounts used `@fmms.local` and were rejected with
"Invalid email domain" despite being valid, active employees.

## 6.6 Docker housekeeping (owner-requested)

Reclaimed **~25.8GB**: build cache 21.36GB → 0 (plus 4.49GB on the `amd-builder` buildx instance),
images 23.45GB → 2.38GB. Removed the superseded `tyjdemomainbnew-*` images and an orphaned inactive
buildx builder (`amazing_cori`).

**Volumes were never touched** — `docker compose down` without `-v`, and no `volume prune` /
`system prune -a`, per §11. Volume count went 22 → 25 (new anonymous ones from rebuilds), never down.
Data confirmed intact after the whole cycle.

**668MB remains reclaimable in ~16 orphaned anonymous volumes.** Left alone deliberately: cannot prove
none holds data, and that is not worth the risk without an explicit instruction.

🔴 **This paragraph used to say the root `backend.tar` / `frontend.tar` were "154MB of stale
artifacts (31 Jul 16:03)" and "safe to delete". BOTH claims were false** — checked 6 Aug,
`frontend.tar` was dated 5 Aug 21:38 with checksum `32fd330f…`, the exact image live on TYJ's
server. Deleting it would have thrown away the deployed artifact. Preserved as
`frontend-0805-live.tar`. **Check the mtime and the checksum before believing any doc about these
files, including this one.**

---

---

# 6A. SESSION 15 — Reports rebuilt, dark mode shipped, a silent production bug found

## 6A.1 🔴 THE BUG THAT MATTERED MOST: Reports returned ZEROS on every Docker deploy

`lib/http/self-origin.ts` derived the app's own origin from the request's **forwarded headers** — the
origin the BROWSER used. Behind nginx that is `http://localhost` (port 80), but inside the frontend
container nothing listens on 80; Next binds **3000**. Every internal call died with `ECONNREFUSED`,
and `makeInternalAPICall` swallows the error and returns an empty payload — so the Reports page
rendered a clean, healthy-looking wall of **zeros** on the deployed system with 55 assets, 228
maintenance records and 312 tickets sitting in the database. It looked perfect in `next dev` only
because there the browser's origin and the server's listener are both `localhost:3000`.

**Fixed:** self-calls now go to `http://127.0.0.1:${PORT}` (`SELF_ORIGIN` overrides). That corrected
**six route files** at once — reports, reports/stats, both maintenance routes, both safety-inspection
routes and the excel-upload validator. After the fix the same page shows `$5,390`, 612 work orders,
92% completion on TYJ's real data.

⚠️ **A route calling its own API over HTTP is still a bug** (ARCHITECTURE_PLAN Phase 6). Do not add
callers. But until they are converted, loopback is the only correct origin — the forwarded host was
only ever right by coincidence.

## 6A.2 The Reports module was rebuilt because its numbers disagreed with themselves

The page showed Maintenance Costs `$5,390` above a Cost Trend reading **0 for every month**. Three
independent causes, all fixed:

1. `app/api/tickets/route.ts` **accepted `startDate`/`endDate` and ignored them** — nothing read them.
2. The fetch window (`now − 180 days`) and the chart buckets (six *calendar* months) were computed
   separately, so February's rows were fetched, counted in the headline, and belonged to no bucket.
3. Labour cost used **two different formulas** — `actualDuration || 0` in the headline,
   `actualDuration || estimatedDuration || 0` in the series.

**The structural fix is `lib/domain/reports/periods.ts`:** one `buildPeriod()` defines the buckets and
**the fetch window is derived from them**, so there is no second definition left to drift.
`charts.ts` lost five duplicated date ladders. `time-ranges.ts` was DELETED — keeping it would have
been a second way to define a window, which is the bug.

**Regression test that fails on the old code:** headline must equal the sum of its series. It is
check #1 in the reports probe.

## 6A.3 What the module is now

- **`lib/reports/print-charts.ts` + `print-charts-advanced.ts`** — chart rendering as pure string →
  SVG, no React, no DOM. This is what lets the printed report contain a section the user is not
  looking at. Seven types: gauge, composed trend, band area, radar, treemap, calendar heatmap,
  ranked horizontal bar, donut.
- **`components/reports/charts/`** — the on-screen twins, using the SAME palette
  (`lib/reports/palette.ts`) so screen and print cannot drift.
- **`components/reports/report-builder-dialog.tsx`** — pick sections, period (incl. custom range),
  colour vs black-and-white, orientation, and what to include.
- **`/api/reports?type=all`** returns every section from one pass over the source lists.

## 6A.4 🔴 Traps this work hit — do not re-learn them

1. **A stale `.next` served OLD CSS, and the production build did too.** Every chart computed to
   **zero height**: the class was on the element and no rule existed for it. `rm -rf .next` fixed it.
   This is `TYJ_RELEASE_RUNBOOK.md` issue 2, **third occurrence**. Chart heights now use inline
   `style` — a value `ResponsiveContainer` *measures* must not depend on the JIT scanner.
2. **`ChartContainer` already wraps children in `ResponsiveContainer`** (`components/ui/chart.tsx:61`).
   `overview-tab.tsx` wrapped them again, six times — two nested resize observers per chart.
3. **`width={0}` on a Recharts category axis silently drops every label.** The axis owns the label
   gutter, not the chart margin.
4. **SVG angles are y-DOWN.** Carrying Recharts' `startAngle=200 / endAngle=-20` into raw SVG swept
   the gauge the long way through the bottom. A speedometer runs 160° → 380°.
5. **Measurement bugs masquerade as product bugs — twice this session.** (a) A print-geometry probe
   reported 7 of 11 charts "split across pages"; it compared *continuous-layout* offsets, which is
   exactly what pagination changes. (b) A contrast audit reported a badge at 1:1; the badge is
   `bg-primary` overpainted by a **gradient**, and `background-image` hides the `background-color`
   underneath. Neither was real.
6. **`next-themes` re-applies the stored theme after hydration.** Toggling `.dark` on the element
   after load looks like it works and is silently reverted — set `cmms-theme` in localStorage and
   reload instead. The first contrast run measured dark renders and called them "light".

## 6A.5 ✅ Dark mode is DONE and the toggle is MOUNTED

`STATE.md` §3 claimed this needed ~188 files converted first or users would get "dark text on dark
cards". **Measured before acting: 4 of 323 text nodes below 3:1** — because
`app/globals.css:1030-1140` already remapped the light palette and nobody had checked the claim
against it. That stale entry had blocked the work for two sessions; it is now corrected in `STATE.md`.

- The real defect was **one token**: dark `--primary` is a *light* blue (62.7%) but
  `--primary-foreground` stayed 98.7% white — **3.6:1 on every primary button and badge**.
- `globals.css` §11 remapped `-700`/`-800` accents but stopped short of `-600`, the shade the app
  actually uses for record links. Added **§11b/11c** covering `-600` and its hover, in one place
  rather than editing 59 files.
- 298 light-only classes across 47 files converted to semantic tokens.
- **Verified: 0 contrast failures in BOTH themes, 19 routes, 2,305 text nodes.**

⚠️ **The 18 print generators keep their light palette on purpose** — they render standalone HTML for
white paper. Verified: generating a report with the app in dark mode still produces a white document.
⚠️ **The `!important` block in `globals.css` STAYS.** It is what carries any surface not yet tokenised.

## 6A.6 Honest-data changes the owner should know about

- **Asset Uptime changed meaning.** It was one global figure repeated into every bucket minus an
  invented per-record coefficient (1.2/0.8/0.3/0.1). It is now real availability from `actualDuration`.
- When **no record carries an `actualDuration`**, the gauge and the PDF both say **"Downtime not
  recorded"** rather than asserting 100% from an absence of data.
- **Ten hardcoded arrays removed** from the Reports page (65/25/10 maintenance split, 456/324/267
  parts categories, invented critical parts). Seven were already dead; three shadowed real API data.
- `inventory-tab.tsx` rendered `|| 245000` as Total Value and `|| 35` as Low Stock — both removed.

## 6A.7 Layout pass (owner-directed, end of session)

- **Stock Transactions**: `Generate Report` / `Create Transaction` lifted into `PageHeader` on the
  title's line. That required lifting the report dialog's state — `StockTransactionList` now takes
  `isReportOpen` / `onReportOpenChange` / `onFilteredCountChange` / `tabStrip`.
- **Stock + Parts**: reading order is now **filter → tabs → table**. The tab strip is declared once
  and handed to the active tab; the Activity Log tab renders it at its own top since it has no filter.
- **Maintenance**: stats + filter moved from `PageHeader` (fixed) into `PageContent` (scrolls), so it
  matches every other list page. Verified: h1 holds at 158px while stats scroll 250 → −100.
- **Gradients**: every summary card now carries `.glass-card`. Four widgets were flat —
  `maintenance-stats`, `safety-inspection-stats` (**real cards are at line 104; line 18 is the
  skeleton — fix both**), `employee-analytics-charts`, and the whole Reports module.
- **Reports period defaults to `year`** on both the page and the builder dialog: TYJ's newest
  maintenance record is Nov 2025, so a 6-month window opens the module on empty states.

## 6A.8 🔴 STILL OPEN — the owner said "we still have some changes to make"

Session 15 ended with more UI changes queued and unstated. **Ask before assuming Reports is done.**
Known-but-not-done, all pre-existing and deliberately not fixed:
- Report totals on some tabs are computed from the current page only (stock 20 of 76, locations
  53 of 37) — `HANDOFF` §7.4, deferred to production by owner ruling.
- Parts **stock trend is empty by design**; a truthful one needs `inventory_history` plumbed in.
- The **FMMS 360 wordmark uses gradient text** (`app-sidebar.tsx:145`). Pre-existing brand styling;
  the design hook flags it every edit. Left alone deliberately.


# 7. WHAT IS PENDING

## 7.0 🔴 RELEASE SWITCHES — decide before building for TYJ

1. ✅ **Trial date — SETTLED (owner, 2 Aug 2026). Do not treat as a build blocker.**
   The trial date is **NOT baked into the image** — it lives in the `settings` collection, one
   document per deployment. **Owner sets it ON TYJ'S SERVER AFTER DEPLOY**: log in as
   `tyjdemo@tyjfood.com` → `/settings` → Trial Period Settings → Save. Takes effect immediately for
   writes and within 60s for page access (the middleware cache).
   - The local Docker DB's date is **irrelevant to the release** — it is a different database.
   - Nothing to change before building. Do not re-raise this as a pre-build decision.
   - ⚠️ The trial is now **ENFORCED**, not cosmetic (see §7.6). If the date on TYJ's server is left
     in the past, every route except the Dashboard is locked for everyone but `tyjdemo@tyjfood.com`.
     So the post-deploy step is mandatory, not optional.
2. **SAP on or off?** See §2.4. Not persisted; a plain `docker compose up -d` turns it off.

## 7.1 The immediate sequence

0. **Ask the owner which UI changes are still outstanding** — session 15 ended with more queued
   (§6A.8). Do not assume the Reports/layout work is finished.
1. Settle §7.0.
2. **Build** (§4 steps 1–4).
3. **Deploy** (§4 steps 5–7).
4. **Run §7.3 on their server.**

## 7.2 🔴 OWNER ACTIONS — nobody else can do these

| # | Action |
|---|---|
| 1 | **Rotate the leaked Atlas password** (it is in git history; the repo has a remote) |
| 2 | **Rotate `JWT_SECRET`** (exposed in a screenshot, session 11) |
| 3 | **Rotate the OpenRouter API key** (same screenshot) |
| 4 | **Change the `tyjdemo@tyjfood.com` password** — committed in `test_apis.js` in plaintext; treat as burned |
| 5 | **`git rm --cached cookies.txt`** — a live session token is still tracked |
| 6 | ✅ **Trial date — SETTLED 2 Aug 2026.** Not a pre-build item. Owner sets it **on TYJ's server after deploy**, logging in as `tyjdemo@tyjfood.com` → `/settings`. It is per-deployment data, not baked into the image. **Still mandatory** — the trial is enforced now (§7.6), so leaving it in the past locks TYJ to the Dashboard |
| 7 | ✅ **DONE 6 Aug 2026 — IT-11 reversal tested live and PASSED** (§14.3). Do not re-run |
| 8 | ✅ **DONE 19 Aug 2026 — email SENT to TYJ** (vendor reference feature + the new FMMS account and credentials, §15.8). ⚠️ The §7.5 questions were deliberately left out and are STILL open |
| 9 | Rename `Updated_Annexure-C…docx` (filename repeated 3× with a doubled `.docx`) — still unrenamed |
| 10 | Decide IT-06 |
| 11 | **Delete the `fmmsprobe.*` demo accounts** before any dump that could reach TYJ (§6.5) |
| 12 | **Veto or keep the accent-colour change** — session 15 darkened record links `teal-600 → teal-700`, the "Open Access" badge `green-600 → green-700` and the required asterisk `red-500 → red-600` to reach WCAG AA. One shade each; visually minor but it is the app's link colour (§6A.5) |

## 7.3 🔴 DATA STEP — must be run on TYJ's server after deploying

Three of TYJ's four safety schedules have **no `department`**, so every department admin and normal user
sees an empty module. Fixed locally; **data does not travel with the images**:

```bash
docker compose exec -T mongo mongosh --quiet --eval '
const d=db.getSiblingDB("cmms");
d.safetyinspectionschedules.find({$or:[{department:{$exists:false}},{department:null},{department:""}]}).forEach(s=>{
  if(/^ASRS/i.test(s.location||"")) d.safetyinspectionschedules.updateOne({_id:s._id},{$set:{department:"ASRS"}});
});'
```

Only touches rows with a missing department, and only when the location starts with `ASRS`.
**New schedules are unaffected** — the create path now always sets the department.

## 7.4 Deferred to PRODUCTION by owner ruling — NOT demo blockers

Report totals computed from the current page only (stock 20 of 76, locations 53 of 37, meeting minutes
10 of 13) · **three hardcoded chart datasets** still render on `/reports` (`maintenanceTypeData:422`,
`inventoryData:455`, `partsCategoryData:466`) · dashboard "% from last month" is
`calculatePercentageChange(total, total - 1)` · employee detail shows three different totals across
three tabs · `/asset-types` is a hardcoded mock · a `normal_user` can create a part · Inventory History
"Performed By" blank · `/settings` and Feedback locked to one hardcoded email · shift-details malformed
`employeeId` and Role always "Employee" · profile Activity Log panel is fabricated · calendar leave
cannot be deleted · **audit logging missing on 7 modules** (tickets, employees, departments,
notice-board, meeting-minutes, locations, feedback — an Annexure C gap) · Excel import lowercases
enums · MongoDB without auth · `xlsx@0.18.5` CVEs · no security headers · SSRF via `Host` ·
`next-auth` now an unused dependency · **image compression**.

⚠️ On `sharp`: `HANDOFF` previously said "sharp IS installed — `PLAYBOOK.md` §5 is wrong". **Both were
half right.** Verified: sharp 0.33.5 is in the root `node_modules` and `package-lock.json` but is
declared in **neither `package.json`** (it arrives transitively), and is **absent from
`server/node_modules`**. `server/src/routes/media.ts` — the code that writes the raw buffer — does not
import it. So image compression is genuinely unimplemented, the Express tier has no sharp, and the
frontend image does carry a native addon, which is what the runbook's amd64 cross-build warning is about.

## 7.5 Open questions for TYJ

- **967 materials vs 11.** Show all, or only the nominated POC set?
- **N95 `5AS13CS00026` blocked stock.** Every read shows 2 unrestricted, no blocked.
- **Moving price field.** We use `MovingAveragePrice`; TYJ's mapping said `MBEW-VJVER` (prior-year).

## 7.6 Small UI items deliberately NOT done

- **`activity-log` and `calendar` filters were not converted to `FilterBar`.** Neither has a search
  field — they filter by select only. Matching the shape would mean adding a search box with nothing
  behind it. Convert them **only** alongside real search.
- **Daily Log Activities' nav icon** is now correct, but `getIcon()` still falls back silently for any
  unknown name. Any new nav entry must use a name present in `utils/icons.ts`.
- The **`/checklists` "Add" flow for a super admin with "All departments" selected** writes to their
  own department. The dialog names the target department, so it is disclosed, but it can surprise.

---

# 8. WHAT WORKED / WHAT DIDN'T

## WORKED

- **De-risk the highest assumption FIRST, before building on it.** Session 15 opened by pushing a
  sample chart through the real `sanitizeReportHtml` in a browser. Had patterns been stripped, the
  entire mono theme would have been built on sand.
- **Make the fix structural, not local.** Deriving the fetch window FROM the buckets removes the
  divergence class instead of patching one symptom; one shared palette makes screen/print drift
  impossible. Both are cheaper than the bug they retire.

- **Capture a failing baseline before believing a fix** (session 13) — reverting five Round-1 changes
  with byte-exact backups gave 14/25 failing, so every later PASS closed a demonstrated defect.
- **Self-review each round after finishing it.** Found a real hole every single time.
- **Verify a "bug" at the source before fixing it.** The safety picker "showing no data" was **not a
  bug** — all three ASRS items were `module: maintenance` and the pools are separate by design. The
  real defect was one level up (no module selector, §6.2). Querying the DB first is what separated them.
- **Measure geometry, do not eyeball it.** Every UI claim in session 14 is a number: fixed headers
  proven by recording the `<h1>` box, scrolling 600px, and checking it did not move (11/11); dialog
  padding by reading all four sides (17/17 at 24px).
- **Parameterise the harness instead of forking it.** `checklist-probe.js` and `page-smoke.js` now take
  `PROBE_NEXT`, `PROBE_MONGO_EVAL`, `PROBE_USER_*`, `PROBE_PASSWORD`, `PROBE_DEPT_A/B`, so the same
  suites ran against the harness **and** the real Docker stack.
- **Snapshot IDs before running destructive-ish UI probes.** The maintenance form defaults its title to
  `preventive`, so probe-created schedules are indistinguishable from real ones afterwards.

- **Fix the wrong-noun, not just the wrong number.** The Reports overdue tile counted the wrong
  COLLECTION because the key was called `overdueWorkOrders`; renaming it `overdueSchedules` is what
  stops the next person repeating it. The same instinct fixed the SAP message: the value was right in
  the record and wrong in the response because two call sites disagreed about which field held the
  truth.
- **Measure the server once, write it down, never ask again.** One read-only recon block (no secrets,
  specific env keys by name) replaced every "what is on their box" question and became `§3`. It also
  caught the expired trial date, which would otherwise have locked all 19 users on first boot.
- **Fix the client's config problem as a client ask, not a code change.** The closed posting period
  could have been "solved" by back-dating `PostingDate` — in TYJ's own system, without asking. The
  right move was a four-line email.

## DIDN'T WORK — do not repeat

- 🔴 **A stale `.next` served old CSS — in `next dev` AND in `npm run build`.** Every chart computed
  to zero height with the class present and no rule for it. `rm -rf .next` fixed it. THIRD occurrence
  of runbook issue 2. Anything a layout library MEASURES should not depend on the Tailwind scanner.
- 🔴 **Trusting a `STATE.md` claim instead of measuring it cost two sessions.** The dark-mode row said
  the work needed ~188 files first; the real number was 4 bad nodes. The rule "verify a STATE.md
  claim against reality before acting on it" is in §11 for a reason — it applies to claims that BLOCK
  work, not just claims that invite it.
- 🔴 **Two measurement bugs presented as product bugs.** Continuous-layout offsets cannot see
  pagination; `background-color` is invisible under a `background-image` gradient. Before reporting a
  UI defect from a script, ask what the eye would see.
- 🔴 **`next-themes` reverts a class you set after load.** Set the storage key and reload.
- **A generic "find the scroll container" query finds the SIDEBAR.** Target
  `.overflow-y-auto.custom-scrollbar` — the page's own scroller.
- 🔴 **Comparing a UTC timestamp against local-time mtimes.** `docker image inspect .Created` is UTC;
  feeding it to `find -newermt` reported 16 unchanged files as "newer" and nearly triggered a
  pointless rebuild. Compare in one timezone, or check a behavioural marker inside the image instead.
- 🔴 **Grepping a built bundle for a string the code never contains as a literal.** "target 95" is
  composed at runtime from three expressions, so it is absent from `.next` even though the feature is
  present. Grep a literal that actually exists — a class name, a caption — not a rendered sentence.
- 🔴 **A stale mock held the port.** A `sap-mock` left running in `ok` mode from an earlier harness
  meant the first `post-reject` run "passed" by posting successfully. Kill 5051 before trusting it.
- 🔴 **An absolutely-positioned box with no right edge is shrink-to-fit**, so a child's `width: n%`
  resolves against zero and renders invisible — while the bands behind it still looked like a working
  chart. `inset-0`, never `inset-y-0 left-0`. Every structural assertion passed; only the screenshot
  caught it.
- **`Date + number` string-concatenates.** `new Date(now + 2*86400000)` is Invalid Date;
  `now - 2*86400000` works, which is what makes it easy to miss. Use `now.getTime()`.

- 🔴 **`.lean()` silently defeats a model's `toJSON` transform.** Caused the safety checklist bug
  (session 12) and the notice-board `id` bug (session 13). New models must not use `.lean()` on list
  queries if they rely on a transform.
- 🔴 **This API family requires WHOLE objects on update, not partial patches.** Employees reject any
  update without a valid 10–20 char `phone`; tickets need `title` + `description` + `reportType`
  together; maintenance needs `createdBy` 2–100 chars and `startDate` as `YYYY-MM-DD`. **A 400 in a
  probe is usually the payload, not the fix.**
- 🔴 **`rm -rf .next` kills a running `next dev`.** The server keeps answering 200 for HTML while every
  JS chunk 404s, so Playwright sees a page with no form. Restart it after any build.
- 🔴 **The login rate limiter (10/min) throttles probe loops.** Space suites ~65s apart, or a suite
  fails with 429 that looks like a broken fix.
- 🔴 **A JSX comment placed directly after `return (` creates two root expressions** and fails the
  build. The type gate caught it and `npm run build` exited 1, so no broken image was produced — but
  it cost a rebuild cycle. Put such comments *inside* the root element or use `//` above the JSX.
- 🔴 **Measurement bugs masquerade as product bugs.** The first two dialog audits reported 8 "uneven"
  dialogs; **all eight were artifacts** — `<form className="contents">` wrappers have a zero-size box
  so the footer was skipped, and scrolling dialogs measured past the fold. Flatten `display:contents`,
  read top at `scrollTop 0` and bottom at full scroll. Only 2 real defects survived.
- **Shell quoting into `mongosh --eval`.** Single quotes inside a single-quoted `--eval`, and
  `${VAR}` inside a single-quoted JS string (never interpolates), each cost a probe run. Prefer
  `printjson`/`print` with double-quoted JSON, or read the value back through the API instead.
- **`seed.js` and `seed-multi-dept.js` seed DIFFERENT users and each drops the database.** Both are
  hardcoded to port **27018** (the throwaway harness), so they cannot touch Docker data — but running
  `transfer-e2e` (needs `seed.js`) then a scope probe gives "Account not found".
- **Playwright selectors must be read from the DOM, not guessed**, and must be **scoped**: an
  unscoped `/^Delete$/` matched a row button as well as the dialog action. The production build also
  renders slower than dev and auto-opens a notifications panel — allow ~6s and press Escape.

---

# 9. HOW TO VERIFY

## 9.1 Local harness (throwaway, port 27018)

```bash
T=<scratchpad>          # never the repo
mongod --replSet rs0test --port 27018 --dbpath $T/db --fork --logpath $T/m.log --bind_ip 127.0.0.1
sleep 2; mongosh --quiet --port 27018 --eval "try{rs.initiate()}catch(e){}"; sleep 3
export MONGODB_URI='mongodb://127.0.0.1:27018/cmms?replicaSet=rs0test&directConnection=true'
node scripts/dev-harness/seed-multi-dept.js
node dev/sap-mock/server.js &            # :5051
cd server && MONGODB_URI="$MONGODB_URI" JWT_SECRET='harness-secret-key-at-least-32-chars-long' \
  PORT=5101 npx ts-node src/index.ts &
MONGODB_URI="$MONGODB_URI" JWT_SECRET='harness-secret-key-at-least-32-chars-long' \
  SERVER_BASE_URL='http://localhost:5101' \
  SAP_INTEGRATION_ENABLED=true SAP_BASE_URL='http://127.0.0.1:5051' \
  SAP_USERNAME=u SAP_PASSWORD=p SAP_SLOC_DEPARTMENT_MAP='5009:Maintenance' \
  ./node_modules/.bin/next dev -p 3100 &
```

**Ports: Mongo 27018, Next 3100, Express 5101, mock 5051** — `:3000` and `:5001` are the owner's.
**Seeded logins** (password `Passw0rd!123`): `super.e2e@gmail.com`, `maint.admin.e2e@gmail.com`,
`prod.admin.e2e@gmail.com` (Production), `normal.e2e@gmail.com`. Token at `body.token`.

## 9.2 The suites

```bash
node scripts/dev-harness/transfer-e2e.js          # 22 checks — the stock regression suite
node scripts/dev-harness/page-smoke.js            # 12 pages
node scripts/dev-harness/checklist-probe.js       # 57 checks — the checklist library
node scripts/dev-harness/write-probe.js out.json  # 55 authorization probes -> NO LEAKS
node scripts/dev-harness/scope-sweep.js out.json  # 375 read-scope probes (capture, for diffing)
node scripts/dev-harness/concurrency-probe.js     # claim-once under a real race
node scripts/dev-harness/ensure-indexes.js        # report; --create only where safe
```

## 9.3 Running a suite against the LOCAL DOCKER STACK (new in session 14)

```bash
PROBE_NEXT=http://localhost \
PROBE_MONGO_EVAL="docker compose exec -T mongo mongosh --quiet cmms --eval" \
PROBE_USER_SUPER=fmmsprobe.super@gmail.com PROBE_USER_ADMIN_A=fmmsprobe.asrs@gmail.com \
PROBE_USER_ADMIN_B=fmmsprobe.facility@gmail.com PROBE_USER_NORMAL=fmmsprobe.user@gmail.com \
PROBE_PASSWORD='DemoPass!2026' PROBE_DEPT_A=ASRS PROBE_DEPT_B=Facility \
node scripts/dev-harness/checklist-probe.js
```

⚠️ `checklist-probe.js` **CLEARS the `checklists` collection** on every run. Against the Docker DB,
restore the owner's rows afterwards (there were 3 ASRS `maintenance` rows: `test checklist`,
`test 1 check`, `test 2 check`).

## 9.4 Session-15 probes (written this session, in the job scratchpad — RECREATE, don't hunt)

They are not in the repo. Each is ~100 lines of Playwright/Node and worth rebuilding if you touch
these areas; what matters is WHAT they assert:

| Probe | Asserts |
|---|---|
| reports data | headline == sum of its series, for every preset + custom ranges; window excludes what no bucket holds; `type=all`; department scope as `normal_user` AND `department_admin`; 401 paths; tickets date filter |
| reports UI | six sections render, charts have non-flat geometry, colour uses colour, **mono is genuinely greyscale (r=g=b)**, no script survives |
| normal_user report | no other department's asset or transaction appears in the document |
| contrast audit | every text node on 19 routes, BOTH themes, ≥4.5:1 (3:1 large). **Set `cmms-theme` + reload — do not toggle the class.** Skip gradient-backed nodes as unmeasurable |
| print pagination | controlled experiment: a block with `break-inside:avoid` must change the page count vs without. Page count alone does NOT distinguish a single shifted block — the waste must accumulate |
| sanitizer survival | inline `<svg>`, `<defs><pattern>`, `fill="url(#id)"`, `stroke-dasharray`, `transform` all survive `sanitizeReportHtml` |
| layout geometry | actions share the title's row; tabs below filter, above table; heading fixed while stats scroll |

⚠️ **The contrast/scroll probes must target `.overflow-y-auto.custom-scrollbar`.** A generic
"first element with overflow-y:auto" finds the SIDEBAR nav and scrolls that instead — it produced a
false failure this session.

## 9.4b Last full run, all green (session 15, against Docker + harness)

reports data **45/45** · reports UI **17/17** · normal_user **5/5** · print pagination **5/5** ·
layout geometry **13/13** · contrast **light 0 / dark 0** of 2,305 nodes across 19 routes ·
`page-smoke` **12/12** (harness and Docker) · `transfer-e2e` **22/22** ·
root tsc 0 · server tsc 0 · `check:models` pass · `npm run build` ✓

## 9.5 Playwright

Package lives in the npx cache — `NODE_PATH=/Users/karthicks/.npm/_npx/e41f203b7505f1fb/node_modules`.
⚠️ NODE_PATH does not work for ESM — write browser tests as `.cjs` with `require`.

⚠️ **KILL SERVERS BY PORT, NOT NAME.**
`for p in $(lsof -nP -iTCP:3100 -sTCP:LISTEN -t); do kill -9 "$p"; done`

---

# 10. REFERENCE DATA

## 10.1 RBAC — three roles, and one trap

**`accessLevel` is the authorization key** (enum identical in both tiers, default `normal_user`):
`super_admin` · `department_admin` · `normal_user`. **13 routers use `requireAccessLevel`; `requireRole`
is used in zero.**

**`role` is a free-text job title**, not a permission — TYJ's data holds `Tech`, `Sr.Tech`,
`Senior Technician`, `Department Manager`, `Team Leader`, and one row containing an email address.

⚠️ **The trap:** login maps **both** `super_admin` and `department_admin` to the JWT claim
`role: 'admin'`. So `user.role === 'admin'` does **not** mean super admin. Always key on `accessLevel`.

## 10.2 Confirmed SAP facts

| Fact | Value |
|---|---|
| System | S4Q, sap-client 200, `tyjs4qapp01.tyjfood.com:8000`, plain HTTP + Basic auth |
| Scope | Plant **SG20**, storage location **5009** |
| GI | Movement type **201**, cost centre **20811401**, `GoodsMovementCode 03` |
| GR | Movement type **101**, `GoodsMovementRefDocType B`, PO-referenced, `GoodsMovementCode 01` |
| Reversal | `Cancel` / `CancelItem` FunctionImports — **no movement type needed** |
| Our reference field | `MaterialDocumentHeaderText` |
| Write shape | **Deep insert** — `A_MaterialDocumentHeader` creatable, `A_MaterialDocumentItem` NOT |
| Test PO | **4610002790 item 10 = `5AS13CS00001`, order unit EA** |

## 10.3 Email ledger (thread: "RE: Reg: NDA Agreement for Review and Execution")

| Date | Direction | Content |
|---|---|---|
| 15 Jul | TYJ → us | QAS endpoints + Basic-auth credentials in plain text (⚠️ treat as burned) |
| 17 Jul | TYJ → us | GI 201 + cost centre 20811401; GR PO-referenced; 11 POC materials |
| 18 Jul | us → TYJ | Annexures C + E v1.0 issued |
| 28 Jul | us → TYJ | **Read-update mail SENT** |
| **19 Aug** | **us → TYJ** | ✅ **SENT — vendor delivery-note / invoice feature is live (`5000276001/2026`, ref `DN-TEST-080`) + FMMS account and credentials for their SAP contact.** Draft: `docs/sap-integration/EMAIL_VENDOR_REFERENCE_AND_ACCOUNT.md` |
| **STILL OPEN** | us → TYJ | Confirm the Reference field displays `DN-TEST-080`; the field's true max length. **Left out of the 19 Aug mail on the owner's instruction** |

## 10.4 UI patterns introduced in session 14 — reuse these, do not reinvent

| Need | Use |
|---|---|
| Page shell with a fixed header | `PageLayout > PageHeader > PageContent`. `PageHeader` must be a **sibling** of `PageContent`, never inside it |
| Search + collapsible filters | `components/common/filter-bar.tsx` |
| Dialog structure | `DialogHeader` + `DialogBody` (scrolls) + `DialogFooter`. Do **not** set `p-0` on `DialogContent` — the slots' `-mx-6` will overflow |
| Destructive confirm | `components/common/confirm-dialog.tsx` (or its `useConfirm` wrapper) |
| Reusable checklist lines | `components/checklists/checklist-picker.tsx` |
| Table loading/empty | `components/common/table-states.tsx` |
| Pagination | `components/common/table-pagination.tsx` |
| **Money on screen** | **`lib/currency.ts`** — `CURRENCY_SYMBOL` (`S$`) inline, `CURRENCY_CODE` (`SGD`) where a currency is named as a value, `formatMoney()`. ⚠️ **Never** apply it to SAP-sourced values: `lib/sap/*` and `sap-parts` echo SAP's currency verbatim (RULES §14) |
| **Placeholder text** | The `--placeholder` token (globals.css + tailwind config). ⚠️ Do NOT reuse `--muted-foreground` — it is body/secondary text at 31.1% lightness and makes a placeholder read as a filled value. A `placeholder:` variant only works on `<input>`/`<textarea>`; a Radix Select trigger is a `<button>` and needs `data-[placeholder]:` |
| **Row action menu** | `stopPropagation` on the trigger and on every item — **never `preventDefault`** (§15.4). Row-click + a focusable button in the first cell: `stock-transaction-list.tsx` or `sap-parts-table.tsx` |

---

# 11. HARD RULES (binding)

- **Never commit/push unless asked; never `git add -A`.** Git is NOT the owner's workflow — multi-disk
  local backups are the safety net. Do not prompt to commit.
- **Never print/copy** `.env*`, `cookies.txt`, `backupenv.txt`, `Mac.env.txt`, `local.env.local.txt`.
  A repo hook blocks it; a denied call is policy, not an error.
- **Stock/SAP/licence paths are edit-gated** (`.claude/hooks/guard-files.sh`). Read
  `docs/sap-integration/RULES.md` + `PLAN.md` + the chained stock flow, then
  `touch /tmp/claude-sap-gate-<session_id>`.
- **Done = demonstrated with pasted runtime output.** A green tsc/build proves nothing.
- **Test as `normal_user`**, not only `super_admin`.
- **Never post to TYJ's SAP** outside agreed test materials. Cap auth retries at 1.
- **Nothing SAP-technical** in client-facing text.
- **The stock approval flow is ATOMIC on purpose.** Do not make it non-atomic.
- **Never put a `$` system query option on a POST to SAP.**
- **Docker: never `docker compose down -v`, `docker volume prune`, or `docker system prune -a`** on any
  machine holding real data. Build cache and unused images are safe to prune; volumes are not.
- **Owner's working preference:** surface DECISIONS as options *before* acting, with a recommendation.
  Do NOT ask permission for MECHANICS (bash, grep, investigation, code edits).
- Verify a `STATE.md` claim against reality before acting on it — entries have gone stale before.

---

# 12. SESSIONS 16–17 (2 Aug 2026) — audit remediation, trial lock, media fix

## 12.1 Session 16 — what shipped

- **Employee analytics rebuilt** onto the Reports vocabulary (`lib/domain/employee-analytics/`,
  reusing `lib/domain/reports/periods.ts` so there is ONE window definition). Retired four
  conflicting windows and a **dead 3m/6m/12m selector** that re-fetched an endpoint accepting no range.
- **"Rating" removed.** It was computed three different ways — `efficiency/20+1` in Express, a banded
  ladder in the Next details route, and whatever a client last wrote to `performances.rating` (all 18
  stored rows are 0). Nothing records a real assessment. "Efficiency" is now **Completion rate**,
  which is what it computes.
- **`aggregateWorkHistory` was silently truncating.** It ended `return workHistory.slice(0, 50)` — a
  hard cap on the TOTAL — and matched employees by **id only**, while `tickets` stores **names**
  (measured: `loggedBy` 0 by id / 50 by name; `assignedUsers` 0 / 91). One technician read **50 work
  items**; after the fix, **208**. Every figure derived from it was wrong.
- **Overview tab redesigned** — `lg:grid-cols-3` stretched three cards to the tallest, so two carried
  ~400–500px of dead space while the only column with content truncated its titles.
- **Trial auto-lock** — server-enforced (see §12.2).
- **Login background** now local (`public/Fmms login bg.jpg`); closes air-gap item 2.

## 12.2 The trial lock — how it actually works

`middleware.ts` redirects every route except `/` and `/login` to `/?locked=1` once
`settings.trialEndDate` has passed. It **fails closed**: a missing or forged cookie is still
redirected, so deleting the cookie in dev tools tightens the lock rather than removing it.
`lib/http/with-auth.ts` additionally 403s every POST/PUT/PATCH/DELETE.

- Identity comes from an `auth-token` **cookie** the auth store now sets beside `localStorage`,
  verified with **Web Crypto** (HS256 pinned, `exp` checked). ⚠️ Deliberately **not** `jose` — that is
  only a transitive dep of `next-auth`, which §7.4 lists as unused and slated for removal.
- **Bypass is the hardcoded literal `tyjdemo@tyjfood.com`** (`lib/trial-shared.ts`).
- ⚠️ **Reads are NOT blocked** — the Dashboard is fed by `/api/tickets`, `/api/assets`,
  `/api/employees`, `/api/maintenance`, the same endpoints the locked pages use, so no path allowlist
  can separate them. A locked user cannot open a page or write anything, but can still read JSON from
  the console. Deliberate.
- ⚠️ **`/express-api/*` is not gated** — nginx exposes Express directly. Nothing in the app uses it
  for writes, but a hand-written call would bypass the lock.

## 12.3 Session 17 — the audit register worked down

Full detail with pasted proof: `docs/DEMO_READINESS_AUDIT.md` §"Follow-up pass".

**Two demo-blockers the audit did not have, both introduced by the lock and both fixed:**

1. 🔴 **A fresh install booted already locked.** `server/src/models/Settings.ts` defaulted to
   `trialEndDate: 2025-10-20` and `GET /api/settings/trial` auto-creates that document. Harmless
   while the trial was cosmetic; once enforced, **any new deployment redirected everything except the
   Dashboard from first boot**. Defaults are now relative — a fresh install starts a live 30-day
   window. Existing deployments untouched (a Mongoose default applies only on create).
2. 🔴 **Media upload 404'd on TYJ's topology.** `lib/cloudinary-config.ts` posts same-origin to
   `/api/media/upload`, which only resolves when **nginx** routes it. TYJ has no nginx and serves on
   `:3000`. Measured: `401` via nginx, **`404` on `:3000`**. Fixed with `app/api/media/upload/route.ts`
   streaming the multipart body. Display was never broken (`next.config.mjs:30` already rewrites).

**Fixed from the register:** R-1 (one form, see §12.5), R-2 (title caps), R-3 (real error message),
R-4 (location delete names what it orphans), R-7 (4 dead ticket methods), R-8, R-10 (Facility seed),
R-12 (record audit logging). Plus a second bug found en route: `meeting-minutes-form` rendered
`<LoadingSpinner />` — the **full-page splash** — inside its submit button.

🔴 **FACILITY NOW CONTAINS INVENTED DATA.** `scripts/dev-harness/seed-facility.js` added 6 assets,
12 parts and 12 tickets so the two Facility demo logins stop opening onto empty screens. Totals
reconcile exactly (assets 55→61, tickets 312→324, parts 14→26; no real row lost).
**Remove before any `mongodump` that could reach TYJ:**

```bash
node scripts/dev-harness/seed-facility.js --teardown
```

⚠️ Two bugs in that script were found by running its own teardown and are fixed: it authenticated as
the Facility admin (**asset delete is super-admin only**, so it 403'd on exactly the rows it made),
and it deleted the manifest **even on partial failure**, stranding invented data with no record of
what was safe to remove. ℹ️ **Assets soft-delete** (`deleted: "Yes"`), so teardown leaves tombstones.

## 12.3b Parts form — linked assets made optional (owner-reported, 2 Aug)

The owner could not save an edit to an existing part: **"Linked Assets *"** was mandatory in the UI,
so any part with no links was uneditable — including every part seeded in §12.3, and any consumable
or general-stock item.

**Nothing server-side ever required it.** `models/Part.ts:87` is `linkedAssets: [LinkedAssetSchema]`
with no `required`, and `POST /api/parts` with no linked assets returns **201**. It was a UI-only
rule (`hooks/use-parts-page.tsx:331`) blocking real work.

Fixed: the rule is removed, the label reads **"Linked Assets (Optional)"** matching the
"Exact Location (Optional)" idiom in the same form, and the leftover red error styling is gone
(0 `validationErrors.linkedAssets` references remain).

**Second fix in the same form:** the asset picker had **no `DialogFooter`** — the only way to finish
choosing was to click outside or hit the X, both of which read as "cancel" even though selection is
applied live per row. It now has a **Done (n)** button. Verified 6/6 in a browser against the exact
reported case (editing `FAC-LMP-012`, a part with no linked assets).

## 12.3c ✅ FIXED — a super admin's edit silently moved a part between departments

**Root cause: `app/api/parts/[id]/route.ts` — one missing guard.**

```ts
// Ensure department is set to user's department for non-super admins
body.department = user.department;      // <- ran for EVERYONE
```

The comment said "for non-super admins"; the code had no condition. So a super admin editing any
department's part reassigned it to their own. Bisected server-vs-client in one step: `GET` returned
`Facility`, PUTting that identical payload straight back stored `ASRS`. Client was innocent.

Fixed by guarding with `user.accessLevel !== 'super_admin'`. A super admin now keeps whatever
`body.department` holds — `canAccess` above already passed, so an explicit move is deliberate — and
when the field is absent the allowlist skips it (`body[field] !== undefined`), leaving the stored
value untouched.

Verified from a correct baseline, all four combinations:

```
1. ASRS super, PUT unchanged            -> Facility   (was ASRS)
2. ASRS super, department OMITTED       -> Facility
3. ASRS dept_admin, cross-department    -> HTTP 403, Facility
4. ASRS super, DELIBERATE move to ASRS  -> ASRS        (explicit moves still work)
```

⚠️ **The first run of this matrix was invalid** — the part was already `ASRS` from the bisect PUT, so
the fixture was fetched in the wrong state and every "want Facility" failed against a bad baseline.
Reset before asserting.

ℹ️ **Four other sites use the same `body.department = user.department` line and are all correct** —
`safety-inspection/records`, `safety-inspection/schedules`, `maintenance/schedules` and
`shift-details` — because every one of them is in a **POST**. Stamping a *new* record with its
creator's department is intended; only overwriting on *update* was the bug. Do not "fix" those.

## 12.4 Candidates for the next fixing session

Still open by decision, from `docs/DEMO_READINESS_AUDIT.md`: **R-5** (last-write-wins), **R-6**
(`normal_user` create rights — owner ruled unchanged), **R-9** (legacy HTML-escaped rows), **R-11**
(dialog stays mounted after Back), and **R-1's API-level race** (needs unique indexes, declined
because they would fail to build against TYJ's existing duplicates).

Never tested, in any session: **Excel/bulk import**, **chat**, **calendar leave/overtime creation**,
**safety-inspection *records*** (as opposed to schedules), and the **checklist picker** inside the
two schedule forms. ⚠️ `checklist-probe.js` **clears the `checklists` collection** — snapshot first.

Also pre-existing and reported but not fixed: the Dashboard's quick actions and the Critical Alerts
"View Maintenance" buttons point at locked routes (they redirect with a toast rather than greying
like the sidebar), and `app/page.tsx:366` uses gradient text on the Dashboard `h1`, which
`DESIGN.md` §2.2 and the design hook both flag.

## 12.5 Traps this session paid for — do not re-learn

- 🔴 **A "defect" is your probe until proven otherwise.** Five times: a sidebar selector assuming
  `<nav>` (it is `div[data-sidebar]`); a hand-minted JWT missing `email`/`role`/`department`, which
  Express `validateJWT` requires (`authMiddleware.ts:107`); a toast already auto-dismissed; a **stale
  Mongoose model** in the dev server reading as a failed validation cap (restart Next — this is
  runbook issue 9); and **soft-deleted assets** reading as a broken DELETE.
- 🔴 **The audit over-generalised three findings.** R-3 was one file not systemic; R-2 three fields
  not five; **R-1 one form not six** (five already guarded their submit button). Its R-1 evidence was
  two *parallel API calls*, which no button guard can stop. Verify a finding's scope before building.
- **Do NOT rebuild the local image without a source change.** Compare `find app components lib stores
  models middleware.ts server/src types -newermt <build time>` — docs do not ship in the image. A
  behavioural check is better still: `POST /api/media/upload` on `:3000` returns **401** on the
  current image and **404** on anything older.
- **`seed.js` and `seed-multi-dept.js` seed DIFFERENT users.** `transfer-e2e` needs `seed.js`
  (`maint.admin.e2e@gmail.com` / `Passw0rd!123`), not the `super.e2e` accounts.
- **`transfer-e2e` needs Playwright**: `NODE_PATH=/Users/karthicks/.npm/_npx/e41f203b7505f1fb/node_modules`.
- **A fresh harness DB triggers the trial lock**, because `settings` is auto-created. Fixed by §12.3
  item 1, but if a suite suddenly 307s to `/?locked=1`, that is why.

## 12.6 Verification state at the end of session 17

Against the rebuilt local image, on `:3000` (TYJ's topology, no nginx):

```
media upload  401 no-token / upload OK / serve 200 (763,706 bytes)
R-3           {"success":false,"message":"Insufficient role permissions"}
R-8           total 18, breakdown [{"_id":"ASRS","count":18,"activeCount":18}]
R-12          logtrackings maintenance/update 98 -> 99
parts form    6/6   (Linked Assets optional; picker Done button; unlinked part saves)
parts dept    4/4   (super unchanged -> preserved; omitted -> preserved;
                     cross-dept dept_admin -> 403; explicit super move -> honoured)
reports KPIs  see §12.7 — three marks, 2/1/0 categories, both themes, screen + print
page-smoke                13/13
employee-analytics-probe  53/53
new-work controls         10/10
transfer-e2e              22/22  (throwaway harness; DB-verified both transfer legs)
trial-lock-probe          25/25  (run earlier; NOT re-run against Docker — it mutates the
                                  trial date, deliberately set to 29 Aug 2026)
root tsc 0 · server tsc 0 · check:models pass
```

**Trial date: 29 Aug 2026 23:59 UTC** (30 Aug 07:59 Singapore). Owner ruling: set it **on TYJ's
server after deploy** via `tyjdemo@tyjfood.com` → `/settings`. It is per-deployment data and never a
pre-build blocker. The `tyjdemo` password was changed on 2 Aug in **both** local databases (Docker
and the separate local `mongod` on 27017). ⚠️ Changing a password does **not** invalidate existing
JWTs (7-day life) — only rotating `JWT_SECRET` does.

## 12.7 Reports Overview — three marks instead of one mark three times (2 Aug, owner-reported)

**What the owner saw:** the three KPI cards at the top of `/reports` were, visually, two identical
green arcs side by side plus a donut showing a single complete ring labelled "Preventive 300".

**Why that was wrong, not just plain:**
- **Work order completion** and **Asset availability** are both 0–100 percentages, so both drew the
  same 220° arc in the same semantic colour. Two adjacent cards with the identical mark for two
  different questions means the title is the only thing telling them apart — a scanability cost in an
  operate-mode app (`DESIGN.md` §1).
- The **mix** is derived as *"record has a `scheduleId` → Preventive, else Corrective"*
  (`lib/domain/reports/charts.ts`), so in real data it routinely resolves to **one category**. A donut
  with one slice is a featureless full ring, and its legend column left the right-hand third of the
  card empty. (The derivation itself is honest — it is not the old fabricated "Predictive" slice.)

**Now — three different grammars, each matched to its question:**

| Card | Mark | Why this one |
|---|---|---|
| Work order completion | `KpiGauge` — 220° arc (**unchanged**) | "How far along" reads as an arc |
| Asset availability | **`ThresholdBar`** — bullet graph | "Are we at target" needs the target *in* the mark. Qualitative bands (0–85 / 85–95 / 95–100) plus a rule at 95% make 97% and 100% distinguishable, which an arc cannot do without zooming |
| Maintenance mix | **`ProportionBar`** — 100% stacked bar | Degrades honestly: one category fills the bar and says so inside it; two show their split without arc-length estimation |

Both new marks are plain markup, not Recharts — they have no axis to measure, and adding a second
`ResponsiveContainer` is the nesting trap `§6A.4` item 2 already records.

🔴 **Print twins shipped in the same change.** `lib/reports/print-charts-advanced.ts` gained
`renderThresholdBar` + `renderProportionBar`, and `reports-export.ts` now calls them. Skipping this
would have left the printed report drawing availability as a **second gauge** — exactly the drift the
one-palette/one-vocabulary rule exists to prevent.

**Verified against the throwaway harness** (the Docker database returns empty for all three cards, so
it cannot exercise them — see the trap below):

```
two categories   completion 86% arc · availability 99.8% vs target 95% · mix 42%/58% (Corr 5 / Prev 7)
one category     mix -> single full bar "100%", legend "Preventive 12"      <- the owner's exact case
below target     availability 32.9% -> RED measure, bands visible, rule at 95% clearly unreached
themes           light + dark, desktop 1440 + mobile 420 — all four render correctly
print (colour)   arc + bullet + proportion bar, same figures as the screen
print (mono)     0 non-neutral fills/strokes across all three charts
root tsc 0 · server tsc 0 · check:models pass
```

ℹ️ **Neither new mark carries an entrance transition, deliberately.** Animating `width` re-runs
layout every frame; the proportion bar's segments are flex siblings carrying text, so `scaleX` would
distort the label and a width tween would reflow every neighbour. The authored moment on that row is
the figure, not the bar. (Both marks shipped with a width transition first; the design hook caught it
and the frontend was rebuilt.)

⚠️ **Two traps this paid for:**
1. **An absolutely-positioned box with no right edge is shrink-to-fit**, so the measure bar's
   `width: n%` resolved against a zero-width parent and rendered **invisible** — while the bands
   underneath still looked like a working chart. `inset-0`, never `inset-y-0 left-0`. Caught only by
   looking at the screenshot; every structural assertion passed.
2. **The local Docker database cannot exercise these cards at all.** Every period returns
   `maintenanceTypes: []` and `downtimeTracked: false`, so all three render their empty state. Proving
   chart behaviour needs the harness with seeded records carrying `scheduleId` and `actualDuration`.

## 12.8 ✅ DEPLOYED — 2 Aug 2026

Ran clean, first attempt. Recorded so the next deploy has a known-good reference.

```
backup       ./backup-2026-08-02-0712   5.9M, real bson (activitylogs 1.9M, assets 102K)
trial        2026-04-14 (EXPIRED) -> start 2026-08-02, end 2026-09-30T23:59   ✓  <- 2 Aug ONLY;
             by 18 Aug it read 2026-08-29 and was reset to 2026-08-31T15:59Z (§14.8)
checksums    74ba3b3b… / 9c113e6a…  matched on the server                     ✓
loaded       backend 0950b62d3f6a · frontend e5545cad66bc
rollback     backend 91fac00850a1 · frontend 5f02d2643cdf   tagged :pre-0802
compose      down 5/5 -> up 5/5, all healthy
safety fix   stillMissing: 0                                                  ✓
data after   19 / 96 / 370 / 16 / 249 / 73 — nothing dropped                  ✓
```

Owner confirms the app works on the server and **SAP read is functioning**. **SAP write (IT-09/IT-10
re-run, and IT-11 which has never run live) is deferred until their team is available.**
<sub>⚠️ Historical, accurate only as of 2 Aug. Both were done later: the write re-run succeeded on
5 Aug once TYJ opened the period, and **IT-11 passed on 6 Aug** (§14.3).</sub>

⚠️ **The trial expiry was the real find.** It sat at `2026-04-14` — three months past — and nobody
noticed because the deployed build treated the trial as cosmetic. Fixing it BEFORE `docker load`
meant there was never a window where the app was locked. **Check `settings.trialEndDate` before
every future deploy**, not after.

⚠️ **`:pre-0802` is the rollback tag.** Keep it until the demo ends; `docker load` overwrote `:latest`.

### Deploy 2 — same day, frontend only

`server/src` was unchanged, so **only the frontend shipped** and `backend.tar` (`74ba3b3b…`) was not
re-sent. No `compose down` — `docker compose up -d frontend`, ~10 s of downtime.

```
frontend.tar  3cf1ab4dc508a4f6299f95604def27cdab8d484267b873a6653d6f6a999f1894
carries       Reports overdue fix (§12.9) + both SAP response fixes (§12.10)
proven        amd64 · localhost:5001 -> 0 · 10.65.28.101:5001 -> 4
              'Overdue and upcoming' -> 2 · 422 branch -> 1 · old doubled string -> 0
rollback tag  tyjdemomainbnew-frontend:pre-0802c
```

Owner confirms it is working on their server.

⚠️ **Two superseded frontend checksums are in this file's history — `9c113e6a…` and `7e8a7435…`.**
The live one is `3cf1ab4d…`. Always re-run `shasum` rather than copying a hash out of a doc.

⚠️ **Backend and frontend now version independently.** Check `server/src` mtimes against the backend
image before assuming a full rebuild is needed — and compare in the SAME timezone: `docker image
inspect .Created` is **UTC**, and feeding that string to `find -newermt` against local-time mtimes
reported 16 unchanged files as "newer".

## 12.9 Reports "Overdue" always read 0 — fixed (owner-reported, after the deploy)

**Not on their server** — landed after the 2 Aug deploy.

The maintenance module listed every schedule as OVERDUE while `/reports` → Maintenance showed
**Overdue 0** and an empty "Upcoming schedules" panel.

**Root cause: the tile was structurally incapable of being non-zero.**
`lib/domain/reports/maintenance.ts` computed it from maintenance **records**:

```js
records.filter(r => r.status === 'overdue' ||
  (r.scheduledDate && new Date(r.scheduledDate) < new Date() && r.status !== 'completed'))
```

Measured against real data, both branches are permanently false:

```
record statuses            completed 224 · failed 3 · partially_completed 1   <- no 'overdue' in the enum
records with scheduledDate                                        0 of 228   <- the field does not exist
schedules                  overdue 6 by status · 16 of 16 overdue BY DATE
schedule date fields       startDate, nextDueDate                            <- no scheduledDate either
```

Overdue is a property of **schedules**, and the repo already had one definition of it in two places —
`maintenance-schedule-table.tsx:112` (`isOverdue`) and `maintenance-overall-report.tsx:62`
(`getOverdueSchedules`), both `new Date(nextDueDate) < today`. That rule was copied, not re-invented,
so the Reports figure matches what a user counts on screen. Like both originals it keys on the date
alone and does not exclude any status.

Also changed, because a correct count beside an empty panel still reads "all clear":
- `upcomingSchedules` now carries **overdue first, then the next 14 days** (was forward-only, and
  therefore always empty on this data). Panel renamed "Overdue and upcoming"; `daysUntil` goes
  negative and renders as "90 days late".
- New `dueSoonSchedules` counts the forward window separately — taking `upcomingSchedules.length`
  would now silently fold overdue work into a "due soon" figure.
- `overdueWorkOrders` renamed **`overdueSchedules`**. The wrong noun is what sent the original
  calculation to the records collection.
- Print export updated in the same change, or the PDF keeps the old zero.

⚠️ **A trap fixed on the way:** the old sort used `new Date(… || 0)`, so a schedule with **no**
`nextDueDate` became 1970 — i.e. the *most overdue* row in the list. Undated schedules are now
excluded from both counts and the panel.

**Verified on the harness against a fixture covering every case** (3 overdue at 90/30/3 days, 2 due
inside 14 days, 1 at 60 days, 1 undated, plus 2 seeded):

```
overdueSchedules   5  (expected 5)      dueSoonSchedules  2  (expected 2)
panel rows         6  (7 eligible, capped at 6)     old key overdueWorkOrders gone
order              -90, -30, -3, 0, 0, +2  -> "90 days late" … "in 2 days"
undated schedule   excluded from both counts and the panel
tile on screen     5   (was 0)
root tsc 0 · server tsc 0
```

## 12.10 SAP write test on TYJ's server — closed posting period, and two FMMS defects it exposed

**2 Aug 2026, after the deploy.** Owner ran the GI and GR write tests against TYJ's live SAP. Both
were refused. **The SAP call itself was correct** — the failure is TYJ-side configuration.

```
ST26080001  issue    5AS13CS00001 · SG20/5009 · EA · qty 1                    -> failed
ST26080002  receipt  same + PurchaseOrder 4610002790 · PurchaseOrderItem 10   -> failed
both: httpStatus 400 · errorKind 'odata'
      endpoint API_MATERIAL_DOCUMENT_SRV/A_MaterialDocumentHeader
      'odata: Posting only possible in periods 2026/07 and 2026/06 in company code SG20'
same log window: fetchStock ok:true ~1s   -> THE READ PATH IS UNAFFECTED
```

Period **08/2026 is closed**; only 07 and 06 are open. The 28 Jul postings succeeded because 28 Jul
fell in period 07. We send **no `PostingDate`**, so SAP stamps today — **every month boundary reopens
this**, in production too.

`PLAN.md` had this as a deliberately-unchased open item with the exact prediction: *"a closed period
announces itself as the first failed test posting."* It did. Ask drafted at
`docs/sap-integration/EMAIL_POSTING_PERIOD_AUG.md` (owner sends): open **08/2026 for company code
SG20**, citing material documents **5000275983/2026** and **4900534088/2026** from 28 Jul as proof the
interface works.
⚠️ **Do not label which of those two is the issue and which is the receipt** — `PLAN.md` lists them
GI-then-GR, the older field notes say 49* = issue / 50* = receipt, and the two disagree. Unverified.
Read it off the ST26070004 / ST26070005 SAP panels before asserting it anywhere.

### The two FMMS defects (owner-spotted, both fixed)

1. 🔴 **A refused posting reported as SUCCESS.** `app/api/stock-transactions/[id]/sap/route.ts`
   returned a hardcoded `success: true`, and `lib/api.ts` reads the envelope rather than the nested
   status — so the operator got a **green toast over a failure**. Now `success: !failed` with **422**.
   ⚠️ `unknown` is deliberately still reported as success: flagging it as an error invites the retry
   that double-posts (RULES §8).
2. 🔴 **SAP's own sentence was thrown away.** `post-transaction.ts` built its message from
   `sapError.message` — our CATEGORY label, the literal `'SAP rejected the posting'` — producing
   *"SAP rejected the posting: SAP rejected the posting"* while the real reason sat unused in
   `.detail`. Now `describeError(sapError)`, the same helper the DB record uses, so the toast and
   `sapLastError` finally agree. **This is the 28 Jul lesson recurring one layer up** — that fix
   taught the RECORD to store SAP's text; the RESPONSE was still returning the category.

**Verified against `dev/sap-mock` in `post-reject` mode**, driven create → approve → retry:

```
                BEFORE                                    AFTER
HTTP            200                                       422
success         true                                      false
message         "SAP rejected the posting: SAP            "odata: Posting period 001 2026 is not
                 rejected the posting"                     open for company code"
approve path    sapPost.message generic                   = sapLastError, SAP's own words
root tsc 0 · server tsc 0
```

⚠️ **Trap:** a stale mock from an earlier harness held port 5051 in `ok` mode, so the first run
"passed" by posting successfully. Kill 5051 before trusting a `post-reject` result.

ℹ️ The approval path (`status/route.ts`) still returns `success: true` — correct, the status change
did succeed — and surfaces the SAP outcome through the list badge and the detail panel. Left as is.

## 12.11 Release state — after BOTH 2 Aug deploys

Everything in this file is live on TYJ's server. This section is the standing state, not a checklist.

**Shipped and confirmed working:**

```
backend.tar   74ba3b3b326179cc993b7554becc673f8433ef807d67343bcc5c8ef6e67e0382   deploy 1
frontend.tar  3cf1ab4dc508a4f6299f95604def27cdab8d484267b873a6653d6f6a999f1894   deploy 2 (live)
rollback tags on their box:  :pre-0802  and  :pre-0802c   — keep until the demo ends
```

⚠️ **`9c113e6a…` and `7e8a7435…` are superseded frontend hashes** that appear earlier in this file as
history. Re-run `shasum` before any transfer; never copy a hash out of a document.

**Still open, and none of it is code:**

1. ✅ **RESOLVED 5 Aug 2026 — this item is CLOSED.** The owner sent the drafted email; TYJ opened
   posting period 08/2026 for company code SG20, and **SAP write now works in production**. The
   paragraph below is kept only so the history reads correctly.
   ⚠️ **The recurrence risk STANDS:** we send no `PostingDate`, so SAP stamps today and **every month
   boundary can close it again**, in production too. If a goods movement suddenly fails at the start
   of a month, this is why — it is TYJ configuration, not our code.
   <sub>Original entry: TYJ must open SAP posting period 08/2026 for company code SG20 before any
   goods movement can post (§12.10); email drafted at
   `docs/sap-integration/EMAIL_POSTING_PERIOD_AUG.md`.</sub>
2. ✅ **RESOLVED 6 Aug 2026 — IT-11 reversal PASSED live** (`4900534090/2026` → `4900534094/2026`,
   §14.3). This item is CLOSED; do not re-run it.
   <sub>Original entry: IT-11 reversal has never run live. Built and mock-proven only. Owner-approval
   and TYJ awareness required (RULES §11).</sub>
3. **Remove the seeded Facility data before any `mongodump` that could reach TYJ** —
   `node scripts/dev-harness/seed-facility.js --teardown` (§12.3). Local database only; it does not
   travel in the images.
4. **Delete the `fmmsprobe.*` accounts** before any such dump (§7.2 item 11). Local only.
5. **The owner-only actions in §7.2** — credential rotations, the annexure filename, IT-06 — unchanged.

**What is NOT outstanding, so nobody re-raises it:** F-1 is closed on their server; the trial date runs
to 30 Sep 2026 **— FALSE, measured 18 Aug 2026: it reads `2026-08-29T23:59Z`** (see §14.8); the safety-schedule departments are fixed (`stillMissing: 0`); the Reports overdue
count and both SAP response defects are deployed; `SAP_INTEGRATION_ENABLED=true` is already set there.


---

# 13. SESSION 18 (3–5 Aug 2026) — five batches, all deployed and confirmed

Opened with `/read-handoff`, then a **full functional sweep + code review** the owner asked for:
6 modules × 3 roles through the real UI, plus a structural review of Shift Details and Calendar.
That sweep found **5 real defects**; the session then fixed those and four more batches on top.

## 13.1 The sweep that started it — what was found

| # | Defect | Proof |
|---|---|---|
| 1 | **Department admins saw NO maintenance and NO safety events on the calendar.** `app/api/calendar/events/route.ts` scoped those two collections on `departmentName`; they store `department`, so the filter matched zero rows | super saw 2+2, dept admin 0+0 |
| 2 | **Every ticket on the calendar rendered `Ticket: undefined`.** The route reads Mongo directly, where the field is `title`; `subject` exists only in the API transform layer | 5 of 5 titles |
| 3 | **The shift layer had NEVER rendered.** `generateShiftEvents` lowercased the weekday and compared it to `workDays`, which is stored capitalised | controlled test: capitalised → 0, lowercase → 21, restored → 0 |
| 4 | **A technician's ticket status change could never be approved.** No UI anywhere offered approve/reject; the handlers existed in `app/tickets/page.tsx` and were wired to nothing | API worked when called directly |
| 5 | **Calendar leave had no PATCH/PUT/DELETE at all** — a `pending` request was permanent | all three returned 405 |

Modules that came back **clean**: Parts, Stock (incl. inventory integrity 50→57 with history row and
claim-once), Maintenance, Safety, Daily Log.

## 13.2 Batches shipped

**Batch 1 — the five above.** Calendar scope/title/shift-casing fixed; approved leave now suppresses
that day's shift (a pending request does not); ticket approval made reachable end to end; leave
gained PATCH + DELETE.
⚠️ **A cross-department write hole was found while fixing leave:** `app/api/calendar/overtime`'s
PATCH guard chained three conditions with AND, so **any** department admin passed regardless of
department. Closed and regression-tested.

**Batch 2 — the notification module** (owner asked for a deep review). 10 verified defects:
fabricated `new Date()` timestamps on every alert; a filler "Routine Check Recommended" block;
37 uncapped alerts; the workload query using `in_progress` when the enum is `in-progress`;
session-only dismissal; an unbounded `readNotifications` array; `dismissedPopup` set true and
**never reset**, which killed the login popup permanently after one "Mark all as read"; and
`POST /user-state` spreading `...body` **after** the identity fields so a client could overwrite
`userId`. All fixed. Plus dashboard quick actions greying out on locked routes, and overtime DELETE.

**Batch 3 —** notification popup double-X and "View All" not closing; `/notifications` added to the
sidebar; **`/profile` and `/settings` gated to `tyjdemo@tyjfood.com`, hidden AND blocked in
`middleware.ts`** (owner ruling: demo does not need Profile); Dashboard palette retired to a single
teal family.

**Batch 4 —** ticket status colours (open **red**, completed **blue**, verified **green**) in the
shared `lib/constants/status-colors.ts`; new ticket filters (Work Type planned/unplanned, logged
date range); and **filter-aware reports across all 10 modules** via `hooks/use-report-data.ts`.

**Batch 5 (hotfix, post-deploy) —** see §13.3.

## 13.3 🔴 THE BUG THE OWNER CAUGHT IN PRODUCTION — and its real cause

After the 5 Aug deploy the owner filtered tickets by **Work Type = Unplanned** (table showed 8) and
the report said **374**. Status filters worked; nothing else did.

**Root cause was NOT the filter logic. It was a duplicate fetch.**
`components/ticket/tickets-overall-report.tsx` seeded its state from the page's prop and then ran its
**own** `fetchAllPages` that overwrote it, using a **pre-existing `filters` prop** carrying only
`search · status · priority · department · reportType · isOpenTicket`. `durationType`, `startDate`
and `endDate` were never on that list — so batch 4's correctly-filtered rows were computed and thrown
away. Status "worked" purely because it happened to be on the list; `isOpenTicket` explains why two
screenshots differed (262 vs 374).

**Fix: deleted the component's fetch and the dead prop.** One source of truth — the next filter added
to the page reaches the report with no change to the component.
Also removed a hand-rolled `<X>` inside `DialogContent` (which renders its own) in **four** report
dialogs: tickets, daily-log, employees, meeting-minutes.

✅ **Shift-details has the same dual-fetch shape but is CORRECT** — its `filters` prop is complete and
it even prints "Applied Filters" in the document. Leave it; copy it if a report ever needs filters.

Verified at TYJ scale: 370 tickets / 12 unplanned → table 12, report 12; Unplanned+Completed → 3 and
3; unfiltered → 372. One close button.

## 13.4 The report rule, and the three shapes it had to fix

**A report contains exactly the rows the user's filters select, across all pages.**
`lib/fetch-all-pages.ts` already did the paging; it was being called with **empty params**.

| Shape | Modules | What was wrong |
|---|---|---|
| A | tickets, meeting-minutes, parts | got the current page, or the unfiltered list |
| B | locations, employees, assets | walked every page but passed `new URLSearchParams()` — filters discarded |
| C | daily-log, safety-inspection | fetched internally, never saw the filters |
| C-half | maintenance | records honoured filters, **schedules did not** — the two sections disagreed |
| ✅ | shift-details | already correct |

⚠️ **Safety is deliberately filtered CLIENT-side in the report** (`filterSchedules`), not server-side.
Its `status` is **derived** (`active` + past due → `overdue`), and the report's own summary counted
the stored value — so it listed overdue rows under "Overdue: 0". Running the table's own predicate
fixes the counts and guarantees the two agree.

## 13.5 What worked

- **Driving the real UI, not just the API.** Batch 4 verified the report *payload* and passed 12/12 —
  and still shipped a broken report, because the component overwrote it. The owner's screenshots
  found in one click what a payload assertion structurally could not. **Open the dialog.**
- **Deleting the second source of truth** instead of adding the three missing params. Patching the
  prop list would have left two fetches and re-broken on the next filter.
- **Controlled experiments over inspection.** The shift-casing bug was proven by flipping one field
  and watching 0 → 21 → 0.
- **Reading the whole chain before claiming a cause** — see §13.6 for what happened when I didn't.
- **Checking the sibling modules every time**, which is how the same double-X was found in four
  dialogs and the dual-fetch shape in shift-details.

## 13.6 🔴 Traps this session paid for — do not re-learn

- 🔴 **I reported a bug that did not exist.** I claimed the safety report would come back empty
  because the table derives `overdue` while the server filters the stored value — without opening
  `server/src/controllers/safetyInspectionController.ts:113`, which **already derives it**
  (`status:'active', nextDueDate:{$lt:now}`). The rows were never wrong; only the summary *count*
  was. **Read the server before asserting what it does.**
- 🔴 **UTC vs local timestamps, again.** `docker image inspect .Created` is UTC; file mtimes are
  local. Raw comparison makes a fresh image look stale. Compare as **epochs in one timezone**.
- 🔴 **Grepping a built bundle for minified identifiers proves nothing.** `PLATFORM_ADMIN_EMAIL` and
  `filterSchedules` read 0 in a production build because they are renamed. Grep **string literals**.
- 🔴 **Playwright pierces shadow DOM**, so Next's `<nextjs-portal>` dev-tools button matches
  `button[aria-haspopup="menu"]` and its overlay swallows clicks. A forced click returned
  "Try Turbopack" as though it were the account menu. Inject `nextjs-portal{display:none}` first.
- 🔴 **A vacuous pass is not a pass.** An empty dropdown array satisfied two "control is hidden"
  checks. Assert the menu actually opened before asserting what is missing from it.
- **Probes polluting each other's fixtures.** `write-probe` reported "LEGITIMATE WRITES BLOCKED"
  twice — both times an earlier probe had already set the ticket to the target status, so the write
  was a no-op. Reset fixtures between suites.
- **Seeded fixtures need every unique index** — `sku`, `partNumber`, `ticketId` all bit.
- **This API family wants WHOLE objects on update.** Seeded rows lacking `createdBy`/`category`/
  `reportType` 400 on a PUT round-trip. Create fixtures **through the API**, not by inserting rows.
- **FilterBar's panel starts collapsed** (`useState(false)`), so its controls are not in the DOM
  until "Filters" is clicked.

## 13.7 Release state — after the 5 Aug deploys

```
frontend.tar  32fd330f35b8e4790a4f61bcb92136159833d4024cfd690904eb6d0fdb9309ad   LIVE
backend       unchanged since 2 Aug 09:30 — NOT redeployed, their image is correct
rollback tag on their box: tyjdemomainbnew-frontend:pre-0805b
```
⚠️ Superseded frontend hashes in this file's history: `c257875c…`, `609dee2d…`. **Always re-run
`shasum`; never copy a hash out of a document.**

Deploys are **frontend-only** while `server/src` is untouched: `scp` → `sha256sum` → `docker tag …
:pre-XXXX` → `docker load` → `docker compose up -d frontend`. No `compose down`, ~10 s downtime.

## 13.8 Still open

1. ✅ **IT-11 SAP reversal — DONE 6 Aug 2026, passed live.** See §14.3. Do not re-run.
2. **Owner actions from §7.2 that remain:** rotate the leaked Atlas password, `JWT_SECRET`, the
   OpenRouter key, and `git rm --cached` the tracked session-token file. ✅ The `tyjdemo` password
   **was** changed on TYJ's server this session — that item is done.
   ⚠️ `tyjdemo@tyjfood.com` is now the **only** account that can reach Settings *and* Profile *and*
   bypass the trial lock. Losing that password locks the deployment out of its own settings.
3. **Local-only cleanup before any `mongodump` that could reach TYJ:** delete the `fmmsprobe.*`
   accounts and run `node scripts/dev-harness/seed-facility.js --teardown`.
4. **Regenerate the SAP DOCX** — it still says posting is blocked.
5. **Never exercised in any session:** Excel/bulk import, chat, calendar leave/overtime creation
   through the UI, safety-inspection *records*, the checklist picker, and print/PDF output.
6. **Design-hook config** (`.impeccable/config.json`): `gradient-text` is scoped-ignored for
   `app/page.tsx` (owner confirmed the FMMS 360 wordmark is intentional). Still firing and
   unresolved: `side-tab` on `app/tickets/[id]/page.tsx:692` (the pending-approval banner uses the
   house `border-l-2 border-l-primary`, matching 10 other sites) and `gradient-text` on
   `components/app-sidebar.tsx:169` (the same wordmark). Both need an owner ruling, not a fix.

## 13.9 How this session verified (all pasted at the time)

```
sweep          tickets 26/27 · parts+stock 15/15 · stock approval 9/9 · safety visibility 4/4
batch 1        calendar 8/8 · leave+overtime 17/17 · ticket approval 20/20
batch 2        notifications 13/13 · dismiss persistence 5/5 · overtime DELETE 6/6
batch 3        16/16 (gating hidden AND blocked, fails closed with no cookie)
batch 4        12/12 · batch 5 report fix 6/6 at TYJ scale
standing       page-smoke 13/13 · write-probe NO LEAKS · transfer-e2e 22/22
gates          root tsc 0 · server tsc 0 · check:models pass · npm run build ✓
```

---

# 14. SESSIONS 19–20 (6–18 Aug 2026) — SAP reversal proven live, then the vendor reference

§14.1–§14.6 are **session 19** (6 Aug, reversal / IT-11). §14.7–§14.9 are **session 20**
(18 Aug, vendor delivery-note / invoice reference + the new login domain).

Opened with `/read-handoff`, then a question that turned into the session: *"is reversal pending in
code as well as in server testing?"* Answer: the code was complete and wired; the **operator-facing
half was not**. Five defects were fixed, deployed frontend-only, and IT-11 was then run live.

## 14.1 What was wrong — five defects in one feature

`cancelPostedTransaction` and the `Cancel` OData call were built and correct. Everything an operator
would actually touch was not.

| | Defect | Fix |
|---|---|---|
| **D7** | `POST /api/stock-transactions/[id]/sap {action:'cancel'}` had **no check that the FMMS transaction was cancelled** — an admin could cancel the SAP document while FMMS still showed the stock issued, desynchronising the two systems on purpose | One guard in `cancelPostedTransaction` (`lib/sap/post-transaction.ts`), so it covers BOTH callers rather than each route |
| **D1** | `sapReversalStatus: 'unknown'` rendered **nothing at all** — only `'failed'` had a branch. The most dangerous state was the silent one | Amber warning naming the document. **Deliberately no button** |
| **D2** | No way to retry a failed cancellation. The API accepted `{action:'cancel'}`; the UI never sent it, so recovery needed a hand-written API call | `Retry SAP cancellation` button, shown for `sapReversalStatus === 'failed'` **only** |
| **D3** | `onChanged` was never passed by `stock-transaction-view.tsx`, so **every** SAP action showed a toast and refreshed nothing | Panel renders the outcome it just received + calls `useInvalidateStockTransactions` |
| **D4** | `sapReversalDocumentYear` was written to Mongo and returned by **zero** transforms | Added to the list and status transforms; panel renders `number/year` |

**Owner decisions taken:** fix D1/D2/D3/D4/D7; button for `failed` only, never `unknown`; build both
images, deploy nothing until asked.

🔴 **Why `unknown` gets no button, and why that must not be "improved":** SAP answers a repeat
cancellation with "already cancelled", which arrives as an ordinary `odata` rejection and is recorded
as `failed` — telling the operator the document was NOT cancelled when it was. The exact inverse of
the truth. `failed` is the only state that means SAP definitely did not act.

**Files changed (5 source + 1 harness):** `lib/sap/post-transaction.ts` ·
`components/stock-transactions/sap-posting-panel.tsx` ·
`components/stock-transactions/stock-transaction-view.tsx` · `app/api/stock-transactions/route.ts` ·
`app/api/stock-transactions/[id]/status/route.ts` · `scripts/dev-harness/concurrency-probe.js`.

## 14.2 How it was verified before shipping

```
reversal probe (API)      17/17   real mock postings, DB-level assertions
reversal panel (browser)  11/11   real dialog, real click
stale-state probe          8/8    A -> B -> FMMS -> back to A, no page reload
concurrency-probe          3/3    4 simultaneous cancels x 5 rounds -> exactly 1 reversal
transfer-e2e              22/22 · page-smoke 13/13 · check:models pass
root tsc 0 · server tsc 0 · screenshots: 3 panel states x light + dark
```

**Then all of it again inside the SHIPPING amd64 container** (`x86_64` confirmed), against
containerised Mongo + the real backend image + the mock: **36/36**, zero `ECONNREFUSED`, zero stack
traces in the container log. The self-origin route family (`/api/reports`, `reports/stats`, both
maintenance/safety schedule routes) returned 200 with real payloads — the Docker-only failure mode
from §6A.1 is not present.

⚠️ **Three traps this paid for:**
1. 🔴 **`concurrency-probe` Case 3 FAILED after the D7 guard landed — and the probe was wrong, not the
   code.** It reported `0 reversals` (not 2): its fixture cancelled a `status:'approved'` transaction
   directly, which is exactly the hole D7 closed. Fixture now cancels the FMMS transaction first.
   **Read the number before diagnosing: 0 means refused, 2 means double-fired.**
2. **`dev/sap-mock/server.js:359` hardcodes `listen(PORT, '127.0.0.1')`** — unreachable from another
   container AND from a published port (Docker forwards to `eth0`, never to the container's
   loopback). Run the mock in the frontend's own network namespace (`--network container:<name>`)
   instead of editing it.
3. **`scripts/dev-harness/seed-multi-dept.js:10` hardcodes its Mongo URI** and ignores `MONGODB_URI`.
   Publish the container's Mongo on **27018** rather than patching the script.

## 14.3 🔴 IT-11 — THE LIVE REVERSAL. Done, passed, DO NOT RE-RUN.

Owner-run against TYJ's real SAP after the deploy, TYJ aware.

**Target chosen deliberately:** `ST26080003`, not the 28 Jul pair. It is an **issue** (no PO
dependency), it was posted in **period 08/2026 which is currently open** (avoiding a cross-period
reversal), and it is cited in no annexure or email — so `4900534088` / `5000275983`, the IT-09/IT-10
evidence, stay untouched.

**Trigger:** cancelling the FMMS transaction. There is no separate reverse button, by design.
Inventory Transaction → `ST26080003` → **⋯ → Update Status → Cancelled**.

```
transaction   ST26080003  "GI SAP write test by Vone automation team"  qty 1
material      5AS13CS00001 · SG20 · 5009
original      4900534090 / 2026     <- PRESERVED
reversal      4900534094 / 2026     <- returned by SAP
FMMS          status 'cancelled' · sapReversalStatus 'reversed' · sapLastError null
audit         correlationId ST26080003 · operation cancelMaterialDocument · ok true
              errorKind null · durationMs 2199 · requestSummary 'reversal 4900534094'
              createdAt 2026-08-06T18:27:06.528Z   (7 Aug 02:27 SGT)
```

Verification commands used (re-runnable, read-only):

```bash
docker compose exec -T mongo mongosh --quiet cmms --eval '
printjson(db.stocktransactions.findOne({transactionNumber:"ST26080003"},
 {status:1,sapMaterialDocumentNumber:1,sapMaterialDocumentYear:1,
  sapReversalStatus:1,sapReversalDocumentNumber:1,sapReversalDocumentYear:1,sapLastError:1,_id:0}));'

docker compose exec -T mongo mongosh --quiet cmms --eval '
printjson(db.sap_integration_log.find({operation:"cancelMaterialDocument"})
  .sort({_id:-1}).limit(2).toArray());'
```

✅ **Confirmed by this run:** `Cancel` needs **no movement type, no `PostingDate`, no `$` query
option**. Decision 8 (cancellation-first) is empirically right; TYJ's promised "reversal movement
type" was never needed.
⚠️ **The reversal is itself a posting stamped TODAY**, so a closed month-end period breaks reversals
exactly as it breaks postings.

### 🔴 DATA WE CHANGED ON TYJ'S SYSTEMS — the audit trail

| When | Where | What |
|---|---|---|
| 2026-08-06 ~18:20Z | FMMS Mongo (`cmms.stocktransactions`) | `ST26080003.status` **approved → cancelled**; reversal fields written |
| 2026-08-06 18:27:06Z | **TYJ's SAP (QAS, S4Q client 200)** | material document **4900534090/2026 CANCELLED**; reversal document **4900534094/2026 CREATED**; 1 EA `5AS13CS00001` returned to unrestricted at SG20/5009 |
| 2026-08-06 18:27:06Z | FMMS Mongo (`sap_integration_log`) | one `cancelMaterialDocument` row, `ok:true` |

No other FMMS data was touched: `partSource:'sap'` transactions hold no local part quantity, so
`status/route.ts` skips `reverseInventoryForTransaction` and **no FMMS part changed**.

### GI/GR prefixes — settled, and the old docs were wrong

Read from FMMS's own records on their server:

```
issue    ST26070004 -> 4900534088 · ST26080001 -> 4900534091 · ST26080003 -> 4900534090
receipt  ST26070005 -> 5000275983 · ST26080002 -> 5000275993
```

**`49*` = goods issue, `50*` = goods receipt.** §2.1 and `PLAN.md`'s 28 Jul table list the pair
GI-then-GR, which implies the opposite; both now carry a correction. The §12.10 "unverified, do not
label them" warning is closed.

ℹ️ Same query showed **ST26080001 / ST26080002 — the two that failed 2 Aug on the closed period — have
since posted** (4900534091, 5000275993). Production SAP write is corroborated by their own data.

## 14.4 Release state — after the 6 Aug deploy

```
frontend.tar  88bb89c4b15a3a1e069491992e8cf1675b1213161a6d5d23ab51deb0d788193a   LIVE
backend       unchanged since 2 Aug 09:30 — NOT redeployed, their image is correct
rollback tag on their box: tyjdemomainbnew-frontend:pre-0806  (image 8435ce8b0285)
```

Deployed frontend-only, no `compose down`: `scp` → `sha256sum` → `docker tag …:pre-0806` →
`docker load` → `docker compose up -d frontend`. ~10 s downtime, backend/mongo/minio untouched.
Runbook `docs/TYJ_DEPLOY_2026-08-02.md` now proven **five** times.

⚠️ Superseded frontend hashes in this file's history: `9c113e6a…`, `7e8a7435…`, `c257875c…`,
`609dee2d…`, `3cf1ab4d…`, `32fd330f…`. **Always re-run `shasum`; never copy a hash out of a document.**

## 14.5 Found, not fixed (deliberate — owner's call)

- **Two response transforms drop every `sap*` field including `partSource`:**
  `app/api/stock-transactions/[id]/route.ts` GET (`:59-99`) and PUT (`:415-455`). Latent — nothing
  calls `getById` today (`lib/stock-transactions-api.ts:37` has zero callers) — but if either is
  wired up, `partSource` arrives `undefined` and the whole SAP panel silently returns `null`. Same
  enumerate-and-forget class as the dropped department fields.
- **A stuck `sapReversalStatus:'pending'` is unrecoverable.** The claim guard excludes `'pending'` and
  there is no reconcile for reversals as there is for postings. Hard-crash-only.
- **The D7 refusal returns HTTP 200 + `success:true`** (the route classifies only `status==='failed'`
  as failure). Message is correct and it is unreachable from the UI, but it is the same shape as the
  green-toast-over-a-failure bug fixed 2 Aug.
- `sapPostAttempts` and `sapIdempotencyKey` are written and read by nothing.
- `sap_integration_log.httpStatus` is `null` on SUCCESS (only the error path sets it) and
  `responseSummary` is declared but never written.

## 14.6 Still open

1. **Regenerate the SAP DOCX.** It still says posting is blocked and IT-11 is outstanding. Both false.
2. **Owner actions from §7.2 that remain:** rotate the leaked Atlas password, `JWT_SECRET`, the
   OpenRouter key, and `git rm --cached` the tracked session-token file.
3. **Local-only cleanup before any `mongodump` that could reach TYJ:** delete the `fmmsprobe.*`
   accounts and run `node scripts/dev-harness/seed-facility.js --teardown`.
4. **Never exercised in any session:** Excel/bulk import, chat, calendar leave/overtime creation
   through the UI, safety-inspection *records*, the checklist picker, print/PDF output. This is the
   largest untested surface a 10-user demo will meet — larger than anything SAP.
5. **Month-boundary risk:** if the demo runs past 31 Aug, TYJ must open period 09/2026 for SG20 or
   every goods movement **and every reversal** fails.

## 14.7 ✅ DELIVERED — vendor delivery note / invoice number on Goods Receipt (live 18 Aug 2026)

**TYJ (Hooi Khim, SAP team) asked 6 Aug:** can FMMS capture the **Vendor Delivery Note or Invoice
Number** on a Goods Receipt, for the AP team's payment process? Plus: issue an FMMS user ID for her.

**Answer, verified in code — WE DO NOT HAVE IT.** No such field in the GR form schema, none on
`models/StockTransaction.ts`, and nothing of the sort is sent to SAP (the receipt payload carries
material, plant, storage location, quantity, unit, PO and PO line item only).
ℹ️ **But `referenceNumber` already exists** on the model (50 chars), is already in the writable-field
whitelist (`lib/constants/stock.ts:99`), is already searchable and returned, and already renders in
`stock-transaction-view.tsx:224`. **Only the form input is missing** — so the FMMS-side capture is a
small change, not a new subsystem.

**Reply sent asking two questions** (the answers decide the size of the job):
1. Does AP need the value **in SAP** on the goods receipt document, or only recorded in FMMS?
2. Delivery note, invoice number, or both? (The invoice is often not available at goods-receipt time,
   so making it mandatory would block receipts.)

🔴 **DO NOT build the SAP half until it is verified.** Three reasons, all paid for before:
- The claim that the material document header exposes a reference field comes from `PLAN.md`
  RESULT §C (July metadata analysis), **not from anything re-verified**. The digest on the owner's
  Desktop is from the run whose transfer failed and contains no payloads.
- **The mock cannot prove it.** `dev/sap-mock` accepts any property we invent — it passed the
  `$format=json` payload that live SAP refused, which is why it was hardened afterwards.
- **The downside is not a missing field, it is a broken Goods Receipt.** An unrecognised or
  read-only property can make Gateway reject the whole posting, exactly as `$format=json` did.
  That would break a proven, live path mid-demo.
⚠️ It is also a **change to the agreed Annexure E interface scope**, and `RULES` §22 mandates a
change freeze during the test window.

**Cheap way to unblock it:** the July recon archive is on their server (`~/sap-recon-20260724-*`).
Copying it back is **file reading, not a SAP call** — no VPN write session, no posting — and its
`$metadata` settles whether the field exists and what it is called.

✅ **ANSWERED, BUILT, DEPLOYED AND PROVEN LIVE — see §14.8. Nothing here is outstanding.**
<sub>Original plan: wait for her reply, then build; write the FMMS half first but hold the deploy so
the SAP half ships in the same release.</sub>

⚠️ **The user guide will need updating** when this lands — its §5.1 lists the exact Goods Receipt
fields, so a new field makes the issued document wrong.
ℹ️ **The generator script is GONE** (it lived in a session scratchpad that has since been cleared).
What survives, all in `~/Desktop/ChatGPT context fmms/`: the issued
`FMMS360_SAP_User_Guide.docx`, an earlier `.html` version **carrying superseded wording — do not
send it**, and the 7 raw screenshots in `SAP user manual Screnshots/`. **Do not rebuild the
generator to add one row**: open the `.docx` and edit the §5.1 table in place, in Word or with
`python-docx`. House style if anything is re-made: navy `1F3864`, teal `0D7377`, band `F2F5F9`,
grey `595959`; body Cambria 11pt, headings Calibri — matching
`FMMS360_SAP_Integration_Implementation_v1.0.docx`.

### Issuing her FMMS account — two things that will otherwise waste the test

- **`accessLevel` must be `department_admin` or `super_admin`.** A standard user can create a Goods
  Receipt but **cannot approve it**, and approval is what posts to SAP — so a standard account would
  make the integration look broken.
- **`department` must be `ASRS`.** SAP storage location 5009 maps to ASRS
  (`docker-compose.yml:249`, and their live SAP transactions all show ASRS), and a department admin
  may only approve transactions **in their own department**
  (`app/api/stock-transactions/[id]/status/route.ts:36`). An admin of Demo or Facility could create a
  SAP receipt and then be unable to approve it.
- Login is restricted to `@gmail.com` / `@tyjfood.com` (`app/api/auth/login/route.ts:38`) — her TYJ
  address is fine.

## 14.8 ✅ VENDOR REFERENCE ON GOODS RECEIPT — SHIPPED AND PROVEN LIVE (18 Aug 2026)

TYJ's SAP team (Loo Hooi Khim) answered the two questions in §14.7 on 6 Aug:

- **"That information needs infeed back into SAP system and stored in the field Table :
  MSEG_XBLNR_MKPF (Field Name: Reference). This field is mandatory in the SAP system during the
  Goods Receipt (GR) process."** → it must reach SAP, not just FMMS.
- **"The user only needs to enter one of the documents. Some vendor is providing a delivery note or
  invoice number upon delivery."** → ONE free-text field, either document.

`MKPF-XBLNR` is the header property **`ReferenceDocument`** in `API_MATERIAL_DOCUMENT_SRV` — which
our own July metadata analysis had already recorded (`PLAN.md` RESULT §C) and the mock already
modelled. Client-named and independently corroborated.

⚠️ **"Mandatory in SAP" is a PROCESS rule, not an interface rule.** Material documents
`5000275983/2026` and `5000275993/2026` posted with no Reference at all. So the two receipts posted
before 18 Aug carry a blank Reference — AP may need to handle those separately.

### What shipped

`referenceNumber` (already on the model, already whitelisted, already displayed) is now captured on
the form as **Vendor Delivery Note / Invoice No.**, **mandatory for SAP-sourced Goods Receipts only**,
and posted as `ReferenceDocument` on the goods-receipt header. Goods Issues untouched.
Login allowlist gained `@acelink-logistics.com`.

🔴 **`MaterialDocumentHeaderText` was NOT touched** — it still carries the FMMS transaction number
and remains the key `reconcileTransaction` reads back (RULES §8). Two different fields.

### 🔴 PROVEN LIVE — do not re-test

```
transaction   ST26080019   Stock Receipt · SAP parts · qty 1 · 5AS13CS00001 · SG20/5009
purchase order 4610002790 line 10 · supplier "Acelink Logistics"
reference     DN-TEST-080          <- 11 chars; the operator dropped a digit, the code did NOT
                                      truncate (cap is 16 and it REFUSES above it, never shortens)
SAP document  5000276001 / 2026    · sapPostStatus posted · sapLastError null
audit row     postGoodsReceipt · ok true · errorKind null · durationMs 1865
              createdAt 2026-08-18T11:19:00.144Z
```

⏳ **Still open: TYJ has not yet confirmed the value is visible in SAP's Reference field.** The
posting succeeded *with the property present* and Gateway rejects unknown properties, so it almost
certainly landed — but "payload accepted" and "stored in XBLNR" are different claims. One screenshot
from HK closes it. **Ask for that in the same mail as the max-length question.**

ℹ️ **Not reversed** (owner ruling, 18 Aug): 1 EA `5AS13CS00001` stays received in TYJ's SAP and
ST26080019 stays approved. Recorded so nobody later wonders why that stock moved.

### 🔴 THE TRIAL DATE WAS WRONG AND WOULD HAVE KILLED THE LAST DEMO DAY

Measured on their server 18 Aug: **`trialEndDate: 2026-08-29T23:59:00.000Z`** — not the 30 Sep this
file recorded. That is **30 Aug 07:59 Singapore**, and the demo runs to 30 Aug. Every user except
`tyjdemo@tyjfood.com` would have been locked to the Dashboard on the final morning.
✅ **CORRECTED 18 Aug 2026. Verified on their server:**

```
trialEndDate  ISODate('2026-08-31T15:59:00.000Z')
Singapore     31/08/2026, 23:59:00      <- demo ends 30 Aug, so one buffer day and no more
```

Set with an explicit UTC instant via mongosh, deliberately NOT through `/settings`: that field is a
`datetime-local` input and `app/settings/page.tsx:77` does `new Date(val).toISOString()`, so the
value is interpreted in the **browser's** timezone. Typing `23:59` from India would have stored
18:29Z = 1 Sep 02:29 Singapore. **Use a UTC instant when the exact cut-off matters:**

```bash
docker compose exec -T mongo mongosh --quiet cmms --eval '
db.settings.updateMany({}, {$set:{ trialEndDate: new Date("2026-08-31T15:59:00Z") }});
const s = db.settings.findOne({},{trialEndDate:1,_id:0});
printjson({ stored: s.trialEndDate,
            singapore: s.trialEndDate.toLocaleString("en-GB",{timeZone:"Asia/Singapore"}) });'
```

🔴 **Read the real value every deploy — do not trust any document for it, including this one.**

### Two audit-log gaps, deliberately not fixed (change freeze)

- `httpStatus` is `null` on a SUCCESSFUL SAP call — only the error path sets it.
- `requestSummary` is `'1 item(s)'`: **the log does not record the reference value sent.** Only the
  transaction record holds it. Thin for AP traceability if a document is ever disputed.

### Independent review findings, all fixed before shipping

Two agents reviewed the diff. Four real defects, each fixed and re-verified:

1. 🔴 **A THIRD copy of the email allowlist** in `utils/validation.ts` gated ACCOUNT CREATION.
   Opening only the login gate would have made it impossible to create her account — the Employees
   form returns before any request. Now one shared list: **`lib/constants/email-domains.ts`**,
   imported by the login route, the Employee model and the client validator. Never re-fork it.
2. 🔴 **Editing a *pending* SAP transaction rewrote `partSource` to `'fmms'`** (pre-existing): the
   SAP badge vanished and on approval `postApprovedTransaction` never ran — FMMS recorded the
   movement, SAP was never told, no error. Fixed by seeding the state from the record and carrying
   `partSource` through `initialData`.
3. **Over-16 characters could reach SAP silently truncated.** Now **refused, not shortened**
   (`SapError kind:'config'` → `failed`, retryable), with server-side presence and length guards
   mirroring the PO guard, and one shared `SAP_REFERENCE_MAX_LENGTH`.
4. **A posted receipt's reference was still editable**, letting FMMS drift from SAP on the one field
   AP searches. Now frozen once `sapPostStatus === 'posted'` — keyed on a CONFIRMED post so a failed
   one can still be corrected and retried.

⚠️ **A claim in this repo's notes was WRONG and is corrected here: chained zod `.refine()` calls do
NOT short-circuit** on the installed zod 3.25.76 — all failing refinements report. Do not order
refinements defensively on the old assumption.

### Release state

```
frontend.tar  ad12c0612ba91030b701ba37389f68e5029c32ad5618f4642cf9dfcb96224bc5   LIVE
backend       unchanged since 2 Aug 09:30 — NOT redeployed
rollback tag on their box: tyjdemomainbnew-frontend:pre-0808  (image 9ef473499a0c)
previous live artifact preserved on the Mac as frontend-prev-live.tar (88bb89c4…)
```

Verified before shipping: 16/16 API · 8/8 form E2E · 7/7 review fixes · transfer-e2e 22/22 ·
page-smoke 13/13 · concurrency 3/3 · root tsc 0 · server tsc 0 · check:models pass. The shipping
image was also booted and hit directly, which is what proved the new shared module resolves in the
standalone output.

### Owner rulings, 18 Aug 2026 — do not re-raise

- **Hooi Khim's password stays as issued.** Flagged because that account can approve, and approval
  posts real goods movements; owner ruled it acceptable for a disposable demo account.
- **`ST26080019` is NOT reversed.** 1 EA `5AS13CS00001` stays received in TYJ's SAP.
- **The user guide (v1.1, 18 Aug) is approved as it stands.**

### ✅ RESOLVED — those further changes shipped, and the email went out

This block said the owner was still making changes and **the "done" email had NOT been sent**. Both
are now false. The changes became **session 21** (`§15`): five reported defects fixed, both tiers
rebuilt, deployed and owner-confirmed on 19 Aug, and the client email **SENT** the same day.
⚠️ The release state above (`ad12c061…` / `:pre-0808`) is therefore **superseded** — the live
artifacts are the session-21 pair in §15.6.

### Open with TYJ

1. **Confirm the Reference field on `5000276001/2026` reads `DN-TEST-080`.**
2. **What is the maximum length of that field?** We cap at 16 on SAP-standard grounds — the code now
   REFUSES above it rather than truncating, so a shorter real limit would surface as a clear error,
   but this is still an assumption.

## 14.9 What worked and what didn't — session 20

### WORKED

- 🔴 **Two INDEPENDENT review agents, given different lenses, caught what I could not.** They did not
  inherit my reasoning, so they were free to disagree — and did. One found a **third copy of the email
  allowlist** that would have made it impossible to create the client's account; the other found that
  editing a pending SAP transaction silently turned it into an FMMS one. Neither was reachable from
  the tests I had written, because my tests were shaped by the same assumptions as my code.
  **Run the review before the build, not after.**
- **Driving the real form, not just the API.** The API probe passed **11/11 while the form was still
  saving receipts with no reference.** A payload assertion structurally cannot see a rule that never
  fires in the browser. This is the session-18 lesson recurring: **open the dialog.**
- **When the UI probe failed, testing the schema in isolation instead of guessing.** One 10-line
  script settled in seconds what could have been an hour of theorising — and disproved my own stated
  explanation.
- **Booting the shipping image before calling it deploy-ready.** A green build does not prove Next's
  standalone output traces a BRAND-NEW module. Starting the container and hitting the login route
  proved `lib/constants/email-domains.ts` resolves at runtime; nothing else would have.
- **Reading the real `trialEndDate` off their server instead of trusting this file.** It said 30 Sep;
  it was 29 Aug, which would have locked all ten users on the demo's final morning.
- **Preserving the live `frontend.tar` before overwriting it.** Second session running that this
  mattered.

### DIDN'T WORK — do not repeat

- 🔴 **I asserted that chained zod `.refine()` calls short-circuit. They do NOT** on the installed
  zod 3.25.76 — every failing refinement reports. A reviewer disproved it by executing it. The real
  cause of the failing probe was `partSource` never reaching form values. **Execute the claim; do not
  reason about library behaviour from memory.**
- 🔴 **My first fix created a second source of truth.** Mirroring `partSource` into the form left the
  React state and the form value agreeing only by accident, and the obvious follow-up fix would have
  made it bite immediately. Needed a second pass to seed both from the same value. **When you add a
  mirror, ask what happens when the two disagree.**
- **Silent truncation was the wrong instinct.** Slicing an over-long reference to 16 would have left
  FMMS and SAP showing different values on the one field AP searches, with nothing to flag it.
  **Refuse loudly instead of shortening quietly.**
- **Three probe bugs, all mine, all self-inflicted:** an `employeeId` derived from `email.slice(0,3)`
  collided across two fixtures; an anchored `/^SAP parts$/` never matched because the selected option
  renders with a tick; and the part picker is `role="combobox"`, not `role="button"`. **Dump the DOM
  once rather than guessing selectors three times.**
- **The session scratchpad was cleared mid-session**, taking the Word-guide generator with it. Any
  script that must outlive a session belongs outside `/tmp`.

### Open, and owed

1. ✅ **DONE 19 Aug — the email to Hooi Khim was drafted and SENT** (§15.8). ⚠️ The two open
   questions were deliberately left out of it and remain unanswered.
2. ✅ **DONE — session 21 did exactly this**: the owner's further changes, re-verified, rebuilt,
   new checksums, deployed, then the email (§15).
3. Standing items unchanged: rotate the leaked Atlas password / `JWT_SECRET` / OpenRouter key,
   `git rm --cached` the tracked session-token file, regenerate the SAP DOCX, and the modules never
   exercised in any session (Excel import, chat, calendar leave/overtime via the UI,
   safety-inspection records, the checklist picker, print/PDF).

---

# 15. SESSION 21 (18–19 Aug 2026) — five reported defects fixed, both tiers rebuilt, client informed

Opened with `/read-handoff`, then the owner reported five issues from using the deployed build.
All five were root-caused in code before any edit, fixed, runtime-verified, built for local **and**
for TYJ, deployed by the owner, and confirmed working. The client email then went out.

## 15.1 The five defects — root cause each, not symptom

| # | Reported as | ACTUAL root cause |
|---|---|---|
| 1 | "validation error shows on the PO field when I forgot the Unit value" | **One `.refine()` checked two different things and reported both at `path: ["purchaseOrderNumber"]`.** The blank field was `items[].sapPurchaseOrderItem` ("PO line item"), so the error rendered under **PO Number** — a different section, already correctly filled — while the field at fault showed nothing. Split into a `superRefine` emitting per-item paths. **The server had always checked them separately** (`app/api/stock-transactions/route.ts:253` and `:259`); only the client conflated them |
| 2 | "the placeholder was so dark I thought I had entered the value" | Placeholders inherited `--muted-foreground`, whose lightness was **deliberately dropped to 31.1%** as a contrast fix (globals.css header warns it carries 971 uses). Measured **8.05:1** against a background where typed text is 18.71:1 — not separable in a dense form. New `--placeholder` token, **45% light / 55% dark** |
| 3 | "some mandatory fields have no asterisk" | Never marked. 7 labels in the stock form, **9 in the maintenance schedule form** (which required nine fields and marked *none*) |
| 4 | "Clear button doesn't work" (**reported by TYJ**) | `onClear` called `handleFilterChange` **three times in one tick**, each spreading the same pre-render `filters` snapshot, so calls 2 and 3 resurrected what call 1 cleared. Only Department ever cleared. Now one `setFilters`, also resetting `page` |
| 5 | "clicking a row doesn't open the details" | `<TableRow>` had no handler and no `cursor-pointer` |

Plus two owner asks: **Daily Log downtime filters** (Downtime Type + Has Downtime, both
server-side) and **USD → SGD** across the app.

## 15.2 🔴 A SECOND, INERT BUG FOUND WHILE FIXING #2 — do not re-introduce

`components/ui/select.tsx` carried `placeholder:text-muted-foreground` **on a `<button>`**. A button
has no `::placeholder`, so that class had never applied — select placeholders were rendering at
**full foreground darkness**, worse than inputs. Radix marks the trigger `data-placeholder`; the
rule is now `data-[placeholder]:text-placeholder`. **A `placeholder:` variant on anything that is
not an `<input>`/`<textarea>` is dead code.**

## 15.3 The currency change — what it touched and what it deliberately did not

New **`lib/currency.ts`** is the single source: `CURRENCY_CODE = 'SGD'`, `CURRENCY_SYMBOL = 'S$'`,
`formatMoney()`. Applied to 44 symbol sites + 11 JSX-literal sites + 9 `($)` labels + 15 `USD`
literals. Both `StockTransaction` model defaults are now `SGD`.

- ⚠️ **`lib/sap/*` and the `sap-parts` module are UNTOUCHED on purpose** — SAP's currency is echoed
  verbatim (`RULES.md` §14). Never reformat a SAP-sourced value.
- **Owner ruling: no bulk write to TYJ's data.** Their 73 existing transactions keep a stored
  `'USD'`; `stock-transaction-view.tsx` now renders `CURRENCY_CODE` unconditionally, so the stored
  value is cosmetically dead rather than migrated. Deliberate — a bulk update was offered and declined.

## 15.4 🔴 A REGRESSION I INTRODUCED, AND WHAT CAUGHT IT

Adding the row click needed `stopPropagation` on the action menu. I copied `preventDefault()`
alongside it from `parts-table.tsx` — **and that broke the menu.** Radix closes its menu from its own
click handler and **skips closing when the event is defaulted**, so the menu stayed open over the
page with `body { pointer-events: none }` stuck on. Every subsequent click was swallowed.

**`transfer-e2e` caught it** — it timed out waiting for the next row's menu button. The suite is
worth its runtime for exactly this.

🔴 **RULE: on a `DropdownMenuItem`, use `stopPropagation` ONLY — never `preventDefault`.** Measured
in a browser, not theorised. The comment at `stock-transaction-list.tsx` says so at the call site.

⚠️ Second lesson from the same failure: the FIRST re-run after the fix still crashed, at a *different*
step (the part picker). That one was **dev-server staleness after many hot reloads**, not code —
restarting `next dev` and warming the route gave **22/22**. Read the failure, do not assume it is the
same cause.

## 15.5 🔴 FOUND, VERIFIED, DELIBERATELY NOT FIXED — live on TYJ's server today

**The same stuck-menu bug is PRE-EXISTING in three other files**, because they carry the
`preventDefault` pattern I copied from:

```
components/parts/parts-table.tsx
components/maintenance/maintenance-record-table.tsx
components/maintenance/maintenance-schedule-table.tsx
```

**Confirmed in a real browser on `/parts`**, not inferred: after clicking any menu item →
`menu still open: true`, `body pointer-events: none`. Left alone because it was outside the five
reported items (`PLAYBOOK` §7: list it, do not silently fix it). **It is a one-word deletion per
handler.** Offer it at the start of the next session.

## 15.6 The build — and why the backend change is inert

`server/src/models/StockTransaction.ts` got the SGD default, so `server/src` changed for the first
time since 2 Aug 09:30. **But `stockTransactionRoutes` is imported at `server/src/index.ts:27` and
never mounted** — verified, there is no `app.use()` for it — so the change is **inert at runtime**
and a frontend-only ship was equally valid. Both images were built anyway to keep source and
artifact in sync.

```
local    tyjfmms-frontend / tyjfmms-backend        arm64, baked URL EMPTY (correct for local)
release  tyjdemomainbnew-frontend / -backend       amd64
proof    architecture amd64/linux both
         /app/.next/static: localhost:5001 -> 0 · 10.65.28.101:5001 -> 4   (same count as 2 Aug)
         image markers: split PO message 3 · "Downtime Type" 4 · --placeholder 1
                        OLD conflated message 0 · literal USD 0
backend.tar   0291950528d5beeeabfc6f68694e342c506080897061d2ecc56a2281dfa313ab
frontend.tar  d4a3f4a936c2c465ea5360eb27e8bd72018533d9d05fce1bb57ffe31806c0a37
```

🔴 **NEW DOCKER TRAP, paid for this session: `docker save <repo>` without a tag saves EVERY TAG in
that repository.** The first `frontend.tar` came out at **112 MB instead of 80 MB** because it
contained both the new build *and* the `:0818-live` rollback image I had just tagged — loading it on
their server could have installed the stale image. **Always `docker save repo:tag`**, and verify:

```bash
tar -xOf frontend.tar manifest.json | python3 -c "import json,sys; print([i['RepoTags'] for i in json.load(sys.stdin)])"
# must print exactly ONE image
```

**Docker housekeeping (owner-requested):** ~21 GB reclaimed — `docker builder prune -af` (19.62 GB)
plus stopped containers. ⚠️ **Pruned BY CATEGORY, never `docker system prune -a`**: the Mac also
holds **10 `cake-delight-*` images from a different project** that a blanket prune would destroy.
Volumes untouched (59, verified before and after).

## 15.7 ⚠️ `docs/TYJ_DEPLOY_2026-08-02.md` had two STALE blocks — corrected this session

Acting on either would have broken a deploy:
1. **Step D asserted the 2 Aug checksums** as "must be exactly" — four builds out of date.
2. **The Rollback section retagged `:pre-0802`**, i.e. it would have rolled the frontend back to the
   **28 July** build, not the previous one.

Both now say to use the current release's measured checksum and to re-tag per deploy.

## 15.8 ✅ EMAIL TO TYJ — SENT 19 Aug 2026

Covers the vendor delivery-note / invoice feature (live, material document `5000276001/2026`,
reference `DN-TEST-080`, 16-character cap) and **Hooi Khim's new FMMS account with credentials**.
Draft retained at `docs/sap-integration/EMAIL_VENDOR_REFERENCE_AND_ACCOUNT.md`.

- Her account is **Department Administrator / ASRS** — deliberate: a standard user can create a
  goods receipt but **cannot approve it**, and approval is what posts to SAP, so a standard account
  would have made the integration look broken (§14.7).
- ⚠️ **She cannot change her own password** — `/profile` is held for the platform-owner account in
  this build. Rotate it after the demo.
- **Deliberately omitted on the owner's instruction:** the two open questions, and the fact that
  `5000275983/2026` and `5000275993/2026` carry a **blank** Reference (the field did not exist when
  they posted). AP may need to handle those two separately.

## 15.9 How this session verified

```
schema probe (isolated)   6/6    incl. the exact reported case + per-item indexing
real form E2E             error lands under "PO line item *", exactly 1 error, not on PO Number
                          filling it -> submits; stored currency SGD; ZERO SAP postings
daily-log filters (API)   planned 3 / unplanned 1 / not_recorded 4 · with 4 / without 4
                          combined 2 and 1 · totals == row counts (paginator agrees)
department scoping        prod admin + normal_user see 0 of the Maintenance fixtures under EVERY
                          new filter · no token -> 401
clear button (browser)    all four filters set -> ALL_CLEARED true, badge gone
row click (browser)       non-interactive cell opens detail · menu does NOT · exactly 1 dialog
placeholder (browser)     4.93:1 measured live, typed text 19.50:1 -> 4.0x separation (was 2.3x)
transfer-e2e              22/22        page-smoke 13/13
root tsc 0 · server tsc 0 · check:models pass · npm run build ✓ (99/99 pages)
```

## 15.10 What worked / what didn't

**WORKED**
- **Root-causing all five before editing anything.** Four of the five were not what the symptom
  suggested — the "PO field" bug was a `path` in a schema, the "dark placeholder" was a token shared
  with 971 secondary-text uses, and "Clear doesn't work" was a stale closure, not filter logic.
- **Executing the claim instead of reasoning about it.** The zod split was proven with a 40-line
  isolated probe covering six cases *before* touching the UI — the session-20 lesson applied.
- **Measuring the contrast rather than eyeballing it.** 8.05:1 vs 18.71:1 is what justified a new
  token instead of "make it lighter"; the live browser then read back 4.93:1.
- **Checking the sibling modules.** That is how the stuck-menu bug was found in three other files.
- **Verifying the shipping image by behaviour**, not by trusting the build: grepping the new strings
  *and* the strings that had to be gone.

**DIDN'T WORK — do not repeat**
- 🔴 **Cargo-culting `preventDefault` from a neighbouring file** without asking what it was for.
  It broke the menu, and the file I copied from **has the same bug** (§15.5).
- 🔴 **A `.click()` from `eval` does not open a Radix menu**, so an early "no dialog opened" result
  was a **vacuous pass**. Assert the menu actually opened before asserting what it did not do.
- 🔴 **`docker save` without a tag** (§15.6). Caught only because 112 MB ≠ 80 MB looked wrong.
- **A regex leak-check for SAP technicals flagged `101` inside the server IP `10.65.28.101`.**
  Read the match before acting on the count.
