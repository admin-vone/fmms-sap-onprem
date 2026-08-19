# Phase 0 — deploying the SAP Parts module to TYJ's server

**INTERNAL.** Companion to `PHASE0_PLAN.md` (what was built) and `docs/TYJ_RELEASE_RUNBOOK.md`
(the binding build-and-ship SOP — **read that first**, every rule in it cost real days).

---

## 0. What ships in this build

| Change | Effect on TYJ's server |
|---|---|
| **SAP Parts module** (`/sap-parts`) | New read-only page showing SAP stock, mirrored into Mongo |
| **Media/`localhost` fix** | Upload and media display now work for every client PC (they did not before) |
| **Trial-settings fix** | Removes a console error that fired on every page load |
| **`StockTransaction` SAP fields** | Inert. Optional fields only; no migration, no behaviour change |
| **OI-06 notice component** | Built, not yet wired into the three forms — see §5 |

**Nothing posts to SAP.** This build only READS. Goods Issue / Goods Receipt are Phase 3 and require
a TYJ-aware session.

---

## 1. Environment values to set on TYJ's server

Put these in the deployment environment file on the server (never in the repo, never in the image):

```
SAP_INTEGRATION_ENABLED=true
SAP_BASE_URL=http://tyjs4qapp01.tyjfood.com:8000
SAP_USERNAME=<the service user from TYJ's 15 Jul email>
SAP_PASSWORD=<that user's password>

# Scope — TYJ instructed "use API Filter", so never widen this without a reason.
SAP_STOCK_PLANT=SG20
SAP_STOCK_STORAGE_LOCATIONS=5009

# Storage location -> FMMS department. CONFIRM the department name matches one that exists in
# FMMS; if it does not, rows simply show a blank department (they are not lost).
SAP_SLOC_DEPARTMENT_MAP=5009:ASRS

# Optional, all have sane defaults:
# SAP_STOCK_TTL_SECONDS=300
# SAP_FETCH_DESCRIPTIONS=true
# SAP_SYNC_SWEEP_MIN_RATIO=0.5
```

⚠️ **`NEXT_PUBLIC_SERVER_URL` — this line was WRONG for TYJ and is corrected (27 Jul).** It used to say
"leave it unset". Unset means same-origin, and same-origin **requires nginx**, which TYJ's server does
not run: their app is served on `:3000` with `:5001` published to the LAN. On their server the value
must be `http://<their-ip>:5001`, baked at build time — exactly as the original deployment guide said.
Full rule: `docs/TYJ_RELEASE_RUNBOOK.md` §2.1. It is a runtime variable here only for reference; what
matters is the `--build-arg` at build time.

**Instant rollback:** set `SAP_INTEGRATION_ENABLED=false` and restart the frontend container. The
module disappears from the sidebar, its API returns a clean disabled response, and the rest of FMMS
is untouched. The flag is read at runtime, so this needs **no rebuild**.

---

## 2. Build (follow the runbook exactly — these flags are load-bearing)

```bash
docker compose down            # NEVER add -v: that deletes TYJ's data volumes
rm -rf .next

docker buildx build --platform linux/amd64 --no-cache --load \
  -t tyjdemomainbnew-backend  -f server/Dockerfile.backend ./server

docker buildx build --platform linux/amd64 --no-cache --load \
  --build-arg NEXT_PUBLIC_SERVER_URL=http://<tyj-server-ip>:5001 \
  -t tyjdemomainbnew-frontend -f Dockerfile.frontend .
```

⚠️ **The baked value depends on TYJ's topology, and TYJ has NO nginx (confirmed 27 Jul).** The full
rule is in `docs/TYJ_RELEASE_RUNBOOK.md` §2.1. Short version: an **empty** bake means same-origin,
which requires nginx to route `/api/media` and `/express-api/` to Express. Without nginx those two
paths hit the Next tier, which has neither route — so uploads 404 and the trial-settings call throws
on every page load. **On TYJ's server, bake their IP.**

⚠️ **Omitting the flag is not the same as passing a value.** `Dockerfile.frontend` declares
`ARG NEXT_PUBLIC_SERVER_URL=http://localhost:5001`, so a bare `docker buildx build` bakes *that* —
release-runbook Issue 7 exactly. And `docker compose build` was unsafe too until 27 Jul: its arg read
`${NEXT_PUBLIC_SERVER_URL:-}`, and `:-` only substitutes when a variable is *unset*, while the root
environment file **sets** it to `http://localhost:5001`. It is now hardcoded `""` there, which is
correct for local dev (nginx runs on :80 locally) but is **not** what TYJ's release uses.

**Prove the bake before shipping** (this check is how Issue 7 was finally caught):

