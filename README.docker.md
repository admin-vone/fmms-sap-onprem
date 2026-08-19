# CMMS Docker Runbook

> **On-prem / local demo stack** — Next.js frontend + Express backend + MongoDB + MinIO.

---

## 6 Issues Fixed (Diagnostics)

| # | Issue | File(s) |
|---|---|---|
| 1 | `NEXT_PUBLIC_SERVER_URL` baked at build-time as `localhost` — LAN clients couldn't reach backend | `Dockerfile.frontend`, `docker-compose.yml` |
| 2 | Frontend healthcheck hit `/api/health` which doesn't exist → container never became healthy | `Dockerfile.frontend` |
| 3 | Backend Dockerfile only copied pre-built `dist/` — fails on a fresh clone with no local dist/ | `server/Dockerfile.backend` |
| 4 | `MINIO_ENDPOINT` in env.example used `localhost:9000` — backend container can't resolve host `localhost` | `docker-compose.yml`, `env.example` |
| 5 | `mongosh` healthcheck format was wrong → Mongo never reported healthy → all services timed out | `docker-compose.yml` |
| 6 | No `NEXTAUTH_SECRET` or `NEXTAUTH_URL` guidance for LAN — NextAuth fails silently on other devices | `env.example`, `README.docker.md` |

---

## Native Modules Check

✅ **No native addons found.** The project uses `bcryptjs` (pure JavaScript). `sharp`, `node-sass`, `bcrypt` (native), and `node-rfc` are **not** present.  
Alpine base images (`node:18-alpine`) are safe on all architectures including Apple Silicon.

---

## Quick Start

```bash
# 1. Create env file
cp env.example .env

# 2. Set JWT_SECRET (required — must be ≥ 32 chars)
#    macOS/Linux:
echo "JWT_SECRET=$(openssl rand -hex 32)" >> .env

# 3. Build and start
docker compose up --build -d

# 4. Verify all services healthy
docker compose ps
```

Frontend → http://localhost:3000  
Backend  → http://localhost:5001/health  
MinIO UI → http://localhost:9001 (admin / minioadmin123)

---

## MongoDB Replica Set (required — do not remove)

The stock-transaction **approval flow is atomic**: it changes a transaction's
status and writes every inventory change (part quantity + history rows) inside
one MongoDB transaction, so a partial failure rolls the whole thing back and no
stock is silently lost. **MongoDB multi-document transactions require a replica
set** — a standalone `mongod` throws *"Transaction numbers are only allowed on a
replica set member or mongos"* at runtime (it compiles and starts fine, then
fails on the first approval).

The compose stack runs Mongo as a **single-node replica set**:
- `mongo` starts with `--replSet rs0`.
- `mongo-init` (one-shot) runs `rs.initiate()` **once** and exits; re-runs are
  no-ops. The replica config lives in the `mongo-data` volume, so a normal
  `docker compose down` / restart keeps it; a `down -v` wipe re-initiates on the
  next `up` automatically.
- `backend` and `frontend` wait for `mongo-init` to complete, and connect with
  `mongodb://mongo:27017/cmms?replicaSet=rs0`.

This is transparent for **cloud deployments** (e.g. MongoDB Atlas): Atlas is
already a replica set, so you only set `MONGODB_URI` to the Atlas connection
string — no replica-set flags live in application code, only in this compose
file and the connection URI.

**Connecting from the host** (mongosh, seed scripts, backups) must add
`?directConnection=true`, because the replica set advertises its member as the
in-network name `mongo:27017`, which the host cannot resolve. `directConnection`
tells the driver to talk to `localhost:27017` directly and skip topology
discovery:

```bash
mongosh "mongodb://localhost:27017/cmms?directConnection=true"
```

**Bare-metal (non-Docker) dev mongod** needs the same one-time setup:

```bash
mongod --replSet rs0 --dbpath <your-db-path>          # start with replSet
mongosh --eval "rs.initiate()"                         # once
# then use: MONGODB_URI=mongodb://localhost:27017/cmms?directConnection=true
```

---

## LAN Demo Checklist (presenter must do this before demo)

```
Step 1 — Find your host IP
  macOS:  ipconfig getifaddr en0
  Linux:  hostname -I | awk '{print $1}'
  → e.g. 192.168.1.50

Step 2 — Edit .env
  NEXT_PUBLIC_SERVER_URL=http://192.168.1.50:5001
  NEXTAUTH_URL=http://192.168.1.50:3000
  FRONTEND_URL=http://192.168.1.50:3000

Step 3 — Rebuild frontend image with the baked LAN URL
  docker compose build \
    --build-arg NEXT_PUBLIC_SERVER_URL=http://192.168.1.50:5001 \
    frontend

Step 4 — Start stack
  docker compose up -d

Step 5 — Test from presenter laptop
  curl http://192.168.1.50:3000          # should return HTML
  curl http://192.168.1.50:5001/health   # should return {"success":true}

Step 6 — Test from other device
  Open browser → http://192.168.1.50:3000

Step 7 — Verify login works (NextAuth NEXTAUTH_URL must match browser's URL)
```

---

## Create MinIO Bucket

```bash
# Option A — MinIO Console UI (browser)
open http://localhost:9001
# Login: minioadmin / minioadmin123
# Create bucket named: cmms-assets
# Set Access Policy: public (for image display)

# Option B — MinIO CLI (mc)
brew install minio/stable/mc        # or download from https://min.io/docs/minio/linux/reference/minio-mc.html
mc alias set local http://localhost:9000 minioadmin minioadmin123
mc mb local/cmms-assets
mc anonymous set public local/cmms-assets
```

---

## Seed the Database

