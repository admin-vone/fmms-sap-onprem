# Demo-readiness audit — 2 Aug 2026

> ## Follow-up pass — 2 Aug 2026 (later the same day)
>
> The register below was worked down item by item. **Nine items fixed**, two verification gaps
> closed, Facility seeded, and **two demo-blockers found that this audit did not have**. Full detail
> in §"Follow-up pass" at the end of this document. Corrections to findings in this audit are marked
> inline as **[CORRECTED]**.

Functional sweep of FMMS 360 against the **local Docker build** on `http://localhost:3000`, as all
four demo accounts, answering one question: *can ten confused maintenance staff do ordinary work for
15–20 days on an air-gapped server with no developer present?*

Severity is **demo risk**, not CVSS.

---

## Verdict

**Yes, with two fixes that are already in this working tree — and one caveat the owner must decide on.**

The application is in materially better shape than the brief implied. Across **76 page-loads** (19
modules × 4 roles) every page rendered with a real heading and no console or page errors, on `:3000`
**and** on `:80`. Empty states carry helpful text rather than blank panels, empty-form submits produce
visible validation, the back button and mid-form refresh both land on a usable page, and the trial
lock is correctly inert while the trial is valid (expires 29 Aug 2026).

Two demo-blockers were found and fixed, both runtime-proven:

1. **A department admin could read, rename and permanently DELETE another department's maintenance
   schedules and records.** Proven at the database, not the status code. This is data loss between the
   two departments TYJ will demo with.
2. **A `normal_user` was shown "Create Notice", allowed to fill the whole form, and then told
   *"Failed to create notice. Please try again."*** — an instruction to retry an action that can never
   succeed.

**The caveat:** these fixes are in the working tree only. TYJ still runs the 28 Jul build, so neither
is on their server until the next build ships. The maintenance leak is live there today.

