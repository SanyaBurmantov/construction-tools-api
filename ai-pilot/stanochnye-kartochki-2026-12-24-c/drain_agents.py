#!/usr/bin/env python3
"""Дописывает оставшееся силами Неона и Codex, пока не кончатся лимиты. На сайт ничего не пишет.
neon  — тексты пачками по 35 с начала очереди -> neon/out-bNNN.json
codex — сначала недостающие картинки (по 3 типа), потом тексты частями по 9 с конца -> codex/out-bNNN-K.json
images — только недостающие картинки, Codex на astra (решение владельца 28.12)
Пачку, помеченную claude/claim-bNNN, пишет Claude — её не берём.
Готовое пропускается, так что перезапуск продолжает. Запуск: drain_agents.py neon|codex|images [воркеров]"""
import json, pathlib, re, subprocess, sys, threading, time
D = pathlib.Path(__file__).resolve().parent; ROOT = D.parents[1]; IMG = D.parent / 'images-stanochnye-2026-12-27'
LANE, WORKERS = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 3
TARGET = {'neon': 'agy:gemini-4-neon-high', 'codex': 'codex:gpt-6.2-sol', 'images': 'codex:gpt-6.3-astra'}[LANE]
LIMIT = re.compile(r'out of credits|usage limit|quota|rate.?limit|RESOURCE_EXHAUSTED|too many requests', re.I)
OUT = D / LANE; OUT.mkdir(exist_ok=True)
stop, lock, log = threading.Event(), threading.Lock(), D / f'drain-{LANE}.log'
def say(*a):
    with lock:
        line = time.strftime('%H:%M:%S ') + ' '.join(map(str, a)); print(line, flush=True); log.open('a').write(line + '\n')
def load(p): return json.loads(p.read_text())
def delegate(prompt):
    r = subprocess.run(['node', '/etc/agent-scripts/delegate.mjs', ROOT.name, TARGET, '-'], input=prompt, capture_output=True, text=True)
    return r.returncode, r.stdout + r.stderr

LESSONS = '''Правила — {d}/TZ.md (прочитай целиком) и .claude/skills/claude-edit-products/WRITING.md; образец — первые 4 записи {d}/wave-2/final.json.
Из content/articles/ читай только статьи про типы товаров этой пачки.
- Каждый текст пиши сам и целиком. Скрипты-генераторы, шаблоны и подстановки запрещены: такие пачки бракуются. Скрипт — только для записи JSON и проверок.
- Соседние размеры не должны отличаться одними цифрами: разная композиция, разные заходы.
- В тексте нет слов «справочник», «карточка», «партия», ссылок на «нашу статью», служебных реплик и самопоправок.
- Не расшифровывай обозначение по буквам: переводи в пользу — операция, станок, что нужно в пару, на что смотреть, чем отличается от соседних.
- Чисел, покрытий, сплавов и допусков, которых нет в данных товара и статьях, не придумывай. Сомнительное — в файл пропущенных.
- Не больше одного совета «сверьте/проверьте» на текст: каждый абзац — факт.
На сайт не пиши, apply.js и gost.sh не запускай, git не трогай, меняй только два своих файла. Уложись в 7 минут. Ответ — одной строкой: сколько написано, сколько пропущено, итог проверок.'''
def checks(cards, out, skip):
    ts = f"cd backend && TS_NODE_COMPILER_OPTIONS='{{\"module\":\"commonjs\",\"moduleResolution\":\"node\"}}' npx ts-node --transpile-only ../.claude/skills/claude-edit-products/scripts/https/check.ts {cards} {out} --brief"
    return [ts, f'python3 {D}/check_dups.py {cards} {out} {skip}']
def verify(cards, out, skip):
    if not out.exists(): return 'нет файла'
    bad = ''
    for c in checks(cards, out, skip):
        r = subprocess.run(c, shell=True, cwd=ROOT, capture_output=True, text=True)
        if r.returncode: bad += (r.stdout + r.stderr)[-2500:] + '\n'
    return bad
