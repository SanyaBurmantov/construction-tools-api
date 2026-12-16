# -*- coding: utf-8 -*-
"""Проверка текстов прогона: python3 -I scripts/validate.py plan/*.json
План — {slug: {field: value}}; карточки читаются из cards/*.json (публичный список раздела).
Правила — .claude/skills/traffic-polish/SKILL.md §2a и /claude-edit-products:
каждое число и каждый латинский токен обязаны быть в данных самой карточки."""
import json, re, sys, glob, collections, os

RUN = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TAIL = "Доставка по Беларуси, оплата по безналу для организаций."
ALLOW_LAT = {"wd", "din", "iso", "gost", "sae", "abs", "pvc", "tpr", "led", "usb", "ip", "sds"}

cards = {}
for f in glob.glob(os.path.join(RUN, "cards", "*.json")):
    for c in json.load(open(f)).get("data", []):
        cards[c["slug"]] = c

plan = {}
for f in sys.argv[1:]:
    for slug, fields in json.load(open(f)).items():
        plan.setdefault(slug, {}).update(fields)

def haystack(c):
    parts = [c.get("name") or "", c.get("sku") or "", c.get("model") or "",
             c.get("descriptionShort") or "", c.get("descriptionFull") or "",
             (c.get("brand") or {}).get("name") or "", (c.get("category") or {}).get("name") or ""]
    for s in c.get("productSpecs") or []:
        parts += [str(s.get("name") or ""), str(s.get("value") or "")]
    return " ".join(parts)

def norm(t):
    return (t.replace(" ", " ").replace("–", "-").replace("—", "-").replace("×", "x")
             .replace("Ё", "Е").replace("ё", "е").replace(",", ".").lower())

errors, warns = [], []
seen = collections.defaultdict(list)
for slug, fields in plan.items():
    c = cards.get(slug)
    if not c:
        errors.append(f"{slug}: карточка не прочитана"); continue
    hayn = norm(haystack(c))
    name = (c.get("name") or "").strip()
    for field, val in fields.items():
        seen[(field, val)].append(slug)
        if field == "seoTitle":
            if not (15 <= len(val) <= 70): errors.append(f"{slug}: seoTitle {len(val)} вне 15–70")
            if val.strip().lower() == name.lower(): errors.append(f"{slug}: seoTitle равен названию")
        if field == "seoDescription":
            if not (120 <= len(val) <= 160): errors.append(f"{slug}: seoDescription {len(val)} вне 120–160")
            if not val.endswith(TAIL): errors.append(f"{slug}: seoDescription без обязательной концовки")
        if field == "descriptionShort":
            if len(val) > 260: errors.append(f"{slug}: descriptionShort {len(val)} > 260")
            if len(val) < 60: errors.append(f"{slug}: descriptionShort {len(val)} < 60 — это не предложение")
            if val.strip() == (c.get("descriptionFull") or "").strip():
                errors.append(f"{slug}: descriptionShort равен полному описанию")
        for bad in ("поставщик", "уточняйте", "<", ">", "**", "](", "##", "http", "лучш", "гарантия качества"):
            if bad in val.lower(): errors.append(f"{slug}.{field}: запрещено «{bad}»")
        for num in re.findall(r"\d+(?:[.,]\d+)?", val):
            n = norm(num)
            if n not in hayn and n.rstrip("0").rstrip(".") not in hayn:
                errors.append(f"{slug}.{field}: числа «{num}» нет в данных карточки")
        for tok in re.findall(r"[A-Za-z][A-Za-z0-9\-]+", val):
            if tok.lower() in ALLOW_LAT: continue
            if tok.lower() not in hayn:
                errors.append(f"{slug}.{field}: латиница «{tok}» не из данных карточки")

for (field, val), slugs in seen.items():
    if len(slugs) > 1:
        errors.append(f"ОДИНАКОВЫЙ {field} у {len(slugs)}: {', '.join(slugs)}")

print(f"карточек в плане: {len(plan)}; полей: {sum(len(v) for v in plan.values())}; ошибок: {len(errors)}")
for e in errors: print("  ✗", e)
sys.exit(1 if errors else 0)
