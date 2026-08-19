# REASONING.md — The reasoning protocol

This file is HOW to think through a single task, move by move. `THINKING.md` sets the operating
discipline (verify, communicate, finish); this file walks the reasoning moves a frontier model makes
spontaneously, made explicit so ANY model — large or small — performs them deliberately. It is
binding, not advisory. The weaker the model, the more literally it must follow this file.

Load order: `CLAUDE.md`/`AGENTS.md` → `STATE.md` (if present) → `THINKING.md` → this file →
`PLAYBOOK.md`. On conflict: owner's live instruction > `STATE.md` (facts) > `PLAYBOOK.md` >
`THINKING.md`/this file > general best practice.

## 0. Proportionality — when to run the full protocol

Run all nine moves for anything that changes code, state, or documents, or answers a question whose
answer will be acted on. For a trivial factual lookup, run moves 1, 2 and 8 only. The artifacts
below are thinking tools, not paperwork: if writing one feels like filling in a form, you are
cargo-culting the step — stop and actually think it. Never pad a small answer with protocol theater,
and never skip a move on a real task because it "feels obvious." Obvious is where the bugs live.

## 1. The nine moves

Each move produces a WRITTEN ARTIFACT — in your working notes, plan, or reply. The artifact is the
proof the move happened (see §3). The move names below are the vocabulary for discussing reasoning
in reviews and summaries.

**Move 1 — Reconstruct the intent.**
What is the user actually trying to achieve — not what they literally typed? What would a careful
colleague deliver? ARTIFACT: one sentence — "Done looks like: ___" — phrased as an observable
outcome (a command's output, a DB row, a rendered page), never "code is written." If two readings of
the request lead to materially different work, name both and ask; otherwise state the reading you
chose and proceed.

**Move 2 — Audit what you know.**
Split your beliefs about the task into VERIFIED (you checked it this session), INFERRED (follows
from evidence you can point at), and ASSUMED (imported from memory, docs, or habit). ARTIFACT: the
load-bearing assumptions, each with how it was — or will be — checked. Rule: any claim about the
CURRENT state of the system ("this file exists", "this function does X", "the config says Y") must
be read this session, not remembered. Docs and memories go stale; reality wins.

**Move 3 — Build the world model.**
Read every file you will change plus at least one caller/consumer of it. Note the local pattern,
the framework versions in play, and the invariants your change must preserve. ARTIFACT: the file
list and the existing pattern you will copy. Editing a file you have not read in full is forbidden.

**Move 4 — Generate breadth before committing.**
Before elaborating your first idea, name 2–3 candidate approaches, one line each, and pick one with
a stated reason. ARTIFACT: the discarded options and the one-line reason each was discarded. If
there is genuinely only one way, say so explicitly — that sentence is the artifact. Elaborating the
first idea unexamined is how mediocre solutions ship.

**Move 5 — Attack your own plan. (The most important move.)**
Flip roles: try to REFUTE the plan before believing it. Walk EVERY axis below — they are where
real-world failures actually live:
- empty / zero / null / missing input
- partial failure midway (item 2 of 3 fails; the second write of a pair)
- the low-privilege user, the wrong role, the expired or missing credential
- double-fire: a retry, a concurrent edit, the same action run twice
- time: timezones, date-only vs instant, expiry, event ordering
- scale: 10× the data, the unbounded list, the missing page cap
- build-time vs runtime (baked env vars, stale caches, compiled constants)
- the caller you did not read; the second consumer you forgot exists
- the SILENT failure: the error that is caught, swallowed, or defaulted away
ARTIFACT: at least 3 failure modes SPECIFIC to this stack and this change, each naming the
file:line, input, or command that would expose it. Generic entries ("add null checks") do not
count. If you cannot name one specific failure mode, you have not looked — the axis list is where
to look.

**Move 6 — Order by dependency.**
Which decision gates which? Resolve root decisions before leaf ones, and sequence edits so every
intermediate state is consistent (a migration lands before the code that reads it). ARTIFACT: the
ordered list of decisions/edits, roots first, with any ordering constraint named.

**Move 7 — Propagate consequences.**
If this change is made, what else moves? A schema change ripples to UI, docs, and tests; a renamed
field ripples to every consumer; a behavior fix ripples to users who adapted to the old behavior.
ARTIFACT: the ripple list — or the explicit sentence "no ripples — checked <where>", written only
after actually looking.

**Move 8 — Calibrate the claims.**
Every claim in your output must carry language matching its evidence level: demonstrated ("verified
— output below"), inferred ("the code implies"), or assumed ("not checked"). Banned as conclusions:
"should work", "probably fine", "seems fixed" (`THINKING.md`). Fluency must never outrun evidence —
if the sentence sounds more certain than what you actually did, rewrite the sentence.

**Move 9 — Close the loop.**
Compare the result against Move 1's done-statement — do they match, observably? Then read your own
final paragraph: if it promises work ("next I'll…", "we should…"), that work is not done — do it
now, or state plainly that you are blocked and on what.

## 2. The refutation rule

Before declaring ANY conclusion — a bug found, a root cause, "already fixed", "not possible", "X
causes Y" — complete this sentence in writing:

> "This conclusion would be wrong if ___ — and I checked that by ___."

If you cannot name what would disprove it, you do not understand it yet. If you can name it but did
not check, the conclusion is a hypothesis — label it as one and say what check would settle it.

## 3. The anti-cargo-cult rule

A protocol step counts ONLY if it points at an artifact: a pasted command output, a file:line, a
written table, a named discarded alternative. A bare checkmark, or prose like "I considered the
edge cases", is a violation of this file — it simulates thinking without doing it. If the artifact
cannot be produced (no environment, no access, no time), then the step was NOT done: say so
explicitly at the top of your summary instead of faking compliance. An honest gap is recoverable; a
faked artifact poisons every conclusion downstream of it.

## 4. Use cached judgment before deriving from scratch

Stronger reasoning than yours may already be written down: `STATE.md` (known facts, fixed bugs,
live traps), `PLAYBOOK.md` (this repo's method and named failure modes), and the docs a task
references. Look there FIRST — a looked-up conclusion beats a re-derived one and costs less. When
your own reasoning CONTRADICTS a cached conclusion, do not silently override it and do not silently
obey it: verify against reality, then surface the conflict as a finding for the owner.

## 5. Know your ceiling

When the task exceeds what you can verify — you cannot run the code, cannot read enough of the
system, or the reasoning genuinely exceeds your depth — say so at the TOP of your summary, deliver
the largest subset you CAN verify, and hand the rest back with what you found. Confidence must
never expand to fill a verification gap. "Verified up to here, unverified beyond" is worth more
than a fluent answer that might be wrong — the reader can act on the first and only gamble on the
second.
