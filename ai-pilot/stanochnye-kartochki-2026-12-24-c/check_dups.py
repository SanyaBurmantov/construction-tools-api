#!/usr/bin/env python3
"""Verify completeness, duplicate sentences, template similarity, and forbidden phrases."""
import json, pathlib, re, sys, collections

def sentences(text):
    parts = re.split(r'(?<=[.!?])\s+|\n+', text or '')
    out = []
    for p in parts:
        s = re.sub(r'\s+', ' ', p.strip().lower())
        if len(s) < 35:
            continue
        if s in ("оплата по безналу для организаций.", "доставка по беларуси, оплата по безналу для организаций."):
            continue
        out.append(s)
    return out

def shingles(text, k=4):
    # Replace digits so template-swapped numbers still get caught!
    words = re.findall(r'[а-яёa-z]+', (text or '').lower())
    if len(words) < k:
        return set()
    return {tuple(words[i:i+k]) for i in range(len(words) - k + 1)}

def main():
    if len(sys.argv) < 3:
        print("usage: check_dups.py CARDS.json OUT.json [SKIPPED.json]")
        sys.exit(2)
    cards = json.loads(pathlib.Path(sys.argv[1]).read_text())
    out = json.loads(pathlib.Path(sys.argv[2]).read_text())
    skipped = json.loads(pathlib.Path(sys.argv[3]).read_text()) if len(sys.argv) > 3 and pathlib.Path(sys.argv[3]).exists() else []

    card_ids = {c["id"] for c in cards}
    out_ids = [o["id"] for o in out]
    skip_ids = [s["id"] for s in skipped]

    dup_out = [k for k, v in collections.Counter(out_ids).items() if v > 1]
    missing = card_ids - set(out_ids) - set(skip_ids)
    extra = (set(out_ids) | set(skip_ids)) - card_ids
    overlap = set(out_ids) & set(skip_ids)

    sent_map = collections.defaultdict(list)
    bad_words = []
    FORBIDDEN = re.compile(r'(?:китайск|дёшево|дешево|дешевле|выгодн|в\s+наличии\s+\d+\s*шт|руб\.|byn|гаранти[яию]|срок(?:и|а)?\s+поставк)', re.I)
    sh_list = []
    for o in out:
        slug = o.get("slug", o["id"])
        for f in ("descriptionShort", "descriptionFull", "seoTitle", "seoDescription"):
            txt = o.get(f, "")
            m = FORBIDDEN.search(txt)
            if m:
                bad_words.append((slug, f, m.group(0)))
            if f in ("descriptionShort", "descriptionFull"):
                for s in sentences(txt):
                    sent_map[s].append(slug)
        sh_list.append((slug, shingles(o.get("descriptionFull", ""), 4)))

    dups = {s: slugs for s, slugs in sent_map.items() if len(set(slugs)) > 1}

    # Detect template skeletons: pairs with >= 22% 4-gram Jaccard similarity (ignoring numbers)
    template_pairs = []
    for i in range(len(sh_list)):
        s1, g1 = sh_list[i]
        if not g1: continue
        for j in range(i + 1, len(sh_list)):
            s2, g2 = sh_list[j]
            if not g2: continue
            inter = len(g1 & g2)
            union = len(g1 | g2)
            sim = inter / union if union else 0
            if sim >= 0.22:
                template_pairs.append((round(sim, 2), s1, s2))
    template_pairs.sort(reverse=True)

    print(json.dumps({
        "cards": len(cards),
        "written": len(out),
        "skipped": len(skipped),
        "dup_ids": len(dup_out),
        "missing_ids": len(missing),
        "extra_ids": len(extra),
        "overlap_written_skipped": len(overlap),
        "forbidden_hits": bad_words[:15],
        "dup_sentences_count": len(dups),
        "dup_sentences_sample": [{"sentence": k, "slugs": sorted(set(v))} for k, v in list(dups.items())[:10]],
        "template_pairs_count": len(template_pairs),
        "template_pairs_top": template_pairs[:10],
    }, ensure_ascii=False, indent=2))
    if dup_out or missing or extra or overlap or bad_words or dups or template_pairs:
        sys.exit(1)

if __name__ == "__main__":
    main()
