"""python3 -I pravka.py <файл правок.json> — [[пачка, начало id, было, стало]] в out-NN.json, все вхождения в карточке."""
import json, os, sys
D = os.path.dirname(os.path.abspath(__file__)) + '/'
for x, i, a, b in json.load(open(sys.argv[1])):
    p = D + f'out-{x}.json'; o = json.load(open(p)); n = 0
    for t in o:
        if t['id'].startswith(i):
            for k in t:
                if k != 'id' and a in t[k]: t[k] = t[k].replace(a, b); n += 1
    json.dump(o, open(p, 'w'), ensure_ascii=False, indent=1)
    if not n: print('НЕ НАЙДЕНО', x, i, a[:60])
