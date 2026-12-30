"""Заливка: out/<key>.png -> S3 сайта -> карточки из assign-final.json. Без --write только считает.
Сессия — cookie-файл gost.sh (GOST_JAR). Повторный запуск продолжает: сделанное лежит в applied.json.
Удаления фото в API нет: откат — SQL по applied.json (productId + url). python3 -I publish.py [--write] [--limit N]"""
import json, os, subprocess, sys, time
H = os.path.dirname(os.path.abspath(__file__)); B = 'https://gost.by/api'; W = '--write' in sys.argv
N = int(sys.argv[sys.argv.index('--limit') + 1]) if '--limit' in sys.argv else 10**9
load = lambda f, d: json.load(open(f'{H}/{f}')) if os.path.exists(f'{H}/{f}') else d
def save(f, v): json.dump(v, open(f'{H}/{f}', 'w'), ensure_ascii=False, indent=0)
def call(path, *args):
    for t in range(5):
        r = subprocess.run(['curl', '-sS', '-m', '60', '-b', os.environ['GOST_JAR'], '-H', 'X-Requested-With: XMLHttpRequest', '-w', '\n%{http_code}', *args, f'{B}/{path}'], capture_output=True, text=True)
        body, _, code = r.stdout.rpartition('\n')
        if code.startswith('2'): return json.loads(body)
        if code in ('401', '403', '507'): sys.exit(f'{path}: HTTP {code} {body[:200]}')
        time.sleep(15 * (t + 1))
    print('ОШИБКА', path, code, body[:200], flush=True)
assign, urls, done = load('assign-final.json', {}), load('urls.json', {}), load('applied.json', {})
ready = {f[:-4] for f in os.listdir(f'{H}/out')} if os.path.exists(f'{H}/out') else set()
todo = [(i, k) for i, k in assign.items() if k in ready and i not in done][:N]
print(f'картинок {len(ready)}, карточек к заливке {len(todo)}, уже залито {len(done)}, ждут картинку {sum(k not in ready for k in assign.values())}')
if not W: sys.exit()
for n, (pid, key) in enumerate(todo, 1):
    if key not in urls:
        r = call('admin/media/upload?kind=image', '-X', 'POST', '-F', f'file=@{H}/out/{key}.png;type=image/png')
        if not r: continue
        urls[key] = r['url']; save('urls.json', urls)
    r = call(f'admin/products/{pid}/images', '-X', 'POST', '-H', 'Content-Type: application/json', '--data-binary', json.dumps({'url': urls[key]}))
    if r: done[pid] = {'key': key, 'url': urls[key], **r}
    if n % 50 == 0 or n == len(todo): save('applied.json', done); print(n, '/', len(todo), flush=True)
    time.sleep(.6)
