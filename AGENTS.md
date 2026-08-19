# AGENTS.md

Instructions for ANY AI coding agent working in this repository (Codex, Cursor, Gemini CLI, Copilot, etc. — Claude Code loads the same content via `CLAUDE.md`).

**Before writing or editing any code, read these four files in full. They are binding.**

1. **`STATE.md`** — **what is already fixed, what is knowingly broken, what is pending, and what needs the owner.** Read it FIRST. It exists so you do not re-fix a solved problem, revert a fix that cost days, or re-report a bug we already logged.
2. **`THINKING.md`** — operating discipline: define done first, read files plus a caller before editing, verify by demonstrated output (never "it should work"), test failure paths as a non-admin user, lead summaries with the outcome and failures at the top, finish the work instead of promising it.
3. **`REASONING.md`** — the per-task reasoning protocol: nine explicit reasoning moves (intent, knowledge audit, world model, breadth, self-attack, dependency order, consequence propagation, calibration, closure), each with a required written artifact, plus the refutation and anti-cargo-cult rules. Follow it literally — the weaker the model, the more literally.
4. **`PLAYBOOK.md`** — this repo's specifics: the three serving patterns (never add a fourth), the parts/stock chained flow, auth's two trust models, what to ask the owner about vs. decide yourself, secrets that must never be printed or committed.

On conflict: the owner's live instruction > `STATE.md` (facts) > `PLAYBOOK.md` > `THINKING.md`/`REASONING.md` > general best practice.

**Three fastest ways to do damage** (detail in `STATE.md` §0): the stock-approval flow is **atomic on purpose** — older docs say the opposite and following them loses stock; Mongo **is** a single-node replica set, so transactions work; a green build proves **nothing** (`next.config.mjs` ignores type and lint errors).

**Going to production, or touching deployment/infrastructure?** Read **`docs/ANNEXURE_BUILD_BACKLOG.md`** first. It is the register of every commitment made to client TYJ in the five signed contract annexures — high availability, backup, TLS, monitoring, sizing, the SAP interface — each against what is actually built today, plus the acceptance tests and what is explicitly out of scope. Several commitments are not yet built, and two are traps: adding a second application replica would corrupt the SAP mirror as the code currently stands, and acceptance test IT-06 assumes a data merge the demo module deliberately does not perform.

Hard rules that apply even if you read nothing else: never commit or push unless explicitly asked; never `git add -A` (the tree carries dirty files that are not yours); never touch or print `.env*` / `backupenv.txt` / `cookies.txt`; nothing SAP-technical (BAPI/OData/Z-names) in client-facing documents.

Enforcement: this repo carries **git-level guards** that fire for every tool and human — `.git/hooks/pre-commit` blocks commits that stage secret files, and `.git/hooks/pre-push` blocks all pushes unless the owner sets `ALLOW_PUSH=1`. Never set `ALLOW_PUSH` yourself and never bypass a guard (`--no-verify`, repointing `core.hooksPath`); a blocked command is policy, not an error — report it to the owner instead. (`GEMINI.md` is a symlink to this file for Gemini CLI; `.github/copilot-instructions.md` points Copilot here. Claude Code additionally enforces these rules via `.claude/hooks/`.)
