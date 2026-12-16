# Читает записанные карточки с витрины и сверяет поля с планом.
import json, os, sys, time, urllib.request

plan = json.load(open(sys.argv[1]))
slugs = list(plan)[: int(sys.argv[2]) if len(sys.argv) > 2 else len(plan)]
opener = urllib.request.build_opener(
    urllib.request.ProxyHandler({"https": os.environ["https_proxy"]})
)
bad = same = 0
for slug in slugs:
    try:
        with opener.open(f"https://gost.by/api/products/{slug}", timeout=40) as f:
            live = json.load(f)
    except Exception as e:
        print("FAIL", slug, e)
        bad += 1
        continue
    for field, want in plan[slug].items():
        got = (live.get(field) or "").strip()
        if got == want.strip():
            same += 1
        else:
            bad += 1
            print(f"РАСХОЖДЕНИЕ {slug} {field}\n  ждали: {want[:90]}\n  на сайте: {got[:90]}")
    time.sleep(0.15)
print(f"проверено карточек: {len(slugs)}; полей совпало: {same}; расхождений: {bad}")
