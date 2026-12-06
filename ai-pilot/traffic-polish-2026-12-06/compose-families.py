# -*- coding: utf-8 -*-
"""Тексты для двух семейств с первого экрана страниц входа: буры SDS-plus и
торцевые головки. Каждое число берётся из данных самой карточки (имя + её
характеристики), шаблон только задаёт порядок."""
import json, re, pathlib

def spec(card, *names):
    for s in card.get('productSpecs') or []:
        n = (s.get('name') or '').strip().lower().rstrip(',').replace(', мм', '')
        for want in names:
            if n == want or n.startswith(want):
                v = str(s.get('value') or '').strip().rstrip('.')
                if v: return v
    return None

def num3(name):
    """«10х100х160 мм» / «10x150x215 мм.» → (10, 100, 160)."""
    m = re.search(r'(\d+(?:[.,]\d+)?)\s*[хx×]\s*(\d+)\s*[хx×]\s*(\d+)', name)
    return m.groups() if m else None

DRIVE = {'1/4': '1/4"', '3/8': '3/8"', '1/2': '1/2"', '3/4': '3/4"', '1': '1"'}

def drive_of(card):
    for text in (card['name'], (card.get('category') or {}).get('name') or ''):
        # «1"» — тоже привод (наборы ударных головок 8081D); дробь, перед
        # которой цифра или дефис, приводом не считается.
        m = re.search(r'(?<![\d-])(1/4|3/8|1/2|3/4)\s*(?:\'\'|"|”|дюйм)?', text)
        if m: return DRIVE[m.group(1)]
        m = re.search(r'(?<![\d/-])(1)\s*(?:\'\'|"|”|дюйм)', text)
        if m: return DRIVE['1']
    return None

def size_mm(name):
    m = re.search(r'(\d+(?:[.,]\d+)?)\s*мм', name)
    return m.group(1).replace('.', ',') if m else None

SEO_TAIL = 'Доставка по Беларуси, оплата по безналу для организаций.'

