# TYJ Release Runbook — build, ship, verify (and the history that wrote it)

**Read this before building images for TYJ or debugging a TYJ deployment.** It consolidates the
deployment history recovered on 18 Jul 2026 from the owner's ChatGPT deployment log (source:
`~/Desktop/ChatGPT context fmms/` — 8 KB files; files 07–08 lost, their content recovered from the
chat transcript directly). Every issue below actually happened and cost real time. The SOP is the
one that ended the pain; the issue table is why each rule exists.

⚠️ **Scope note:** the history describes the PREVIOUS deployed build (`tyjdemomainbnew`). This repo
has since been through the audit campaign, and several of the old build's workarounds were replaced
by real fixes here — §5 maps which lessons still apply and which are already closed. Do not
re-apply an old workaround this repo no longer needs.

---

## 1. The release SOP

Developer machine: MacBook Air M4 (**ARM64**). TYJ server: Ubuntu Linux (**AMD64**), reached over
the client VPN. Artifact = Docker image tarballs — no registry, no git on the server.

```text
Code changes
  → Local dev testing (run the changed path, not just the build)
  → Local Docker validation
  → Production image build (linux/amd64, --no-cache, .next removed)
  → docker save → connect VPN → scp → ssh → docker load
  → docker compose up -d
  → Production verification (browser + logs + upload test)
```

### Step 1 — Local Docker validation

```bash
docker compose down
rm -rf .next
docker compose build --no-cache
docker compose up -d
```

