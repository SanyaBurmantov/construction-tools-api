import json, os, sys, time, urllib.request
RUN = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W = "/tmp/claude-1000/s/294264283397/scratchpad/seo/"
PROXY = os.environ["GOST_PROXY"]
SKIP = {"vyklyuchatel-nagruzki-mini-rubilnik"}  # раздел заполнен дифавтоматами — это привязка, не текст
queue = [r for r in json.load(open(W + "cat-queue.json")) if r["slug"] not in SKIP][: int(sys.argv[1])]
opener = urllib.request.build_opener(urllib.request.ProxyHandler({"https": PROXY, "http": PROXY}))
out = []
for r in queue:
    dst = os.path.join(RUN, "cat-cards", r["slug"] + ".json")
    if not os.path.exists(dst):
        for attempt in range(3):
            try:
                with opener.open(f"https://gost.by/api/products?categorySlug={r['slug']}&limit=30", timeout=40) as f:
                    data = json.load(f)
                json.dump(data, open(dst, "w"), ensure_ascii=False)
                break
            except Exception as e:
                if attempt == 2: print("FAIL", r["slug"], e)
                time.sleep(2)
        time.sleep(0.3)
    out.append(r)
# Дописываем, а не перезаписываем: валидатор разделов читает cat-batch.json,
# и прошлые волны должны остаться в нём — иначе они «исчезают из батча».
dst = os.path.join(RUN, "cat-batch.json")
have = {r["slug"]: r for r in (json.load(open(dst)) if os.path.exists(dst) else [])}
have.update({r["slug"]: r for r in out})
json.dump(list(have.values()), open(dst, "w"), ensure_ascii=False, indent=1)
print("разделов в батче:", len(out))
