---
name: random-card-normalize
description: Normalize 100 random product cards on gost.by with Claude itself — by default only in the categories we advertise (content/ads/advertised-categories.txt), in stock, worded on the ad keywords (content/ads/semantics-*.md) — rewrite descriptionShort, descriptionFull, seoTitle and seoDescription from the card's facts so the card reads easily and looks tidy (short paragraphs, a list of the key figures), with a searchable SEO title/description; check with the site's validators, write through the admin PATCH with a rollback, and flag every field as changed by AI («изменено ИИ»). Use when asked to "/random-card-normalize", «нормализуй 100 рандомных карточек», «причеши карточки», «сделай карточки красивыми и под SEO».
---

# /random-card-normalize — 100 random cards: SEO, readability, looks

**Where: the categories we advertise** (owner, 2026-12-03 — the ad clicks
land there, so those cards go first). The list is
`content/ads/advertised-categories.txt` (`Category.pathKey` prefixes, one a
line), the queries they are advertised on — `content/ads/semantics-*.md`
(the newest). The owner sends a new semantics file when the ads change:
save it next to the old one and update the list.

Arguments (all optional): `N` (default **100**); scope — pathKey prefixes,
comma-separated (default: the whole advertised list; one branch, e.g.
`krepezh/nerzhaveyushchii-krepezh`, to work through it; `all` = the whole
catalogue); a seed (default: today's date — a rerun picks other cards).
Cards **in stock** only (`stockStatus = in_stock`): an ad visitor who lands
on «нет в наличии» is lost anyway.

This is the run of `/claude-edit-products` with a fixed goal: all **four**
text fields, a layout for reading, and the AI flag. It uses that skill's
scripts — **read `.claude/skills/claude-edit-products/SKILL.md` first** (the
checks, the detector, the rollback and the lessons are there, not repeated
here). `SK=.claude/skills/claude-edit-products/scripts`, `W` = the session
scratchpad.

- **One writer**, parts of 20 — never a swarm (memory `feedback-scope-and-agents`).
- **Writing to prod needs the owner's «да» for this run**; steps 1–4 are read-only.
- Only text fields: never the name, slug, price, status, category or brand.

## Run

```sh
ROOT=${SCOPE:-$(paste -sd, content/ads/advertised-categories.txt)}       # SCOPE=all → ROOT=''
$SK/cep.sh export ${N:-100} "$ROOT" $(date +%F) $W/cards.json in_stock   # 1 read-only; also the rollback
#   2  brief: $W/RULES.md = PRODUCT_BASE_RULES + the kind guides (backend/src/ai/ai-templates.ts)
#      + «Card layout» and «Ad keywords» below + each card's keyword group (by its categoryPath / type)
#   3  one writer subagent → $W/out-1.json … out-5.json, [{id, descriptionShort, descriptionFull, seoTitle, seoDescription}]
$SK/cep.sh check $W/cards.json $W/texts.json > $W/report.json      # 4 read-only (texts = parts joined)
#   5  one fix pass on fail/humanize, re-check, keep the best passing version per field → $W/final.json
$SK/cep.sh apply   $W/final.json                                   # 6 writes («да»)
$SK/cep.sh mark    $W/final.json                                   # 7 the AI flag — always, right after apply
$SK/cep.sh dequeue $W/final.json '%'                               # 8 off every queued AI task
$SK/cep.sh cleanup                                                 # 9
```

Export skips cards whose descriptions an admin or the AI already wrote, and
cards whose SEO an admin set. A field that still fails after the fix pass is
left out of `final.json` for that card (the old text stays) — say so in the report.

**Step 7 is the flag.** `mark` puts every written field into
`Product.aiLockedFields` = «изменено ИИ» in the admin: «Карточек с
ИИ-текстами» in `/admin/plans` counts the card, the assistant's autopilot and
the «ИИ не писал поле» filter skip it, the re-parse keeps its hands off. The
apply alone leaves only `lockedFields`, which AI tasks ignore. Without SSH the
flag goes over HTTPS instead: `POST /admin/products/ai-fields
{"ids":[…],"fields":[…]}` (ADMIN; name only the fields you wrote). **Step 8**
matters as much: a queued DeepSeek task ignores `aiLockedFields` and would
overwrite the text once the balance is refilled.

## Card layout (what «readable and tidy» means)

The storefront shows `descriptionShort` under the price (cut after ~260
characters behind «Подробнее») and `descriptionFull` in the «Описание» tab as
plain text with `white-space: pre-line` — a line break is a line break, a blank
line is a paragraph gap. No HTML, no Markdown (`#`, `**`, backticks and `<>`
are refused by the validator); list lines start with «— ».

- **descriptionShort** — 1–2 sentences, 100–250 characters: what it is, for
  what, and this card's main figure (size, pack, power). It is what a buyer
  reads first — no lists.
- **descriptionFull** — by the amount of data:
  1. an opening paragraph, 1–2 sentences: what it is and this card's size/pack;
  2. when the card has **three or more** figures that matter to a buyer — a
     list of 3–6 lines, one figure each, «— Рабочее давление: 8 бар»; not the
     whole spec table (the «Характеристики» tab has it) — only what someone
     choosing between two cards looks at;
  3. one or two short paragraphs: the kit contents, what it fits, material and
     coating — only what the data says;
  paragraphs ≤ 3 sentences / ~350 characters, separated by a blank line
  (`\n\n`); list lines by a single `\n`. A thin card (few facts) gets one honest
  paragraph and no list — never filler.
- **seoTitle** — ≤ 70 characters: type + brand + model/series + the main
  figure, as a buyer types it in search («Перфоратор Makita HR2470 780 Вт SDS-plus»).
  No «купить», no «| Gost.by» (the site adds its own suffix).
- **seoDescription** — 120–160 characters: what it is and two concrete
  figures, ending «Доставка по Беларуси, оплата по безналу для организаций.»
  (the validator wants «безнал»).

All the writing rules of `/claude-edit-products` step 3 hold: facts only from
the card (every number and Latin code must be in its data), own words (no 4+
content words in a row from the supplier text), the first phrase names **this**
card's size, no stock phrases, no invented use, nothing about the data itself
(«поставщик не указал», «уточняйте») — the word «поставщик» never reaches the
storefront.

## Ad keywords (how the semantics is used)

Each card carries `categoryPath`; give the writer, per card, the semantics
group that matches its category or product type (отрезной круг 125 → the
«диски отрезные 125» group, болт DIN 933 A2 → «Болт шестигранный DIN 933
A2», пневмогайковёрт → «Пневмогайковерты»), plus the brand's lines when the
brand has its own («оснастка makita», «расходники bosch»).

- **Name the thing the way the queries do**, in the first phrase of
  descriptionShort, at the start of seoTitle and in seoDescription: «Круг
  отрезной по металлу 125 мм», «Бур SDS-plus по бетону», «Болт DIN 933 A2
  М6х16, нержавеющая сталь». Use the buyer's synonym once in the description
  when it is the same thing — «болгарка» for УШМ, «шарошка» for борфреза,
  «рапид» for быстросъём, «нержавейка», «расходники/оснастка» — and only
  when it is true of this card.
- Query details become text **only when the card's data says so**:
  «по металлу», «на липучке», «ударная», «магнитная», «A2/A4», «SDS-max»,
  a diameter, a pack size. Latin codes (HVLP, SDS-plus, PH2, AISI 316,
  DIN 933) only as they appear in the card's data — the validator refuses a
  code that is not there.
- **Never from the queries**: «купить», «цена», «рб», «интернет-магазин»,
  «прайс», «официальный», «первый импортёр», «поставщик», «оптом» — they are
  for ads, not facts about the product; and no country of manufacture
  (the validator refuses one not in the data). The B2B angle is already in
  seoDescription's ending (оплата по безналу для организаций); a pack size
  for a company («упаковка 100 шт») says the rest.
- No keyword stuffing: the query phrase once in seoTitle, once in
  seoDescription, once or twice in the description — the text is for a
  purchaser reading it, the search engine sees it the same way.

## Report

Written / not written per field (why), uniqueness and detector medians, how
many cards got a list, three slugs to look at. **Rollback** = the same
`apply` on `[{id, descriptionShort: supplierShort, descriptionFull:
supplierDescription, seoTitle: oldSeoTitle ?? "", seoDescription:
oldSeoDescription ?? ""}]` built from `$W/cards.json` (an empty SEO field
falls back to the name on the storefront); then drop the four fields from
`aiLockedFields`/`lockedFields` if the supplier text should flow again.
Keep `cards.json` + `final.json` in `ai-pilot/random-card-normalize-<date>/`
and commit them.
