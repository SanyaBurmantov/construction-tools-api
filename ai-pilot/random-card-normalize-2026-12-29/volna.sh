#!/bin/bash
# ./volna.sh <волна> <пачки…> — собрать, проверить; с PUBLISH=1 записать на сайт и сверить. Учётка — в env (GOST_ADMIN_*).
set -e; cd "$(dirname "$0")"; D=$PWD; R=$(git rev-parse --show-toplevel); H=$R/.claude/skills/claude-edit-products/scripts/https; V=$1; shift
if [ -z "$PUBLISH" ]; then mkdir -p volny/$V
python3 -I - "$V" "$@" <<'P'
import json, os, sys, glob, collections
v, *xs = sys.argv[1:]; L = lambda p: json.load(open(p)) if os.path.exists(p) else []
hold = {i['id'] for i in L('hold.json')}; done = {t['id'] for f in glob.glob('volny/*/final.json') if f'/{v}/' not in f for t in L(f)}
M = dict(descriptionShort='supplierShort', descriptionFull='supplierDescription', seoTitle='oldSeoTitle', seoDescription='oldSeoDescription')
C, K, F, B = [], [], [], []
for x in xs:
    c = {i['id']: i for i in L(f'cards-{x}.json')}; m = {i['id']: i for i in L(f'manufacturer-{x}.json')}
    for t in L(f'out-{x}.json'):
        if t['id'] not in c: print('чужой id', x, t['id']); continue
        if t['id'] in hold or t['id'] in done: continue
        done.add(t['id']); i = c[t['id']]; s = (m.get(t['id']) or {}).get('specs') or {}
        C.append(i); F.append({k: t[k] for k in ('id', *M)}); B.append({'id': i['id'], **{k: i.get(q) or '' for k, q in M.items()}})
        K.append({**i, 'specs': {**(i['specs'] or {}), **{'Производитель: ' + k: str(z) for k, z in s.items()}}})
for n, z in (('cards', C), ('chk', K), ('final', F), ('rollback', B)): json.dump(z, open(f'volny/{v}/{n}.json', 'w'), ensure_ascii=False, indent=1)
print(v, 'карточек', len(F))
for k in ('seoTitle', 'seoDescription', 'descriptionShort'):
    for s, n in collections.Counter(t[k] for t in F).items():
        if n > 1: print('ДУБЛЬ', k, n, s)
P
(cd $R/backend && TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node"}' npx ts-node --transpile-only $H/check.ts $D/volny/$V/chk.json $D/volny/$V/final.json --brief)
else cd volny/$V; node $H/apply.js cards.json final.json 2>&1 | grep -vi warning | tail -8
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
fi
