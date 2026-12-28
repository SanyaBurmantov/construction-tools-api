#!/usr/bin/env python3
"""Вычитка пачки: view.py b144 [шаг] — все краткие тексты и каждый N-й полный."""
import json, sys, glob
b, step = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 6
c = {x['id']: x for x in json.load(open(f'batches/{b}.json'))}
for i, x in enumerate(json.load(open(f'claude/out-{b}.json'))):
    print('##', c[x['id']]['name'], '|', x['seoTitle'], '|', x['descriptionShort'])
    if i % step == 0: print('   ', x['descriptionFull'].replace('\n\n', ' ¶ '))
for x in json.load(open(f'claude/skipped-{b}.json')): print('-', x['name'], '|', x['reason'][:140])
