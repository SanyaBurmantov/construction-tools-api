"""Товары без обоих описаний: bo/c0..c5 -> cards-t1…t4 (Соннетам по 28) и cards-q01… (Антигравити по 9)."""
import json, os, glob
S = '/tmp/claude-1000/s/334846678601/scratchpad/bo/'; H = os.path.dirname(os.path.abspath(__file__)) + '/'
done = {c['id'] for f in glob.glob(H + 'cards-*.json') for c in json.load(open(f))}; o = []; thin = 0
for i in range(6):
    for c in json.load(open(S + f'c{i}.json')):
        if c['id'] in done or c.get('supplierDescription') or c.get('supplierShort') or c['locked']: continue
        if len(c['specs'] or {}) < 3: thin += 1; continue
        done.add(c['id']); o.append(c)
o.sort(key=lambda c: (c['category'] or '', c['name'])); s, a = [], []
for n in range(0, len(o), 9): (a if len(s) >= 112 or (n // 9) % 2 else s).extend(o[n:n + 9])
a = s[112:] + a; s = s[:112]
for k in range(0, len(s), 28): json.dump(s[k:k + 28], open(H + f'cards-t{k // 28 + 1}.json', 'w'), ensure_ascii=False, indent=1)
for n, k in enumerate(range(0, len(a), 9), 1): json.dump(a[k:k + 9], open(H + f'cards-q{n:02d}.json', 'w'), ensure_ascii=False, indent=1)
print(len(o), 'карточек, Соннетам', len(s), 'Антигравити', len(a), 'мало данных', thin)
