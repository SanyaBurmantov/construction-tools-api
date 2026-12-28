#!/usr/bin/env python3
"""Вычитка по образцам: предложения, одинаковые с точностью до чисел, — один раз. shapes.py b085 …"""
import json, re, sys
seen = {}
for b in sys.argv[1:]:
    c = {x['id']: x for x in json.load(open(f'batches/{b}.json'))}
    names = [x['name'] for x in c.values()]
    print(f'\n#### {b}', len(names), '|', ' ; '.join(n[:70] for n in names[::9]))
    for x in json.load(open(f'claude/out-{b}.json')):
        for s in re.split(r'(?<=[.!?])\s+|\n+', x['descriptionShort'] + '\n' + x['descriptionFull']):
            k = re.sub(r'[\d.,/×xх*-]*\d[\d.,/×xх*-]*', '#', s).strip()
            if len(k) > 25 and k not in seen: seen[k] = 1; print('·', s, f"[{c[x['id']]['name'][:38]}]")
