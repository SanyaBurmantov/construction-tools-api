# python3 -I dups.py ПАПКА... — предложения, повторённые больше чем в двух карточках (артикулы и числа замаскированы)
import json,re,sys,collections
sent=collections.defaultdict(set); titles=collections.Counter(); n=0
for d in sys.argv[1:]:
    for t in json.load(open(d+'/texts.json')):
        n+=1; titles[t['seoTitle'].lower()]+=1
        for s in re.split(r'(?<=[.!?])\s+|\n+', t['descriptionFull']+'\n'+t['descriptionShort']):
            k=re.sub(r'[A-Za-z]*\d[\w/.,×-]*|[A-Z][\w-]*','#',s).strip().lower()
            if len(k)>30: sent[k].add(t['id'])
bad=sorted(((len(v),k) for k,v in sent.items() if len(v)>2),reverse=True)
for c,k in bad: print(c,k[:160])
for k,c in titles.items():
    if c>1: print('ДУБЛЬ ЗАГОЛОВКА',c,k)
hit={i for k,v in sent.items() if len(v)>2 for i in v}
print(f'карточек {n}, повторённых предложений {len(bad)}, задето карточек {len(hit)}')
