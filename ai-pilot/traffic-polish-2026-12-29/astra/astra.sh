#!/bin/bash
# Астра пишет карточки пачками, пока есть пачки или лимит: ./astra.sh <поток 0..1>. Пачка готова — есть out-X.json.
cd /workspace/construction-tools-api; A=ai-pilot/traffic-polish-2026-12-29/astra; L=$A/astra-$1.log; miss=0
for f in $(ls $A/cards-p*.json | awk "NR%2==$1"); do X=$(basename $f .json); X=${X#cards-}; [ -s $A/out-$X.json ] && continue
  out=$(echo "Прочитай $A/TZ.md и выполни для X = $X." | node /etc/agent-scripts/delegate.mjs construction-tools-api codex:gpt-6.3-astra - 2>&1); echo "== $X $(date +%T)" >> $L; echo "$out" | tail -8 | cut -c1-600 >> $L
  if echo "$out" | tail -15 | grep -qiE 'out of credits|usage limit|rate limit|quota'; then echo "ЛИМИТ АСТРЫ" | tee -a $L; exit 0; fi
  [ -s $A/out-$X.json ] && miss=0 || miss=$((miss+1)); [ $miss -ge 3 ] && { echo "ТРИ ПУСТЫХ ПОДРЯД, стоп" | tee -a $L; exit 1; }
done; echo "ПАЧКИ КОНЧИЛИСЬ" | tee -a $L
