#!/usr/bin/env python3
"""Тексты соседям пяти карточек входа: собираются из данных самой карточки.

Каждая семья — свой шаблон, и в каждое поле попадают только числа и коды,
которые уже есть в названии или характеристиках этой карточки.
"""
import json
import re

W = '/tmp/claude-1000/s/313792124842/scratchpad'
TAIL = 'Доставка по Беларуси, оплата по безналу для организаций.'
cards = json.load(open(f'{W}/tp-targets.json'))


def spec(c, *names):
    for n in names:
        for s in c['specs']:
            if s['name'].strip().lower() == n.lower():
                return s['value'].strip()
    return None


def family(c):
    n = c['name'].lower()
    if 'третья рука' in n:
        return 'hand'
    if 'манометр' in n and 'топлив' in n:
        return 'fuel'
    if 'манометр' in n:
        return 'oil'
    if 'шуруп-шпилька' in n:
        return 'stud'
    if 'шуруп' in n:
        return 'screw'
    if 'велосипедн' in n:
        return 'bikelock'
    if 'замок' in n:
        return 'padlock'
    if 'wd-40' in n:
        return 'wd40'
    return 'other'


def seo(lead):
    return f'{lead} {TAIL}'


out = []
notes = []

for c in cards:
    if not c['missing']:
        continue
    f = family(c)
    name = c['name']
    brand = c['brand'] or ''
    art = (c['sku'] or '').strip()
    fields = {}

    if f == 'wd40':
        vol = re.search(r'(\d+)\s*(мл|л)\b', name)
        size = f'{vol.group(1)} {vol.group(2)}' if vol else ''
        straw = 'Smart Straw' in name
        fields['seoTitle'] = (
            f'WD-40 {size}, смазка-очиститель'
            + (' Smart Straw' if straw else '')
            + ' в аэрозоле'
        )
        fields['seoDescription'] = seo(
            f'Смазочно-очистительная смесь WD-40, баллон {size}: вытесняет влагу '
            'и отмачивает прикипевший крепёж.'
        )

    elif f == 'stud':
        m = re.search(r'(М\d+)х(\d+)', name)
        thread, total = (m.group(1), m.group(2)) if m else ('', '')
        wood = spec(c, 'Длина резьбы шурупа, мм')
        hexmm = spec(c, 'Диаметр центрального шестигранника, мм')
        torx = spec(c, 'Размер отверстия под ключ TORX')
        fields['seoTitle'] = (
            f'Шуруп-шпилька {thread}х{total} мм STARFIX, шестигранник {hexmm} мм'
        )
        lead = (
            f'Шуруп-шпилька {thread}х{total} мм STARFIX: резьба по дереву {wood} мм, '
            f'шестигранник {hexmm} мм'
        )
        if torx:
            lead += f', шлиц {torx}'
        fields['seoDescription'] = seo(lead + '.')

    elif f == 'screw':
        m = re.search(r'(\d+[.,]?\d*)х(\d+)\s*мм', name)
        dia, length = (m.group(1), m.group(2)) if m else ('', '')
        key = spec(c, 'Размер под ключ')
        std = spec(c, 'Стандарт')
        thread = spec(c, 'Резьба')
        # Упаковка — то, чем эти карточки и различаются: зип-лок, вес, картон.
        # Без неё у «8х80 DIN 571» получались три одинаковых SEO-заголовка.
        pack = None
        zip_pack = re.search(r'\((\d+)\s*шт в зип-локе\)', name)
        weight = re.search(r'\((\d+[.,]?\d*)\s*кг\)', name)
        carton = re.search(r'\((\d+)\s*шт в карт[^)]*\)', name)
        plain = re.search(r'\((\d+)\s*шт\)', name)
        approx = spec(c, 'Примерное количество в упаковке')
        if zip_pack:
            pack = f'{zip_pack.group(1)} шт в зип-локе'
        elif carton:
            pack = f'{carton.group(1)} шт в картонной упаковке'
        elif weight:
            pack = f'упаковка {weight.group(1)} кг'
        elif plain:
            pack = f'{plain.group(1)} шт'
        universal = 'универсальный' in name.lower()
        yellow = 'желтый цинк' in name.lower() or 'жёлтый цинк' in name.lower()
        if universal:
            fields['seoTitle'] = (
                f'Шуруп универсальный {dia}х{length} мм STARFIX'
                + (f', {pack}' if pack else '')
            )
            lead = (
                f'Универсальный шуруп {dia}х{length} мм STARFIX'
                + (', жёлтый цинк' if yellow else '')
                + (f', {pack}' if pack else '')
                + ': дерево, ДСП, пластик.'
            )
        else:
            fields['seoTitle'] = (
                f'Шуруп-глухарь {dia}х{length} мм {std}, цинк'
                + (f', {pack}' if pack else f', под ключ {key}')
            )
            lead = f'Шуруп-глухарь {dia}х{length} мм {std} STARFIX, цинк, под ключ {key}'
            if pack:
                lead += f': {pack}'
                if weight and approx:
                    lead += f', примерно {approx}'
            elif thread:
                lead += f', резьба {thread.lower()}'
            lead += '.'
        fields['seoDescription'] = seo(lead)

    elif f == 'bikelock':
        m = re.search(r'(\d+)х(\d+)\s*мм', name)
        dia, length = (m.group(1), m.group(2)) if m else ('', '')
        coded = 'кодовый' in name.lower()
        series = 'PROFI' if 'PROFI' in name else ('MASTER' if 'MASTER' in name else '')
        combos = spec(c, 'Количество комбинаций')
        keys = spec(c, 'Количество ключей, шт')
        fields['seoTitle'] = (
            f'Замок велосипедный {"кодовый " if coded else ""}{dia}х{length} мм '
            f'STARTUL {series}'.strip()
        )
        lead = f'Велосипедный замок STARTUL {series} {art}: трос {dia} мм, длина {length} мм'
        if coded and combos:
            lead += f', код на {combos} комбинаций'
        elif keys:
            lead += f', {keys} ключа в комплекте'
        fields['seoDescription'] = seo(lead + '.')

    elif f == 'padlock':
        startul = 'STARTUL' in name
        if startul:
            size = re.search(r'(\d+)\s*мм', name)
            series = 'MASTER' if 'MASTER' in name else ''
            fields['seoTitle'] = (
                f'Замок навесной {size.group(1)} мм STARTUL {series} {art}'.strip()
            )
            fields['seoDescription'] = seo(
                f'Навесной замок STARTUL {series} {art}, корпус {size.group(1)} мм, '
                'алюминий, дисковый секрет, закалённая дужка.'
            )
        else:
            m = re.search(r'\((\d+)\*(\d+)\)', name)
            dia, length = (m.group(1), m.group(2)) if m else ('', '')
            colour = 'жёлтый' if 'ЖЕЛТЫЙ' in name else ('красный' if 'КРАСНЫЙ' in name else '')
            fields['seoTitle'] = (
                f'Замок навесной кодовый ВС 455 НС, трос {dia}х{length} мм'
                + (f', {colour}' if colour else '')
            )
            fields['seoDescription'] = seo(
                f'Кодовый замок ВС 455 НС, нержавеющий трос {dia}х{length} мм, '
                f'{colour}: велосипед, самокат, коляска, ворота.'
            )

    elif f == 'hand':
        if 'NORDBERG' in name:
            model = '46HD'
            fields['seoTitle'] = (
                'Третья рука NORDBERG 46HD для шиномонтажного станка 4640ID'
            )
            fields['seoDescription'] = seo(
                'Третья рука NORDBERG 46HD для станка 4640ID: монтаж и демонтаж '
                'низкопрофильных и жёстких шин.'
            )
        else:
            model = art
            fields['seoTitle'] = (
                f'Третья рука {model} для монтажа низкопрофильных шин'
            )
            fields['seoDescription'] = seo(
                f'Третья рука {model}: монтаж и демонтаж низкопрофильных, широких '
                'и жёстких шин на шиномонтажном станке.'
            )

    elif f == 'oil':
        rng = re.findall(r'(\d+)\s*-\s*(\d+)\s*(?:БАР|бар)', name)
        two = 'два манометра' in name.lower()
        bars = ' и '.join(f'{a}-{b} бар' for a, b in rng) if rng else ''
        who = brand
        fields['seoTitle'] = (
            f'Манометр давления масла {bars} {who} {art}'.strip()
        )
        lead = (
            f'Манометр давления масла {who} {art}, {bars}'
            + (', два манометра' if two else '')
            + ', с адаптерами под разные двигатели.'
        )
        fields['seoDescription'] = seo(lead)

    elif f == 'fuel':
        pieces = re.search(r'(\d+)\s*пр', name)
        cnt = pieces.group(1) if pieces else None
        who = brand
        kit = f', {cnt} предметов' if cnt else ''
        label = art if art.lower().startswith(who.lower()) else f'{who} {art}'
        fields['descriptionShort'] = (
            f'Манометр для измерения давления топлива {label}: проверяет давление '
            f'в топливной системе на холостом ходу и под нагрузкой. В комплекте '
            f'переходники под разные системы впрыска{kit}.'
        )
        fields['seoTitle'] = f'Манометр давления топлива {label} с переходниками'
        lead = f'Манометр давления топлива {label}: переходники в комплекте{kit}'
        fields['seoDescription'] = seo(
            lead + ('.' if cnt else ', проверка подачи топлива.')
        )

    else:
        notes.append(f"нет шаблона: {c['slug']}")
        continue

    # Пишем только то, чего карточке не хватает.
    fields = {k: ' '.join(v.split()) for k, v in fields.items() if k in c['missing']}
    if not fields:
        continue
    out.append({'slug': c['slug'], 'id': c['id'], 'family': f, **fields})

json.dump(out, open(f'{W}/tp-out.json', 'w'), ensure_ascii=False, indent=1)
print('карточек с текстами:', len(out))
for r in out:
    t, d = r.get('seoTitle', ''), r.get('seoDescription', '')
    s = r.get('descriptionShort', '')
    flags = []
    if t and len(t) > 70:
        flags.append(f'title {len(t)}')
    if d and not 120 <= len(d) <= 160:
        flags.append(f'desc {len(d)}')
    if s and not 100 <= len(s) <= 250:
        flags.append(f'short {len(s)}')
    if flags:
        print(f"  !! {r['slug'][:52]:54} {', '.join(flags)}")
print('замечания:', notes or 'нет')
