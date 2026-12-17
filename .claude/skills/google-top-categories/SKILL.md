---
name: google-top-categories
description: Rewrite the category pages of gost.by that Google already shows in its top 20 (Search Console, average position ≤ 20 over 28 days) — description, seoDescription and, where it says more than the template, seoTitle — written by Claude from what the category holds (its products, subcategories, brands) and the queries it is shown for, checked with the site's validator, written through the admin API with a rollback and a re-measure date. Advertised branches are left out unless asked. Use for /google-top-categories, «категории из топ-20 Google», «улучши разделы, которые уже показываются».
---

# /google-top-categories — category pages already in Google's top 20

The twin of `/google-top-products` (read it — the run is the same, only the
page is a category). Arguments: `MIN MAX` by impressions over 28 days
(15.12: ≥ 10 — 54 categories, ≥ 5 — 155); `--exclude=REGEX` on the slug;
`--advertised` to include the advertised branches. Steps 1–2 are
read-only; step 3 writes to prod on the owner's «да» for the run.

`SK=.claude/skills/google-top-categories/scripts`,
`GT=.claude/skills/google-top-products/scripts`, `W` = the session
scratchpad; credentials as there.

## 1. Pick (read-only)

```sh
GSC_MEMORY=<memory>/gsc-service-account.md node $GT/gsc-top.mjs category MIN MAX $W
node $SK/export.js $W/list.txt $W/gsc.json $W/cards.json [--advertised]
```

`export.js` skips hidden and empty categories and, by default, anything under
`content/ads/advertised-categories.txt` (owner, 2026-12-15: «категории ведь
рекламируются»). Each card: `path`, `productCount`, `children` (with
counts), `brands`, `productNames` (up to 300, storefront order — **the
source of facts**), `old` (the live texts — the rollback), `google`
(figures and queries).

**Every visible parent category already has a text** (12.11, 02–03.12,
`ai-pilot/category-texts-*`), so this is a review: rewrite a text that does
not answer the page's queries, names what the category does not hold, or
is a DeepSeek/supplier template; keep a good one (copy its `old` value).
Before writing a category that exists twice in the tree, check
`parser/categories/taxonomy-merges.ts` — a department split in two wants a
merge, not two texts. A count of 0 is a bug to report, not a text.
Don't write the б/у СТО pages (`podemniki-dlya-sto-b-u`,
`oprokidyvatel-avto`, `b-u-oborudovanie-dlya-avtoservisa`) — written by hand
14.12 and measured separately.

## 2. Write

`$W/texts.json` — `[{id, description, seoDescription, seoTitle?}]`:

- **`description`** — 500–1500 characters, 2–4 paragraphs, plain text (no
  HTML, no links). The first paragraph, 150–260 characters, is the intro
  under the heading (clamped at ~180 on screen): name the category the way
  it is searched and what is inside — the main kinds, sizes, standards. The
  rest goes under the grid on page 1: how to choose, who buys what, what
  to check (drive, standard, compatibility). Numbers and brands only from
  `productNames`, `children`, `brands`.
- **`seoDescription`** — 120–160 characters ending «Доставка по Беларуси,
  оплата по безналу для организаций.» (or «Оплата по безналу для
  организаций.» when space is short).
- **`seoTitle`** — only when it says more than the template «<Название>
  купить в Беларуси — цены | Gost.by» (a standard, a size range, the main
  brands); 15–70 characters, without «| Gost.by» (the template adds the brand
  suffix automatically). **Important:** `CatalogView.vue` drops the template's
  «купить в Беларуси — цены» whenever `seoTitle` is filled, so a custom
  `seoTitle` **must keep commercial intent** («купить в Беларуси», «купить»,
  «цены») — e.g. «Аккумуляторные лобзики купить в Беларуси: MAKITA, WORTEX» —
  otherwise the category turns informational and loses commercial queries. Don't
  narrow geo to «в Минске» (the shop delivers across Belarus).
- **`name`** — not in this run; a rename («Головки торцовые» → «Торцевые
  головки») is its own decision (`PATCH`, the URL stays).

```sh
(cd backend && TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node"}' \
  npx ts-node --transpile-only ../$SK/check.ts $W/cards.json $W/texts.json)
```

Fix every FAIL (the stop list: «позволяет», «лучше», «надёжный», «удобство»,
«являет», «данный», «широкий ассортимент», «в нашем каталоге»…; numbers
written «25,32» read as a fraction; mixed alphabets are refused). Read every
WARN: a number or Latin word not among the category's names is removed
unless it is correct general knowledge of the kind; a `seoTitle` warning
means commercial intent («купить в Беларуси» / «цены») is missing and will
not be added by the template.

**Working with Codex (`delegate.mjs`):** never use ad-hoc Python validators
without the stop list and first-paragraph check — always validate Codex's
output with this `check.ts`, keep the 500–1500 / 150–260 intro rules, and
deduplicate slugs across waves before handing out batches.

## 3. Publish

```sh
node $SK/apply.js $W/cards.json $W/texts.json --only=1   # open https://gost.by/catalog/<slug>: intro, text under the grid, <title>, meta
node $SK/apply.js $W/cards.json $W/texts.json
```

Only changed fields are sent; a category edited since the export is skipped.
`Category` has no AI flag — the record below is the only trace, and a
category AI task would overwrite these texts: exclude these ids from one.
The page cache refreshes by itself.

## 4. Record

`ai-pilot/google-top-categories-<date>/`: `list.txt`, `cards.json` (the
before and the Google baseline), `final.json`, `rollback.json`
(`[{id, description: old.description, seoTitle: old.seoTitle,
seoDescription: old.seoDescription}]`), `README.md`. A row in `ToDo.md` § 2
three weeks out; commit and push `master`.
**Rollback**: `node $SK/apply.js cards.json rollback.json --rollback`.