**What would most improve the demo, and is not a code fix:** the Facility department is essentially
empty (0 parts, 0 tickets, 0 daily-log activities, 0 stock transactions against ASRS's 14/312/418/68).
Half the demo accounts will open half the modules onto a correct but empty screen. That is a data
decision, not a defect — see R-10.

---

## What was run

| Probe | Coverage | Result |
|---|---|---|
| Read sweep | 35 list/stats endpoints × 4 roles + no-token | reads correctly scoped; 401 without a token everywhere |
| Page sweep (browser) | 19 modules × 4 roles, asserting on **rendered content**, not HTTP 200 | 76/76 OK on `:3000`; 76/76 on `:80` |
| Write sweep | 11 modules × 10 checks (create/blank/300-char/injection/double-submit/edit/cross-dept edit+delete/normal_user/no-token) | findings below |
| Maintenance vectors | 6 cross-department vectors, verdict read from Mongo | 4 leaks found → fixed |
| Maintenance regression | 13 checks that the fix took nothing away | 13/13 |
| UI functional | empty states, empty-form submit, back button, refresh mid-form, hidden vs refused controls | 14/14 |
| Final checks | concurrency, referenced delete, trial lock, Reports figures | 8/8 |
| Ticket cross-department | GET/PUT/DELETE a non-open ASRS ticket as Facility | 403/403/403 — correct |

Both tiers typecheck at **0 errors**; backend and frontend images were rebuilt and are running.

---

# Fixed

### F-1. CRITICAL — A department admin can read, rewrite and DELETE another department's maintenance data

**Module:** `/maintenance` · **Role:** `department_admin` (Facility) against ASRS rows · **Fixed**

`server/src/routes/maintenanceRoutes.ts` gates every mutation with `requireMaintenanceAdmin`
(`super_admin || department_admin`) — the coarse half. The **row-level** half was missing: the
controller never compared the target row's department to the caller's. `requireAccessLevel` cannot do
it, because the row's department is not known until the row is loaded. The safety-inspection twin has
had this rule since the 30 Jul audit (T3-1); maintenance was never given it.

Reproduction — as `fmmsprobe.facility@gmail.com` (Facility) against an ASRS schedule:

```
########## BASELINE ##########
  setup: ASRS admin created schedule 6a6e4d93d3f081b85c6af510 (201)

-- V1..V3 SCHEDULES, as Facility admin against an ASRS row --
  403   want=403   V1 GET ASRS schedule by id
  200   want=403   V2 PUT ASRS schedule | db title=ZZVEC HIJACKED
  200   want=403   V3 DELETE ASRS schedule | db rows=0
-- V5..V6 RECORDS --
  200   want=403   V5 GET ASRS record by id
  200   want=403   V6 PUT ASRS record | db adminNotes=ZZVEC touched by facility
```

The verdict is the database, not the status: `db title=ZZVEC HIJACKED` is the ASRS schedule after the
Facility admin renamed it, and `db rows=0` is that schedule after the Facility admin destroyed it.
The contrast that proves this is a maintenance-specific gap rather than a general one:

```
5. FACILITY admin DELETE ASRS safety schedule : 403 | Forbidden - you can only delete
   safety inspection schedules in your own department
```

**Fix:** `server/src/controllers/maintenanceController.ts` — added `mayManageDepartment` +
`denyCrossDepartment`, mirroring `safetyInspectionController.ts`, applied to `getScheduleById`,
`updateSchedule`, `deleteSchedule`, `getRecordById`, `updateRecord`, `deleteRecord`. Update paths also
`delete updates.department` for non-super-admins, so an edit cannot move a row out of scope.

⚠️ **One deliberate design decision:** a row with **no** department stays manageable. 62 of TYJ's 228
maintenance records and 3 of their 16 schedules carry no department; denying on absence would have
locked department admins out of real data mid-demo — introducing a worse blocker than the one being
closed. This matches the Next tier's own existing idiom for this entity
(`app/api/maintenance/schedules/[id]/route.ts:39` — `if (entityDept && !canAccess(entityDept))`).

After the fix, same probe:

```
########## AFTER FIX ##########
  403   want=403   V1 GET ASRS schedule by id
        Forbidden - you can only view maintenance schedules in your own department
  403   want=403   V2 PUT ASRS schedule | db title=ZZVEC ASRS schedule
        Forbidden - you can only update maintenance schedules in your own department
  403   want=403   V3 DELETE ASRS schedule | db rows=1
        Forbidden - you can only delete maintenance schedules in your own department
  403   want=403   V5 GET ASRS record by id
  403   want=403   V6 PUT ASRS record | db adminNotes=
```

The title is unchanged, the row survives, and the record's field was not written.

**Regression — the fix took nothing away (13/13):**

```
  PASS  ASRS admin CREATE own schedule | 201
  PASS  ASRS admin GET own schedule
  PASS  ASRS admin EDIT own schedule | db title=ZZREG own EDITED
  PASS  super GET ASRS schedule
  PASS  super EDIT ASRS schedule | db title=ZZREG super edited
  PASS  ASRS admin GET department-less schedule | 200
  PASS  Facility admin GET department-less schedule (also allowed by design) | 200
  PASS  super:  schedules/records/stats all 200 | schedules=17 records=100 stats=200
  PASS  asrs:   schedules/records/stats all 200 | schedules=13 records=100 stats=200
  PASS  facility: schedules/records/stats all 200 | schedules=1 records=0 stats=200
  PASS  normal: schedules/records/stats all 200 | schedules=1 records=0 stats=200
  PASS  normal_user CREATE refused | 403 Insufficient access level
  PASS  super DELETE cleanup
13 passed, 0 failed
```

---

### F-2. HIGH — A `normal_user` is offered "Create Notice", fills the form, and is told to try again

**Module:** `/notice-board` · **Role:** `normal_user` · **Fixed**

`app/notice-board/page.tsx:93` computed `const canCreateNotice = !!user` — commented "all
authenticated users" — while the server requires an admin. Every other module measured hides its
create control from a `normal_user` (`/assets`, `/maintenance`, `/safety-inspection` all showed
`none`); notice-board showed `["Create Notice"]`.

Reproduction — log in as `fmmsprobe.user@gmail.com`, open `/notice-board`, click **Create Notice**,
fill title and content, submit:

```
--- what the normal_user SEES ---
toasts: ["Failed to create notice. Please try again."]
dialog still open: true

--- what the API actually returned ---
  403 POST /api/notice-board :: {"error":"Backend request failed",
      "details":"{\"success\":false,\"message\":\"Insufficient role permissions\",
      \"code\":\"INSUFFICIENT_ROLE\"}"}
```

The real reason exists but is buried in a `details` string the UI never surfaces. The user is told to
retry something that cannot succeed — the prompt's "control that does nothing" plus "error state with
no way out". Over three weeks a technician will hit this and log it as a bug.

**Fix:** one line — `canCreateNotice` now reuses `canManageNotices`, the page's own
already-correct rule (`super_admin || department_admin`), which is exactly the server's rule.

After the fix:

```
  PASS  normal_user        "Create Notice" buttons=0 (expected 0)
  PASS  normal_user can still READ notices | h1="Notice Board" textLen=305
  PASS  department_admin   "Create Notice" buttons=1 (expected >0)
  PASS  super_admin        "Create Notice" buttons=1 (expected >0)
4 passed, 0 failed
```

---

# Reported, not fixed

Ordered by demo risk. None of these stops a user completing work; each changes behaviour the client
has accepted, needs an owner ruling, or is cosmetic.

### R-1. MEDIUM — Double-submitting a form creates duplicate records

Two identical creates fired in parallel both succeed on **assets, tickets, daily-log, meeting-minutes,
safety schedules and stock transactions**. Assets are the worst case: two rows with an *identical
serial number*, which is meant to be an asset's unique identity.

```
{ assetName: 'ZZPROBE dup 1785613451320', serialNo: 'ZZPROBE-1785613451320' }
{ assetName: 'ZZPROBE dup 1785613451320', serialNo: 'ZZPROBE-1785613451320' }
```

Parts are the counter-example and show the right shape — `409/201`, one rejected by the unique index
on `partNumber`. Ten users on flaky wifi double-clicking Create will produce duplicates. **Not fixed:**
adding unique indexes to live collections is a data migration on TYJ's real data (existing duplicates
would block index creation), which is an owner decision, not a demo patch.