def bur(card):
    nums = num3(card['name']) or (spec(card, 'диаметр'), spec(card, 'рабочая длина'), spec(card, 'общая длина'))
    if not all(nums): return None
    d, work, total = (str(x).replace('.', ',') for x in nums)
    brand = (card.get('brand') or {}).get('name') or ''
    sku = card.get('sku') or ''
    name = card['name']
    series = None
    for mark, label, edges in (
        ('4cutter', '4Cutter', 'четыре режущие кромки'),
        # QUADRO X: «четыре» читается из названия серии, но числа 4 в данных
        # карточки нет — такое утверждение проверка не пропускает.
        ('quadro', 'QUADRO X', None),
        ('7x', 'EXPERT SDS plus-7X', None),
        ('s4', 'S4', None),
        ('plus-1', 'SDS-plus 1', None),
        ('plus 1', 'SDS-plus 1', None),
        ('5x', 'SDS-plus 5X', None),
        ('standard', 'Standard', None),
        ('gepard', None, None),
    ):
        if mark in name.lower():
            series, edges_text = label, edges
            break
    else:
        edges_text = None
    flutes = spec(card, 'количество граней')
    if not edges_text and flutes in ('4', '4.'): edges_text = 'четыре режущие кромки'
    if not edges_text and flutes in ('2', '2.'): edges_text = 'две режущие кромки'

    # «Бур SDS-plus … Bosch SDS-plus 1» читалось как заикание: когда серия
    # сама начинается с SDS-plus, хвостовик в заголовке не повторяем.
    short_series = re.sub(r'(?i)^(expert\s+)?sds[\s-]*plus[\s-]*', '', series or '').strip()
    # «SDS-plus 1» без хвостовика оставляет «1» — «Бур Bosch 1» читается как
    # бессмыслица, поэтому серию из одной цифры в название не берём.
    if short_series and not re.search(r'[A-Za-zА-Яа-я]', short_series):
        short_series = ''
    label = f'{brand} {short_series}'.strip() if short_series else brand
    seo_title = f'Бур SDS-plus {d}×{work}×{total} мм {label}'.strip()
    if len(seo_title) > 70:
        seo_title = f'Бур SDS-plus {d}×{work}×{total} мм {brand}'.strip()

    short = (f'Бур {label} с хвостовиком SDS-plus по бетону: диаметр {d} мм, '
             f'рабочая длина {work} мм, общая — {total} мм.')
    if edges_text:
        short += f' {edges_text[0].upper()}{edges_text[1:]}.'
    else:
        short += ' Подходит к любому перфоратору с патроном SDS-plus.'
    lines = [f'— Диаметр: {d} мм', f'— Рабочая длина: {work} мм',
             f'— Общая длина: {total} мм', '— Хвостовик: SDS-plus']
    if edges_text:
        lines.append('— Режущих кромок: ' + ('4' if 'четыре' in edges_text else '2'))
    if sku: lines.append(f'— Артикул: {sku}')
    opening = (f'Бур {label} сверлит бетон, кирпичную кладку и камень в режиме с '
               f'ударом. Диаметр {d} мм, рабочая длина {work} мм — на столько бур '
               f'уходит в материал; общая длина {total} мм.')
    closing = ('Хвостовик SDS-plus вставляется в патрон перфоратора без ключа и '
               'держится за счёт пазов, поэтому бур не проскальзывает под ударом.')
    full = opening + '\n\n' + '\n'.join(lines) + '\n\n' + closing
    # 120–160 знаков: добираем фактами карточки, пока не хватает длины.
    base = f'Бур SDS-plus {d}×{work}×{total} мм {label}'.strip()
    extras = []
    if sku: extras.append(f'артикул {sku}')
    extras.append(f'рабочая длина {work} мм')
    if edges_text: extras.append(edges_text)
    picked: list[str] = []
    for extra in extras:
        candidate = f"{base}: {', '.join(picked + [extra])}. {SEO_TAIL}"
        if len(candidate) <= 160:
            picked.append(extra)
        if len(f"{base}: {', '.join(picked)}. {SEO_TAIL}") >= 120:
            break
    seo_desc = (f"{base}: {', '.join(picked)}. {SEO_TAIL}" if picked
                else f'{base}. {SEO_TAIL}')
    return dict(descriptionShort=short, descriptionFull=full,
                seoTitle=seo_title, seoDescription=seo_desc)

PROFILE = (
    ('универс', 'универсальным профилем', 'Профиль захватывает крепёж с шестью и двенадцатью гранями, внешние звёздочки и гайки со сбитыми гранями'),
    ('12-гран', 'профилем на 12 граней', 'Двенадцать граней позволяют надеть головку под любым углом через каждые 30°'),
    ('12 гран', 'профилем на 12 граней', 'Двенадцать граней позволяют надеть головку под любым углом через каждые 30°'),
    ('12гр', 'профилем на 12 граней', 'Двенадцать граней позволяют надеть головку под любым углом через каждые 30°'),
    ('12 гр', 'профилем на 12 граней', 'Двенадцать граней позволяют надеть головку под любым углом через каждые 30°'),
    ('6гр', 'профилем на 6 граней', 'Шесть граней давят на плоскости гайки, а не на углы'),
    ('6 гр', 'профилем на 6 граней', 'Шесть граней давят на плоскости гайки, а не на углы'),
    ('6-гран', 'профилем на 6 граней', 'Шесть граней давят на плоскости гайки, а не на углы'),
)

def pieces(count: str) -> str:
    """«4 предмета», «10 предметов», «21 предмет» — по-русски."""
    n = int(count)
    last, tens = n % 10, n % 100
    if 11 <= tens <= 14: word = 'предметов'
    elif last == 1: word = 'предмет'
    elif last in (2, 3, 4): word = 'предмета'
    else: word = 'предметов'
    return f'{n} {word}'


SET_WORD = re.compile(r'(?i)набор|комплект|к-т|\bпр\.|предм')

