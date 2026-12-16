---
name: random-card-normalize
description: Normalize product cards on gost.by with Claude itself, picked by where they earn — the advertised categories (content/ads/advertised-categories.txt, worded on the ad keywords in content/ads/semantics-*.md), the pages Google already shows but nobody clicks (Search Console), or random in-stock cards of the core catalogue — rewrite descriptionShort, descriptionFull, seoTitle and seoDescription as an expert seller's advice with a searchable title and snippet, check with the site's validators, write through the admin PATCH with a rollback, and flag every field «изменено ИИ». Use when asked to "/random-card-normalize", «нормализуй N карточек», «причеши карточки», «сделай карточки красивыми и под SEO».
---

# /random-card-normalize — N cards: useful, searchable, tidy

This is `/claude-edit-products` with a fixed goal: all **four** text fields and the AI flag.
**Read `.claude/skills/claude-edit-products/SKILL.md` and its `WRITING.md` first** — how Claude
writes a card (a seller's advice, not the spec table retold), the checks, the HTTPS/SSH scripts, the
rollback. `H=.claude/skills/claude-edit-products/scripts/https`, `W` = the session scratchpad.

Arguments (all optional): `N` (default **100**); the selection (below; default: advertised while
any are left, then `gsc`); a seed (default: today's date). Cards **in stock** only — a visitor who
lands on «нет в наличии» is lost anyway.

- **One writer**, parts of 20, resumed for the next parts — never a swarm.
- **Writing to prod needs the owner's «да» for this run**; the steps before it are read-only.
- Only the four text fields: never the name, slug, price, status, category or brand.

## Which cards (what each selection is worth)

1. **Advertised categories** (`export.js sections`, the slugs of
   `content/ads/advertised-categories.txt`'s branches) — the ad clicks land there. **On 2026-12-10
   their free in-stock cards ran out** (≈ 400 written 09–10.12; «Нержавеющий крепеж» was done
   earlier); new ones appear only as suppliers add products — check with a small export first.
2. **Shown in Google, not clicked** (`gsc`) — review the query and the landing page together.
   A few impressions without clicks are weak evidence. `gsc-pages.mjs 28
   $W/gsc.json` (Search Console, product pages and page × query rows; `GSC_MEMORY` = the
   gsc-service-account memory file), then `export.js gsc N $W/gsc.json $W/cards.json` — average
   position ≤ 20, ≥ 2 impressions and no click, most impressions first. On 10.12: 2 373 such pages
   of 9 112 shown; 855 looked at for 500 free in-stock ones. Every card keeps its `google` figures —
   the baseline for the re-measure.
3. **Core catalogue, random** (`export.js core N SEED OUT [exclude-slugs]`, ≤ 3 per category) — the
   long tail; worth least. Not the non-core roots (cosmetics, household, garden…).

Not worth it: random cards across 95 k in-stock products (at 500 a day — half a year, and most
pages are never opened), out-of-stock cards.

## Run

```sh
node $H/export.js gsc 500 $W/gsc.json $W/cards.json                 # 1 read-only; also the rollback
#   2  brief: $W/RULES.md = claude-edit-products/WRITING.md + the selection's goal (below)
#   3  one writer → $W/parts/out-NN.json; cut parts as the export grows
(cd backend && TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node"}' \
  npx ts-node --transpile-only ../$H/check.ts $W/cards.json $W/texts.json --brief)   # 4
node $H/apply.js $W/cards.json $W/texts.json                         # 5 writes + «изменено ИИ», batches of ~100
```

Follow the product workflow for validation, queue checks and verification before and after the write.

## The goal per selection (goes into the brief)

Use [WRITING.md](../claude-edit-products/WRITING.md) for all four fields. For advertised
categories, look up the product type and brand in `content/ads/semantics-*.md`. For Google,
use this URL’s queries. Choose natural wording that matches the actual item. Ignore unrelated
models, phone numbers and unsupported claims. Use synonyms such as «болгарка» for УШМ when
they make the choice clearer. For the core catalogue use the product’s own terminology.

## Report

Written / skipped per field (why), uniqueness median and minimum, the WARN lines kept and why, the
claims corrected against the data, three slugs to look at. Keep `cards.json`, `final.json`,
`report.json`, `rollback.json`, the brief and a README in `ai-pilot/random-card-normalize-<date>/`,
commit them, and for the `gsc` selection put the re-measure date (≈ 4 weeks) in `ToDo.md`.
**Rollback** = `node $H/apply.js cards.json rollback.json --rollback`.
