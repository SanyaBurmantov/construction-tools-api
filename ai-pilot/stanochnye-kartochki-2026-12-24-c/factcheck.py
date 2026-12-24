#!/usr/bin/env python3
"""Сверяет тексты с обозначением товара и нашими статьями: углы, длины, сторона, конусы, ER.

Запуск: factcheck.py b001 b002 … Ловит и служебные реплики модели («стоп, слово под запретом»).
Это подсказки для вычитки, а не приговор: углы других державок в сравнении — тоже срабатывание.
"""
import glob, json, pathlib, re, sys

D = pathlib.Path(__file__).parent
LEAK = re.compile(r'\bстоп[ ,!—]|под запретом|без штамп|прости(?:те)?\b|исправ(?:им|ляем)\b|запрещённ\w+ слов|убрать слов|\?\s+Нет,|[\u4e00-\u9fff]', re.I)
ANGLE = {'A': '90', 'B': '75', 'C': '90', 'D': '45', 'E': '60', 'F': '90', 'G': '90', 'J': '93', 'K': '75',
         'L': '95', 'N': '63', 'Q': '107,5', 'S': '45', 'U': '93', 'V': '72,5'}
LENGTH = {'H': 100, 'J': 110, 'K': 125, 'L': 140, 'M': 150, 'P': 170, 'Q': 180, 'R': 200, 'S': 250, 'T': 300, 'U': 350, 'V': 400}
KM = {'1': '12,065', '2': '17,780', '3': '23,825', '4': '31,267', '5': '44,399', '6': '63,348'}
ER = {'11': ('0,5', '7'), '16': ('0,5', '10'), '20': ('1', '13'), '25': ('1', '16'), '32': ('2', '20'), '40': ('3', '26')}
CODE = re.compile(r'\b(?:MT[AB]\d|BT\d0|SK\d0|HSK\d+\w|NT\d0)-[A-Z][\w.,]*(?:-\d+)*|\b(?:[SA]\d\d[A-Z]-)?[MSPCD][A-Z]{3}[RLN]\d+(?:[A-Z]\d+)?\b|\b2\d{3}-\d{4}\b')
HOLDER = re.compile(r'(?:[SAC](\d\d)([A-Z])-)?([MSPCD])([A-Z])([A-Z])([NCBPE])([RLN])(\d{4})?([A-Z])?(\d\d)')


def squash(s):
    return s.upper().replace(' ', '')


catalogue = ''
for f in glob.glob(str(D.parent / 'stanochnye-kartochki-2026-12-24*' / '**' / '*.json'), recursive=True):
    if re.search(r'/(?:cards[^/]*|b\d+)\.json$', f):
        catalogue += squash('|'.join(x.get('name', '') for x in json.load(open(f))))

for b in sys.argv[1:]:
    cards = {x['id']: x for x in json.load(open(D / 'batches' / f'{b}.json'))}
    for f in glob.glob(str(D / '*' / f'out-{b}.json')):
        for x in json.load(open(f)):
            name = cards[x['id']]['name']
            text = x['descriptionShort'] + ' ' + x['descriptionFull']
            issues = []
            for s in re.split(r'(?<=[.!?])\s+', ' '.join(x[k] for k in ('descriptionShort', 'descriptionFull', 'seoTitle', 'seoDescription'))):
                if LEAK.search(s):
                    issues.append(('СЛУЖЕБНОЕ', s[:160]))
            alien = {m for m in CODE.findall(text) if squash(m.rstrip('.,')) not in catalogue}
            if alien:
                issues.append(('нет в каталоге', alien))
            m = HOLDER.search(name) if 'ержавка токарн' in name else None
            if m:
                angles = set(re.findall(r'(\d+(?:,\d)?)°', text))
                if ANGLE.get(m[5]) and ANGLE[m[5]] not in angles:
                    issues.append(('угол', m[5], ANGLE[m[5]], angles))
                want = LENGTH.get(m[2] or m[9] or '')
                got = {int(q) for q in re.findall(r'(\d{3}) мм', text)} & set(LENGTH.values())
                if want and got and want not in got:
                    issues.append(('длина', m[2] or m[9], want, got))
                for s in re.split(r'(?<=[.!?])\s+', text):
                    to = re.search(r'к (?:патрону|шпинделю)|от задней бабки', s)
                    away = re.search(r'от (?:патрона|шпинделя)|к задней бабке', s)
                    if (m[7] == 'R' and away and not to) or (m[7] == 'L' and to and not away):
                        issues.append(('направление', s[:200]))
            m = re.search(r'MT[AB](\d)', name)
            if m:
                for q in re.findall(r'\d\d,\d{3}(?= мм)', text):
                    if q in KM.values() and q != KM[m[1]]:
                        issues.append(('диаметр КМ', q))
            for er, lo, hi in re.findall(r'ER(\d\d)[A-Z]?\b[^.;]{0,30}?(\d+(?:,\d)?)\s?(?:–| до )\s?(\d+(?:,\d)?) мм', text):
                if er in ER and (lo, hi) != ER[er]:
                    issues.append((f'ER{er}', lo, hi))
            if issues:
                print(b, name, *issues, sep=' | ')
