# Dev verification harness

These are the scripts every claim in the 12 Jul 2026 architecture campaign was proven with. They are
**dev-only** — nothing here ships in a Docker image. Delete the folder if you don't want it.

Why they exist: `npm run build` **cannot fail** in this repo (`next.config.mjs` sets `ignoreBuildErrors`),
and the atomic stock path only works on a replica set. So "it compiles" proves nothing — every change gets
driven through the real app.

## 1. Throwaway Mongo (a replica set — transactions need one)

```bash
TMP=$(mktemp -d)
mongod --replSet rs0test --port 27018 --dbpath "$TMP" --fork --logpath "$TMP/mongod.log" --bind_ip 127.0.0.1
mongosh --port 27018 --quiet --eval "rs.initiate({_id:'rs0test',members:[{_id:0,host:'127.0.0.1:27018'}]})"
node scripts/dev-harness/seed.js
```

Seeds 2 departments, 3 employees (a `department_admin` in each department + one `normal_user`), 3 parts
(the same `materialCode` in both departments for the transfer happy path, plus one with **no** counterpart
in the destination — that's the failure path), and 3 locations. Password for all: `Passw0rd!123`.
Emails must be `@gmail.com` or `@tyjfood.com` — the login route rejects other domains.

## 2. Both tiers

```bash
# Express
cd server && MONGODB_URI='mongodb://127.0.0.1:27018/cmms?replicaSet=rs0test&directConnection=true' \
  JWT_SECRET='harness-only-secret-not-a-real-credential-32chars' PORT=5001 npm run dev

# Next — use :3100, NOT :3000 (that is usually the owner's own dev server)
MONGODB_URI='mongodb://127.0.0.1:27018/cmms?replicaSet=rs0test&directConnection=true' \
  JWT_SECRET='harness-only-secret-not-a-real-credential-32chars' SERVER_BASE_URL='http://localhost:5001' \
  npx next start -p 3100      # after `npm run build`
```

**Verify against `next build` + `next start`, not `next dev`.** The dev server intermittently throws
`Invalid or unexpected token` on pages while files are hot-reloading mid-edit — it is a chunk race, not a
regression, and it does not reproduce on the production build (which is what ships).

## 3. The browser suites (need `npm i playwright` in a temp dir, not here)

- `transfer-e2e.js` — 22 checks. The full two-party cross-department transfer: a source dept admin creates
  it through the UI, the destination dept admin approves it, stock moves, the atomic-failure path leaves
  everything untouched, and receipt/issue still work. **This is the regression suite — run it after any
  change to stock, parts, auth, or the API envelope.**
- `page-smoke.js` — loads the 10 main pages as a real logged-in user and fails on any page error.

Both assume the servers above are up and the DB is freshly seeded.

## 4. What "done" means here

Never the API response alone. For anything touching stock, assert the **database**: `parts.quantity` on
BOTH sides and the `inventory_history` rows, via mongosh. And test as a `normal_user`, not just an admin —
department-scoping bugs are invisible to `super_admin`.

## 5. The scoping sweep — `scope-sweep.js` (add this to any auth/department change)

`transfer-e2e.js` and `page-smoke.js` do not test **who can see whose rows**. This does, and it is what the
P5 campaign (`docs/MED_FIXES_LOG.md` Passes 10-14) was verified with.

```bash
node scripts/dev-harness/seed-multi-dept.js          # 2 departments, cross-dept rows in 15 collections
node scripts/dev-harness/scope-sweep.js before.json  # capture BEFORE your change
#   ... make the change, rebuild, restart ...
node scripts/dev-harness/scope-sweep.js after.json before.json   # capture + diff
```

It hits **all 79 GET routes × 5 identities** — `super_admin`, `department_admin` in each of two departments,
a `normal_user`, and **no token** — = **375 probes**, recording `{status, visible rows}` for each. Every
dynamic segment resolves to a **Maintenance-owned** entity, so each `[id]` route doubles as a
cross-department **escalation probe**: a Production user asking for a Maintenance entity by id must not get it.
That is how the detail-route leaks were found — the earlier list-only differ could not see them.

**How to read the result:**
- A **pure refactor must produce `NO DIFFS`.** Anything else is a regression.
- A **security fix** should produce *only* the intended diffs (cross-department `200 → 403`), and **zero**
  diffs for `super_admin` or the row's owning department.

**Two traps it already accounts for — do not "simplify" them away:**
- It does a **warm-up pass** before capturing. `GET /api/chat/department` **creates** the department's chat
  room on first read (a GET with a write side effect), so an un-warmed first run reports rows the second run
  does not, and a clean refactor shows phantom diffs.
- It normalises ObjectIds out of the probe keys, so a re-seed between the before/after runs still matches.

It only covers **GET**. For writes, assert no-token → 401 per handler and drive the cross-department write
paths by hand (see Pass 14 for the exact ones).
