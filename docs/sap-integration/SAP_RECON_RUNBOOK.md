# SAP VPN Session Runbook — how each offline connection works

**INTERNAL. Never share with TYJ.** This is the operating procedure for the way SAP work now
happens: the owner connects to TYJ's FortiClient VPN, which **cuts off all outside access
(including this AI)**, runs a prepared script on TYJ's FMMS server over SSH, saves the output,
disconnects, and pastes the output back here for analysis. So every VPN session must be
**fully prepared before connecting** — nothing can be figured out mid-session.

Read `PLAN.md` §2 (confirmed facts + open items) and `RULES.md` (§11, §12, §16, §17) first.

---

## The two-session model (do not collapse it)

**You cannot build a correct Goods Issue / Goods Receipt payload without first reading the
service `$metadata`.** The SAP table-field names TYJ gave us (`MARD-MATNR`, `MBEW-VJVER`, …) are
**not** OData property names — those are only knowable from `$metadata`. So:

| | What it does | Writes to SAP? | Needs TYJ on the call? |
|---|---|---|---|
| **Session 1 — RECON (now)** | Read `$metadata`, entity lists, POC-material stock, the **already-posted** receipts on the two test POs, and test the CSRF handshake | **No — read-only** | No (reads only, within granted access) |
| **Session 2 — WRITES (later)** | One GI, one GR, one reversal — quantity 1, reversible | **Yes** | **Yes** (RULES §11) — designed only *after* Session 1's metadata is analysed here |

Session 1 alone settles almost every open item (see the table at the bottom). Do **not** attempt
any posting in Session 1.

---

## The one real danger: locking the SAP service user

SAP locks the service user after a few **failed logons**. A wrong password plus retries can lock it
in a minute (RISKS §2, RULES §12). The script is built around this:

- It makes **exactly one** authenticated call as a gate. If that is not `HTTP 200`, it **stops**
  and does nothing further.
- **If the gate prints `HTTP 401` or `403`: STOP. Do not re-run with a different guessed password.**
  Confirm the exact credential with TYJ first, then run once more. Each wrong-password run is one
  failed logon; ~3–5 of them locks the user for everyone.
- Once the gate is `200`, the credential is proven valid, so the remaining read calls cannot cause
  a lockout even if some return 403/404.

---

## Prerequisites (have these ready BEFORE connecting)

1. **The SAP service-user credentials** — from TYJ's 15 Jul email. Keep them out of the repo and out
   of this chat. You will type them into a hidden prompt when the script runs.
2. **The script** `docs/sap-integration/sap-recon.sh` on TYJ's FMMS server.
3. **SSH access** to the FMMS server and the **VPN** up.

---

## Step by step

**1. Copy the script to the FMMS server** (do this while you still have internet, before the VPN,
or via the VPN if SSH is reachable):

```bash
scp docs/sap-integration/sap-recon.sh <user>@<fmms-server>:~/
```

If scp is awkward, open the file, copy its contents, `ssh` in, and paste it into
`nano sap-recon.sh` / `cat > sap-recon.sh` — it is plain text with no dependencies beyond `curl`.

**2. Connect the FortiClient VPN, then SSH into the FMMS server.**

**3. Run it:**

```bash
bash sap-recon.sh
```

It will:
- probe reachability with **no** credentials,
- prompt for the SAP user + password (password is hidden),
- do the one-call auth gate — **watch this line**; if it isn't `HTTP 200`, follow the STOP rule above,
- on success, capture everything into a folder `sap-recon-<timestamp>/`.

**4. Package the output.** ⚠️ **Use the exact command the script prints in its DONE block — do not retype
a placeholder.** `<` and `>` are shell redirection operators, so a literal `sap-recon-<timestamp>` gives
`bash: syntax error near unexpected token` / `timestamp: No such file or directory` (this bit us on
24 Jul). Copy the real folder name, e.g.:

```bash
ls -d sap-recon-*                                              # get the real name
tar czf sap-recon-20260724-165501.tgz sap-recon-20260724-165501  # no angle brackets
```

**4b. Run the digest script** (`sap-extract.sh`, in this directory — copy it over the same way). It
packages the archive with the *correct* tar command and prints a compact digest of the actual answers
— stock property names, the `GoodsMovementType` on the test POs, the moving price inside
`to_Valuation`, the entity sets, and the cancel/reversal `FunctionImport`. It makes no network calls
and needs no credentials.

```bash
bash sap-extract.sh
```

This matters because the digest is small enough to copy off the screen, so the session's findings
survive even if the file transfer fails.

**5. Pull the archive to your Mac** — run this **on the Mac, in a LOCAL terminal** (not inside the SSH
session) while the VPN is up. ⚠️ **Use the exact filename, and no `~`.** macOS runs **zsh**, which expands
`*` *locally* before scp starts and aborts with `zsh: no matches found` (bash would pass it through);
and OpenSSH 9+ uses SFTP, where a remote `~` may not expand. A bare relative path is resolved against
the remote home directory and works in every combination:

```bash
scp fmms@10.65.28.101:sap-recon-20260724-165501.tgz ~/Desktop/
```