def text_job(name, cards):
    out, skip = OUT / f'out-{name}.json', OUT / f'skipped-{name}.json'
    if not verify(cards, out, skip): return
    base = f'Проект {ROOT}. Напиши тексты карточек станочного инструмента для gost.by.\nКарточки: {cards}\nРезультат: {out} — JSON-массив {{id, slug, descriptionShort, descriptionFull, seoTitle, seoDescription}};\nпропущенные: {skip} — JSON-массив {{id, slug, name, reason}}, если пропусков нет — [].\n' + LESSONS.format(d=D) + '\nПеред сдачей обе проверки должны пройти без ошибок:\n' + '\n'.join(checks(cards, out, skip))
    bad = ''
    for n in range(2):
        code, answer = delegate(base + (f'\n\nФайл уже есть, но проверка не прошла — исправь только это, готовое не переписывай:\n{bad}' if bad else ''))
        bad = verify(cards, out, skip)
        if not bad: return say('готово', name, 'с попытки', n + 1)
        if LIMIT.search(answer[-1500:]):
            say('ЛИМИТ', name, answer[-300:].replace('\n', ' ')); return stop.set()
    say('НЕ ПРОШЛО', name, bad[-300:].replace('\n', ' '))
def image_job(types):
    todo = [t for t in types if not (IMG / 'img' / f"{t['key']}.png").exists()]
    if not todo: return
    code, answer = delegate((IMG / 'TZ.md').read_text() + '\n\n## Твоя пачка\n' + '\n'.join(f"- key `{t['key']}`: {t['draw']}. Примеры товаров: {'; '.join(t['examples'])}" for t in todo))
    made = [t['key'] for t in todo if (IMG / 'img' / f"{t['key']}.png").exists()]
    say('картинки', made, 'не вышли', [t['key'] for t in todo if t['key'] not in made], f'код {code}')
    if not made and LIMIT.search(answer[-1500:]): say('ЛИМИТ', answer[-300:].replace('\n', ' ')); stop.set()

live = {c['id'] for f in D.glob('wave-*/cards.json') for c in load(f)}  # уже на сайте — не переписываем
left = [p for p in sorted((D / 'batches').glob('b*.json')) if not live & {c['id'] for c in load(p)} and not any(f for w in ('claude', 'neon', 'codex') if w != LANE for f in (D / w).glob(f'out-{p.stem}*.json'))]
jobs = []
if LANE == 'neon':
    jobs = [(text_job, (p.stem, p)) for p in left]
else:
    T = [t for t in load(IMG / 'types.json') if not t['mirror']]; T.sort(key=lambda t: -t['count'])
    need = [t for t in T if not (IMG / 'img' / f"{t['key']}.png").exists()]
    jobs = [(image_job, (need[i:i + 3],)) for i in range(0, len(need), 3)]
    parts = OUT / 'parts'; parts.mkdir(exist_ok=True)
    for p in reversed(left) if LANE == 'codex' else []:
        cards = load(p)
        for k in range(0, len(cards), 9):
            f = parts / f'{p.stem}-{k // 9 + 1}.json'; f.write_text(json.dumps(cards[k:k + 9], ensure_ascii=False, indent=1)); jobs.append((text_job, (f.stem, f)))
say(f'СТАРТ {LANE}: заданий {len(jobs)}, воркеров {WORKERS}')
def taken(name):  # пачку уже взял другой исполнитель
    other = D / ('codex' if LANE == 'neon' else 'neon'); b = name[:4]
    return (D / f'claude/claim-{b}').exists() or any((D / 'claude').glob(f'out-{b}*.json')) or any(other.glob(f'claim-{b}')) or any(other.glob(f'out-{b}*.json'))
def worker():
    while not stop.is_set():
        with lock:
            if not jobs: return
            fn, args = jobs.pop(0)
        if fn is text_job:
            if taken(args[0]): continue
            (OUT / f'claim-{args[0][:4]}').touch()
        try: fn(*args)
        except Exception as e: say('СБОЙ', args[0] if fn is text_job else 'картинки', repr(e)[:200])
threads = [threading.Thread(target=worker) for _ in range(WORKERS)]
[t.start() for t in threads]; [t.join() for t in threads]
for c in OUT.glob('claim-*'): c.unlink()
say('СТОП ПО ЛИМИТУ' if stop.is_set() else 'КОНЕЦ', f'осталось заданий {len(jobs)}')
