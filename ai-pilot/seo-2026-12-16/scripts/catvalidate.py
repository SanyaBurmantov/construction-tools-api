# -*- coding: utf-8 -*-
"""Проверка текстов категорий: python3 -I scripts/catvalidate.py plan-cat/*.json
План — {slug: {description?, seoTitle?, seoDescription?, name?}}.
Данные раздела — его имя + имена, бренды и характеристики товаров внутри (cat-cards/<slug>.json).
Правила — .claude/skills/traffic-polish/SKILL.md §2b."""
import json, re, sys, glob, collections, os

RUN = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TAIL = "Доставка по Беларуси, оплата по безналу для организаций."
ALLOW_LAT = {"din", "iso", "gost", "sds", "led", "usb", "ip", "abs", "pvc", "sae"}

cats = {r["slug"]: r for r in json.load(open(os.path.join(RUN, "cat-batch.json")))}
plan = {}
for f in sys.argv[1:]:
    for slug, fields in json.load(open(f)).items():
        plan.setdefault(slug, {}).update(fields)

def haystack(slug):
    parts = [cats.get(slug, {}).get("name") or "", slug.replace("-", " ")]
    p = os.path.join(RUN, "cat-cards", slug + ".json")
    if os.path.exists(p):
        for c in json.load(open(p)).get("data", []):
            parts += [c.get("name") or "", c.get("sku") or "", (c.get("brand") or {}).get("name") or "",
                      c.get("descriptionShort") or "", c.get("descriptionFull") or ""]
            for s in c.get("productSpecs") or []:
                parts += [str(s.get("name") or ""), str(s.get("value") or "")]
    return " ".join(parts)

def norm(t):
    return (t.replace(" ", " ").replace("–", "-").replace("—", "-").replace("×", "x")
             .replace("Ё", "Е").replace("ё", "е").replace(",", ".").lower())

errors = []
seen = collections.defaultdict(list)
for slug, fields in plan.items():
    if slug not in cats: errors.append(f"{slug}: раздела нет в батче"); continue
    hayn, name = norm(haystack(slug)), (cats[slug].get("name") or "").strip()
    for field, val in fields.items():
        seen[(field, val)].append(slug)
        if field == "description" and not (500 <= len(val) <= 900):
            errors.append(f"{slug}: description {len(val)} вне 500–900")
        if field == "seoDescription":
            if not (120 <= len(val) <= 160): errors.append(f"{slug}: seoDescription {len(val)} вне 120–160")
            if not val.endswith(TAIL): errors.append(f"{slug}: seoDescription без обязательной концовки")
            if val.strip().lower() == name.lower(): errors.append(f"{slug}: seoDescription равен названию")
        if field == "seoTitle":
            if not (15 <= len(val) <= 70): errors.append(f"{slug}: seoTitle {len(val)} вне 15–70")
            if val.strip().lower() == name.lower(): errors.append(f"{slug}: seoTitle равен названию")
        for bad in ("поставщик", "уточняйте", "<", ">", "**", "](", "##", "http", "byn", "лучш", "дешев"):
            if bad in val.lower(): errors.append(f"{slug}.{field}: запрещено «{bad}»")
        for num in re.findall(r"\d+(?:[.,]\d+)?", val):
            n = norm(num)
            if n not in hayn and n.rstrip("0").rstrip(".") not in hayn:
                errors.append(f"{slug}.{field}: числа «{num}» нет в данных раздела")
        for tok in re.findall(r"[A-Za-z][A-Za-z0-9\-]+", val):
            if tok.lower() in ALLOW_LAT: continue
            if tok.lower() not in hayn:
                errors.append(f"{slug}.{field}: латиница «{tok}» не из данных раздела")

for (field, val), slugs in seen.items():
    if len(slugs) > 1: errors.append(f"ОДИНАКОВЫЙ {field} у {len(slugs)}: {', '.join(slugs)}")

print(f"разделов в плане: {len(plan)}; полей: {sum(len(v) for v in plan.values())}; ошибок: {len(errors)}")
for e in errors: print("  ✗", e)
sys.exit(1 if errors else 0)
