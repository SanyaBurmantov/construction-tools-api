#!/bin/bash
# Антигравити пишет cards-qNN -> out-qNN; потоки берут пачки через mkdir. ./agy-pishet.sh <поток>; стоп — лимит или три пустых подряд.
cd /workspace/construction-tools-api; A=ai-pilot/traffic-polish-2026-12-29/astra; L=$A/agy-pishet-$1.log; mkdir -p $A/vzyato; miss=0
for f in $A/cards-q*.json; do X=$(basename $f .json); X=${X#cards-}; mkdir $A/vzyato/$X 2>/dev/null || continue
  echo "== $(date +%T) $X" >> $L
  out=$(echo "Прочитай $A/TZ.md и выполни для X = $X. Пишешь только out-$X.json, skipped-$X.json и manufacturer-$X.json, на сайт не пиши, git не запускай." | node /etc/agent-scripts/delegate.mjs construction-tools-api agy:gemini-4-neon-high - 2>&1); echo "$out" | tail -8 | cut -c1-500 >> $L
  if [ -s $A/out-$X.json ]; then miss=0; else miss=$((miss+1)); echo "$out" | tail -15 | grep -qiE 'quota|RESOURCE_EXHAUSTED|usage limit|rate limit' && { rmdir $A/vzyato/$X; echo "ЛИМИТ АНТИГРАВИТИ" | tee -a $L; exit 0; }; fi
  [ $miss -ge 3 ] && { echo "ТРИ ПУСТЫХ ПОДРЯД" | tee -a $L; exit 1; }
done; echo "ПАЧКИ КОНЧИЛИСЬ" | tee -a $L
