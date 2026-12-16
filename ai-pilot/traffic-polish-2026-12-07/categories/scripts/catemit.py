# -*- coding: utf-8 -*-
import json, pathlib
OUT = pathlib.Path("/workspace/construction-tools-api/ai-pilot/traffic-polish-2026-12-07/categories")
plan = json.load(open("plan-cats.json"))
adm = {c["slug"]: c for c in json.load(open("admin-cats.json"))}
tree = {c["slug"]: c for c in json.load(open("cats-flat.json"))}
written, rollback = [], []
for slug, f in plan.items():
    c = adm[slug]
    (OUT / "patches" / f"{slug}.json").write_text(json.dumps(f, ensure_ascii=False, indent=1), encoding="utf-8")
    written.append({"slug": slug, "id": c["id"], "oldName": c["name"], "level": c["level"],
                    "published": tree[slug]["count"], "chain": tree[slug]["path"],
                    "fields": sorted(f), **f})
    rollback.append({"slug": slug, "id": c["id"],
                     "before": {k: c.get(k) for k in f}})
(OUT / "written.json").write_text(json.dumps(written, ensure_ascii=False, indent=1), encoding="utf-8")
(OUT / "rollback.json").write_text(json.dumps(rollback, ensure_ascii=False, indent=1), encoding="utf-8")
(OUT / "before.json").write_text(json.dumps(
    [{k: adm[s][k] for k in ("id","slug","name","level","description","seoTitle","seoDescription")}
     | {"published": tree[s]["count"], "chain": tree[s]["path"]} for s in plan], ensure_ascii=False, indent=1), encoding="utf-8")
print("категорий:", len(plan), "| полей:", sum(len(v) for v in plan.values()))
print("переименований:", sum(1 for f in plan.values() if "name" in f))
