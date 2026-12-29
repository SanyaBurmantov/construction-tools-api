#!/usr/bin/env python3
"""Точечные правки Claude после вычитки: python3 -I pravka.py <пачка>. Каждая замена — ровно одно вхождение в тексте карточки."""
import json, pathlib, sys
H = pathlib.Path(__file__).resolve().parent
R = json.load(open(H / 'pravka.json')); b = sys.argv[1]; p = H / f'out-{b}.json'
names = {x['id']: x['name'] for x in json.load(open(H / f'cards-{b}.json'))}; T = json.load(open(p)); done = 0
for key, old, new in R[b]:
    hit = [(t, f) for t in T if key in names[t['id']] for f in t if f != 'id' and old in t[f]]
    if len(hit) != 1 or hit[0][0][hit[0][1]].count(old) != 1: print('НЕ НАЙДЕНО/НЕОДНОЗНАЧНО', len(hit), key, '|', old[:60]); continue
    t, f = hit[0]; t[f] = t[f].replace(old, new); done += 1
json.dump(T, open(p, 'w'), ensure_ascii=False, indent=1); print(b, 'правок', done, 'из', len(R[b]))
