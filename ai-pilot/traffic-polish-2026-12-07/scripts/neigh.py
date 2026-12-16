import json, subprocess, pathlib, sys

def get(url):
    r = subprocess.run(["curl","-sS","--max-time","30",url], capture_output=True, text=True).stdout
    try: return json.loads(r)
    except Exception: return {}

winners = [r["slug"] for r in json.load(open("popular.json"))["data"]]
BLOCKS = ('variants','similar','fits','accessories','compatibleTools','consumables','packs')
links = []
for w in winners:
    d = get(f"https://gost.by/api/products/{w}/recommendations")
    for b in BLOCKS:
        v = d.get(b)
        rows = v.get("data") if isinstance(v, dict) else v
        for row in rows or []:
            s = row.get("slug")
            if s and s != w:
                links.append({"slug": s, "via": b, "from": w})
pathlib.Path("links.json").write_text(json.dumps(links, ensure_ascii=False))

order, seen = [], set()
for l in links:
    if l["slug"] not in seen:
        seen.add(l["slug"]); order.append(l["slug"])
print(f"winners={len(winners)} links={len(links)} unique neighbours={len(order)}", file=sys.stderr)

cards = {}
for s in order:
    cards[s] = get(f"https://gost.by/api/products/{s}")
pathlib.Path("neighbour-cards.json").write_text(json.dumps(cards, ensure_ascii=False))

PAPER = {'штрихкод','производитель','импортер/продавец','поставщик','код','бренд',
         'вес','единица измерения','артикул','гарантия','страна','код товара'}
rows = []
for s in order:
    c = cards[s]
    if not c.get("id"): continue
    name = c.get("name") or ""
    ds=(c.get("descriptionShort") or "").strip(); df=(c.get("descriptionFull") or "").strip()
    st=(c.get("seoTitle") or "").strip(); sd=(c.get("seoDescription") or "").strip()
    specs = c.get("productSpecs") or []
    buyer = [x for x in specs if ((x.get("specification") or {}).get("name") or "").strip().lower() not in PAPER]
    miss = []
    if not ds: miss.append("short")
    if not df: miss.append("full")
    if ds and df and ds == df: miss.append("short==full")
    if not st or st == name: miss.append("seoTitle")
    if not sd or sd == name: miss.append("seoDescription")
    rows.append({"slug": s, "id": c["id"], "name": name,
                 "via": sorted({l["via"] for l in links if l["slug"]==s}),
                 "from": sorted({l["from"] for l in links if l["slug"]==s}),
                 "miss": miss, "nmiss": len(miss),
                 "photos": len(c.get("images") or []), "specs": len(specs), "buyer": len(buyer),
                 "stock": c.get("stockStatus"), "status": c.get("status"),
                 "rank": c.get("listingRank"),
                 "contentUpd": (c.get("contentUpdatedAt") or "")[:10],
                 "lens": [len(ds), len(df), len(st), len(sd)]})
rows.sort(key=lambda r: (-r["nmiss"], r["stock"] != "in_stock"))
pathlib.Path("neighbours.json").write_text(json.dumps(rows, ensure_ascii=False, indent=1))
print(f"cards read={len(rows)}  with gaps={sum(1 for r in rows if r['miss'])}", file=sys.stderr)
for r in rows:
    print(f"{r['nmiss']} | {r['stock']:10} | {','.join(r['via']):22} | {r['slug'][:55]:55} | {','.join(r['miss'])}")
