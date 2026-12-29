#!/bin/bash
# Очередь Codex Astra: по 5 типов, пока не кончатся типы без картинки или лимит. Запуск: ./ochered.sh <поток 0..1>
cd /workspace/construction-tools-api; V=ai-pilot/traffic-polish-2026-12-29/kartinki-2; S=$1; L=$V/potok-$S.log; prev=
for pass in 1 2; do for i in $(seq $S 1 12); do
  tz=$(python3 -I - $i $pass <<'P'
import json,os,sys
V='ai-pilot/traffic-polish-2026-12-29/kartinki-2/'; i=int(sys.argv[1]); t=json.load(open(V+'types.json'))[i*5:i*5+5]
t=[x for x in t if not os.path.exists(f"{V}img/{x['key']}.png")]
if t: print(f'Прочитай {V}TZ.md и нарисуй по нему эти типы:'); [print(f"- {x['key']}: {x['draw']}. Примеры: {'; '.join(x['examples'][:2])}") for x in t]
P
); [ -z "$tz" ] && continue
  out=$(echo "$tz" | node /etc/agent-scripts/delegate.mjs construction-tools-api codex:gpt-6.3-astra - 2>&1); echo "== $pass/$i $(date +%T)" >> $L; echo "$out" | tail -8 >> $L
  if echo "$out" | tail -15 | grep -qiE 'out of credits|usage limit|rate limit|quota'; then echo "ЛИМИТ" >> $L; exit 0; fi
done; done; echo "ОЧЕРЕДЬ ПУСТА" >> $L
