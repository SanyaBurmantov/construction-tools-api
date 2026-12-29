"""python3 -I razbor.py <пачки…>: замечания Антигравити -> zam-<пачка>.json [{n, id, name, field, old, why, new}] и печать для чтения."""
import json, os, re, sys
H = os.path.dirname(os.path.abspath(__file__)) + '/'
def q(s): s = s.strip(); return s[1:-1] if s[:1] == '«' and s[-1:] == '»' else s
for x in sys.argv[1:]:
    o = json.load(open(H + f'out-{x}.json')); c = {i['id']: i['name'] for i in json.load(open(H + f'cards-{x}.json'))}; r = []
    for l in open(H + f'zamechaniya-{x}.md'):
        p = l.strip().lstrip('-* ').split(' | ')
        if len(p) < 4: continue
        old, new = q(p[1]), q(p[-1]); why = ' | '.join(p[2:-1])
        t = [(i['id'], f) for i in o for f in ('descriptionShort', 'descriptionFull', 'seoTitle', 'seoDescription') if old and old in (i[f] or '')]
        n = [k for k in t if c[k[0]].strip() == p[0].strip()] or t
        r.append(dict(n=len(r), id=n[0][0] if n else None, name=p[0], fields=sorted({f for i, f in n if n and i == n[0][0]}), old=old, why=why, new=new))
    json.dump(r, open(H + f'zam-{x}.json', 'w'), ensure_ascii=False, indent=1)
    print('=====', x, len(o), 'карточек, замечаний', len(r), 'не найдено', [k['n'] for k in r if not k['id']])
    for k in r: print(f"[{x}.{k['n']}] {k['name'][:60]} {'' if k['id'] else '!!'}\n- {k['old'][:420]}\n? {k['why'][:330]}\n+ {k['new'][:520]}")