Verify in the browser: dashboard, inventory, assets, uploads, goods issue/receipt, console clean,
backend logs clean. **The app is served at `http://localhost/` (nginx :80) — `:3000`/`:5001` are no
longer published** (P9 closed the nginx bypass; the old SOP's `:3000` checks predate this).

### Step 2 — Build production images (the only approved way)

```bash
# Backend — context is ./server, NOT the repo root. `server/Dockerfile.backend` copies
# package.json, src/ and docker-entrypoint.sh relative to the context; from the root it would
# pick up the Next.js package.json and fail to find the entrypoint. (This line said `.` until
# 27 Jul; docker-compose.yml has always used `context: ./server`, which is the correct one.)
docker buildx build \
  --platform linux/amd64 \
  --no-cache \
  --load \
  -t tyjdemomainbnew-backend \
  -f server/Dockerfile.backend ./server

# Frontend — the baked value depends on the TARGET SERVER'S TOPOLOGY. Read §2.1 below and pick.
# TYJ's server today has NO nginx, so it is the second form.
docker buildx build \
  --platform linux/amd64 \
  --no-cache \
  --load \
  --build-arg NEXT_PUBLIC_SERVER_URL=http://<tyj-server-ip>:5001 \
  -t tyjdemomainbnew-frontend \
  -f Dockerfile.frontend .
```

### 2.1 The bake value is decided by ONE question: is nginx the entrypoint on that server?

This is not a preference. Two independent code paths force it:

| Target topology | Bake | Why |
|---|---|---|
| **nginx on :80 is the entrypoint** | `--build-arg NEXT_PUBLIC_SERVER_URL=` (empty) | Empty = same-origin. `lib/cloudinary-config.ts` posts to `/api/media/upload` and `stores/settings-store.ts:33` falls back to `/express-api/settings` — **both are nginx locations**. No host to get wrong, survives an IP change |
| **No nginx; app served on :3000** | `--build-arg NEXT_PUBLIC_SERVER_URL=http://<server-ip>:5001` | Those same two paths must reach Express directly, so they need a real host. The Next tier has no `/api/media` and no `/api/settings` route — same-origin would 404 both |

⚠️ **Mixing them breaks the app, and the break is not obvious.** An empty bake on a server without
nginx gives a working login and dashboard, then 404s on every media upload and throws a console error
on every page load from the trial-settings call. **As of 27 Jul 2026 TYJ's server has no nginx** — it
predates the P9 work, and `nginx.conf` has never existed in a committed build. Bake their IP.

**TYJ's concrete values (owner-confirmed 27 Jul 2026):**

| | Value |
|---|---|
| FMMS server (Docker host) | `fmms@10.65.28.101` |
| Deploy directory | `/home/fmms/cmms-deployment/` |
| App URL users open | `http://10.65.28.101:3000` — **not** port 80 |
| Frontend bake | `--build-arg NEXT_PUBLIC_SERVER_URL=http://10.65.28.101:5001` |

Do not confuse this host with SAP's — SAP is `tyjs4qapp01.tyjfood.com` / `10.10.240.23:8000`, a
different machine on a different subnet.

⚠️ **Omitting the flag is not the same as passing it empty:** `Dockerfile.frontend` declares
`ARG NEXT_PUBLIC_SERVER_URL=http://localhost:5001`, so a bare `docker buildx build` bakes that default
and reproduces Issue 7 exactly.

⚠️ **`docker compose build` had the same hole until 27 Jul.** The arg was written
`${NEXT_PUBLIC_SERVER_URL:-}`, but `:-` only substitutes when the variable is *unset*, and the root
environment file sets it to `http://localhost:5001` — so compose baked the bug in as well. It is now
hardcoded `""` in `docker-compose.yml`. The lesson generalises: **a stale value in the environment
beats a default in the compose file**, and this whole failure class is invisible on the Mac, where
`:5001` is published on loopback and the app therefore works. Only the grep below sees it.

Every flag is load-bearing:
- `--platform linux/amd64` — the M4 builds ARM64 by default; ARM64 images fail/misbehave on TYJ's
  AMD64 server. **Never use plain `docker build` for a TYJ release.**
- `--no-cache` + `rm -rf .next` first — stale Docker layers and the `.next` cache both shipped old
  behaviour from correct source during the TYJ campaign (twice, independently).
- `--load` — buildx otherwise leaves the image in the builder cache and `docker save` exports nothing usable.
- The baked URL: `NEXT_PUBLIC_*` is compiled into the browser bundle at **build** time. Changing it
  in compose `environment:`, `.env`, or inside a running container does nothing.

Prove the bake before shipping:

Two assertions, not one — prove the wrong value is absent AND the right value is present:

```bash
# 1. "localhost" must NEVER reach a client browser. Required: 0
docker run --rm tyjdemomainbnew-frontend sh -c \
  "grep -rl 'localhost:5001' /app/.next/static | wc -l"

# 2. When baking a host (the no-nginx case), prove it actually landed. Required: > 0
docker run --rm tyjdemomainbnew-frontend sh -c \
  "grep -rl '<tyj-server-ip>:5001' /app/.next/static | wc -l"
```

Check 2 is the one that catches a silently-dropped `--build-arg`. Check 1 alone passes just as
happily when the value is empty as when it is correct — and empty is wrong on a server without nginx.

⚠️ **Grep `/app/.next/static`, NOT `/app/.next`.** This was wrong until 27 Jul and the wrong version
can never pass: `/app/.next/server/app/api/**` legitimately contains `http://localhost:5001` in ~45
route bundles — it is the last link of the sanctioned server-side chain in `lib/http/server-url.ts:17`,
compiled in at build time and overridden at runtime by `SERVER_BASE_URL=http://backend:5001`. A check
that fails on every correct build is worse than no check, because you learn to ignore it. `static/` is
the browser bundle, and the browser bundle is the only place Issue 7 can live.

### Step 3 — Export and transfer

**First prove both tags actually hold amd64.** `docker-compose.yml` now names these images, so a
local `docker compose build` silently retags them ARM64 — this check is what stops that reaching the
server:

```bash
docker image inspect tyjdemomainbnew-backend  --format '{{.Architecture}}'   # must print amd64
docker image inspect tyjdemomainbnew-frontend --format '{{.Architecture}}'   # must print amd64
```

```bash
docker save tyjdemomainbnew-backend  -o backend.tar
docker save tyjdemomainbnew-frontend -o frontend.tar
shasum -a 256 backend.tar frontend.tar        # keep this; compare on the server

# over the VPN
scp backend.tar frontend.tar <user>@<tyj-server>:/home/fmms/cmms-deployment/
```

⚠️ **The server has its OWN `docker-compose.yml`. Do not overwrite it with this repo's.** This repo's
compose describes the nginx-only topology; TYJ's describes theirs (no nginx, app on `:3000`). They are
not interchangeable, and swapping one in without the matching frontend bake breaks media upload. Ship
config changes to that server as **surgical edits to their file**, backed up first (`cp` aside).

⚠️ **Neither `docker-compose.yml` nor `nginx.conf` is inside the images** (`.dockerignore` excludes
both; nginx.conf is bind-mounted). So any change to either must be transferred deliberately — it will
never arrive with the tars. That cuts both ways: it is why a routing change can be silently left
behind, and why the tars alone cannot damage the server's existing configuration.

Never reuse an old tar. Never rsync (settled decision — scp only). Compare the checksums on the
server before `docker load` — that catches a truncated transfer up front instead of as Issue 4's
`invalid tar header`.

### Step 4 — Load and start on the server

```bash
ssh <user>@<tyj-server>
docker load < backend.tar
docker load < frontend.tar
docker images        # CONFIRM both images are present BEFORE compose
docker compose up -d
```

`docker load` completing is a precondition, not a formality — see Issue 5.

### Step 5 — Production verification (all mandatory)

```bash
docker ps
docker logs backend
docker logs frontend
```

Browser checklist: login, dashboard, assets, inventory, transactions, goods issue, goods receipt,
reports — and **upload an image AND a video, then view them**. A successful upload API response is
not sufficient; verify all three independently:
1. the file exists on disk under the media volume (`ls` inside the container),
2. Mongo stores the correct relative path,
3. the browser actually renders the media.

Also open the browser network tab and confirm API calls go to the client server, not `localhost`
(this exact check is how Issue 7 was finally seen).

---

## 2. Issue registry — what happened, why, what fixed it

| # | Issue | Symptom | Root cause | Fix / rule |
|---|---|---|---|---|
| 1 | **ARM64 vs AMD64** | Images built normally on the M4 failed or warned on TYJ's server | Default build targets the host arch (ARM64); server is AMD64 | `docker buildx build --platform linux/amd64 --no-cache --load`, always. No exceptions for "small" changes |
| 2 | **Docker/Next cache** | Code changes not reflected in the container | Docker layer cache + persisted `.next` | `rm -rf .next` + `--no-cache` before every release build |
| 3 | **Old API URL in frontend** | Frontend kept calling old endpoints | Old standalone build reused | Delete `.next`, rebuild, recreate the image |
| 4 | **`invalid tar header`** | `docker load` fails on the server | Truncated/corrupt tar (incomplete save or transfer) | Re-save and re-transfer. Do not debug the image |
| 5 | **`pull access denied`** | compose tries to pull from a registry | The `docker load` never completed, so compose fell back to pulling; there is no registry in this model | `docker images` must show both images before `docker compose up` |
| 6 | **Alpine `apk add` fails** | Build dies fetching packages | Transient Alpine repo DNS/network | Retry. Never "fix" the Dockerfile for this |
| 7 | **Upload API called `localhost:5001` from the client's browser** | Every API worked except upload; days lost chasing backend/compose/env/nginx | `NEXT_PUBLIC_*` baked at build + a `SERVER_API_URL \|\| 'http://localhost:5001'` fallback silently absorbing the missing value | Fallback deleted; URL is mandatory at build; bake proven by grepping `/app/.next` in the image |
| 8 | **Media upload 500, empty buffer** | multer/sharp got zero bytes; naive `req.originalUrl` guards didn't help | `express.json()`/`express.urlencoded()` drained the request stream before multer ran | Parsers wrapped to skip `multipart/form-data` (`server/src/index.ts:144-183`) + multer kept route-level. **The parser order is load-bearing** |
| 9 | **`place` field vanished, Docker only** | Payload right, DB right, API response wrong | Two causes: (a) asset↔part sync overwrote the response; (b) Next standalone cached divergent Mongoose schemas — `findByIdAndUpdate` stripped fields the stale schema lacked | Old build: `$set` + `strict:false` workaround. **This repo: fixed at the root instead — see §5** |
| 10 | **`mongodump --archive` produced an 11 KB "successful" dump** | Restore "succeeded", DB empty; `--nsInclude` gave 0 restored / 37 failed | Archive mode hides partial failure; restore was pointed at the wrong directory level | Folder mode always: `mongodump --db=<db> --out=./dump`, inspect `ls -lh dump/<db>/` **before** restoring, then `mongorestore --db=<db> ./dump/<db>` |
| 11 | **Deleting the project folder ≠ stopping the app** | `rm -rf` of the deploy dir; app still live on its ports | Containers/images/volumes are Docker state, not folder state | Teardown order: `docker compose down -v` → remove folder → `docker system prune` if intended |

Debugging discipline that cracked #9 and is now standing rule: **verify request payload, DB
document, and API response as three independent observations.** A correct write does not imply a
correct response.

---

## 3. Durable gotchas (independent of any one release)

- **`NEXT_PUBLIC_*` is baked at build time. Full stop.** Runtime env changes never reach browser
  code. Any URL change = frontend rebuild with `--build-arg`.
- **Never write a `localhost` fallback for a service URL.** It compiles clean and fails only on the
  client's machine, silently. Fail the build instead. (`lib/http/server-url.ts` is the one sanctioned
  server-side chain; browser code never imports it.)
