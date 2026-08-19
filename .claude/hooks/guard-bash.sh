#!/bin/bash
# PreToolUse guard (Bash tool). Enforces PLAYBOOK/THINKING hard rules deterministically,
# regardless of which model is running. Deny reasons cite the rule so the model can comply.
set -u
input=$(cat)
cmd=$(printf '%s' "$input" | /usr/bin/jq -r '.tool_input.command // empty')
[ -z "$cmd" ] && exit 0

deny() {
  /usr/bin/jq -n --arg r "$1" '{hookSpecificOutput:{hookEventName:"PreToolUse",permissionDecision:"deny",permissionDecisionReason:$r}}'
  exit 0
}
ask() {
  /usr/bin/jq -n --arg r "$1" '{hookSpecificOutput:{hookEventName:"PreToolUse",permissionDecision:"ask",permissionDecisionReason:$r}}'
  exit 0
}

if printf '%s' "$cmd" | grep -qE 'git[[:space:]]+([^|;&]*[[:space:]])?add[[:space:]]+(-A|--all|\.([[:space:]]|$|;))'; then
  deny "Repo policy (PLAYBOOK §2/§7): never 'git add -A/--all/.' — the tree carries dirty files that are not yours. Stage explicit paths only."
fi
if printf '%s' "$cmd" | grep -qE 'git[[:space:]]+([^|;&]*[[:space:]])?(checkout|restore)[[:space:]]+(--[[:space:]]+)?\.([[:space:]]|$|;)'; then
  deny "Repo policy (PLAYBOOK §2/§7): never mass-revert ('git checkout/restore .'). Revert explicit paths only."
fi
if printf '%s' "$cmd" | grep -qE 'git[[:space:]]+([^|;&]*[[:space:]])?(commit|push)[[:space:]]([^|;&]*[[:space:]])?--no-verify|core\.hooksPath[[:space:]]*=|config[[:space:]]([^|;&]*[[:space:]])?core\.hooksPath[[:space:]]+[^[:space:]|;&]'; then
  deny "Repo policy: never bypass the git-level guards (--no-verify / repointing core.hooksPath). They enforce the same rules for every tool."
fi
if printf '%s' "$cmd" | grep -qE 'git[[:space:]]+([^|;&]*[[:space:]])?push([[:space:]]|$)'; then
  deny "Repo policy (PLAYBOOK §2a): never push. If the owner wants this pushed, they run it themselves by typing: ! ALLOW_PUSH=1 git push"
fi
if printf '%s' "$cmd" | grep -qE 'git[[:space:]]+([^|;&]*[[:space:]])?commit([[:space:]]|$)'; then
  ask "Repo policy (PLAYBOOK §2a): commits need the owner's explicit go-ahead. Approve only if you asked for this commit."
fi

if printf '%s' "$cmd" | grep -qE '(^|[^A-Za-z0-9_.])(\.env|backupenv\.txt|cookies\.txt|Mac\.env\.txt|local\.env\.local\.txt)'; then
  # Interpreters belong in this reader list: `node -e 'readFileSync(".env")'` prints a secret just
  # as surely as `cat` does, and .claude/settings.local.json pre-approves `node -e '...'`.
  if printf '%s' "$cmd" | grep -qE '(^|[^A-Za-z0-9_-])(cat|bat|head|tail|less|more|grep|rg|sed|awk|cut|sort|strings|base64|xxd|od|hexdump|dd|tee|cp|scp|rsync|curl|wget|nc|vi|vim|nano|open|node|python3|python|perl|ruby|php)([^A-Za-z0-9_-]|$)|git[[:space:]]+add'; then
    deny "Repo policy (PLAYBOOK §5): .env*/backupenv.txt/cookies.txt/Mac.env.txt/local.env.local.txt contain real secrets. Never print, copy, transmit, or stage them. Read variable NAMES from README.docker.md instead."
  fi
fi

if printf '%s' "$cmd" | grep -q 'NODE_TLS_REJECT_UNAUTHORIZED=0'; then
  deny "Banned (docs/sap-integration/RULES.md §21): NODE_TLS_REJECT_UNAUTHORIZED=0 disables TLS verification process-wide. Use NODE_EXTRA_CA_CERTS with the proper CA certificate."
fi

exit 0
