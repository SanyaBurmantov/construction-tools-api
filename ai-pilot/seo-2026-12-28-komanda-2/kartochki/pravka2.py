"""Принятые замечания Антигравити: python3 -I pravka2.py <пачка>. Замена во всех полях одной карточки."""
import json, sys
b = sys.argv[1]; R = json.load(open('pravka2.json'))[b]; p = f'out-{b}.json'
names = {x['id']: x['name'] for x in json.load(open(f'cards-{b}.json'))}; T = json.load(open(p)); done = 0
for key, old, new in R:
    cards = [t for t in T if key in names[t['id']]]
    hits = [(t, f) for t in cards for f in t if f != 'id' and old in t[f]]
    if len(cards) != 1 or not hits: print('НЕ НАЙДЕНО', len(cards), key, '|', old[:70]); continue
    for t, f in hits: t[f] = t[f].replace(old, new).replace('  ', ' ')
    done += 1
json.dump(T, open(p, 'w'), ensure_ascii=False, indent=1); print(b, done, 'из', len(R))
