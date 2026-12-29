"""Принятые замечания к карточкам Астры и Соннета: (пачка, часть названия, было, стало). Замечания «упомянута соседняя модель» не приняты: сравнение размеров нужно для выбора."""
import json, os, sys
H = os.path.dirname(os.path.abspath(__file__)) + '/'
R = [
 ('p02', 'DT70567T', 'Магнит помогает завести стальной винт в отверстие, когда к нему трудно подобраться пальцами.', ''),
 ('p02', '4932471157', 'Для подключения пылесоса нужен хвостовик 4932471160.', 'Для установки в перфоратор нужен хвостовик 4932471160.'),
 ('p04', 'PIW12K-120A', 'подбирайте торцевые головки с присоединительным квадратом', 'подбирайте ударные торцевые головки с присоединительным квадратом'),
]
if __name__ == '__main__':
    for x in sorted({r[0] for r in R}):
        c = {i['id']: i['name'] for i in json.load(open(H + f'cards-{x}.json'))}; o = json.load(open(H + f'out-{x}.json'))
        for _, n, a, b in (r for r in R if r[0] == x):
            k = done = 0
            for i in o:
                if n not in c[i['id']]: continue
                for f in ('descriptionShort', 'descriptionFull', 'seoTitle', 'seoDescription'):
                    if b and b in i[f]: done += 1
                    elif a in i[f]: i[f] = i[f].replace(a, b).replace('  ', ' ').replace(' \n', '\n').strip(); k += 1
            if k + done != 1 and b: print('??', x, n, k, done)
            print(x, n, k)
        json.dump(o, open(H + f'out-{x}.json', 'w'), ensure_ascii=False, indent=1)
