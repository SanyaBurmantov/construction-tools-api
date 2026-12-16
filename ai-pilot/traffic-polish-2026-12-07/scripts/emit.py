# -*- coding: utf-8 -*-
import json, pathlib, collections
OUT = pathlib.Path("/workspace/construction-tools-api/ai-pilot/traffic-polish-2026-12-07")
plan = json.load(open("plan.json"))
cards = json.load(open("neighbour-cards.json"))
cards.update({c["slug"]: c for c in json.load(open("cards-raw.json"))})

written, rollback, marks = [], [], collections.defaultdict(list)
for slug, fields in plan.items():
    c = cards[slug]
    pid = c["id"]
    (OUT / "patches" / f"{slug}.json").write_text(
        json.dumps(fields, ensure_ascii=False, indent=1), encoding="utf-8")
    written.append({"slug": slug, "id": pid, "name": c["name"],
                    "fields": sorted(fields), **fields})
    rollback.append({"slug": slug, "id": pid,
                     "before": {k: c.get(k) for k in fields}})
    marks[tuple(sorted(fields))].append(pid)

(OUT / "written.json").write_text(json.dumps(written, ensure_ascii=False, indent=1), encoding="utf-8")
(OUT / "rollback.json").write_text(json.dumps(rollback, ensure_ascii=False, indent=1), encoding="utf-8")
mark = [{"ids": ids, "fields": list(f)} for f, ids in marks.items()]
(OUT / "mark-ai.json").write_text(json.dumps(mark, ensure_ascii=False, indent=1), encoding="utf-8")

# before-снимок с сигналами
pop = [r["slug"] for r in json.load(open("popular.json"))["data"]]
before = {"date": "2026-12-07",
          "signal": {"note": "админские сигналы (входы, наш счётчик, журнал поиска) недоступны: нет GOST_ADMIN_LOGIN/PASS; взят публичный storefront/popular-products",
                     "popular": pop},
          "winners": [{k: c.get(k) for k in ("slug","name","id","descriptionShort","descriptionFull","seoTitle","seoDescription","listingRank","stockStatus","contentUpdatedAt")}
                      for c in json.load(open("cards-raw.json"))],
          "neighbours": json.load(open("neighbours.json")),
          "links": json.load(open("links.json"))}
(OUT / "before.json").write_text(json.dumps(before, ensure_ascii=False, indent=1), encoding="utf-8")

print("карточек:", len(plan), "| полей:", sum(len(v) for v in plan.values()))
for f, ids in sorted(marks.items(), key=lambda kv: -len(kv[1])):
    print(f"  {len(ids):3} карточек ← {', '.join(f)}")
