# TYJ deploy — 2 Aug 2026 (sessions 13–17 build)

Written against their **measured** server state (`HANDOFF.md` §3, recon 2 Aug). Every command below
uses their real service and container names. Run them in order.

**Their box:** `fmms@10.65.28.101`, dir `/home/fmms/cmms-deployment`, app on `:3000`, no nginx.
**Services:** `frontend` `backend` `mongo` `minio` · **containers:** `cmms-*`.

🔴 **THE ONE THING THAT WILL BREAK THIS DEPLOY IF SKIPPED — STEP C.** Their `trialEndDate` is
`2026-04-14`, three months expired. The old build ignores it; **this build enforces it.** Start the
new images without fixing it and all 19 employees are locked to the Dashboard.

---

## A. Fresh backup (2 min)

Their newest on-box dump is `backup-2026-07-27` — six days stale, and ticket count has moved since.

```bash
ssh fmms@10.65.28.101
cd ~/cmms-deployment
STAMP=$(date +%F-%H%M)

docker compose exec -T mongo mongodump --db=cmms --out=/tmp/pre-$STAMP
docker compose exec -T mongo ls -lh /tmp/pre-$STAMP/cmms | head -12     # LOOK at the sizes
docker cp cmms-mongo:/tmp/pre-$STAMP ./backup-$STAMP
du -sh ./backup-$STAMP

tar czf ./media-backup-$STAMP.tgz ./media                                # 499 MB, bind mount
ls -lh ./backup-$STAMP ./media-backup-$STAMP.tgz
```

Folder mode only — `--archive` once produced an 11 KB "successful" dump of a full database.
**Read the `ls` output.** Sizes in the tens of bytes mean the dump failed while reporting success.

## B. Capture the rollback target BEFORE loading

Both live images are tagged `:latest`, so `docker load` takes the tag and the old ones survive only as
dangling IDs. Retag them now:

```bash
docker tag tyjdemomainbnew-frontend:latest tyjdemomainbnew-frontend:pre-0802
docker tag tyjdemomainbnew-backend:latest  tyjdemomainbnew-backend:pre-0802
docker images | grep tyjdemomainbnew
```

Expected IDs (28 Jul build): frontend `5f02d2643cdf`, backend `91fac00850a1`.

## C. 🔴 Fix the trial date — BEFORE the new images start

Doing it now means there is never a moment when the app is locked.

```bash
docker compose exec -T mongo mongosh --quiet cmms --eval '
printjson({docs: db.settings.countDocuments(),
           before: db.settings.find({},{trialStartDate:1,trialEndDate:1,_id:0}).toArray()});'
```

⚠️ **Set it with an explicit UTC instant, as below — NOT through `/settings`.** That screen is a
`datetime-local` input and `app/settings/page.tsx:77` reads it in the BROWSER's timezone, so typing
`23:59` from India stores 18:29Z. On 18 Aug 2026 the value was found at `2026-08-29` (not the
30 Sep recorded here) and had to be reset to `2026-08-31T15:59:00Z` = 31 Aug 23:59 Singapore.

Then set an end date **well past the demo** — if they start ~5 Aug and run 20 days, use 30 September,
not 25 August:

```bash
docker compose exec -T mongo mongosh --quiet cmms --eval '
db.settings.updateMany({}, {$set:{
  trialStartDate: new Date("2026-08-02T00:00:00Z"),
  trialEndDate:   new Date("2026-09-30T23:59:00Z")}});   // <- EXAMPLE. Use the agreed window.
printjson(db.settings.find({},{trialStartDate:1,trialEndDate:1,_id:0}).toArray());'
```

The 60-second trial cache is in-process, so the restart in step E picks this up cleanly.

## D. Verify the tars, then load

```bash
sha256sum backend.tar frontend.tar
```

🔴 **DO NOT copy a checksum out of this file.** The two values that used to sit here were the
**2 Aug** build's and were four releases out of date by 19 Aug — matching against them would either
block a good deploy or, worse, be waved through. **Re-run `shasum -a 256` on the Mac for the tar you
are actually shipping and compare against that.**

For reference only, the session-21 release (19 Aug 2026) was:
```
0291950528d5beeeabfc6f68694e342c506080897061d2ecc56a2281dfa313ab  backend.tar
d4a3f4a936c2c465ea5360eb27e8bd72018533d9d05fce1bb57ffe31806c0a37  frontend.tar
```

```bash
docker load < backend.tar
docker load < frontend.tar
docker images | grep tyjdemomainbnew          # BOTH new + both pre-0802 must be listed
```

If `docker load` failed, compose falls back to pulling from a registry that does not exist and you get
`pull access denied`. Confirm the listing before moving on.

## E. Restart

```bash
docker compose down
docker compose up -d
docker ps
```

🔴 **Never `docker compose down -v`** — that destroys `cmms-deployment_mongo-data` and every ticket,
asset and upload with it. Same for `docker volume prune` and `docker system prune -a`.

```bash
docker logs cmms-backend  --tail 40
docker logs cmms-frontend --tail 40
```

## F. The data fix that does not travel in the images

3 of their 8 safety schedules carry no department, so that module reads empty for every department
admin and normal user:

```bash
docker compose exec -T mongo mongosh --quiet --eval '
const d=db.getSiblingDB("cmms");
d.safetyinspectionschedules.find({$or:[{department:{$exists:false}},{department:null},{department:""}]}).forEach(s=>{
  if(/^ASRS/i.test(s.location||"")) d.safetyinspectionschedules.updateOne({_id:s._id},{$set:{department:"ASRS"}});
});
printjson({stillMissing: d.safetyinspectionschedules.countDocuments({$or:[{department:{$exists:false}},{department:null},{department:""}]})});'
```

Only touches rows with a missing department, and only when the location starts with `ASRS`. If
`stillMissing` is above 0, those rows have a non-ASRS location and need a manual decision.

## G. Log caps — 20 days of logs, uncapped today

Back up their compose first, then add to each of `frontend` `backend` `mongo` `minio`:

```bash
cp docker-compose.yml docker-compose.yml.bak-$(date +%F)
```
```yaml
    logging:
      driver: "json-file"
      options:
        max-size: "10m"
        max-file: "3"
```
```bash
docker compose up -d          # re-creates with the new logging config
```

---

# Verification — all mandatory before handover

## 1. Data survived

```bash
docker compose exec -T mongo mongosh --quiet cmms --eval '
printjson({employees:db.employees.countDocuments(),assets:db.assets.countDocuments(),
tickets:db.tickets.countDocuments(),parts:db.parts.countDocuments(),
maintRecords:db.maintenancerecords.countDocuments(),stock:db.stocktransactions.countDocuments(),
trial:db.settings.findOne({},{trialEndDate:1,_id:0})});'
```

Against the 2 Aug baseline — **employees 19 · assets 96 · tickets 370 · parts 16 · maintRecords 249 ·
stock 73** — nothing may go DOWN.
⚠️ **`trialEndDate` — do NOT assume 2026-09-30.** Measured on their server 18 Aug 2026 it was
`2026-08-29T23:59Z`, which would have locked every user on the final day of the demo. **Read the
actual value every deploy and set it past the agreed window.**

## 2. The trial lock is inert

Log in as an ordinary employee (**not** `tyjdemo`) and open `/assets`, `/parts`, `/maintenance`.
If any redirects to the Dashboard with a "Trial ended" toast, step C did not take.

## 3. No `localhost` in the browser

Dev tools → Network → filter `localhost`. **Zero results.** Anything there means the bake is wrong
and uploads will fail. This is the failure that once cost days.

## 4. Media upload — verify three independent ways

Upload a photo **and a video** through a ticket. An API success response is not sufficient:

```bash
docker compose exec -T backend ls -lh /app/media/tickets | tail -5
docker compose exec -T mongo mongosh --quiet cmms --eval '
printjson(db.tickets.findOne({"images.0":{$exists:true}},{images:1,_id:0}))'
```
Then confirm the browser actually renders it. This path is **new on their topology** — before this
build it 404'd on `:3000` because it needed nginx.

## 5. All three roles, not just admin

Department bugs are invisible to a super admin. With ASRS / Demo / Facility present:
- a Facility admin must NOT be able to open an ASRS maintenance schedule (403)
- a `normal_user` must NOT see "Create Notice"
- each sees their own department's data only

## 6. Stock approval moves real state

Approve one transaction, then check the database rather than the response:

```bash
docker compose exec -T mongo mongosh --quiet cmms --eval '
printjson(db.inventory_history.find().sort({_id:-1}).limit(2).toArray())'
```
Part quantity and history row must both move.

## 7. Reports

Open `/reports`. Real figures, not a wall of zeros. The three KPI cards must now show **three
different marks** — arc, bullet-with-target, proportion bar. "Downtime not recorded" on availability is
correct behaviour, not a bug.

## 8. SAP page renders

`SAP_INTEGRATION_ENABLED=true` is already on, so `/sap-parts` is visible to their users. Confirm it
loads. **Do not post anything to SAP.**

---

# Rollback

Data lives in volumes, not images, so an image rollback does not touch it.

🔴 **`:pre-0802` is the 28 JULY image.** Rolling back to it from a later release would undo every
deploy since — sessions 13 through 21. **Roll back to the tag you created in step B of THIS deploy**
(`:pre-0805b`, `:pre-0806`, `:pre-0808`, … one per release), not to a tag copied from this file.
List what is actually on their box first:

```bash
docker images | grep tyjdemomainbnew          # pick the most recent :pre-XXXX
```
```bash
docker compose down                                    # NEVER -v
docker tag tyjdemomainbnew-frontend:pre-XXXX tyjdemomainbnew-frontend:latest
docker tag tyjdemomainbnew-backend:pre-XXXX  tyjdemomainbnew-backend:latest
docker compose up -d
docker ps
```

ℹ️ Frontend-only releases (the norm since 2 Aug) roll back with just the frontend tag and
`docker compose up -d frontend`.

Only if data itself is damaged:

```bash
docker cp ./backup-<STAMP> cmms-mongo:/tmp/restore
docker compose exec -T mongo mongorestore --db=cmms --drop /tmp/restore/cmms
```
