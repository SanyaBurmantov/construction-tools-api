"""Следующие товары без описаний: bo3/c0..c5 -> cards-x01…x04 Соннетам, похожие товары рядом."""
import json, os, glob
S = '/tmp/claude-1000/s/334846678601/scratchpad/bo3/'; H = os.path.dirname(os.path.abspath(__file__)) + '/'
done = {c['id'] for f in glob.glob(H + 'cards-*.json') for c in json.load(open(f))}; o = []; thin = 0
for i in range(6):
    for c in json.load(open(S + f'c{i}.json')):
        if c['id'] in done or c.get('supplierDescription') or c.get('supplierShort') or c['locked']: continue
        if len(c['specs'] or {}) < 3: thin += 1; continue
        done.add(c['id']); o.append(c)
o = o[:100]; o.sort(key=lambda c: (c['category'] or '', c['name'])); n = 4; a = 0
for k in range(n):
    m = len(o) // n + (k < len(o) % n); json.dump(o[a:a + m], open(H + f'cards-x{k + 1:02d}.json', 'w'), ensure_ascii=False, indent=1)
    print(f'x{k + 1:02d}', m, '; '.join(c['name'][:38] for c in o[a:a + m:7])); a += m
print(len(o), 'карточек, мало данных', thin)
