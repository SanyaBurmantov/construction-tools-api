"""python3 -I sborka.py <имя волны> <пачки…> -> volny/<имя>/{cards,chk,final,rollback}.json"""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
from pravka import HOLD
H = os.path.dirname(os.path.abspath(__file__)) + '/'; w = sys.argv[1]; D = H + f'volny/{w}/'; os.makedirs(D, exist_ok=True)
L = lambda p: json.load(open(p)) if os.path.exists(p) else []
import glob
BYLO = {t['id'] for f in glob.glob(H + 'volny/*/final.json') if f'/{w}/' not in f for t in L(f)}  # уже опубликованы
C, K, F, R = [], [], [], []
M = dict(descriptionShort='supplierShort', descriptionFull='supplierDescription', seoTitle='oldSeoTitle', seoDescription='oldSeoDescription')
for x in sys.argv[2:]:
    c = {i['id']: i for i in L(H + f'cards-{x}.json')}; m = {}
    for i in L(H + f'manufacturer-{x}.json'): m.setdefault(i['id'], {}).update(i.get('specs') or {})  # на карточку бывает несколько записей
    for t in L(H + f'out-{x}.json'):
        i = c[t['id']]
        if t['id'] in BYLO: print('уже на сайте', i['name']); continue
        if any(h in i['name'] for h in HOLD): print('придержана', i['name']); continue
        C.append(i); F.append({k: t[k] for k in ('id', *M)}); R.append({'id': i['id'], **{k: i.get(v) or '' for k, v in M.items()}})
        s = m.get(i['id'], {})
        K.append({**i, 'specs': {**(i['specs'] or {}), **{'Производитель: ' + k: str(v) for k, v in s.items()}}})
assert len({t['id'] for t in F}) == len(F)
for n, v in (('cards', C), ('chk', K), ('final', F), ('rollback', R)): json.dump(v, open(D + n + '.json', 'w'), ensure_ascii=False, indent=1)
print(w, len(F))