### R-2. MEDIUM — No length cap on several free-text titles

A 300-character title is accepted and stored by **tickets, parts, daily-log, meeting-minutes and
stock transactions**. Maintenance (`title must be at most 200 characters`), assets and safety
schedules correctly reject it. A 300-character ticket title will distort the tickets table for
everyone. Cosmetic but very visible; a table-layout risk rather than a data risk.

### R-3. MEDIUM — Generic proxy error text replaces the real message

The Next→Express proxy wraps failures as `{"error":"Backend request failed"}` and puts the real
message in a `details` string. A `normal_user` creating a notice saw `Backend request failed`; a
300-character notice title produced the same. F-2 removed the most likely path to it, but the envelope
still hides real messages elsewhere. Surfacing `details.message` in the toast would make every refusal
in the app comprehensible at once.

### R-4. LOW/MEDIUM — Deleting a location silently orphans the assets in it

```
DELETE referenced location -> 200 | Location deleted successfully
asset.location still = "ZZR referenced location"
```

No warning, no cascade, no reference count in the confirm dialog. The assets list still loads (no
crash), and the asset simply names a location that no longer exists. Worth a "3 assets are in this
location" line in the confirm dialog before the demo.

### R-5. LOW — Concurrent edits are last-write-wins with no warning

Two roles saving the same location simultaneously both got `200`; the second silently overwrote the
first (`stored="ZZC by SUPER admin"`). No version field, no conflict notice. Correct enough for 10
trusted users, and matching the rest of the app — recorded so it is a known property, not a surprise.