```bash
docker run --rm tyjdemomainbnew-frontend sh -c \
  "grep -rl 'localhost:5001' /app/.next/static | wc -l"
```
**`0` is required.** Anything else means a host got baked into the browser bundle — do not ship.

⚠️ **It must be `/app/.next/static`, not `/app/.next`.** The wider path always reports hits and can
never print CLEAN: ~45 files under `/app/.next/server/app/api/**` legitimately carry
`http://localhost:5001` from `lib/http/server-url.ts:17`, the sanctioned server-side fallback that
`SERVER_BASE_URL=http://backend:5001` overrides at runtime. Only `static/` reaches a browser.

---

## 3. Transfer and start

```bash
docker image inspect tyjdemomainbnew-backend  --format '{{.Architecture}}'   # must print amd64
docker image inspect tyjdemomainbnew-frontend --format '{{.Architecture}}'   # must print amd64

docker save tyjdemomainbnew-backend  -o backend.tar
docker save tyjdemomainbnew-frontend -o frontend.tar
shasum -a 256 backend.tar frontend.tar        # keep this output

# TWO files. TYJ keeps THEIR OWN docker-compose.yml — do not overwrite it (see below).
scp backend.tar frontend.tar <user>@<tyj-server>:/home/fmms/cmms-deployment/

ssh <user>@<tyj-server>
cd /home/fmms/cmms-deployment
sha256sum backend.tar frontend.tar             # must match the Mac
docker load < backend.tar
docker load < frontend.tar
docker images                  # BOTH must be listed before the next line
# ... add the SAP env block to the frontend service in THEIR compose (§1), then:
docker compose down            # NEVER -v
docker compose up -d
```

⚠️ **Do NOT ship this repo's `docker-compose.yml` or `nginx.conf` to TYJ.** This repo's compose
describes the **nginx-only** topology (nginx mandatory, `:3000`/`:5001` bound to loopback). TYJ's
server runs the **pre-nginx** topology and has its own compose file, tailored to it. Replacing it
would change the URL every TYJ user opens and, without a matching frontend bake, break media upload.
The only change their file needs for this release is the **SAP environment block from §1, added to
the `frontend` service**. Back it up (`cp` aside) before editing.

⚠️ Migrating TYJ to nginx is a **separate, deliberate release** — never combined with a release whose
job is to prove the SAP read path, or a failure cannot be attributed to either change.

⚠️ **`docker compose down -v` destroys the Mongo and MinIO volumes.** Use `down` alone. "Remove the
old code" means replacing the images, never deleting the data.

---

## 4. Verify on the server (in this order)

1. `docker ps` — all six containers healthy.
2. Log in through nginx on `:80`.
3. **SAP Parts appears in the sidebar.** If it does not, the flag is not `true` — check the env and
   restart, no rebuild needed.
4. Open **SAP Parts**. On first load the mirror is empty, so a background sync fires automatically;
   the rows appear within a few seconds. As an admin you can also press **Refresh from SAP**.
5. Confirm the rows match SAP: 11 POC materials, plant SG20, storage location 5009, units EA/BOX/PC.
6. Check the sync banner shows a recent timestamp and no "SAP calls paused" warning.
7. **Media, which this build also fixes:** upload an image, then confirm all three independently —
   the file exists in the container, Mongo stores a **relative** `/media/...` path, and the browser
   renders it.
8. Browser network tab: no request should go to `localhost:5001`.

**If SAP is unreachable** the page still renders the last synced rows with a "showing last synced
data" banner. That is designed behaviour, not a failure.

---

## 5. Known gaps — read before demoing

- **`transfer-e2e` was NOT run** in this build (the harness needs a Playwright browser that is not
  installed on the dev machine). The stock approval path was instead verified directly: a receipt was
  created and approved, part quantity moved 50 → 55, and an `inventory_history` row was written.
  **Run `transfer-e2e` before any release that touches stock code.**
- **The OI-06 soft-warning component is built but not yet wired** into the Transfer / Adjustment /
  Scrap forms. Wiring it needs the "is this part SAP-mirrored" lookup in those forms.
- **Every quantity shown is unrestricted stock only.** TYJ's snapshot says the N95 filter has
  unrestricted 1 + blocked 1; the live read returned a single row with quantity 2. Until that is
  settled, do not present quantities as authoritative — the module labels the column accordingly.
- **Material descriptions come from an UNVERIFIED call** (`$expand=to_Description`). If TYJ's system
  rejects it, the module logs it and shows material codes instead — no crash, no empty page. First
  deploy tells us which.
- **Moving price uses `MovingAveragePrice`**, not TYJ's stated `MBEW-VJVER` (that field is the
  prior-year price). This is an open question for TYJ — never silently "correct" a client.
- The pre-existing production-hardening findings (`SEC-1` privilege escalation and the rest) are
  **unchanged and still open**. This build does not address them.