- **`127.0.0.1`/`localhost` inside a container is that container.** Cross-service traffic uses
  compose DNS names (`mongo`, `backend`, `minio`). Compose `environment:` overrides `env_file:` —
  that override is what fixed the frontend inheriting the host's `127.0.0.1` Mongo URI.
- **Native addons are per-architecture.** The old "Alpine is safe on the M4" analysis holds ONLY
  because this project has zero native addons (`bcryptjs` is pure JS; sharp is NOT installed). The
  day sharp (or any native module) is added, the amd64 cross-build must be revalidated — that is
  the exact trap the ARM64 days-of-pain lived in.
- **Two runtimes, two env files.** Next reads root `.env.local`/`.env`; Express reads `server/.env`.
  `JWT_SECRET` must be identical in both or cross-tier auth breaks.
- **`docker compose config` before building** — it renders every resolved value and exposes env
  leaks that are invisible in the YAML.

---

## 4. Known landmines for the NEXT release (open as of 18 Jul 2026)

### 4.1 Media upload vs the nginx-only topology — will recur if unaddressed

P9 made nginx (`:80`) the only published entrypoint, but the media path still assumes direct
`:5001` access:
- The browser upload helper (`lib/cloudinary-config.ts`) posts to
  `${NEXT_PUBLIC_SERVER_URL}/api/media/upload` — an **Express** route.