```bash
# Run the seed service (one-shot, removes container after completion)
docker compose --profile seed run --rm db_seed

# Or seed individual collections from host against the exposed port.
# Host connections need directConnection=true (see MongoDB Replica Set section).
cd server
MONGODB_URI="mongodb://localhost:27017/cmms?directConnection=true" npm run seed:departments
MONGODB_URI="mongodb://localhost:27017/cmms?directConnection=true" npm run seed:employees
MONGODB_URI="mongodb://localhost:27017/cmms?directConnection=true" npm run seed:maintenance
```

---

## Viewing Logs

```bash
docker compose logs -f            # all services
docker compose logs -f backend    # backend only
docker compose logs -f frontend   # frontend only
docker compose logs -f mongo      # mongodb only
```

---

## Stop & Full Reset (wreckage recovery)

```bash
# Stop — preserves data volumes
docker compose down

# ⚠ Stop AND wipe all data (DB + MinIO)
docker compose down -v

# Nuclear option — remove all unused images, volumes, networks
docker system prune -af --volumes
```

---

## Build Backend Outside Docker (if you still want the fast dist/ path)

The backend Dockerfile now compiles TypeScript inside Docker as a fallback.  
If you prefer the faster pre-built path:

```bash
cd server
npx tsc --project tsconfig.json   # generates dist/
cd ..
docker compose build backend      # copies local dist/ into image
```

This saves ~15–30s per image rebuild. The Dockerfile supports both paths automatically.

---

## Apple Silicon Notes

All base images publish `linux/arm64` manifests and run natively on M1/M2/M3:
- `node:18-alpine` ✅
- `mongo:6` ✅
- `minio/minio` ✅
- `nginx:alpine` ✅

No `--platform linux/amd64` flag needed **for running locally on the Mac**.

⚠️ **This does NOT apply to TYJ releases.** TYJ's server is AMD64; images built without
`--platform linux/amd64` fail there (this cost days during the original deployment). Every
image that leaves this machine for TYJ follows `docs/TYJ_RELEASE_RUNBOOK.md` — buildx +
`--platform linux/amd64 --no-cache --load`, `.next` removed first, bake proven by grep.

---

## Media uploads (local storage — Cloudinary is gone)

This section used to describe a Cloudinary→MinIO migration plan. That is **stale**: uploads now go
to the Express backend and are stored on local disk.

- Browser → `POST ${NEXT_PUBLIC_SERVER_URL}/api/media/upload` via the helper in
  `lib/cloudinary-config.ts` (name kept for call-site compatibility; secrets stripped, sends the
  Bearer token).
- Express (`server/src/routes/media.ts`): `validateJWT` + image/video `fileFilter`, multer
  memoryStorage, writes the raw buffer under `UPLOAD_DIR` (compose maps a volume to `/app/media`).
- Files are served at `/media/*` (Express static); the Next rewrite in `next.config.mjs` proxies
  `/media/:path*` to the backend.
- **The body-parser order in `server/src/index.ts:144-183` is load-bearing** — the JSON/urlencoded
  parsers skip `multipart/form-data` so multer receives the stream. Do not register a parser above
  that block.

⚠️ Known open issues on this path (STATE.md §3): the nginx-only topology has no route for media
(upload will break on the next Docker release with default build args), the `/media` rewrite breaks
in bare `npm run dev`, and no image compression exists (raw originals stored). Read
`docs/TYJ_RELEASE_RUNBOOK.md` §4 before the next release.

## Rate limiting (audit 3.6)

Rate limiting is enforced by **nginx**, not by the Node processes. `nginx.conf` is mounted into the `nginx`
service, which now **always runs** — it is the only entrypoint.

```bash
docker compose up -d      # app on :80, rate limited. That is the only way in.
```

⚠️ **This changed (14 Jul).** nginx used to sit behind a `profiles: [nginx]` flag, so the documented
`docker compose up -d` started the stack **without** it: the app was served straight off `:3000`, the API off
`:5001`, and **the rate limits below protected nothing**. Worse, MongoDB published `27017` with
`--bind_ip_all` and **no authentication at all** — anyone who could reach the host could read or drop the
entire database. The profile is gone and those ports are no longer published. **The app is now at
`http://<host>/`, not `:3000`.**

The limits, and why they are what they are:

| Path | Limit | Reason |
|---|---|---|
| `/api/auth/login` | 10 req/min per IP, burst 10, `nodelay` → 429 | Login is a password oracle. This caps a guesser at ~10 tries/min per IP while a human's retries still go straight through. |
| `/api/*` (Next + Express) | 100 req/s per IP, burst 300, `nodelay` → 429 | Sized so the app's OWN traffic never trips it: reports and dropdowns page through list endpoints (`lib/fetch-all-pages.ts`) and fire every page **in parallel**, so one report can legitimately burst 50-200 requests. The sustained rate is what stops a runaway loop or a scraper. |
| per-IP connections | 50 | Catches a client opening sockets it never finishes. |
| `/health` | none | The health check must answer even while a client is being throttled. |

**The limits now actually apply**, because port 80 is the only way in. `docker-compose.yml` no longer
publishes `3000`, `5001`, `27017`, `9000` or `9001` — every service reaches the others over the `cmms-net`
network by container name, and nginx proxies. To administer MongoDB or MinIO, exec into the container
(`docker compose exec mongo mongosh`) rather than re-opening a port.

Tuning: edit `limit_req_zone ... rate=` in `nginx.conf`, then `docker compose restart nginx`. If a report ever starts returning 429, the burst is too small for the collection size — raise `burst` on the `api` zone rather than lowering the paging concurrency.

There is **no in-process limiter**. The Express one was declared but never applied to any route (its `app.use` lines were commented out) while the startup log printed "Rate limiting enabled" — that dead code and the false log line are gone; the log now states plainly that limiting happens at nginx.
