#!/usr/bin/env python3
"""Собирает пачки в волну: wave.py wave-7/1 b076 b144. Печатает повторы предложений и seoTitle с прошлыми волнами."""
import collections, glob, json, os, re, sys
out, batches = sys.argv[1], sys.argv[2:]
F = ('descriptionShort', 'descriptionFull', 'seoTitle', 'seoDescription')
load = lambda p: json.load(open(p))
sent = lambda x: {s.strip().lower() for s in re.split(r'(?<=[.!?])\s+|\n+', x['descriptionShort'] + '\n' + x['descriptionFull']) if len(s) >= 35}
seen, titles = collections.defaultdict(set), {}
old = [p for p in glob.glob('wave-*/**/final.json', recursive=True) if not p.startswith(out + '/')]
for p in old:
    for x in load(p):
        titles[x['seoTitle'].lower()] = p
        for s in sent(x): seen[s].add(p)
cards, final, skipped = [], [], []
for b in batches:
    c = {x['id']: x for x in load(f'batches/{b}.json')}
    for x in load(f'claude/out-{b}.json'):
        cards.append(c[x['id']]); final.append({k: x[k] for k in ('id', 'slug') + F})
        if x['seoTitle'].lower() in titles: print('ПОВТОР seoTitle', b, x['slug'], x['seoTitle'])
        titles[x['seoTitle'].lower()] = b
        for s in sent(x):
            if s in seen: print('ПОВТОР', b, x['slug'], s[:140], seen[s])
            seen[s].add(b)
    skipped += load(f'claude/skipped-{b}.json')
os.makedirs(out, exist_ok=True)
rollback = [{'id': c['id'], 'slug': c['slug'], **{f: c['old'][f] or '' for f in F}} for c in cards]
for n, d in (('cards', cards), ('final', final), ('rollback', rollback), ('skipped', skipped)):
    json.dump(d, open(f'{out}/{n}.json', 'w'), ensure_ascii=False, indent=1)
print(out, 'написано', len(final), 'пропущено', len(skipped))
