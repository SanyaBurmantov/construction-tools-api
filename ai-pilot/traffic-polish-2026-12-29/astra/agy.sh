#!/bin/bash
# Антигравити: сначала вычитывает готовые out-X, иначе проверяет данные; стоп — лимит, три пустых подряд или нечего делать. ./agy.sh <поток 0..1>
cd /workspace/construction-tools-api; A=ai-pilot/traffic-polish-2026-12-29/astra; L=$A/agy-$1.log; miss=0
while :; do J=
  for f in $(printf "%s\n" $A/cards-s9.json $A/cards-s1[0-9].json $A/cards-s[1-8].json $A/cards-p*.json | awk "NR%2==$1"); do X=$(basename $f .json); X=${X#cards-}; [ -s $A/out-$X.json ] && [ ! -e $A/zamechaniya-$X.md ] && [ -z "$(find $A/out-$X.json -mmin -5)" ] && ! grep -q "proverka $X$" $L 2>/dev/null && { J="proverka $X"; R=zamechaniya-$X.md; break; }; done
  [ -z "$J" ] && for f in $(ls $A/cards-[ps]*.json | awk "NR%2==$1"); do X=$(basename $f .json); X=${X#cards-}; [ ! -e $A/dannye-$X.md ] && ! grep -q "dannye $X$" $L 2>/dev/null && { J="dannye $X"; R=dannye-$X.md; break; }; done
  [ -z "$J" ] && { echo "НЕЧЕГО ДЕЛАТЬ" | tee -a $L; exit 0; }
  echo "== $(date +%T) $J" >> $L; set -- $1 $J
  out=$(echo "Прочитай $A/TZ-$2.md и выполни для X = $3." | node /etc/agent-scripts/delegate.mjs construction-tools-api agy:gemini-4-neon-high - 2>&1); echo "$out" | tail -4 | cut -c1-400 >> $L
  if [ ! -s $A/$R ]; then miss=$((miss+1)); echo "$out" | tail -15 | grep -qiE 'quota|RESOURCE_EXHAUSTED|usage limit|rate limit|out of credits' && { echo "ЛИМИТ АНТИГРАВИТИ" | tee -a $L; exit 0; }; else miss=0; fi
  [ $miss -ge 3 ] && { echo "ТРИ ПУСТЫХ ПОДРЯД, стоп" | tee -a $L; exit 1; }
done