- compose still defaults the bake to `http://localhost:5001` (`docker-compose.yml:164`) — a port
  that is **no longer published**.
- nginx has **no** `location` for `/api/media` (its `/api/` goes to the Next tier, which has no
  media route) and none for serving `/media/*` files.

So a release built with the compose defaults ships broken upload AND broken media display — the
same failure class as Issue 7 in a new disguise. Before the next release, either add nginx
locations (`/api/media` → backend, `/media/` → backend) and bake the nginx origin, or route media
through the Next tier. **Code-read finding, not yet runtime-verified — verify by driving an upload
through a full Docker build before shipping.**

### 4.2 `/media` rewrite breaks bare local dev

`next.config.mjs:27` rewrites `/media/:path*` to `internalServerUrl.replace('localhost','backend')`
**unconditionally**. In Docker it's a no-op (the URL is already `http://backend:5001`). In bare
`npm run dev` nothing sets `SERVER_BASE_URL`, so the fallback `http://localhost:5001` becomes
`http://backend:5001` — unresolvable outside Docker → every locally-stored image 404s in dev while
working in Docker. (Code-read, not yet runtime-verified.)

### 4.3 No image compression was ever implemented

The media migration spec called for sharp → webp, 1920×1080 fit-inside, quality 80. What shipped
stores the **raw buffer** (`server/src/routes/media.ts`), and `next.config.mjs` has
`images.unoptimized: true` — so a 5 MB phone photo is stored at 5 MB and re-downloaded at 5 MB on
every page view, forever. Adding sharp is the fix AND a native-addon/cross-build risk (§3) — do
both deliberately, together.

---

## 5. Old-build workarounds vs this repo — do NOT re-apply what's already fixed

The ChatGPT KB (file 09 especially) carries "do not remove" warnings written for the OLD build.
Status in THIS repo:

| Old-build fact / workaround | Status here |
|---|---|
| `$set` + `strict:false` + `runValidators:false` asset update (schema-cache workaround) | **Not present, and not needed.** The root cause — divergent inline Mongoose schemas under `app/` — was eliminated in P2: zero inline schemas, enforced by `npm run check:models`. Do not reintroduce the workaround; keep the invariant instead |
| `asset-part-sync.ts` response-overwrite fix | File doesn't exist here; asset↔BOM sync was rewritten server-side and transactional (STATE §2) |
| Cloudinary `apiSecret` in the browser bundle | Secrets stripped from `lib/cloudinary-config.ts`; helper now uploads to the local backend with the auth token. ⚠️ The historically-leaked Cloudinary secret still needs **rotation** (owner action) — removal ≠ revocation |
| `/api/media/upload` unauthenticated, any file type | Fixed: `validateJWT` + image/video `fileFilter` (`server/src/routes/media.ts`) |
| Multipart body-parser fix "to be applied on branch `fix/media-multipart-stream`" | **Applied** — wrapped parsers at `server/src/index.ts:144-183` (Option B from the spec) |
| DB name `construction` ("do NOT change") | **Superseded.** Canonical name is `cmms` (STATE P9 closed this). The `construction` ruling belonged to the old build's Atlas dump era |
| Verify on `:3000` after deploy | Superseded — nginx `:80` is the only entrypoint now |

What DOES carry over unchanged: everything in §1–§3 (the SOP, the amd64 rule, the cache rules, the
tar rules, the bake-and-prove rule, the three-way media verification, the mongodump folder-mode rule).
