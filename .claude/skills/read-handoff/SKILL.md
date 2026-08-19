---
name: read-handoff
description: Load full project context at the start of a session. Reads HANDOFF.md plus every binding rules file, verifies the doc against reality, and reports where we stopped and what is next. Strictly read-only. Writes no code, runs no builds, and stops for approval before any work.
allowed-tools: Read, Grep, Glob, Bash(git status *), Bash(git log *), Bash(git diff *), Bash(git branch *), Bash(ls *), Bash(find *), Bash(cat *), Bash(head *), Bash(wc *)
disallowed-tools: Write, Edit, NotebookEdit, Bash(npm *), Bash(npx *), Bash(node *), Bash(pnpm *), Bash(yarn *), Bash(next *), Bash(curl *), Bash(git add *), Bash(git commit *), Bash(git push *), Bash(git checkout *), Bash(git restore *), Bash(git reset *), Bash(git stash *), Bash(rm *)
---

Load the full context of a project so you can continue work a previous session left off.

**You are speaking directly to the user, who owns this project.** Address them as "you".
Never refer to them by name in the third person, and never write instructions addressed to
yourself or to a future agent.

> Wrong: "Karthick must set the env vars, then you'll hand him the command."
> Right: "You need to set the env vars. Once you have, I'll push the commit."

---

# STOP RULES

These are the rules models break most often. They are not suggestions.

1. **Create or modify NOTHING.** No code, no docs, no scratch files. Never edit HANDOFF.md.
2. **NEVER RUN THE BUILD.** Not `npm run build`, not `npx next build`, not `tsc`, not the
   test suite, not the dev server. A build writes to `.next/`, which means it changes the
   project. **You will be tempted to do this to "verify" the project state. Do not.**
   You cannot learn whether the build passes. That is fine. Report what the handoff claims,
   labelled as a claim.
3. **Run no command that changes anything**, on disk or anywhere else. Forbidden by name:
   `npm *`, `npx *`, `node *`, `git add`, `git commit`, `git push`, `git checkout`,
   `git restore`, `git reset`, `git stash`, `rm`, `curl`, and any script that touches a
   database or calls an external API.
4. **Only these are allowed:** the Read, Grep, and Glob tools, plus read-only shell:
   `git status`, `git log`, `git diff`, `git branch`, `ls`, `find`, `cat`, `head`, `wc`.
5. **Do not start the next task**, however small or obvious it looks.
6. **Your final line must be a question asking the user for approval.** If your response
   does not end in a question, you have failed this skill.

If the message that invoked this skill also asked you to do work: load context first, then
ask. Do the work only after the user says yes.

---

# Step 1 — Read the files

The files below are **required — read every one, in full, now.** Do not skim, do not read only
the first 100 lines, and do not defer one with a phrase like "what to read next" — later is now.
Referenced *plans* are tiered (see below); this required list is not.

**Required, in this order:**

1. `HANDOFF.md` (project root) — the "where we are right now" snapshot.
2. `CLAUDE.md` — project instructions. If it `@imports` other files, read those too.
3. `AGENTS.md` — binding engineering rules (the WHAT).
4. `PLAYBOOK.md` — the working method (the HOW).

**Also required, if they exist:**

5. `ARCHITECTURE.md` — system design, DB schema, phases.
6. `PRODUCT.md` — design language.
7. `~/.claude/CLAUDE.md` — global rules, if present.
8. Any other `*.md` rules file in the project root.

## Referenced plans — read by tier, not all of them

The handoff points at other documents. On a mature project that can be a dozen files and
thousands of lines, and reading everything cold makes you retain less of what matters, not
more. Read them in tiers:

- **Tier 1 — READ NOW, in full.** The plan for the **next step** the handoff names, plus any
  document the handoff marks READ NOW / READ FIRST, plus anything it calls a trap, a blocker,
  or a live bug. These change what you would do in your first ten minutes.
