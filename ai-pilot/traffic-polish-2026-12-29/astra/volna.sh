#!/bin/bash
# Публикация собранной волны и сверка с сайтом: ./volna.sh v1 (запускать через withenv.py: прокси и учётка из env настроек)
cd "$(dirname "$0")/volny/${1:?волна}" || exit 1
node /workspace/construction-tools-api/.claude/skills/claude-edit-products/scripts/https/apply.js cards.json final.json 2>&1 | grep -vi warning
python3 -I - <<'P'
import json, subprocess, time
c = {i['id']: i['slug'] for i in json.load(open('cards.json'))}; f = json.load(open('final.json')); bad = 0
for i in f:
    for t in range(10):
        b, _, k = subprocess.run(['curl', '-sS', '-m', '30', '-w', '\n%{http_code}', 'https://gost.by/api/products/' + c[i['id']]], capture_output=True, text=True).stdout.rpartition('\n')
        if k == '200': break
        time.sleep(10)
    else: print('не отвечает', c[i['id']], k); bad += 1; continue
    p = json.loads(b); d = [x for x in i if x != 'id' and (p.get(x) or '').strip() != i[x].strip()]
    if d: print(c[i['id']], d); bad += 1
    time.sleep(.5)
print('сверено', len(f), 'расхождений', bad)
P
