#!/usr/bin/env python3
"""Тексты соседям трёх карточек входа (вторая группа): по семьям, из данных карточки."""
import json
import re

W = '/tmp/claude-1000/s/313792124842/scratchpad'
TAIL = 'Доставка по Беларуси, оплата по безналу для организаций.'
cards = json.load(open(f'{W}/tp-targets2.json'))


def seo(lead):
    return f'{lead} {TAIL}'


def grit_note(n):
    n = int(n)
    if n <= 100:
        return 'Крупное зерно снимает старое покрытие и выравнивает поверхность.'
    if n <= 320:
        return 'Среднее зерно идёт на межслойную шлифовку и подготовку под покраску.'
    return 'Мелкое зерно оставляют на доводку и полировку.'


JUNK = {'STARFIX Крепеж'}
out, notes = [], []

for c in cards:
    name, brand, art = c['name'], c['brand'] or '', (c['sku'] or '').strip()
    slug = c['slug']
    fields = {}
    # Пустое поле — то, чего нет, плюс мусор поставщика и дубль «короткое = полное».
    short_now = (c['descriptionShort'] or '').strip()
    full_now = (c['descriptionFull'] or '').strip()
    need = set(c['missing'])
    if short_now and short_now in JUNK:
        need |= {'descriptionShort', 'descriptionFull'}
    elif short_now and short_now == full_now:
        need |= {'descriptionShort', 'descriptionFull'}

    if 'наждачная' in name.lower():
        grit = re.search(r'№\s*(\d+)', name).group(1)
        size = re.search(r'\((\d+)[*x×](\d+)', name.replace(' ', ''))
        w, h = size.group(1), size.group(2)
        pack = re.search(r'(\d+)\s*шт', name).group(1)
        water = 'водост' in name.lower()
        selfclean = 'самоочищ' in name.lower()
        label = f'{brand} {art}' if art and not art.startswith('№') else brand
        kind = (
            'водостойкая'
            if water
            else ('самоочищающаяся' if selfclean else 'шлифовальная')
        )
        extra = (
            'Водостойкая основа держит воду, поэтому лист работает при мокром шлифовании.'
            if water
            else 'Самоочищающееся покрытие снижает засаливание абразива при работе.'
        )
        fields['descriptionShort'] = (
            f'Наждачная бумага {label} №{grit} формата {w}×{h} мм, {kind}, '
            f'в упаковке {pack} листов. {grit_note(grit)}'
        )
        fields['descriptionFull'] = (
            f'Листы наждачной бумаги {label} размером {w}×{h} мм с зерном №{grit}. '
            f'{extra}\n\n'
            f'{grit_note(grit)} Формат листа подходит для ручного шлифования и работы '
            f'со шлифовальным бруском, в упаковке {pack} штук.'
        )
        fields['seoTitle'] = (
            f'Бумага наждачная {label} №{grit} {w}×{h} мм, {pack} шт'
        )
        fields['seoDescription'] = seo(
            f'Наждачная бумага {label} №{grit}, {kind}, лист {w}×{h} мм, '
            f'{pack} штук в упаковке.'
        )

    elif 'гайковерт' in name.lower():
        torque = re.search(r'(\d+)\s*[-–]\s*(\d+)\s*(?:Nm|Нм)', name)
        single = re.search(r'(\d+)\s*(?:Nm|Нм)', name)
        seat = re.search(r'\(?\s*(\d(?:\.\d\/\d)?(?:\/\d)?)"', name)
        volts = re.search(r'(\d+)\s*В', name)
        amps = re.search(r'(\d+)\s*\*\s*(\d+)\s*А', name.replace('А*ч', 'Ач'))
        moment = (
            f'{torque.group(1)}–{torque.group(2)} Нм'
            if torque
            else (f'{single.group(1)} Нм' if single else '')
        )
        bits = [moment]
        if seat:
            bits.append(f'посадка {seat.group(1)}"')
        if volts:
            bits.append(f'{volts.group(1)} В')
        if amps:
            bits.append(f'{amps.group(1)} аккумулятора {amps.group(2)} А·ч')
        impact = 'ударный' in name.lower()
        # Код модели из названия читается лучше складского артикула — так же,
        # как у уже причёсанного NBTW-80L.
        model = re.search(r'\b[A-Z]{2,}[A-Z0-9-]*\d[A-Z0-9-]*', name)
        art = model.group(0) if model else art
        fields['seoTitle'] = (
            f'Гайковерт {"ударный " if impact else ""}аккумуляторный {brand} {art}'
            f'{", " + moment if moment else ""}'
        )
        lead = (
            f'{"Ударный" if impact else "Моментный"} аккумуляторный гайковерт '
            f'{brand} {art}: ' + ', '.join(b for b in bits if b) + '.'
        )
        fields['seoDescription'] = seo(lead)

    elif 'соединитель цепей' in name.lower():
        dia = re.search(r'\bD(\d+)', name).group(1)
        zip_pack = re.search(r'\((\d+)\s*шт в зип-локе\)', name)
        if zip_pack:
            cnt = zip_pack.group(1)
            fields['descriptionShort'] = (
                f'Соединитель цепей D{dia} STARFIX, {cnt} штуки в зип-локе. '
                'Соединяет два отрезка цепи или заменяет порванное звено.'
            )
            fields['descriptionFull'] = (
                f'Соединитель цепей D{dia} STARFIX, артикул {art}, идёт в зип-локе '
                f'по {cnt} штуки — запас под ремонт цепи на месте.\n\n'
                'Соединителем сращивают два отрезка цепи или заменяют порванное '
                'звено, не меняя цепь целиком.'
            )
            fields['seoTitle'] = (
                f'Соединитель цепей D{dia} STARFIX {art}, {cnt} шт в зип-локе'
            )
            fields['seoDescription'] = seo(
                f'Соединитель цепей D{dia} STARFIX {art}: {cnt} штуки в зип-локе, '
                'ремонт и удлинение цепи.'
            )
        else:
            fields['descriptionShort'] = (
                f'Стальной оцинкованный соединитель цепей D{dia} STARFIX, '
                'поштучно. Им сращивают два отрезка цепи или заменяют '
                'порванное звено.'
            )
            fields['descriptionFull'] = (
                f'Стальной оцинкованный соединитель цепей D{dia} STARFIX, артикул '
                f'{art}, продаётся поштучно — им сращивают два отрезка цепи или '
                'меняют порванное звено.\n\n'
                'После соединения узел рекомендуется заварить электросваркой.'
            )
            fields['seoTitle'] = (
                f'Соединитель цепей D{dia} STARFIX {art}, оцинкованная сталь'
            )
            fields['seoDescription'] = seo(
                f'Соединитель цепей D{dia} STARFIX {art}: оцинкованная сталь, '
                'ремонт и удлинение цепи.'
            )

    elif 'соединитель угловой' in name.lower():
        dims = re.search(r'(\d+)х(\d+)х(\d+)', name)
        size = 'х'.join(dims.groups())
        fields['descriptionShort'] = (
            f'Угловой соединитель STARFIX {size} мм для стыковки деревянных '
            'элементов в угол. Скрепляется с двух сторон.'
        )
        fields['descriptionFull'] = (
            f'Соединитель угловой STARFIX {size} мм, артикул {art} — металлическая '
            'деталь, которой два деревянных элемента стыкуют в угол.\n\n'
            'Его ставят при сборке деревянных конструкций и домов; соединитель '
            'скрепляется с двух сторон.'
        )
        fields['seoTitle'] = f'Соединитель угловой {size} мм STARFIX {art}'
        fields['seoDescription'] = seo(
            f'Угловой соединитель STARFIX {size} мм: стыковка деревянных '
            'элементов в угол, с двух сторон.'
        )

    else:
        notes.append(f'нет шаблона: {slug}')
        continue

    fields = {
        k: ('\n\n'.join(' '.join(p.split()) for p in v.split('\n\n')))
        for k, v in fields.items()
        if k in need
    }
    if not fields:
        continue
    out.append({'slug': slug, 'id': c['id'], **fields})

json.dump(out, open(f'{W}/tp-out2.json', 'w'), ensure_ascii=False, indent=1)
print('карточек с текстами:', len(out))
LIM = {
    'descriptionShort': (100, 260),
    'descriptionFull': (150, 900),
    'seoTitle': (15, 70),
    'seoDescription': (120, 165),
}
for r in out:
    flags = []
    for k, (lo, hi) in LIM.items():
        v = r.get(k)
        if v and not lo <= len(v) <= hi:
            flags.append(f'{k} {len(v)}')
    if flags:
        print(f"  !! {r['slug'][:50]:52} {', '.join(flags)}")
print('замечания:', notes or 'нет')
