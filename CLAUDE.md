# Read before doing anything

Four files below are binding, not advisory. Do not write or edit code until you have read all four.

1. `STATE.md` — **what is already fixed, what is knowingly broken, what is next.** Read it FIRST so you do
   not re-fix a solved problem, revert a hard-won fix, or "discover" a bug we already logged.
2. `THINKING.md` — how to think, verify, and communicate (general operating discipline).
3. `REASONING.md` — the per-task reasoning protocol: nine explicit moves, each with a required written
   artifact, plus the refutation and anti-cargo-cult rules. Follow it literally — the weaker the model,
   the more literally.
4. `PLAYBOOK.md` — how to work in THIS repo (patterns, traps, non-obvious facts).

On conflict: owner's live instruction > STATE.md (facts) > PLAYBOOK.md > THINKING.md/REASONING.md > general best practice.

**The three fastest ways to do damage here** (all fully explained in `STATE.md` §0):
the stock approval is **atomic on purpose** — do not make it non-atomic again; Mongo **is** a replica set, so
transactions work; a green build proves **nothing** (`ignoreBuildErrors: true`).

**Deployment / release work** (building images, Docker changes, anything that ships to TYJ's server): additionally read `docs/TYJ_RELEASE_RUNBOOK.md` first — it encodes the recovered deployment history (ARM64/AMD64, cache, tar-transfer, env-baking and media-path traps that each cost days).

## External context that is NOT in this repo

Two locations outside the repo hold material this project depends on. Neither is tracked by git; both live on the owner's machine.

1. **`~/Desktop/ChatGPT context fmms/`** — the client-facing contract annexures and the deployment history they came from.
   ⚠️ **Two-stage ruling (owner, 19 Jul 2026): the annexures describe the PRODUCTION stage.** The current
   SAP work is the **DEMO handshake** (demo FMMS ↔ SAP QAS demo data, read + GI + GR, auto-lock applies);
   production under the annexures follows only after the handshake is proven. On any conflict between a
   doc and this model, ask "which stage is this about?" — detail in `docs/sap-integration/PLAN.md` (banner).
   ✅ **The handshake is now PROVEN END TO END (6 Aug 2026): read, Goods Issue, Goods Receipt and
   reversal have all run live against TYJ's SAP — Annexure E IT-09, IT-10 and IT-11.** 🔴 **Do not
   re-test any of them**; each run is a real goods movement in the client's system. Numbers, commands
   and the audit trail: `HANDOFF.md` §14.3 and `PLAN.md` §2 RESULT 6 Aug.
   - `Annexure-A_Software_Scope_of_Deliverable_v1_5.docx` — the committed FEATURE SCOPE. This is the acceptance baseline; it prevails over the other annexures on conflict.
   - `Annexure-B_AMC_and_SLA_v1_0.docx` — AMC tiers, service levels, defect severity.
   - `Annexure-C_OnPremise_Infrastructure_Service_and_Data_Security_v1_0.docx` — infrastructure, security, backup, monitoring, acceptance criteria.
   - `Annexure-D_Deliverables_and_Training_Schedule_v1_0.docx` — deliverables register, milestones, training tracks.
   - `Annexure-E_SAP_Integration_Scope_v1_0.docx` — the SAP interface scope, confirmed baseline, open items OI-01..OI-08.
   - `FMMS360_Annexure_Documentation_Update_Instructions_v4.0.docx` — **our** internal editing spec: 45 instructions correcting the five annexures before issue. Not for the client.
   - `01`–`10` numbered `.md` files — the distilled TYJ deployment history (files 07 and 08 are missing; their content was recovered from the source chat and folded into `docs/TYJ_RELEASE_RUNBOOK.md`).
   ⚠️ **The annexures are CLIENT-FACING and some are already with TYJ. Never silently edit and re-send one.** Changes go through the instruction document, and anything SAP-technical (BAPI/OData/Z-names/movement types) stays out of client-facing text.
   🔴 **What those annexures actually COMMIT US TO — and what is built vs not — is tracked in the repo at
   `docs/ANNEXURE_BUILD_BACKLOG.md`. Read it before any production or deployment work.** It also records
   the corrections to apply before the updated set is issued (`docs/ANNEXURE_CORRECTIONS_v1_6.md`),
   the air-gap ruling (no internet in production; AI features removed), and the M0 sizing decision
   (12 vCPU / 48 GB). ⚠️ The 24 Jul `Updated_Annexure-C…` file has a **corrupted filename** (repeated
   three times, doubled `.docx`) — rename it before anything is sent.

2. **The owner's ChatGPT deployment log** — the original source of the history above. A shared link exists but is not machine-readable without extraction; the distilled result is already in `docs/TYJ_RELEASE_RUNBOOK.md`, so re-extraction should not be needed.

**SAP integration work** (anything touching SAP, `lib/sap/`, goods movements, the demo lock, or client TYJ integration): additionally read `docs/sap-integration/PLAN.md` and `docs/sap-integration/RULES.md` before writing code. Client details land in PLAN.md §2 PENDING first. Only `docs/sap-integration/CLIENT_QUESTIONS.md` may be shared with the client.

@STATE.md
@THINKING.md
@REASONING.md
@PLAYBOOK.md