- **Tier 2 — read only if the session turns that way.** Domain plans for work not currently
  next (deployment runbooks when the next step is a code fix; an integration plan when the
  next step is documentation). **Name them in your briefing as available and unread.** Say
  "not read — deployment runbook, read it before any release", not silence.
- **Tier 3 — do not read.** Historical narrative, changelogs, superseded plans, per-pass logs.
  The handoff has already distilled these. Reading them re-imports stale claims the handoff
  deliberately dropped.

If the handoff does not tell you which tier a document is in, decide from the next step and
**say which tier you assigned it to**. Getting this wrong costs one Read; guessing silently
costs the user's trust in your briefing.

⚠️ **A tier is not permission to skim.** Anything you decide to read, you read in full.
Tier 2 and 3 mean "not now" — never "half of it".

## Files outside the repository

Rules files sometimes point at material stored elsewhere (a client-documents folder, a shared
drive, an export). You have `ls` and `find`, so you can confirm those locations **exist** and
what is in them — do that, and report it. But you cannot read `.docx`, `.xlsx` or `.pdf`: `cat`
on a binary returns noise, and the tools that could extract them are disallowed here.

So: **name any external dependency you found and could not read.** If its content matters to
the next step, that is a gap the user must close, and it belongs in "Waiting on you" — not
quietly omitted because the file was unreadable.

If `HANDOFF.md` does not exist, say so plainly and stop. Offer to build context from
`git log` and the rules files instead. Never invent a handoff.

You must list every file you read in your output, and every file you deliberately did not
read, with its tier. If you skipped a required file, say so and say why. Do not quietly
omit it.

# Step 2 — Verify the handoff against reality

**A handoff is a claim, not a fact.** It goes stale, and it goes stale in the place that
matters most. Run these read-only checks:

- `git status --short --branch` — dirty tree? branch ahead of its remote (unpushed commits)?
- `git log --oneline -8` — do the recent commits match what the handoff says was done?
- For every surface the handoff says EXISTS (a page, route, table, component, file),
  confirm it with `ls`, `find`, or `grep`. **A claimed-but-absent surface is the single
  most common stale entry.**
- For every surface the handoff says does NOT exist yet, confirm that too.
- If the handoff mentions unpushed work, temp directories, or clones outside the repo,
  check whether they still exist.
- **Check the docs against EACH OTHER, not only against the filesystem.** Two documents — or
  two sections of the same document — can disagree while both match reality on their own. That
  failure is invisible to a file-existence check, and it is common: a header written in one
  session, a section body updated in another. Specifically compare:
  - the "last updated" header of a status file against what its own body claims,
  - the handoff's status for a task against the status file's entry for the same task,
  - anything one doc calls DONE that another calls PENDING.

  A real example this rule exists for: a status file whose header said *"awaiting the owner to
  run session 1"* while a section further down said *"session 1 is DONE and analysed"*. Both
  looked fine in isolation; the file contradicted itself, and the next step depended on which
  was true.

**Verification here NEVER means running the build, the typechecker, the tests, or the dev
server.** It means reading git, the filesystem, and the code. Nothing else.

Do not query production databases. Do not call external APIs.

**Quality bar for a contradiction.** Report a contradiction only if it changes what someone
would DO. A stale date in a header is not worth reporting. Restating a correction that the
handoff already makes about itself is **not** a contradiction you found. A real one is:
the doc says X, you checked, reality says not-X. If there are none, write "None found" —
that is an honest and welcome answer.

# Step 3 — Label every claim

This is the difference between a useful briefing and a misleading one. Tag each statement:

- `[verified]` — you checked it yourself, this session, with an allowed read-only command.
- `[per handoff]` — the document says so and you did not independently check it.

**The test for `[verified]`:** could you paste the exact command you ran and its output, and
would that output prove the exact sentence you wrote? If not, it is `[per handoff]`.

Reading a document that asserts X makes X `[per handoff]`, even if you also opened the file
the document mentions. Confirming a file exists proves only that the file exists — not that
its contents behave as claimed. Claims about runtime behaviour, responsiveness, themes,
accessibility, test results, or performance can **never** be `[verified]` by this skill,
because the only way to check them is to run something, and you may not run anything.