### R-6. Owner ruling needed — what a `normal_user` may create

A `normal_user` can successfully create **tickets, daily-log activities, meeting minutes, stock
transactions and parts**. Tickets and daily-log entries are almost certainly intended (that is a
technician's job in a CMMS). **Meeting minutes and stock transactions are worth a deliberate ruling** —
a stock transaction created by a technician still requires admin approval before inventory moves, so it
is not a stock-integrity hole, but it may not be what TYJ expects. (`normal_user` creating a part is
already logged in `HANDOFF` §7.4.)

### R-7. LOW — `/api/tickets/stats` 500s, but nothing calls it

`lib/tickets-api.ts:108` calls `/tickets/stats`; no such route exists, so it falls through to
`app/api/tickets/[id]/route.ts` with `id="stats"` and 500s for every role. **`getTicketStats` has zero
consumers** — along with `getMyTickets`, `getTicketsByAsset`, `getTicketsByDepartment` — so this is
unreachable from the UI and is **not** a demo issue. Delete the dead methods or add the route.

### R-8. COSMETIC — `departmentBreakdown` is empty for department admins

`/api/employees/stats` and `/api/daily-log-activities/stats` return `departmentBreakdown: []` for a
`department_admin` while returning correct totals. Any chart bound to that array renders empty for
them, correct for a super admin. Totals themselves are right and correctly scoped.

### R-9. INFORMATIONAL — HTML-escaped department names in legacy data

`stocktransactions` and `activitylogs` contain `Warehouse &amp; Inbound`. These rows are from
**Sept 2025** and the live write path is clean — verified by storing
`Ampersand & quote " apostrophe ' angle <script>alert(1)</script>` through the API and reading it back
from Mongo **verbatim**, unescaped, with no 500. Legacy data only; a super admin sees the raw entity in
the stock department filter.

### R-10. INFORMATIONAL — Data shape will dominate the demo's first impression

Only **2** departments exist (ASRS, Facility) but assets carry **8** department values
(`Information technology`, `Production`, `Quality Assurance`, `Quality Control`, `Service`,
`Warehouse & Inbound`) — those assets are visible only to a super admin. Meeting minutes carry
`Maintenance` and `Production`. 62 maintenance records and 3 schedules have no department at all
(the constraint behind F-1's design decision).

Most importantly, **Facility has almost no data**: 0 parts, 0 tickets, 0 daily-log activities, 0 stock
transactions, 1 asset. Both Facility accounts — half the demo logins — open most modules onto a
correct, well-worded, but empty screen. If TYJ's demo is meant to show the product working, seeding
Facility (or demoing entirely as ASRS) matters more than any fix in this document.

### R-11. COSMETIC — Back button leaves the dialog mounted on the previous page

Opening a create dialog then pressing Back navigates correctly and the destination is fully usable,
but `dialogsLeft=1` — the dialog stays mounted on the page behind. No functional impact observed.

### R-12. INFORMATIONAL — Maintenance **record** updates are not audit-logged

Schedule updates write to `logtrackings` (`action: 'update', module: 'maintenance'`); the record PUT in
this sweep produced no entry. Adjacent to the `HANDOFF` §7.4 "audit logging missing on 7 modules"
Annexure C gap, but maintenance records are not on that list, so noting it here.

---

## Confirmed still-true (not re-reported as new)

Per the brief, `HANDOFF` §7.4 items were verified as still-present, not re-raised: report totals
computed from the current page only, the three hardcoded chart datasets on `/reports`, `/asset-types`
as a mock, `normal_user` can create a part, `/settings` and Feedback locked to one email, no image
compression. The deliberate items were left alone: atomic stock approval, the print generators' light
palette, unconsolidated print CSS, `shouldCreateStockTransaction` returning false, the `!important`
block, `data/employees-sample.ts`, the gradient wordmark, and the standalone SAP module.

Also **verified working**, contradicting nothing but worth recording:

- **Reports returns real figures, not the §6A.1 wall of zeros** — 66 non-zero numeric fields for both
  super and department admin, and a `normal_user` report contains **no** ASRS strings.
- **The trial lock is inert while valid** — `/api/settings/trial` answers **200 on `:3000` with no
  nginx**, `trialEndDate: 2026-08-29`, and all 19 routes were reachable for all four roles.
- **Tickets are correctly scoped.** A non-open ASRS ticket returns 403 to the Facility admin on GET,
  PUT and DELETE, each with a readable message. The 217 ASRS tickets a Facility user *does* see are
  `isOpenTicket: true`, which `models/Ticket.ts:58` documents as "all departments can see this
  ticket" — by design, not a leak.
- **Read scoping is sound** across 35 endpoints; every one returns 401 without a token.

## Three "defects" that were measurement bugs

Recorded because the brief warns about exactly this, and it happened three more times:

1. **`/api/tickets/stats` 500** — my probe invented a call the UI never makes (R-7).
2. **"`/activity-log` leaks ASRS rows to Facility users"** — the page calls `/api/log-tracking`, not
   `/api/activity-logs`; its rows were correctly Facility-scoped. I had probed the wrong endpoint.
3. **"Dashboard `Failed to fetch` on four endpoints"** — in-flight login requests aborted by my sweep
   navigating away. A run that waits 5s after login records **zero** failed requests and zero ≥400
   responses.

A fourth nearly shipped: a "blank ticket title is accepted" finding that was really my cloned payload
carrying a populated `subject` alias. Sending both blank returns
`400 Subject/Title and description are required`.

---

## Damage disclosure — changes I made to the Docker database

Every probe row was tagged and deleted; all twelve collection counts are back to baseline
(assets 55, tickets 312, locations 16, schedules 16, records 228, parts 14, checklists 4,
meeting minutes 12, notices 9, daily-log 418, stock 68, safety 4). Three things did not fully revert:

1. 🔴 **One real record was modified.** The baseline run for F-1 wrote
   `adminNotes: "ZZVEC touched by facility"` into maintenance record
   `690dd2f91b4518d1943e8cdc` (*Octopus Compressor 1-2*, ASRS, completed, admin-verified). **Its previous
   value was not recoverable** — maintenance-record updates are not audit-logged (R-12) — so I cleared
   the field to `""` rather than inventing a plausible verification note. 222 of 228 records have an
   empty `adminNotes`, so this is the majority state, but if that record's note mattered it is gone.
   Subsequent probes were changed to create their own rows; no other client data was written.
2. **The ticket counter advanced.** Probe tickets consumed `TKT-2026-000036`…`000043`. The rows are
   deleted; the sequence does not roll back, so the next real ticket will skip those numbers.
3. **`updatedAt` moved** on a few rows touched by edit probes.

Nothing was committed. `docker compose down -v`, `volume prune` and `system prune -a` were never run.
The `fmmsprobe.*` accounts still exist and **must be deleted before any `mongodump` that could reach
TYJ** (`HANDOFF` §7.2 item 11).

---

## What I could NOT test

Silence here would read as coverage, so this is explicit.

**Deliberately not exercised — would have moved real data:**
- **The stock approval lifecycle end to end** (`draft → pending → approved`) and `transfer-e2e`'s 22
  checks. Approving a transaction moves real inventory in TYJ's parts data and writes
  `inventory_history`. I verified stock **reads**, creation, validation, cross-department refusal and
  deletion, but **not** an approval, and **not** the atomic transaction path. Since I rebuilt the
  backend image, the stock regression suite ought to be run against a throwaway harness
  (`HANDOFF` §9.1) before shipping.
- **Deleting a maintenance record** (V7) — the read and write vectors proved the hole without it.
- **Employee create/delete**, because it mints real accounts and touches the SEC-1 privilege surface.

**Not reached in this session:**
- **Media upload / image display** — the `NEXT_PUBLIC_SERVER_URL` + `/api/media` path that
  `HANDOFF` §3 calls the most expensive trap in the project. Untested here in either topology.
- **Excel/bulk import** for assets (`excel-upload/*`, `bulk-import`).
- **Chat**, **notifications** beyond page render, **calendar leave/overtime creation** (list reads only;
  `/api/calendar/events` requires date params and 400s without them, which the UI always supplies).
- **Print/PDF output** — that a report *opens* was checked; the generated document's content,
  pagination and mono/colour output were not (session 15 verified these).
- **Safety-inspection records** (as opposed to schedules) and the checklist **picker** inside the two
  schedule forms. `checklist-probe.js` was **not** run: it clears the `checklists` collection, which
  holds the owner's four real rows.
- **Dark mode contrast** — session 15's 2,305-node verification was taken as current.
- **Employee analytics + the Overview redesign**, and the **report builder** dialog, both named in the
  brief as new and unexercised. Page render was confirmed; their controls were not driven.
- **Real concurrent load** — "ten users at once" was simulated only as paired parallel requests.

**Out of scope by instruction:** `/asset-types`, `/sap-parts`, `/feedback`, `/settings`.

---

## Recommended before the demo

1. **Build and deploy.** Both fixes are working-tree only; the maintenance leak is live on TYJ's 28 Jul
   build today. Follow `HANDOFF` §4 — amd64, `--no-cache`, backend context `./server`, and bake
   `NEXT_PUBLIC_SERVER_URL=http://10.65.28.101:5001`.
2. **Run the stock regression suite** against a throwaway harness — the backend image changed.
3. **Decide the Facility data question** (R-10). It shapes the demo more than any fix here.
4. **Delete the `fmmsprobe.*` accounts** before any dump that could travel to TYJ.
5. Consider R-1 (duplicate-on-double-submit) and R-3 (surface the real error message) — both are
   small, and both are the kind of thing ten users over three weeks will find.

---

# Follow-up pass — 2 Aug 2026

Every finding above was worked one at a time. Each fix below carries pasted runtime output; where a
fix is **not** runtime-proven that is stated rather than implied.

## Two demo-blockers this audit did not have

Both were introduced by the trial auto-lock shipped earlier the same day, and both are fixed.

### F-3. CRITICAL — a fresh install booted **already locked**

`server/src/models/Settings.ts` defaulted to `trialEndDate: 2025-10-20`, roughly ten months in the
past, and `GET /api/settings/trial` auto-creates that document when none exists
(`routes/settings.ts:17`). Harmless while the trial was cosmetic. Once the lock became real, **any
new deployment would redirect every route except the Dashboard from first boot**, before an admin
could set a date — recoverable only through the bypass account.

Defaults are now relative — a fresh install starts a live 30-day window:

```
=== fresh install now auto-creates: ===
{"trialStartDate":"2026-08-02T03:22:22.687Z","trialEndDate":"2026-09-01T03:22:22.687Z"}
```

Existing deployments are untouched: a Mongoose default applies only on document creation.

### F-4. CRITICAL — media upload 404'd on TYJ's exact topology

`lib/cloudinary-config.ts` posts to `${NEXT_PUBLIC_SERVER_URL}/api/media/upload`, baked empty, so the
request is same-origin — which only reaches Express when **nginx** routes `/api/media`. TYJ's server
has no nginx and serves on `:3000` (`HANDOFF` §3):

```
http://localhost      (nginx) POST /api/media/upload -> 401   reaches Express
http://localhost:3000 (Next)  POST /api/media/upload -> 404   no route
```

Fixed with `app/api/media/upload/route.ts`, streaming the multipart body so the boundary and file
survive. Proven end to end against a no-nginx origin:

```
{"success":true,"secure_url":"/media/misc/1785641260161-56a5fe23-upload-test.jpg"}
  written: 763706 bytes / source: 763706 bytes
  cmp: IDENTICAL (stream preserved the file intact)
  wrong type -> {"success":false,"message":"Unsupported file type: text/plain..."}
```

Display was never broken — `next.config.mjs:30` already rewrites `/media/:path*` to the backend.

## Verification gaps from "What I could NOT test" — closed

**Stock approval lifecycle — 22/22.** Run on the throwaway harness (never against Docker, since
approval moves real inventory). Verified at the database, not the status code:

```
TOTAL: 22, FAILED: 0
=== inventory_history rows written by the approval ===
  PT-M-001 | -5        (source leg)
  PT-P-001 | +5        (destination leg)
```

**Media upload** — see F-4.

## Fixed from the register

| Item | Result |
|---|---|
| **R-3** | `{"error":"Backend request failed"}` → `{"success":false,"message":"Insufficient role permissions"}`, which `lib/api.ts` surfaces verbatim |
| **R-1** | `safety-inspection-schedule-form.tsx` submit button now `disabled={isSubmitting}` with `Loader2`; set before the first `await`, reset in `finally` |
| **R-7** | 4 dead ticket methods deleted (0 consumers) |
| **R-2** | 300-char titles now rejected on ticket and part; normal titles still create |
| **R-8** | `departmentBreakdown: []` → `[{"_id":"Maintenance","count":1,"activeCount":1}]`, matching the total, no cross-department leakage |
| **R-4** | Location delete now names what it orphans: *"Delete "Store Room"? 1 asset still references it and will be left pointing at a location that no longer exists."* |
| **R-12** | Audit logging added to the maintenance record PUT, mirroring `schedules/[id]/route.ts:276`. ⚠️ **Not runtime-proven** — a valid record-create payload could not be constructed against the harness (bare `"Validation failed"`, nothing in the Express log) |
| **R-10** | Facility seeded — see below |

**A second bug found while fixing R-1:** `meeting-minutes-form.tsx` rendered `<LoadingSpinner />`
*inside* its submit button. That component is the full-page splash — "Loading FMMS 360" plus a
progress bar and skeleton cards (`components/loading-spinner.tsx:25`). `STATE.md` records this exact
mistake being fixed in the calendar; it was still live here. Now `Loader2`. Zero `LoadingSpinner`
usages remain inside any button.

## R-10 — Facility seeded

`scripts/dev-harness/seed-facility.js` writes **through the API as the Facility admin**, so model
validation, `pre('save')` hooks and department scoping all run as they do for a real user. Every id
is recorded in `.facility-seed.json`; `--teardown` deletes exactly those rows and nothing by name.

```
Facility:  1 asset / 0 parts / 0 tickets   ->   7 assets / 12 parts / 12 tickets
Totals reconcile exactly: assets 55 -> 61, tickets 312 -> 324, parts 14 -> 26
```

🔴 **This is invented data in the same database as TYJ's real records.** Run `--teardown` before any
`mongodump` that could reach them, alongside deleting the `fmmsprobe.*` accounts.

⚠️ Two bugs in the seed script were found by running its own teardown, and both are fixed: teardown
authenticated as the Facility admin (asset delete is **super-admin only**, so it 403'd on exactly the
rows it had made), and it deleted the manifest *even on partial failure* — stranding invented data
with no record of what was safe to remove. Teardown now authenticates as a super admin and keeps the
manifest whenever anything fails.

ℹ️ **Assets soft-delete** (`deleted: "Yes"`), so teardown leaves tombstones. The six from the first
seed were purged directly, since they were never real rows.

## Five corrections to this audit

Recorded because each changed what was built:

1. **R-3 was one file, not a systemic envelope problem.** Only `app/api/notice-board/route.ts`
   returned that shape. `lib/api.ts` needed no change.
2. **R-2 was three fields, not five.** `MeetingMinutes.title` already capped at 200 and
   `StockTransaction.description` at 500.
3. **R-1 was one form, not six.** Five of the six named forms already guarded their submit button
   (asset `:538`, ticket `:1026`, daily-log `:857`, stock `:177`, meeting-minutes `:938`). The
   audit's evidence was two *parallel API calls*, which no button guard can stop — so **R-1 is
   reduced, not eliminated**. Closing the API race needs the unique indexes, which the owner
   declined because they would fail to build against TYJ's existing duplicates.
4. **R-8 was a real defect, not cosmetic.** Both consumers do
   `departmentBreakdown.find(d => d._id === user.department)` — the widget exists specifically to
   show a department admin their own number, and the API returned `[]` to exactly that role.
5. **R-12's `adminNotes` loss is now preventable**, since record updates are logged.

## Three more measurement bugs

The brief warns about these and they recurred, so they are recorded:

1. **"The title cap does not work"** — a 300-char part was accepted. The cap was correct; the dev
   server held a **stale Mongoose model**. Restarting Next proved it fires. This is the schema-cache
   trap `TYJ_RELEASE_RUNBOOK` issue 9 documents.
2. **"`DELETE /api/assets/:id` succeeds without deleting"** — assets **soft-delete**; the count query
   did not filter on `deleted`.
3. **"The bypass account cannot authenticate"** — a hand-minted JWT lacked `email`/`role`/`department`,
   which Express `validateJWT` requires (`authMiddleware.ts:107`). The token was wrong, not the lock.

## Still open

- **R-5** last-write-wins, **R-6** `normal_user` create rights (owner ruling: unchanged), **R-9**
  legacy HTML-escaped rows, **R-11** dialog stays mounted after Back — all deliberately not built.
- **R-1's API-level race** survives, by decision.
## Verified against the rebuilt Docker image

Every fix re-confirmed in the container, on `:3000` — TYJ's topology:

```
media upload   no token -> 401 ;  upload -> secure_url ;  serve -> 200 (763,706 bytes)
R-3            {"success":false,"message":"Insufficient role permissions"}
R-8            total: 18   breakdown: [{"_id":"ASRS","count":18,"activeCount":18}]
R-12           logtrackings maintenance/update  98 -> 99
               entry: Octopus Compressor 1-2 maintenance record, by Demo Super Admin
page-smoke                 13/13
employee-analytics-probe   53/53
new-work controls          10/10
```

**R-12 is now runtime-proven** (it was pending in the section above). Fittingly the record used was
`690dd2f91b4518d1943e8cdc` — the one whose `adminNotes` this audit destroyed unrecoverably. A no-op
edit was used, so nothing was changed.

**The new-work controls were driven, not just rendered.** The analytics period selector genuinely
changes the data (`ACTIVITY 208 -> 0` switching to Last 30 days — correct, since that operator's
records are from Oct/Nov 2025), the Overview shows Completion rate with no Rating tile and
untruncated activity titles, and the report builder offers sections and colour/mono and produces a
document containing **real `<svg>` charts and zero `chart-placeholder` boxes**. No 5xx from any API
during the run.

## Still open

- **R-5** last-write-wins, **R-6** `normal_user` create rights (owner ruling: unchanged), **R-9**
  legacy HTML-escaped rows, **R-11** dialog stays mounted after Back — all deliberately not built.
- **R-1's API-level race** survives, by decision.
- **Not run against Docker:** `trial-lock-probe` mutates the trial date, and the owner has set it
  deliberately to 29 Aug 2026. The lock was proven separately at 25/25 earlier the same day.
- **Still untested from the original list:** Excel/bulk import, chat, calendar leave/overtime
  creation, safety-inspection *records*, and the checklist picker inside the two schedule forms.
