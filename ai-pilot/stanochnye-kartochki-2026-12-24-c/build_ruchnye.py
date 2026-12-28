#!/usr/bin/env python3
"""claude/ruchnye/bNNN.txt (артикул, title, начало description, краткое, абзацы) → claude/out-bNNN.json. Остальное — в skipped."""
import json, sys
SKIP = {'hp': 'только обозначение держателя: головка, посадка и крепление неизвестны', 'de20016': 'тип В с D 4,0 мм противоречит ГОСТ 14952 (у типа В 6,3 мм)',
        'мт00342': 'размера K 1 3/8 нет в ряду конической резьбы', 'мт00344': 'размера K 1 1/8 нет в ряду конической резьбы', 'мт00340': 'размера K 1 3/4 нет в ряду конической резьбы',
        'mb00049': 'тип пластины по обозначению EJX12 не ясен', 'mb00050': 'тип пластины по обозначению EJX12 не ясен', 'se00014': 'в названии «2-5мм», а в составе 2–6 мм'}
A, B = 'Оплата по безналу для организаций.', 'Доставка по Беларуси, оплата по безналу для организаций.'
for b in sys.argv[1:]:
    T = {}
    for part in open(f'claude/ruchnye/{b}.txt').read().split('@ ')[1:]:
        sku, title, desc, short, *body = part.strip().split('\n')
        T[sku.strip()] = {'descriptionShort': short, 'descriptionFull': '\n\n'.join(body), 'seoTitle': title, 'seoDescription': f'{desc} {B if len(desc) + len(B) < 160 else A}'}
    out, skipped = [], []
    for x in json.load(open(f'batches/{b}.json')):
        t = T.pop(x['sku'], None)
        if t: out.append({'id': x['id'], 'slug': x['slug'], **t}); n = len(t['descriptionFull']); d = len(t['seoDescription']); (n < 750 or not 120 <= d <= 160 or len(t['seoTitle']) > 70) and print(b, x['sku'], 'полное', n, 'seoDesc', d, 'title', len(t['seoTitle']))
        else: skipped.append({'id': x['id'], 'slug': x['slug'], 'name': x['name'], 'reason': next((r for k, r in SKIP.items() if x['sku'].startswith(k)), 'НЕ НАПИСАНО')})
    for n, d in (('out', out), ('skipped', skipped)): json.dump(d, open(f'claude/{n}-{b}.json', 'w'), ensure_ascii=False, indent=1)
    print(b, len(out), 'пропущено', len(skipped), [s['name'] for s in skipped if s['reason'] == 'НЕ НАПИСАНО'], 'лишние', list(T))