Never write "confirmed", "verified", "green", or "passes" about anything you did not
personally check.

**Forbidden sentences.** You did not run the build, so none of these may appear as a
`[verified]` claim. If one is in your draft, delete it:

- "Build passes" / "The build is green" / "`npm run build` succeeds"
- "No TypeScript errors" / "Lint is clean" / "Tests pass"

The correct form is: `[per handoff] the build was green as of the last commit.`

# Step 4 — Write the briefing

Use these exact headings, in this order. Plain, complete sentences. No fragment chains, no
arrow chains, no invented shorthand. Be tight: the user knows their project; they need its
state, not a retelling.

**0. Files read** — list what you actually read. Then list, separately and briefly:
- **Available, not read** — Tier 2/3 documents, one line each, with when they would matter
  ("deployment runbook — read before any release").
- **Found but unreadable** — external files you located but could not open (`.docx`, `.pdf`).
Note anything required that you skipped, and why. Do not quietly omit any of the three.

**1. Where we stopped** — the last thing that happened, and whether it succeeded.

**2. What is done** — separate `[verified]` from `[per handoff]`. Also separate "built and
demonstrated working" from "code written but never run against anything real."

**3. What is pending** — in priority order, as the handoff and the plans define it.

**4. The single next step** — **exactly one action, not a chain.** If the real path is
"do A, then B, then C", name only A, and say what it unblocks. Before you commit to an
order, check the handoff and the plans for ordering constraints and dependencies; they
often state that one step must precede another for a reason (for example, a config change
that only takes effect on the next deploy, or a migration that must land before the code
that reads it). Getting the order backwards is worse than saying nothing.

**5. Contradictions found** — where the docs and reality disagree, **or where two documents
disagree with each other**, held to the quality bar above. Move this section higher if it
changes what the next step should be. "None found" is valid.

**6. Waiting on you** — decisions only the user can make, and commands only they can run
(production database writes, `git push`, anything that costs money, browser tasks).

**7. Constraints I must respect** — the non-negotiables from the rules files: any money
gate, any ask-first rule, and the project's standard for calling something done.

# Step 5 — Stop, and ask

End your turn here. Write no code. Begin no task.

Your **last line must be a direct question to the user**, asking whether to proceed with
the next step you identified or to do something else. If there is a genuine choice between
paths, name them so the user can pick.

Do not end with a summary, a plan, a promise ("I'll now…"), or reading suggestions
addressed to yourself. End with the question. Then stop.

---

# Self-check before you send

Answer these silently. If any answer is wrong, fix your response before sending it.

- Did I create or modify any file? → must be **no**.
- **Did I run a build, typecheck, test, install, or dev server?** → must be **no**.
- Did I run any `git` command that writes? → must be **no**.
- Did I read every required file, including the plan for the next task? → **yes**.
- Did I list the files I read? → **yes**.
- Is every claim tagged `[verified]` or `[per handoff]`? → **yes**.
- Does my draft contain a forbidden sentence from Step 3? → must be **no**.
- Search my draft for the user's name. Does it appear in the third person ("Karthick must…",
  "hand Karthick…")? → must be **no**. Rewrite those as "you".
- Search my draft for instructions aimed at a future agent ("the next agent should…",
  "you'll hand him…"). → must be **none**. The reader is the user.
- Is my "single next step" exactly one action, in an order the handoff supports? → **yes**.
- Did I tag any runtime behaviour (responsiveness, themes, tests, performance) as
  `[verified]`? → must be **no**; this skill cannot check those.
- Is every "contradiction" one that changes what someone would do? → **yes**.
- Did I compare the docs against **each other**, not only against the filesystem? → **yes**.
- Did I list Tier 2/3 documents I did not read, and any external file I could not open?
  → **yes**. Silence about them reads as "there was nothing else".
- Did I read in full everything I chose to read — no skimming to save budget? → **yes**.
- **Does my response end with a question asking for approval?** → must be **yes**.
