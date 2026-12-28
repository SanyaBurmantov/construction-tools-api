#!/usr/bin/env bash
# publish.sh wave-7/2 b096 b124 — собрать волну, проверить и записать на сайт (нужны переменные GOST_*).
set -euo pipefail
cd "$(dirname "$0")"; W=$1; shift; H=../../.claude/skills/claude-edit-products/scripts/https
python3 wave.py "$W" "$@" | tee /tmp/wave.$$; ! grep -q ПОВТОР /tmp/wave.$$ || { echo 'есть повторы — не записано'; exit 1; }
(cd ../../backend && TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node"}' npx ts-node --transpile-only ../.claude/skills/claude-edit-products/scripts/https/check.ts "$OLDPWD/$W/cards.json" "$OLDPWD/$W/final.json" --brief) > "$W/check.log" || { tail -5 "$W/check.log"; exit 1; }
tail -1 "$W/check.log"; node $H/apply.js "$W/cards.json" "$W/final.json" > "$W/apply.log"; tail -1 "$W/apply.log"
