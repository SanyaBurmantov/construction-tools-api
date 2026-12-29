"""python3 -I pachki.py <pool.json> <сколько пачек> [размер] — режет новые пачки cards-NN.json из выгрузки, без повторов."""
import json, os, re, sys, glob
D = os.path.dirname(os.path.abspath(__file__)) + '/'
done = {c['id'] for f in glob.glob(D + 'cards-*.json') for c in json.load(open(f))}
n0 = len(glob.glob(D + 'cards-*.json')); want = int(sys.argv[2]); size = int(sys.argv[3]) if len(sys.argv) > 3 else 40
NOISE = {'Вес', 'Бренд', 'Склад', 'Гарантия', 'Страна производителя', 'Страна происхождения', 'Страна изготовления', 'Артикул', 'Вес с упаковкой, кг', 'Габариты ДxШxВ, см'}
OFF = {'kosmetika-uhod', 'aksessuary', 'tovary-dlya-doma'}  # не для покупателя-организации
pool = []; thin = 0
for c in json.load(open(sys.argv[1])):
    if c['id'] in done or c['root'] in OFF or c['supplierShort'] or c['supplierDescription']: continue
    real = sum(k not in NOISE for k in (c['specs'] or {}))
    if real < 2 and not (re.search(r'\d{3}|[A-ZА-Я]{2,}[- ]?\d', c['name']) and len(c['name'].split()) >= 3): thin += 1; continue
    pool.append((real < 2, c['categoryTrail'], c['name'], c))
pool.sort(key=lambda x: x[:3])
print('годных', len(pool), 'с характеристиками', sum(not p[0] for p in pool), 'мало данных', thin)
pick = sorted((p[3] for p in pool[:want * size]), key=lambda c: (c['categoryTrail'], c['name']))
for k in range(0, len(pick), size):
    n0 += 1; json.dump(pick[k:k + size], open(D + f'cards-{n0:02d}.json', 'w'), ensure_ascii=False, indent=1); print(f'cards-{n0:02d}', len(pick[k:k + size]), pick[k]['categoryTrail'])
