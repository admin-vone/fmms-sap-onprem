# Demo-readiness sweep — prompt for a fresh session

Paste everything below the line into a new Claude Code session in this repo.
Written 2 Aug 2026. Verified against the running Docker stack on that date.

---

Run a functional demo-readiness sweep of FMMS 360 against the **local Docker build**, as all three
user roles, and produce an audit.

## Why this exists

TYJ will run this demo with **10 users for 15–20 days on an on-prem server with no developer
present**. They are maintenance staff, not testers. They will click the wrong things, submit
half-filled forms, hit Back mid-save, and open pages they have no permission for.

**The question you are answering is not "is it secure". It is: can ten confused people do ordinary
work for three weeks without hitting something that looks broken.**

Severity is expressed as demo risk, not CVSS: *"will 10 trusted users on an air-gapped LAN hit this
in three weeks?"*

## Read first

`CLAUDE.md` auto-loads `STATE.md`, `THINKING.md`, `REASONING.md`, `PLAYBOOK.md`. Then read
`HANDOFF.md` — especially **§7.4 (already deferred to production)** and **§8 (what didn't work)**.
`DESIGN.md` is the UI standard. Do not re-derive what those already answer.

## Environment

The stack is already built and running. **Do not rebuild** unless you change code.

```bash
docker compose ps          # expect backend, frontend, mongo, minio, nginx healthy
```

**Test on `http://localhost:3000`, not `:80`.** TYJ's server has no nginx and serves the app on
`:3000` (`HANDOFF` §3). Testing through nginx exercises a topology the client does not have — that
exact difference already produced one real outage (the settings page returned 404 on `:3000` and 200
on `:80`). Do a shorter confirmation pass on `:80` at the end.

**Check the trial is not expired before you start.** If `trialEndDate` is in the past, every route
except the Dashboard redirects and you will waste an hour concluding the app is broken:

```bash
docker compose exec -T mongo mongosh --quiet cmms --eval \
  'printjson(db.settings.findOne({},{trialStartDate:1,trialEndDate:1,_id:0}))'
```

As of writing it is set to **29 Aug 2026 23:59 UTC** — valid, nothing to do. If you change it, note
the original and put it back. Page access follows within 60s (middleware cache); writes unlock at once.

ℹ️ **This local date has nothing to do with the release.** The trial date is per-deployment data in
the `settings` collection, not baked into the image. Owner ruling 2 Aug 2026: **the date is set on
TYJ's server after deploy**, by logging in as `tyjdemo@tyjfood.com` → `/settings`. Do not treat the
local value as something that ships.

## The three roles

Password for all four: `DemoPass!2026`

| Role | Account | Department |
|---|---|---|
| super_admin | `fmmsprobe.super@gmail.com` | ASRS |
| department_admin | `fmmsprobe.asrs@gmail.com` | ASRS |
| department_admin | `fmmsprobe.facility@gmail.com` | Facility |
| normal_user | `fmmsprobe.user@gmail.com` | Facility |

**Two department admins in different departments is the point** — cross-department leakage is
invisible with only one. The data spans exactly ASRS and Facility.

⚠️ Login enforces an email-domain allowlist (`@gmail.com` / `@tyjfood.com`,
`app/api/auth/login/route.ts:38`). A throwaway `@test.local` account is rejected with "Invalid email
domain" even though the employee record is perfectly valid.

⚠️ `tyjdemo@tyjfood.com` bypasses the trial lock. Do not test with it — it is not representative.

## Scope: 19 modules

All verified to return 200 on 2 Aug 2026:

```
/ (Dashboard)  /assets  /parts  /maintenance  /tickets  /stock-history
/employees  /departments  /locations  /shift-details  /safety-inspection
/daily-log-activities  /calendar  /meeting-minutes  /notice-board
/checklists  /reports  /activity-log  /notifications
```

**Out of scope:** `/asset-types` (documented mock), `/sap-parts` (off by default, and it can reach
TYJ's live SAP), `/feedback` and `/settings` (both gated to one email address).

## What to actually do, per module, per role

Not a click-through. For each module, as each of the three roles:

- **Empty state** — what does a user with no data in their department see? Is it a helpful message or
  a blank panel that reads as broken?
- **Create** the main entity. Leave a required field blank. Submit twice quickly. Use a
  300-character name. Paste text with quotes and `<` in it.
- **Edit** it. **Delete** it. Delete something referenced elsewhere and see what happens to the
  reference.
- **Back button mid-flow**, and refresh mid-form.
- **Cross-department**: as the Facility admin, try to see and edit an ASRS record — by filter, by
  direct URL with an id, and by search.
- **As `normal_user`**: what is visible, what is refused, and **is the refusal comprehensible?** A
  silent no-op is worse than a clear "you don't have permission".
- **Concurrency**: edit the same record as two roles and save both.
- **Reports/exports** where the module has them — do they open, and do the numbers match the screen?

## Fix demo-blockers, report everything else

**Fix** — anything that stops ten users completing normal work:
crash · data loss · a control that does nothing · wrong-role access to another department's data ·
a task that cannot be completed · an error state with no way out.

**Report, do not fix** — cosmetic issues, nice-to-haves, anything needing an owner ruling, anything
that changes what the client already accepted.

**Every fix carries a pasted runtime proof** and a before/after. A green typecheck proves nothing;
`npm run build` proves nothing about behaviour. Drive the changed path.

## Do NOT "fix" these — they are deliberate

An unsupervised session will otherwise "improve" them and undo work that cost days:

- The **atomic stock-approval flow** (`STATE.md` §0.1) — making it non-atomic loses stock.
- The **18 print generators' light palette** — they render for white paper on purpose.
- **Print CSS not consolidated** — the variants are not byte-identical.
- **`shouldCreateStockTransaction` returning false** — deliberately disabled.
- The **`!important` block** in `app/globals.css` — it carries every surface not yet tokenised.
- **`data/employees-sample.ts`** — kept on the owner's ruling.
- The **FMMS 360 gradient wordmark** — brand styling; the design hook flags it on every edit.
- The **standalone SAP module** — not merged into Parts, by decision.

And everything in **`HANDOFF` §7.4**, which the owner already deferred to production. Those are
**confirmed as still-true**, never re-reported as new findings.

## Traps that will otherwise waste your time

- **Login rate limit is 10/min.** A role matrix that logs in six times in a row will 429 and look
  like an auth bug. Reuse tokens; space suites ~65s apart.
- **`checklist-probe.js` CLEARS the `checklists` collection.** The Docker DB holds real owner rows
  (including a `safety` one, "Check for Oil level"). Snapshot and restore, or don't run it.
- **This API family needs WHOLE objects on update**, not partial patches — employees reject an update
  without a valid 10–20 char `phone`; tickets need `title` + `description` + `reportType` together.
  **A 400 in a probe is usually your payload, not a bug.**
- **`page-smoke` cannot prove a page rendered** — a client-side redirect still returns 200.
- **`next-themes` reverts a `.dark` class set after load** — set `cmms-theme` in localStorage and reload.
- **Express `validateJWT` requires `userId`, `email`, `role` AND `department`** in the token
  (`server/src/middleware/authMiddleware.ts:107`). A hand-minted token missing any of them 401s at
  the proxy, not at the thing you are testing.
- 🔴 **Measurement bugs masquerade as product bugs.** In the previous session three "defects" turned
  out to be the probe: a sidebar selector that assumed `<nav>` (it is `div[data-sidebar]`), a JWT
  missing claims, and a toast that had already auto-dismissed. **Confirm at the source — in the DOM,
  in Mongo, in the response — before you report or fix anything.**

## Reuse the harness before writing anything

`scripts/dev-harness/` already has: `page-smoke` · `transfer-e2e` (22 stock checks) · `write-probe`
(55 authorization probes) · `scope-sweep` (375 read-scope probes) · `checklist-probe` ·
`employee-analytics-probe` · `trial-lock-probe` · `concurrency-probe` · `ensure-indexes`.

They take `PROBE_NEXT` / `PROBE_USER_*` / `PROBE_PASSWORD` and run against Docker:

```bash
PROBE_NEXT=http://localhost:3000 \
PROBE_USER_SUPER=fmmsprobe.super@gmail.com PROBE_USER_ADMIN_A=fmmsprobe.asrs@gmail.com \
PROBE_USER_ADMIN_B=fmmsprobe.facility@gmail.com PROBE_USER_NORMAL=fmmsprobe.user@gmail.com \
PROBE_PASSWORD='DemoPass!2026' \
node scripts/dev-harness/page-smoke.js
```

Playwright lives in the npx cache — `NODE_PATH=/Users/karthicks/.npm/_npx/e41f203b7505f1fb/node_modules`,
and browser tests must be `.cjs` (NODE_PATH does not work for ESM).

## Pay particular attention to what is new and unexercised

Nobody has used these under real conditions:

- **The trial auto-lock** (new): middleware redirect, disabled sidebar, the 403 on writes, and the
  bypass account. Check it is inert while the trial is valid — a false lock during the demo is worse
  than no lock.
- **Employee analytics + the Overview redesign** (new): the period selector, the "Not recorded"
  states, the report builder with colour/mono.
- **The settings trial proxy** (new): it must work on `:3000` with no nginx.
- **Checklist Library**, **Reports**, and **dark mode** (sessions 14–15).

## Output

Write `docs/DEMO_READINESS_AUDIT.md`, following the shape of `docs/AUDIT_2026-07-30.md`:

- Each finding: module · role · exact reproduction · demo-risk severity · fixed or reported.
- Each fix: before/after with **pasted runtime output**.
- A **"what I could not test"** section. Silence must not read as coverage — if you ran out of
  context, or a module needed data you did not have, say so explicitly.
- A short verdict at the top: is this ready to put in front of 10 users for three weeks?

## Safety rails

- Never `docker compose down -v`, `docker volume prune`, or `docker system prune -a`. Volumes hold
  the only copy of TYJ's data on this machine. `docker compose down` without `-v` is fine.
- Never commit or push. Git is not the owner's workflow.
- Never print or copy `.env*`, `cookies.txt`, `backupenv.txt`.
- Never post to TYJ's SAP. Keep `SAP_INTEGRATION_ENABLED` off.
- Scratch files go in the job scratchpad, never the repo root.
- If you change the trial dates, restore them.
- The `fmmsprobe.*` accounts must be deleted before any `mongodump` that could reach TYJ.
