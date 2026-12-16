import json
def written(v, name, mn):
    t = (v or "").strip()
    return bool(t) and len(t) >= mn and t.lower() != (name or "").strip().lower()
tree = {c["slug"]: c for c in json.load(open("cats-flat.json"))}
for label, path in (("до прогона", "admin-cats.json"), ("после", "after-cats.json")):
    cats = json.load(open(path))
    live = [c for c in cats if c["isVisible"] and c["_count"]["products"] > 0 and c["slug"] in tree]
    gap = [c for c in live
           if len((c.get("description") or "").strip()) < 200
           or not written(c.get("seoDescription"), c["name"], 40)]
    print(f"{label}: живых категорий {len(live)}, без описания/seoDescription — {len(gap)}")
