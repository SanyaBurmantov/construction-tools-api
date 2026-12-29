"""/traffic-polish 29.12: страницы, которые уже приносят трафик и ещё не переписаны -> cards-s13…s16 по 28 (второй заход, list-trafik2.txt) (в наличии, не закрыты админом)."""
import json, os
W = '/tmp/claude-1000/s/334846678601/scratchpad/tp2/'; H = os.path.dirname(os.path.abspath(__file__)) + '/'; L = [json.load(open(W + f'e{k}.json')) for k in range(5)]
o = [c for t in range(max(map(len, L))) for l in L for c in l[t:t + 1]]
def ok(c): return 'in' in str(c.get('stock')).lower() and 'out' not in str(c.get('stock')).lower() and not (set(c['locked'] or []) - set(c.get('aiFields') or []) - {'name'})
a = [c for c in o if ok(c)]; print('выгружено', len(o), 'годных', len(a)); a = a[:112]; a.sort(key=lambda c: (c['category'] or '', c['name']))
for k in range(4): json.dump(a[k * 28:(k + 1) * 28], open(H + f'cards-s{k + 13}.json', 'w'), ensure_ascii=False, indent=1)
json.dump(a, open(H + 'cards4.json', 'w'), ensure_ascii=False, indent=1)
