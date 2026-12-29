"""Принятые замечания к q01–q04 (zam-*.json) -> pravki.json: [часть, имя, было, стало]. True — формулировка Антигравити, строка — своя."""
import json, os
H = os.path.dirname(os.path.abspath(__file__)) + '/'
A = {
'q01': {0: True},
'q02': {0: 'к другим сериям лубрикаторов он может не подойти', 1: True, 2: True},
'q03': {0: True, 1: True, 2: True, 3: True},
'q04': {0: True, 1: True, 2: True, 3: True}}
E = []
R = []
for x, d in A.items():
    z = {k['n']: k for k in json.load(open(H + f'zam-{x}.json'))}
    C = {i['id']: i['name'] for i in json.load(open(H + f'cards-{x}.json'))}
    for n, v in d.items():
        k = z[n]
        if v == 0 and v is not False and v != '': v = k['old'].replace('M325i', 'M235i')
        R.append([x, C[k['id']], k['old'], k['new'] if v is True else v])
    print(x, 'не принято', sorted(set(z) - set(d)))
    R += [[x, C[z[n]['id']], a, b] for y, n, a, b in E if y == x]
R = json.load(open(H + 'pravki.json')) + R if '--dobavit' in __import__('sys').argv else R
json.dump(R, open(H + 'pravki.json', 'w'), ensure_ascii=False, indent=1); print(len(R))
