"""Ошибки характеристик, найденные при написании (по проверке Соннета s1, s5–s7): правка на сайте + чтение обратно. python3 -I fix2.py [--write]"""
import json, os, subprocess, sys, time
H = os.path.dirname(os.path.abspath(__file__)); B = 'https://gost.by/api/'
F = [('4933492787', {'Тип патрона': 'Четырехгранник 1/2"', 'Длина, см': '22.2'}), ('4932399121', {'Назначение': 'Для перфоратора'}),
 ('(540986)', {'Материал': 'Винилэфирная смола'}), ('(79417)', {'Диаметр резьбы, мм': '10', 'Форма головки': 'Шестигранная'})]
C = [c for x in ('s1', 's5', 's6', 's7') for c in json.load(open(H + f'/cards-{x}.json'))]; W = '--write' in sys.argv
def curl(*a):
    for t in range(6):
        b, _, k = subprocess.run(['curl', '-sS', '-m', '30', '-b', os.environ['GOST_JAR'], '-H', 'X-Requested-With: XMLHttpRequest', '-w', '\n%{http_code}', *a], capture_output=True, text=True).stdout.rpartition('\n')
        if k[:1] == '2': return json.loads(b)
        time.sleep(10)
    sys.exit(f'{a[-1]}: {k} {b[:200]}')
before = []
for sku, sp in F:
    m = [c for c in C if sku in c['name'] or c.get('sku') == sku]
    if len(m) != 1: print('??', sku, len(m)); continue
    c = m[0]; s = c['specs']; print(sku, '|', c['name'][:60], '|', {k: s.get(k) for k in sp}, '->', sp)
    if None in sp.values() or any(k not in s for k in sp): print('   ПРОПУСК, ключи:', list(s.items())); continue
    before.append({'id': c['id'], 'slug': c['slug'], 'specs': {k: s[k] for k in sp}, 'new': sp})
    if W:
        curl('-X', 'POST', '-H', 'Content-Type: application/json', '--data-binary', json.dumps({'specs': [{'name': k, 'value': v} for k, v in sp.items()], 'replace': True}), B + f"admin/products/{c['id']}/specifications")
        time.sleep(1); p = curl(B + 'products/' + c['slug']); t = json.dumps(p, ensure_ascii=False)
        print('   на сайте:', all(f'"{v}"' in t for v in sp.values()))
if W: json.dump(before, open(H + '/fix2-before.json', 'w'), ensure_ascii=False, indent=1)
