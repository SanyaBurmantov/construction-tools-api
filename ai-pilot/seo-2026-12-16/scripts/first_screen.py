"""Аудит первых 30 карточек крупнейших разделов; только публичные GET."""

import json
import re
import sys
import time
import urllib.parse
import urllib.request
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
TEXT_FIELDS = ("descriptionShort", "descriptionFull", "seoTitle", "seoDescription")
FIELDS = (*TEXT_FIELDS, "images")


def missing_fields(card):
    missing = [field for field in TEXT_FIELDS if not (card[field] or "").strip()]
    title = (card["seoTitle"] or "").strip()
    if title and title == card["name"].strip():
        missing.append("seoTitle")
    if not card["images"]:
        missing.append("images")
    return [field for field in FIELDS if field in missing]


def family_key(card):
    brand = (card["brand"] or {}).get("name", "").strip()
    masked_name = re.sub(r"\d+(?:[.,]\d+)?", "#", card["name"])
    return brand, masked_name


def audit_category(category, cards):
    counts = dict.fromkeys(FIELDS, 0)
    families = defaultdict(list)
    ranked = []
    complete = too_long = identical = 0
    for card in cards:
        # Отсутствие поля в контракте API — ошибка чтения, а не пустое поле.
        for field in (*FIELDS, "slug", "name", "brand"):
            if field not in card:
                raise ValueError(f"API field missing: {field}")
        missing = missing_fields(card)
        for field in missing:
            counts[field] += 1
        complete += not any(field in missing for field in TEXT_FIELDS)
        short = card["descriptionShort"] or ""
        full = card["descriptionFull"] or ""
        too_long += len(short) > 260
        # Два пустых описания уже учтены как дыры, а не как копия текста.
        identical += bool(short.strip()) and short == full
        families[family_key(card)].append(card)
        ranked.append({"slug": card["slug"], "name": card["name"],
                       "missingFields": missing})
    groups = [
        {"brand": brand, "maskedName": masked, "count": len(members),
         "sampleName": members[0]["name"],
         "slugs": [card["slug"] for card in members]}
        for (brand, masked), members in families.items() if len(members) >= 2
    ]
    return {
        **category,
        "cardsRead": len(cards),
        "missing": counts,
        "totalMissingFields": sum(counts.values()),
        "cardsWithAllFourTextFields": complete,
        "descriptionShortOver260": too_long,
        "descriptionShortEqualsFull": identical,
        "families": sorted(groups, key=lambda group: -group["count"]),
        "worstCards": sorted(ranked, key=lambda card: -len(card["missingFields"]))[:5],
    }


def main():
    categories = json.loads((ROOT / "categories-flat.json").read_text())
    selected = sorted((c for c in categories if c["level"] >= 1),
                      key=lambda c: -c["count"])[:20]
    results = []
    unique_cards = {}
    started = datetime.now(timezone.utc).isoformat()
    for index, category in enumerate(selected):
        if index:
            time.sleep(0.3)
        query = urllib.parse.urlencode({"categorySlug": category["slug"], "limit": 30})
        request = urllib.request.Request(
            f"https://gost.by/api/products?{query}",
            headers={"User-Agent": "GostCatalogAudit/1.0", "Accept": "application/json"},
            method="GET",
        )
        try:
            with urllib.request.urlopen(request, timeout=45) as response:
                payload = json.load(response)
            cards = payload["data"]
            if not isinstance(cards, list) or not 0 < len(cards) <= 30:
                raise ValueError("Invalid first-screen data")
            results.append(audit_category(category, cards))
        except Exception as error:
            # Текст сетевой ошибки может содержать секретный адрес прокси.
            print(f"Failed: {category['slug']} ({type(error).__name__})", file=sys.stderr)
            return 1
        unique_cards.update((card["slug"], card) for card in cards)
        print(f"{index + 1}/20 {category['slug']}: {len(cards)} cards", flush=True)

    totals = {field: sum(row["missing"][field] for row in results) for field in FIELDS}
    summary = {
        "categoriesRead": len(results),
        "totalCardsRead": sum(row["cardsRead"] for row in results),
        "uniqueCardsRead": len(unique_cards),
        "cardsWithAllFourTextFields": sum(row["cardsWithAllFourTextFields"] for row in results),
        "uniqueCardsWithAllFourTextFields": sum(
            not any(field in missing_fields(card) for field in TEXT_FIELDS)
            for card in unique_cards.values()
        ),
        "missing": totals,
        "totalMissingFields": sum(totals.values()),
        "descriptionShortOver260": sum(row["descriptionShortOver260"] for row in results),
        "descriptionShortEqualsFull": sum(row["descriptionShortEqualsFull"] for row in results),
        "top10SectionsByMissingFields": [
            {key: row[key] for key in ("slug", "name", "cardsRead", "totalMissingFields", "missing")}
            for row in sorted(results, key=lambda row: -row["totalMissingFields"])[:10]
        ],
    }
    report = {
        "startedAt": started,
        "finishedAt": datetime.now(timezone.utc).isoformat(),
        "methodology": {
            "selection": "level >= 1, count descending, first 20; ties keep source order",
            "endpoint": "GET /api/products?categorySlug=<slug>&limit=30; default listingRank order",
            "missingText": "null, empty or whitespace; seoTitle also equals trimmed name",
            "descriptionShortEqualsFull": "exact equality of nonempty text; both empty excluded",
            "family": "brand name + name with integer/decimal numbers replaced by #; case preserved",
            "summaryCounting": "screen appearances, including repeats across sections; unique counts separate",
            "worstCards": "missing fields descending, ties keep listing order",
            "top10Sections": "sum of missing four text fields and images; ties keep selection order",
        },
        "summary": summary,
        "categories": results,
    }
    output = ROOT / "first-screen-audit.json"
    temporary = output.with_suffix(".json.tmp")
    temporary.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    temporary.replace(output)
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
