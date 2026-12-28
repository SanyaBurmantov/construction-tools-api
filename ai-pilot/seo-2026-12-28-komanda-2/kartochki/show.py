import json,sys
b,a,z=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); c={x['id']:x for x in json.load(open(f'cards-{b}.json'))}
for i,t in list(enumerate(json.load(open(f'out-{b}.json'))))[a:z]:
    x=c[t['id']]; s=x['specs']; s='; '.join(f"{k.get('name',k.get('key'))}={k.get('value')}" if isinstance(k,dict) else str(k) for k in s) if isinstance(s,list) else str(s)
    print(f"## {i} {x['name']}\n[{s[:350]}]\nT {t['seoTitle']}\nS {t['descriptionShort']}\n{t['descriptionFull']}\n")
