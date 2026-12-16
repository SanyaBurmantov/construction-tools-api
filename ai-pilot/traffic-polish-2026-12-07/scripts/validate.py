# -*- coding: utf-8 -*-
import json, re, sys, collections
sys.path.insert(0, "compose")
import knives, wrenches, pumps, rest

TAIL = "Доставка по Беларуси, оплата по безналу для организаций."
PLAN = {}
for mod, attr in ((knives, "K"), (wrenches, "W"), (pumps, "P"), (rest, "R")):
    for slug, fields in getattr(mod, attr).items():
        PLAN.setdefault(slug, {}).update(fields)

cards = json.load(open("neighbour-cards.json"))
cards.update({c["slug"]: c for c in json.load(open("cards-raw.json"))})

def haystack(c):
    parts = [c.get("name") or "", c.get("sku") or "", c.get("model") or "",
             c.get("descriptionShort") or "", c.get("descriptionFull") or "",
             c.get("seoTitle") or "", c.get("seoDescription") or ""]
    for s in c.get("productSpecs") or []:
        parts += [str(s.get("name") or ""), str(s.get("value") or "")]
    return " ".join(parts)

def norm(t):
    return (t.replace(" ", " ").replace("–", "-").replace("—", "-")
             .replace("×", "x").replace("Ё", "Е").replace("ё", "е")
             .replace(",", ".").lower())

# слова, которые разрешено писать своими словами (не факты из данных)
ALLOW_LAT = {"wd", "cfm", "tail", "abs", "tpr", "sae", "din", "iso", "asme", "hp", "t"}
errors, warns = [], []
written = collections.defaultdict(list)

for slug, f in PLAN.items():
    c = cards.get(slug)
    if not c:
        errors.append(f"{slug}: карточка не прочитана"); continue
    hay, hayn = haystack(c), norm(haystack(c))
    for field, val in f.items():
        written[(field, val)].append(slug)
        if field == "seoTitle":
            if len(val) > 70: errors.append(f"{slug}: seoTitle {len(val)} > 70")
            if val.strip() == (c.get("name") or "").strip():
                errors.append(f"{slug}: seoTitle равен названию")
        if field == "seoDescription":
            if not (120 <= len(val) <= 160):
                errors.append(f"{slug}: seoDescription {len(val)} вне 120-160")
            if not val.endswith(TAIL):
                errors.append(f"{slug}: seoDescription без обязательной концовки")
        if field == "descriptionShort" and len(val) > 260:
            errors.append(f"{slug}: descriptionShort {len(val)} > 260")
        if field in ("descriptionShort", "descriptionFull", "seoTitle", "seoDescription", "name"):
            for bad in ("поставщик", "уточняйте", "<", ">", "**", "](", "##"):
                if bad in val.lower():
                    errors.append(f"{slug}.{field}: запрещено «{bad}»")
            # все числа должны быть в данных карточки
            for num in re.findall(r"\d+(?:[.,]\d+)?", val):
                if norm(num) not in hayn and norm(num).rstrip("0").rstrip(".") not in hayn:
                    errors.append(f"{slug}.{field}: числа «{num}» нет в данных карточки")
            # латинские токены (артикулы, марки) должны быть в данных
            for tok in re.findall(r"[A-Za-z][A-Za-z0-9\-]{1,}", val):
                if tok.lower() in ALLOW_LAT: continue
                if tok.lower() not in hayn:
                    errors.append(f"{slug}.{field}: латиница «{tok}» не из данных карточки")

for (field, val), slugs in written.items():
    if len(slugs) > 1 and field in ("seoTitle", "seoDescription", "descriptionShort", "descriptionFull", "name"):
        errors.append(f"ОДИНАКОВЫЙ {field} у {len(slugs)}: {', '.join(s[:40] for s in slugs)}")

print(f"карточек в плане: {len(PLAN)}; полей: {sum(len(v) for v in PLAN.values())}")
print(f"ошибок: {len(errors)}")
for e in errors: print("  ✗", e)
json.dump(PLAN, open("plan.json", "w"), ensure_ascii=False, indent=1)
