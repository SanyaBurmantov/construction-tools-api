# Правки вычитки, сборка волны и сверка: publish.py prep NN NN… | verify NN NN…
import json,sys,subprocess,time,os
from pathlib import Path
D=Path(__file__).parent;cmd,*N=sys.argv[1:]
FIX=json.load(open(D/'pravki.json')) if (D/'pravki.json').exists() else []
W=D/('volna-'+'-'.join(N));
if cmd=='prep':
    W.mkdir(exist_ok=True);C=[];T=[];used=set()
    for n in N:
        t=json.load(open(D/f'out-{n}.json'))
        for x in t:
            for i,(a,b) in enumerate(FIX):
                for f in x:
                    if f!='id' and a in x[f]: x[f]=x[f].replace(a,b);used.add(i)
        json.dump(t,open(D/f'out-{n}.json','w'),ensure_ascii=False,indent=1)
        ids={x['id'] for x in t};T+=t;C+=[c for c in json.load(open(D/f'cards-{n}.json')) if c['id'] in ids]
    json.dump(C,open(W/'cards.json','w'),ensure_ascii=False);json.dump(T,open(W/'final.json','w'),ensure_ascii=False,indent=1)
    print(len(T),'правок применено',len(used))
else:
    c={x['id']:x['slug'] for x in json.load(open(W/'cards.json'))};bad=0;F=json.load(open(W/'final.json'))
    for x in F:
        for k in range(8):
            b,_,s=subprocess.run(['curl','-s','-m','25','-w','\n%{http_code}','https://gost.by/api/products/'+c[x['id']]],capture_output=True,text=True).stdout.rpartition('\n')
            if s=='200': break
            time.sleep(10)
        p=json.loads(b) if s=='200' else {}
        d=[f for f in x if f!='id' and (p.get(f) or '').strip()!=x[f].strip()]
        if d: bad+=1;print(c[x['id']],s,d)
        time.sleep(.4)
    print('сверено',len(F),'расхождений',bad)
