#!/bin/bash
# Астра вычитывает готовые out-X с конца очереди, навстречу agy.sh: ./astra-proverka.sh <поток 0..1>. Стоп — лимит или три пустых подряд.
cd /workspace/construction-tools-api; A=ai-pilot/traffic-polish-2026-12-29/astra; L=$A/astra-proverka-$1.log; miss=0
for f in $(ls -r $A/out-p*.json | awk "NR%2==$1"); do X=$(basename $f .json); X=${X#out-}; [ -e $A/zamechaniya-$X.md ] && continue; grep -q "proverka $X$" $A/agy-?.log && continue
  echo "== $(date +%T) proverka $X" >> $L
  out=$(echo "Прочитай $A/TZ-proverka.md и выполни для X = $X. Другие файлы не меняй, git не запускай, на сайт не пиши." | node /etc/agent-scripts/delegate.mjs construction-tools-api codex:gpt-6.3-astra - 2>&1); echo "$out" | tail -6 | cut -c1-500 >> $L
  if echo "$out" | tail -15 | grep -qiE 'out of credits|usage limit|rate limit|quota'; then echo "ЛИМИТ АСТРЫ" | tee -a $L; exit 0; fi
  [ -s $A/zamechaniya-$X.md ] && miss=0 || miss=$((miss+1)); [ $miss -ge 3 ] && { echo "ТРИ ПУСТЫХ ПОДРЯД, стоп" | tee -a $L; exit 1; }
done; echo "ЧАСТИ КОНЧИЛИСЬ" | tee -a $L
