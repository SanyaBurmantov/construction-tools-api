"""Ошибки характеристик, найденные Антигравити (dannye-p01..p03): правка на сайте + чтение обратно. python3 -I fix1.py [--write]"""
import json, os, subprocess, sys, time
H = os.path.dirname(os.path.abspath(__file__)); B = 'https://gost.by/api/'
F = [('2.608.620.211', {'Назначение': 'Для фрезера по плитке'}), ('2.608.587.156', {'Назначение': 'Для фрезера по плитке'}),
 ('2.608.602.555', {'Тип': 'Диск алмазный'}), ('2.608.615.040', {'Количество, шт': '10'}), ('4932493961', {'Рабочий профиль': 'HEX'}),
 ('ASDR04-50PH2', {'Количество, шт': '2'}), ('DT70567T-QZ', {'Особенности': 'Шестигранный хвостовик (HEX); крестообразный наконечник PH2, который обеспечивает надёжное сцепление с крепёжными элементами'}),
 ('4932344298', {'Назначение': 'Для перфоратора'}), ('4932399179', {'Назначение': 'Для перфоратора'}), ('4932373136', {'Назначение': 'Для перфоратора'}),
 ('4932352028', {'Назначение': 'Для перфоратора'})]
C = json.load(open(H + '/cards.json')); W = '--write' in sys.argv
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
if W: json.dump(before, open(H + '/fix1-before.json', 'w'), ensure_ascii=False, indent=1)
