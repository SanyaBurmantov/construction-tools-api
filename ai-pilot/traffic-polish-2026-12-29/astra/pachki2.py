"""Третья очередь: z0..z5 -> cards-s5…s8 (Соннетам по 28) и cards-p33… (Астре по 9)."""
import json, os, glob
S = '/tmp/claude-1000/s/334846678601/scratchpad/'; H = os.path.dirname(os.path.abspath(__file__)) + '/'
done = {c['id'] for f in ('../cards.json', 'cards.json') for c in json.load(open(H + f))}; o = []
for i in range(6):
    for c in json.load(open(S + f'z{i}.json')):
        if c['id'] in done or c.get('supplierDescription') or c['locked'] or len(c['specs'] or {}) < 4: continue
        done.add(c['id']); o.append(c)
o.sort(key=lambda c: (c['category'] or '', c['name'])); s = o[:112]; a = o[112:]
for k in range(4): json.dump(s[k * 28:(k + 1) * 28], open(H + f'cards-s{k + 5}.json', 'w'), ensure_ascii=False, indent=1)
for n, k in enumerate(range(0, len(a), 9), 33): json.dump(a[k:k + 9], open(H + f'cards-p{n}.json', 'w'), ensure_ascii=False, indent=1)
json.dump(o, open(H + 'cards2.json', 'w'), ensure_ascii=False, indent=1); print(len(o), 'карточек, Соннетам', len(s), 'Астре', len(a))
