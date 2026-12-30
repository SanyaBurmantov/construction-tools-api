"""Режет выгрузку y0..y3 на пачки по 9: cards-pNN.json. Уже описанные и почти пустые карточки не берём."""
import json, os, re
S = '/tmp/claude-1000/s/334846678601/scratchpad/'; H = os.path.dirname(os.path.abspath(__file__)) + '/'
done = {c['id'] for c in json.load(open(H + '../cards.json'))}; o = []
for i in range(4):
    if os.path.exists(S + f'y{i}.json'):
        for c in json.load(open(S + f'y{i}.json')):
            if c['id'] in done or c.get('supplierDescription') or c['locked']: continue
            if len(c['specs'] or {}) < 4 and not re.search(r'ГОСТ|ГОСРЕЕСТР|ШЦ|DIN|Р6М5', c['name']): continue
            done.add(c['id']); o.append(c)
o.sort(key=lambda c: (c['category'] or '', c['name']))
# Соннетам — четыре части по 28 (каждая третья карточка), остальное Астре
sonnet = o[::3][:112]; ids = {c['id'] for c in sonnet}
for k in range(4): json.dump(sonnet[k * 28:(k + 1) * 28], open(H + f'cards-s{k + 1}.json', 'w'), ensure_ascii=False, indent=1)
allc, o = o, [c for c in o if c['id'] not in ids]
n = 0
for k in range(0, len(o), 9):
    n += 1; json.dump(o[k:k + 9], open(H + f'cards-p{n:02d}.json', 'w'), ensure_ascii=False, indent=1)
json.dump(allc, open(H + 'cards.json', 'w'), ensure_ascii=False, indent=1); print(len(allc), 'карточек', n, 'пачек')