def sizes_fragment(name):
    """Диапазон или перечень размеров — дословно из имени карточки."""
    m = re.search(r'(\d+(?:[.,]\d+)?)\s*[-–]\s*(\d+(?:[.,]\d+)?)\s*мм', name)
    if m: return f'{m.group(1)}–{m.group(2)} мм'.replace('.', ',')
    m = re.search(r'(\d+(?:[.,]\d+)?(?:\s*,\s*\d+(?:[.,]\d+)?){1,5})\s*мм', name)
    if m:
        parts = [x.strip().replace('.', ',') for x in m.group(1).split(',')]
        if len(parts) > 1:
            return ', '.join(parts[:-1]) + ' и ' + parts[-1] + ' мм'
    return None

def all_drives(name):
    # «1-1/2"» в имени — дюймовый размер головки, а не привод: дробь, перед
    # которой стоит цифра или дефис, приводом не считается (6081DS).
    found = [DRIVE[m] for m in re.findall(r'(?<![\d-])(1/4|3/8|1/2|3/4|1)\s*(?:\'\'|"|”)', name)]
    out = []
    for d in found:
        if d not in out: out.append(d)
    return out


def golovka_set(card):
    """Набор головок: цифры берём только те, что стоят в самом имени."""
    name = card['name']
    drives = all_drives(name)
    drive = (', '.join(drives[:-1]) + ' и ' + drives[-1]) if len(drives) > 1 else drive_of(card)
    if not drive: return None
    brand = (card.get('brand') or {}).get('name') or ''
    sku = card.get('sku') or ''
    low = name.lower()
    count = None
    m = re.search(r'(\d+)\s*(?:пр\.|пр\b|предм)', low)
    if m: count = m.group(1)
    sizes = sizes_fragment(name)
    pairs = [(g, n) for mark, g, n in (('ударн', 'ударных', 'ударные'),
                                       ('тонкостен', 'тонкостенных', 'тонкостенные'),
                                       ('удлин', 'удлинённых', 'удлинённые'),
                                       ('корот', 'коротких', 'короткие'),
                                       ('колёсн', 'колёсных', 'колёсные'),
                                       ('колесн', 'колёсных', 'колёсные'),
                                       ('свечн', 'свечных', 'свечные'),
                                       ('дюйм', 'дюймовых', 'дюймовые'),
                                       ('глубок', 'глубоких', 'глубокие'),
                                       ('комбинированн', 'комбинированных', 'комбинированные')) if mark in low]
    quals = [g for g, _ in pairs]
    quals_nom = [n for _, n in pairs]
    head = 'Набор ' + (' '.join(quals) + ' ' if quals else '') + 'головок'
    if 'маслослив' in low:
        head = 'Набор головок-шестигранников для маслосливных пробок'
    elif 'ступиц' in low:
        head = 'Набор ' + (' '.join(quals) + ' ' if quals else '') + 'головок и головок-бит для ступиц'
    title = f'{head} {drive}'
    if count: title += f', {pieces(count)}'
    if sizes and len(title) + len(sizes) + 2 <= 68: title += f', {sizes}'
    if brand and len(title) + len(brand) + 2 <= 70: title += f', {brand}'
    desc = f'{head} {drive}'
    if count: desc += f', {pieces(count)}'
    if sizes: desc += f', {sizes}'
    if brand: desc += f', {brand}'
    if len(f'{desc}. {SEO_TAIL}') < 120:
        tail_bits = ' — под трещотку, вороток или удлинитель'
        if len(f'{desc}{tail_bits}. {SEO_TAIL}') <= 160: desc += tail_bits
    desc += f'. {SEO_TAIL}'
    if len(desc) > 160:
        desc = f'{head} {drive}' + (f', {pieces(count)}' if count else '') + f'. {SEO_TAIL}'
    out = dict(seoTitle=title[:70], seoDescription=desc)
    short = card.get('descriptionShort') or ''
    full = card.get('descriptionFull') or ''
    if (not short or short == name or short == full) and count:
        bits = f'Набор из {pieces(count).split()[0]} головок с приводом {drive}'
        if sizes: bits += f', размеры {sizes}'
        if quals_nom: bits += f". Головки {' '.join(quals_nom)}"
        bits += f'. Привод {drive} — под трещотку, вороток или удлинитель.'
        out['descriptionShort'] = bits
    return out

