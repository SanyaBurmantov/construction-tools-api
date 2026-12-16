import json, subprocess, sys, pathlib

slugs = [r["slug"] for r in json.load(open("popular.json"))["data"]]
out = []
for s in slugs:
    raw = subprocess.run(["curl","-sS","--max-time","30",
        f"https://gost.by/api/products/{s}"], capture_output=True, text=True).stdout
    try:
        d = json.loads(raw)
    except Exception:
        print("FAIL", s, raw[:200], file=sys.stderr); continue
    out.append(d)
pathlib.Path("cards-raw.json").write_text(json.dumps(out, ensure_ascii=False))

SERVICE = {"штрихкод","бренд","вес","код","производитель","артикул","код товара","страна"}
for i,d in enumerate(out,1):
    specs = d.get("productSpecs") or []
    def nm(sp):
        s = sp.get("specification") or {}
        return (s.get("name") or "").strip().lower()
    buyer = [sp for sp in specs if nm(sp) not in SERVICE]
    ds = (d.get("descriptionShort") or "").strip()
    df = (d.get("descriptionFull") or "").strip()
    st = (d.get("seoTitle") or "").strip()
    sd = (d.get("seoDescription") or "").strip()
    name = d.get("name") or ""
    miss = []
    if not ds: miss.append("short")
    elif len(ds) > 400: miss.append(f"short-too-long({len(ds)})")
    if not df: miss.append("full")
    if ds and df and ds == df: miss.append("short==full")
    if not st or st == name: miss.append("seoTitle")
    if not sd or sd == name: miss.append("seoDescription")
    if not (d.get("images") or []): miss.append("нет фото")
    if not buyer: miss.append("спеки только служебные")
    print(f"{i:2}. {d['slug']}")
    print(f"    name: {name}")
    print(f"    short={len(ds)} full={len(df)} seoT={len(st)} seoD={len(sd)} "
          f"photos={len(d.get('images') or [])} specs={len(specs)}/buyer={len(buyer)} "
          f"rank={d.get('listingRank')} stock={d.get('stockStatus')} "
          f"contentUpd={(d.get('contentUpdatedAt') or '')[:10]}")
    print(f"    MISSING: {', '.join(miss) if miss else '— всё на месте'}")
