"""Собирает готовые пачки: python3 -I sborka.py e f g … → itog/{cards,final}.json.
Данные производителя добавляются к характеристикам только в cards.json этой сборки: на сайт они не пишутся."""
import json, os, sys
# Tyrolit Basic DCH: назначение в наших данных (керамогранит) спорит с каталогом производителя.
OTLOZHENO = ('34501472',)
cards, final = [], []
for x in sys.argv[1:]:
    extra = {}
    for name in (f'manufacturer-{x}.json',):
        if os.path.exists(name):
            extra = {m['id']: m['specs'] for m in json.load(open(name))}
    texts = json.load(open(f'out-{x}.json'))
    skip = {c['id'] for c in json.load(open(f'cards-{x}.json')) if any(a in c['name'] for a in OTLOZHENO)}
    texts = [t for t in texts if t['id'] not in skip]
    ids = {t['id'] for t in texts}
    for c in json.load(open(f'cards-{x}.json')):
        if c['id'] in ids:
            if c['id'] in extra:
                c['specs'] = {**c['specs'], **{f'Производитель: {k}': v for k, v in extra[c['id']].items()}}
            cards.append(c)
    final += texts
assert len({t['id'] for t in final}) == len(final) == len(cards), (len(final), len(cards))
os.makedirs('itog', exist_ok=True)
json.dump(cards, open('itog/cards.json', 'w'), ensure_ascii=False, indent=1)
json.dump(final, open('itog/final.json', 'w'), ensure_ascii=False, indent=1)
print(len(final))
# Пустое поле — "", а не null: apply.js null пропускает, а API сохраняет "" как NULL.
OLD = {'descriptionShort': 'supplierShort', 'descriptionFull': 'supplierDescription', 'seoTitle': 'oldSeoTitle', 'seoDescription': 'oldSeoDescription'}
json.dump([{'id': c['id'], **{f: c[o] or '' for f, o in OLD.items()}} for c in cards], open('itog/rollback.json', 'w'), ensure_ascii=False, indent=1)
