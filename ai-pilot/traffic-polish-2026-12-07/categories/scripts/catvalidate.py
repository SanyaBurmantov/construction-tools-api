# -*- coding: utf-8 -*-
import json, re, collections
PLAN = json.load(open("plan-cats.json"))
prods = json.load(open("cat-prods.json"))
adm = {c["slug"]: c for c in json.load(open("admin-cats.json"))}
TAIL = "Доставка по Беларуси, оплата по безналу для организаций."

def norm(t):
    return (t.replace(" ", " ").replace("–", "-").replace("—", "-").replace("×", "x")
             .replace("Ё", "Е").replace("ё", "е").replace(",", ".").lower())

def hay(slug):
    parts = [adm[slug]["name"]]
    for r in prods.get(slug, []):
        parts += [r.get("name") or "", r.get("brand") or ""]
        for n, v in (r.get("specs") or []): parts += [str(n), str(v)]
    return norm(" ".join(parts))

ALLOW_LAT = {"byn", "spa", "cd", "dvd", "usb", "qc", "isofix", "bt", "hf", "fm", "pvc",
             "aux", "led", "t", "sae", "pvh", "iso", "din"}
errors, warns, seen = [], [], collections.defaultdict(list)
for slug, f in PLAN.items():
    h = hay(slug)
    for field, val in f.items():
        seen[(field, val)].append(slug)
        if field == "seoDescription":
            if not (120 <= len(val) <= 160): errors.append(f"{slug}: seoDescription {len(val)}")
            if not val.endswith(TAIL): errors.append(f"{slug}: seoDescription без концовки")
        if field == "description" and not (500 <= len(val) <= 900):
            errors.append(f"{slug}: description {len(val)}")
        if field == "name":
            if len(val) > 120: errors.append(f"{slug}: name длинное")
            other = [s for s, c in adm.items() if c["name"].strip().lower() == val.strip().lower() and s != slug]
            if other: errors.append(f"{slug}: имя «{val}» уже занято: {other}")
        low = val.lower()
        for bad in ("поставщик", "уточняйте", "<", ">", "](", "**", "##", "http"):
            if bad in low: errors.append(f"{slug}.{field}: запрещено «{bad}»")
        for num in re.findall(r"\d+(?:[.,]\d+)?", val):
            n = norm(num)
            if n in h or n.rstrip("0").rstrip(".") in h: continue
            warns.append(f"{slug}.{field}: число «{num}»")
        for tok in re.findall(r"[A-Za-z][A-Za-z0-9\-]{1,}", val):
            if tok.lower() in ALLOW_LAT: continue
            if tok.lower() not in h: warns.append(f"{slug}.{field}: латиница «{tok}»")
for (field, val), slugs in seen.items():
    if len(slugs) > 1: errors.append(f"ОДИНАКОВЫЙ {field} у {slugs}")
print(f"полей: {sum(len(v) for v in PLAN.values())}  ошибок: {len(errors)}  предупреждений: {len(warns)}")
for e in errors: print("  ✗", e)
print("--- числа/латиница, которых нет в данных категории ---")
for w in warns: print("  ?", w)