CODE = re.compile(r'(?:^|[\s,])(E\d{1,2}|T\d{1,2}H?|PH\d|PZ\d|H\d{1,2})\s*$')

def golovka_code(card):
    """Головка, у которой вместо размера в мм — код профиля: E8, T40, PH3.
    GARWIN PRO называет их так, и в поиске их тоже ищут кодом."""
    name = card['name']
    m = CODE.search(name.strip())
    if not m: return None
    code = m.group(1).upper()
    drive = drive_of(card)
    if not drive: return None
    brand = (card.get('brand') or {}).get('name') or ''
    sku = card.get('sku') or ''
    low = name.lower()
    if code.startswith('E'):
        what, kind_word = f'Головка торцевая {code}', 'внешняя звёздочка'
        why = ('Профиль E охватывает звёздочку целиком, по всем лучам, '
               'поэтому грани не сминаются даже на закисшем крепеже')
    elif code.startswith('T'):
        what, kind_word = f'Головка-бита torx {code}', 'вставка torx'
        why = ('Вставка torx сидит в головке, поэтому к крепежу подходят '
               'трещоткой или воротком, а не отдельной битой с держателем')
    elif code.startswith(('PH', 'PZ')):
        what = f'Головка-бита {code}'
        kind_word = 'крестовая вставка'
        why = ('Вставка сидит в головке, поэтому крепёж крутят трещоткой '
               'или воротком, а не отдельной битой')
    else:
        what, kind_word = f'Головка-бита {code}', 'шестигранная вставка'
        why = 'Вставка сидит в головке, поэтому её берут трещоткой или воротком'
    hole = ' с отверстием' if 'отверстием' in low else ''
    # у torx-головок «вставка torx» в заголовке повторяет сам код — место
    # лучше отдать бренду, его ищут вместе с кодом.
    title = (f'{what}{hole}, привод {drive}' if code.startswith('T')
             else f'{what}{hole}, {kind_word}, привод {drive}')
    if brand and len(title) + len(brand) + 2 <= 70: title += f', {brand}'
    if len(title) > 70: title = f'{what}{hole}, привод {drive}, {brand}'.strip()[:70]
    short = f'{what}{hole} с приводом {drive}. {why}.'
    lines = [f'— Профиль: {code}', f'— Привод: квадрат {drive}']
    if hole: lines.append('— Исполнение: с отверстием под штифт')
    if sku: lines.append(f'— Артикул: {sku}')
    full = (f'{what}{hole} ставится в трещотку, вороток или удлинитель через '
            f'квадрат {drive}.\n\n' + '\n'.join(lines) + f'\n\n{why}.')
    desc = f'{what}{hole}, привод {drive}'
    if brand: desc += f', {brand}'
    if sku and len(f'{desc}, артикул {sku}. {SEO_TAIL}') <= 160: desc += f', артикул {sku}'
    if len(f'{desc}. {SEO_TAIL}') < 120:
        extra = f' — {kind_word}'
        if len(f'{desc}{extra}. {SEO_TAIL}') <= 160: desc += extra
    desc += f'. {SEO_TAIL}'
    return dict(descriptionShort=short, descriptionFull=full, seoTitle=title, seoDescription=desc)


