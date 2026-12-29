#!/bin/bash
# Codex Astra рисует types.json по 4 типа; потоки берут пачки через mkdir и не пересекаются. ./ochered.sh <поток>; стоп — лимит, конец списка или две пустые пачки подряд.
cd /workspace/construction-tools-api; V=ai-pilot/traffic-polish-2026-12-29/kartinki-3; L=$V/potok-$1.log; mkdir -p $V/vzyato; miss=0
for pass in 1 2; do for i in $(seq 0 40); do mkdir $V/vzyato/$pass-$i 2>/dev/null || continue
  tz=$(python3 -I - $i <<'P'
import json,os,sys
V='ai-pilot/traffic-polish-2026-12-29/kartinki-3/'; i=int(sys.argv[1]); t=[x for x in json.load(open(V+'types.json'))[i*4:i*4+4] if not os.path.exists(f"{V}img/{x['key']}.png")]
if t: print(f'Прочитай {V}TZ.md и нарисуй по нему эти типы:'); [print(f"- {x['key']}: {x['draw']}. Примеры: {'; '.join(x['examples'][:2])}") for x in t]
P
); [ -z "$tz" ] && continue
  n=$(ls $V/img | wc -l); echo "== $(date +%T) $pass/$i" >> $L
  out=$(echo "$tz" | node /etc/agent-scripts/delegate.mjs construction-tools-api codex:gpt-6.3-astra - 2>&1); echo "$out" | tail -8 | cut -c1-600 >> $L
  if echo "$out" | tail -15 | grep -qiE 'out of credits|usage limit|rate limit|quota'; then echo "ЛИМИТ АСТРЫ" | tee -a $L; exit 0; fi
  [ $(ls $V/img | wc -l) -gt $n ] && miss=0 || miss=$((miss+1)); [ $miss -ge 2 ] && { echo "ДВЕ ПУСТЫЕ ПОДРЯД" | tee -a $L; exit 1; }
done; done; echo "ОЧЕРЕДЬ ПУСТА" | tee -a $L