If you must use a wildcard, single-quote the whole remote argument so the *remote* shell expands it:
`scp 'fmms@10.65.28.101:sap-recon-*.tgz' ~/Desktop/`

**6. Disconnect the VPN, come back here, and give me the results** — best is the `.tgz`; otherwise the
`*-digest.txt`, or just paste the digest text. The `$metadata` XML files are the most important; they
are large but I need them in full to map every field.

**Safe to send:** none of the output files contain the password — the script never captures request
headers. `08-sap-session-cookiejar.txt` holds only an **ephemeral SAP session cookie** (expires in
minutes, not a credential); include or omit it, your choice.

---

## What each step captures, and which open item it closes

| Step | Captures | Open item it settles (PLAN §2) |
|---|---|---|
| 0 | Reachability on :8000, host vs IP | Confirms the firewall path is still open |
| 2–3 | `$metadata` for all three services | The **OData property names** for the whole mapping table (Phase 1 blocker); whether **moving price** (`MBEW-VJVER`) is reachable and on which service; the **cancel function** for reversals (settles the reversal method); the **header text field** for our transaction id (**OI-04**) |
| 4 | Service-root entity-set names | Exact set names to build precise Session-2 queries |
| 5 | Stock for the POC materials | Confirms they are **readable** (existing ≠ postable is a Session-2 check); confirms we read **unrestricted** only (N95 filter: unrestricted 1 / blocked 1) |
| 6 | Material master + valuation expand | Where the **moving price** actually lives (note (b)/(c) in PLAN §2) |
| 7 | Material-doc items on PO 4610002790 / 4610002947 | The **GR movement type** — read from receipts already posted against those POs (no posting needed) |
| 8 | CSRF `x-csrf-token` + `set-cookie` | Proves the **write handshake** works before we ever write |
| 9 | Same probe from inside `cmms-backend` | **Container-egress DNS** — the classic failure the host test hides (RISKS §1) |

After I analyse the returned files, I:
- record every answer in `PLAN.md` §2 PENDING (dated),
- build `lib/sap/` + the mock against the **real** shapes,
- then write the exact Session-2 write commands (GI mvt 201 / cost centre 20811401, GR against a PO,
  reversal by document cancellation) for you to run with TYJ aware.

---

## Traps hit on the real 24 Jul session (all fixed — do not repeat)

| Trap | What happened | Fix |
|---|---|---|
| `tar czf sap-recon-<timestamp>.tgz …` | `<`/`>` are shell redirection → `syntax error near unexpected token`, then `timestamp: No such file or directory` | Never retype a placeholder. Use the real folder name (`ls -d sap-recon-*`) |
| **Aborted runs leave a folder too** | A 401 at the auth gate still writes `00-session.log` + a ~9 KB `02-authgate.xml` (SAP's HTML **logon page**). Three folders existed; `sap-extract.sh` used `ls \| head -1` and digested the *earliest, failed* one — reporting "(file missing)" for everything | `sap-extract.sh` now picks the folder with the MOST files, prints every candidate, flags `<=3 files` as aborted, warns under 10, and accepts an explicit folder as `$1`. **A 2-file folder means that attempt failed auth** |
| **`scp` run inside the SSH session** | Ran on the FMMS server, pulling to `/home/fmms/Desktop/` on the server → `open local … Is a directory`, and the file never reached the Mac | `scp` must run **on the Mac, in a local terminal** (not in the SSH session), while the VPN is up. Use the exact filename, no glob: `scp <user>@<fmms-ip>:sap-recon-<real>.tgz ~/Desktop/` |
| Multiple failed logons | Two wrong-password attempts preceded the good run | The one-call abort gate contained it, and SAP normally resets the failed-logon counter on a successful logon. Still: confirm the password before running, don't discover it by attempts |
| **zsh ate the scp wildcard** | On the Mac, `scp fmms@host:~/sap-recon-*.tgz ~/Desktop/` → `zsh: no matches found`. zsh expands `*` **locally first** and aborts when nothing matches; scp never ran (bash passes it through unexpanded) | Use the **exact filename with no `~`** (a bare path resolves against the remote home, and OpenSSH 9+ SFTP may not expand `~`). Or single-quote the whole remote argument so the remote shell expands it |
| Archive existed but was the wrong one | The only `.tgz` on the server was from the aborted run, because `sap-extract.sh` had not yet been re-run on the good folder | Always run `sap-extract.sh` **before** pulling, and check the name it prints in `packaged:` |

**The digest is the deliverable, not the archive.** Its metadata section lists the entity sets, the
`FunctionImport`s (the cancel/reversal path) and the property names of the key entity types — which is
the field mapping Phase 1 needs. If moving the `.tgz` is awkward, `cat` the `*-digest.txt` and paste the
**text** (not a screenshot); the raw `$metadata` XML is only needed for exhaustive field-by-field work.

## Still needs a person, not this script (raise during a session, per the chase email)

- **Posting periods open / QAS refresh schedule** — a closed period announces itself as the first
  failed write in Session 2; no need to ask now (owner ruling, PLAN §2).
- **Demo-window start/end dates** — sets the demo-lock date; a later conversation.
- **Confirm the write happened** — in Session 2, TYJ views the material document in SAP GUI while we
  post (RULES §11).
