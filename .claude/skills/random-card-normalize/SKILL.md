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
2. **Shown in Google, not clicked** (`gsc`) — the cheapest SEO there is: the page already has an
   index entry and a position, and the title and snippet decide the click. `gsc-pages.mjs 28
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

Check `GET admin/ai/tasks` before the write: a queued DeepSeek task ignores `aiLockedFields`
(all 25 were cancelled on 2026-12-10).

## The goal per selection (goes into the brief)

**Advertised** — name the item the way the ad queries do (`content/ads/semantics-*.md`, grep the
card's kind and brand): in the first phrase of descriptionShort, at the start of seoTitle, in
seoDescription — «Круг отрезной по металлу 125 мм», «Бур SDS-plus по бетону», «Болт DIN 933 A2
М6х16». The buyer's synonym once when true of this card («болгарка» for УШМ, «шарошка» for
борфреза, «нержавейка»). Query details («по металлу», «на липучке», «A2/A4», a diameter) only when
the card's data says so. Never from the queries: «купить», «цена», «рб», «оптом», «прайс»,
«официальный», «импортёр», «поставщик».

**Google, not clicked** — the title and the snippet are the job. seoTitle: kind + brand +
article/model exactly as in the data + main figure — people search by article («licota 30133»,
«fiskars premium 1058937», «ka7011»); a query that matches the data — its wording once; a query
that names something the data does not (another car make, a phone number, «а это?») is ignored.
seoDescription: what it is, two figures, what makes the click (kit, size, what it fits).

**Core** — the item named as buyers search for it: kind + brand + model + main figure.

## Report

Written / skipped per field (why), uniqueness median and minimum, the WARN lines kept and why, the
claims corrected against the data, three slugs to look at. Keep `cards.json`, `final.json`,
`report.json`, `rollback.json`, the brief and a README in `ai-pilot/random-card-normalize-<date>/`,
commit them, and for the `gsc` selection put the re-measure date (≈ 4 weeks) in `ToDo.md`.
**Rollback** = `node $H/apply.js cards.json rollback.json --rollback`.
