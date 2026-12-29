#!/bin/bash
# Антигравити вычитывает части по очереди: ./proverka.sh a1 a2 a3
cd /workspace/construction-tools-api; K=ai-pilot/traffic-polish-2026-12-29
for X in "$@"; do echo "Прочитай $K/TZ-proverka.md и выполни для X = $X." | node /etc/agent-scripts/delegate.mjs construction-tools-api agy:gemini-4-neon-high - 2>&1 | tail -3; done
for X in "$@"; do echo "== $X"; cat $K/zamechaniya-$X.md; done
