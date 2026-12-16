# -*- coding: utf-8 -*-
import json, collections
cats = json.load(open("admin-cats.json"))
by_id = {c["id"]: c for c in cats}

def written(v, name, mn):
    t = (v or "").strip()
    if not t or len(t) < mn: return False
    return t.lower() != (name or "").strip().lower()

for c in cats:
    c["n"] = c["_count"]["products"]
    c["kids"] = c["_count"]["children"]
    c["hasDesc"] = len((c.get("description") or "").strip()) >= 200
    c["hasT"] = written(c.get("seoTitle"), c["name"], 15)
    c["hasD"] = written(c.get("seoDescription"), c["name"], 40)
    c["miss"] = [k for k, v in (("description", c["hasDesc"]), ("seoTitle", c["hasT"]),
                                ("seoDescription", c["hasD"])) if not v]

live = [c for c in cats if c["isVisible"] and c["n"] > 0]
print(f"всего категорий: {len(cats)}; живых (видимых, с товарами): {len(live)}")
print("по уровням:", dict(sorted(collections.Counter(c['level'] for c in live).items())))
full = [c for c in live if not c["miss"]]
print(f"полностью оптимизированы (описание + оба SEO): {len(full)}")
print("без описания:", sum(1 for c in live if not c["hasDesc"]))
print("без seoTitle:", sum(1 for c in live if not c["hasT"]))
print("без seoDescription:", sum(1 for c in live if not c["hasD"]))
print()
print("--- не оптимизированы, по уровням ---")
for lvl in range(4):
    g = [c for c in live if c["level"] == lvl and c["miss"]]
    print(f"  уровень {lvl}: {len(g)} из {sum(1 for c in live if c['level']==lvl)}"
          f"  | товаров в них: {sum(c['n'] for c in g)}")
print()
print("--- 60 самых крупных не оптимизированных ---")
rank = sorted([c for c in live if c["miss"]], key=lambda c: -c["n"])
for c in rank[:60]:
    print(f"{c['n']:6}  L{c['level']}  kids={c['kids']:3}  {c['slug'][:52]:52} | {','.join(c['miss'])}")
json.dump([{k: c[k] for k in ('id','name','slug','level','n','kids','parentId','miss','description','seoTitle','seoDescription','path')} for c in live if c["miss"]],
          open("cats-todo.json", "w"), ensure_ascii=False)
