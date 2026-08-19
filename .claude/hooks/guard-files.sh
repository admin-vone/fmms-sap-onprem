#!/bin/bash
# PreToolUse guard (Read|Edit|Write tools).
# 1. Blocks secret files entirely.
# 2. Governance files need owner approval to modify.
# 3. Read-gate: SAP/stock/license code can't be edited until this session has read the
#    SAP docs + chained flow and acknowledged it by touching the session marker file.
set -u
input=$(cat)
tool=$(printf '%s' "$input" | /usr/bin/jq -r '.tool_name // empty')
fp=$(printf '%s' "$input" | /usr/bin/jq -r '.tool_input.file_path // empty')
sid=$(printf '%s' "$input" | /usr/bin/jq -r '.session_id // "nosession"')
[ -z "$fp" ] && exit 0

deny() {
  /usr/bin/jq -n --arg r "$1" '{hookSpecificOutput:{hookEventName:"PreToolUse",permissionDecision:"deny",permissionDecisionReason:$r}}'
  exit 0
}
ask() {
  /usr/bin/jq -n --arg r "$1" '{hookSpecificOutput:{hookEventName:"PreToolUse",permissionDecision:"ask",permissionDecisionReason:$r}}'
  exit 0
}

base=$(basename "$fp")
case "$base" in
  .env|.env.*|backupenv.txt|cookies.txt|Mac.env.txt|local.env.local.txt)
    deny "Repo policy (PLAYBOOK §5): $base contains real secrets. Never read, print, or edit secret files. Variable NAMES are documented in README.docker.md."
    ;;
esac

if [ "$tool" != "Read" ]; then
  case "$fp" in
    */CLAUDE.md|*/PLAYBOOK.md|*/THINKING.md|*/REASONING.md|*/AGENTS.md|*/.claude/settings.json|*/.claude/hooks/*|*/docs/sap-integration/RULES.md)
      ask "This is a governance/policy file — modifying it needs the owner's explicit approval (it defines the rules this session runs under)."
      ;;
  esac
fi

marker="/tmp/claude-sap-gate-$sid"
if [ "$tool" != "Read" ] && [ ! -f "$marker" ]; then
  case "$fp" in
    */lib/sap/*|*/app/api/stock-transactions/*|*/lib/inventory-db.ts|*/lib/asset-bom-db.ts|*/app/api/parts/*/inventory/*|*/lib/part-stock-sync.ts|*/lib/license/*|*/server/src/license/*|*/dev/sap-mock/*)
      deny "Read-gate: this file is part of the SAP/stock/license flow. Before editing it you MUST read, in this session: docs/sap-integration/RULES.md, docs/sap-integration/PLAN.md, and the chained flow (app/api/stock-transactions/[id]/status/route.ts, lib/inventory-db.ts, app/api/parts/[id]/inventory/route.ts). After actually reading them, acknowledge with: touch $marker  — then retry this edit."
      ;;
  esac
fi

exit 0