def golovka(card):
    name = card['name']
    if SET_WORD.search(name): return golovka_set(card)
    coded = golovka_code(card)
    if coded: return coded
    size = size_mm(name)
    drive = drive_of(card)
    if not size or not drive: return None
    brand = (card.get('brand') or {}).get('name') or ''
    sku = card.get('sku') or ''
    low = name.lower()
    kind = 'Головка торцевая'
    extra = []
    if 'свечн' in low: kind, extra = 'Головка свечная', ['под свечу зажигания']
    if 'ударн' in low: extra.append('ударная')
    if 'глубок' in low: extra.append('глубокая')
    if 'тонкостен' in low: extra.append('тонкостенная')
    if 'кардан' in low: extra.append('с карданом')
    if 'спиральн' in low: extra.append('спиральная')
    if 'поврежд' in low: extra.append('для повреждённого крепежа')
    profile = profile_why = None
    for mark, label, why in PROFILE:
        if mark in low: profile, profile_why = label, why; break

    what = f'{kind} {size} мм'
    quals = ', '.join(extra)
    profile_short = None
    if profile:
        profile_short = ('12-гранная' if '12' in profile
                         else '6-гранная' if '6' in profile
                         else 'универсальный профиль')
    bits = list(extra) + ([profile_short] if profile_short else [])
    seo_title = f'{what} {drive} {brand}'.strip()
    # берём столько уточнений, сколько влезает в 70 знаков, начиная с полного
    for count in range(len(bits), 0, -1):
        candidate = f"{what}, {', '.join(bits[:count])}, {drive} {brand}".strip()
        if len(candidate) <= 70:
            seo_title = candidate
            break

    lead = what if not quals else f'{what}, {quals},'
    short = f'{lead} с приводом {drive}'.replace(',, ', ', ')
    if profile: short += f' и {profile}'
    short += '. '
    short += (f'{profile_why}.' if profile_why
              else f'Привод {drive} — под трещотку, вороток или удлинитель.')

    lines = [f'— Размер: {size} мм', f'— Привод: квадрат {drive}']
    if profile: lines.append('— Профиль: ' + profile.replace('профилем', '').replace('универсальным', 'универсальный').strip().capitalize())
    for e in extra: lines.append(f'— Особенность: {e}')
    if sku: lines.append(f'— Артикул: {sku}')
    opening = f'{what} надевается на гайку или болт этого размера и работает в паре с трещоткой, воротком или удлинителем через квадрат {drive}.'
    closing = (profile_why + '.') if profile_why else 'Размер подбирают по гайке: головка должна сидеть без люфта.'
    full = opening + '\n\n' + '\n'.join(lines) + '\n\n' + closing
    seo_desc = f'{what}, привод {drive}, {brand}'.strip().rstrip(',')
    if sku and len(seo_desc) + len(sku) + 12 + len(SEO_TAIL) <= 158:
        seo_desc += f', артикул {sku}'
    # добираем до 120 знаков тем, что верно по самому типу инструмента
    if len(f'{seo_desc}. {SEO_TAIL}') < 120:
        tail_bits = ' — под трещотку, вороток или удлинитель'
        if len(f'{seo_desc}{tail_bits}. {SEO_TAIL}') <= 160:
            seo_desc += tail_bits
    seo_desc += f'. {SEO_TAIL}'
    return dict(descriptionShort=short, descriptionFull=full,
                seoTitle=seo_title, seoDescription=seo_desc)

def needs_work(card):
    short = card.get('descriptionShort') or ''
    full = card.get('descriptionFull') or ''
    if short and short != card['name'] and short != full and card.get('seoTitle') and card.get('seoDescription'):
        return False
    return True

out = {}
INPUTS = [(f, bur if 'osn' in f.name else golovka)
          for f in sorted(pathlib.Path('.').glob('cat-osn-p*.json'))
          + sorted(pathlib.Path('.').glob('cat-gol-p*.json'))]
done = set(json.load(open('gen3.json'))) | set(json.load(open('gen4.json'))) | set(json.load(open('gen5.json')))
for f, maker in INPUTS:
    for card in (json.load(open(f)).get('data') or []):
        if card['id'] in out or card['id'] in done or not needs_work(card): continue
        fields = maker(card)
        if not fields: continue
        short = card.get('descriptionShort') or ''
        full = card.get('descriptionFull') or ''
        if short and short != card['name'] and short != full: fields.pop('descriptionShort', None)
        if full and len(full) > 200 and 'Описание:' not in full and short != full:
            fields.pop('descriptionFull', None)
        if card.get('seoTitle'): fields.pop('seoTitle', None)
        if card.get('seoDescription'): fields.pop('seoDescription', None)
        if not fields: continue
        out[card['id']] = dict(slug=card['slug'], name=card['name'], fields=fields)
pathlib.Path('gen6.json').write_text(json.dumps(out, ensure_ascii=False, indent=1))
print('карточек подготовлено:', len(out), '| полей:', sum(len(r['fields']) for r in out.values()))
