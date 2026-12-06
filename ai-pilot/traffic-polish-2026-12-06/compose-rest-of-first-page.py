# -*- coding: utf-8 -*-
"""Остаток первого экрана «Наборы инструментов и специнструмент»:
десять насадок-бит TORX Ombra (у них descriptionShort = имя) и три
диагностических прибора Spin (у них свой текст, нужна SEO-пара)."""
import json, pathlib, re

TAIL = 'Доставка по Беларуси, оплата по безналу для организаций.'
rows = json.load(open('nab-p1.json'))['data']
out = {}

for card in rows:
    name, sku = card['name'], (card.get('sku') or '')
    brand = (card.get('brand') or {}).get('name') or ''
    low = name.lower()
    if 'насадка торцевая' in low and 'torx' in low:
        # код берём из имени: у 112960 в характеристиках опечатка поставщика («T6»)
        m = re.search(r'[ТT](\d{1,2})\s*$', name.strip())
        if not m: continue
        code = 'T' + m.group(1)
        drive = '1/2"'
        fields = {
            'seoTitle': f'Насадка торцевая torx {code}, привод {drive}, {brand}',
            'seoDescription': (f'Насадка торцевая с битой torx {code}, привод {drive}, '
                               f'{brand}, артикул {sku}. {TAIL}'),
            'descriptionShort': (f'Насадка торцевая с вставкой-битой torx {code} и приводом '
                                 f'{drive}. Вставка сидит в насадке, поэтому крепёж torx крутят '
                                 f'трещоткой или воротком, а не битой с держателем.'),
            'descriptionFull': (f'Насадка торцевая с битой torx {code} ставится в трещотку, '
                                f'вороток или удлинитель через квадрат {drive} — это даёт на '
                                f'крепёж тот момент, который битой в держателе не приложить.\n\n'
                                f'— Профиль: torx {code}\n— Привод: квадрат {drive}\n'
                                f'— Артикул: {sku}\n— Бренд: {brand}'),
        }
        out[card['id']] = dict(slug=card['slug'], name=name, fields=fields)
    elif card.get('descriptionShort') and not card.get('seoTitle'):
        # приборы Spin: заголовок и описание собираем из имени и короткого текста
        if 'компрессометр' in low:
            kind = 'бензиновых' if 'бензин' in low else 'дизельных'
            rng = re.search(r'0-\d+\s*(?:бар|psi)', name, re.I)
            rng = rng.group(0).replace('бар', 'бар').strip() if rng else ''
            title = f'Компрессометр для {kind} двигателей {rng}, {brand}'
            desc = (f'Компрессометр для {kind} двигателей, диапазон {rng}, {brand}, '
                    f'артикул {sku}. {TAIL}')
        elif 'прокладки головки' in low:
            title = f'Комплект для диагностики прокладки ГБЦ, {brand}'
            desc = (f'Комплект для диагностики состояния прокладки головки блока цилиндров, '
                    f'{brand}, артикул {sku}. {TAIL}')
        else:
            continue
        out[card['id']] = dict(slug=card['slug'], name=name,
                               fields={'seoTitle': title[:70], 'seoDescription': desc})

pathlib.Path('gen7.json').write_text(json.dumps(out, ensure_ascii=False, indent=1))
print('карточек:', len(out), '| полей:', sum(len(r['fields']) for r in out.values()))
for r in out.values():
    for k, v in r['fields'].items():
        if (k == 'seoTitle' and len(v) > 70) or (k == 'seoDescription' and not 118 <= len(v) <= 160) \
           or (k == 'descriptionShort' and not 90 <= len(v) <= 260):
            print('  ДЛИНА', r['slug'][:34], k, len(v))
