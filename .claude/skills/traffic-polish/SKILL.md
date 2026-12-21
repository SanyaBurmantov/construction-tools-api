---
name: traffic-polish
description: Rewrite the texts of the gost.by pages that already bring traffic — the products and categories people enter on (Яндекс.Метрика, our counter), search for and click, then the cards those pages link to («Похожие», the size line, «Подходит для») — so that each is useful to the buyer who reads it and clear to a search engine. Writes descriptionShort, descriptionFull, seoTitle and seoDescription from the card's own data (name, brand, specs, old text, photo, category path), filled in from the manufacturer where the supplier gave too little, records a before/after and re-measures. Use for /traffic-polish, «товары из Метрики», «посмотри страницы входа», «причеши популярные карточки», «подними то, что уже приносит трафик», «переделай и похожие товары тоже».
---

# /traffic-polish — rewrite what already ranks

**The point** (owner, 2026-12-05 and 2026-12-14): a page with a click is already
in the index and in the results — «их можно ещё выше поднять». Its text is
rewritten, by Claude or another AI, from what we know about the item — the
photo, the brand, the specs, the old description, where it sits in the
catalogue, what it is used for — so that it is **the most useful page for the
person who reads it, and a clear one for the search engine**. Nothing more
elaborate than that: pick the cards, give the writer each card's data, check,
publish, measure.

Arguments (all optional): `N` — cards to write (default **30**), `DAYS` —
the signal window (default 30). Steps 1–4 are read-only; step 5 writes to
prod and needs the owner's «да» for this run (memory `deploy-rules`).

Scripts: `SK=.claude/skills/traffic-polish/scripts` (`gost.sh`, the admin API
over HTTPS with `GOST_ADMIN_LOGIN` / `GOST_ADMIN_PASS` from the user's
settings env — never the repo, never a command line) and
`H=.claude/skills/claude-edit-products/scripts/https` (export, check, apply —
the same tools every product rewrite uses). `W` = the session scratchpad.

## 1. Pick the cards (read-only)

```sh
$SK/gost.sh signals ${DAYS:-30}  > $W/signals.json     # Метрика + our counter + search journal + «Популярное»
$SK/gost.sh cards 30 ${DAYS:-30} > $W/ranked.json      # entry pages ranked, products and categories
$SK/gost.sh neighbours <winner-slug>… > $W/neighbours.json
GSC_MEMORY=<gsc-service-account memory file> node $H/gsc-pages.mjs 28 $W/gsc.json   # Google queries per URL
```

The signals, and what each is worth (`analytics.md`): **Метрика** entry
pages — the page that ranked, read with robots and consent-gated, so 2–3×
under ours; **our counter** — everyone, no referrer; the **search journal** —
what people type (often a bare article: «4932471309») and which card they
pick; **«Популярное»** — orders ×5, cart ×3, search clicks ×2, visits ×1.
`cards` merges them and drops the service pages.

Fill the run's `N` cards in this order, and write each one's reason:

1. **Winners** — the products of `ranked.json`. Entry pages come in three
   windows (both counters' `periods`, owner 2026-12-15): **today's** first,
   then the **week's**, then 30 days — each row's `window` says which. A run
   a day takes today's; the week catches a day that was skipped. Cards
   people opened from our own pages count too: `from` names the listing
   (`own.transitions` in `signals`) — that listing's first screen is the
   place to look next.
2. **Their neighbours** — the cards a winner's page links to: the size line
   in the buy box first (it prints the siblings' names on the winner itself),
   then «Похожие», then «Подходит для» / «Аксессуары»; at most 12 per winner,
   in stock and most fields missing first.
3. **The first screen of the entry categories** — `GET
   /products?categorySlug=<slug>&limit=30` is in the default order
   (`listingRank`), i.e. what a visitor from that category sees first; Google
   impressions (`gsc.json`) break the ties.

Metrika's list is short — 15 rows on 14.12, seven of them products already
written. **If 1–2 do not fill `N`, say so and how 3 filled it** before
publishing; don't silently swap the signal.

```sh
# $W/list.txt — one card per line: «slug<TAB>why», in the order above
#   kompressometr-…	Метрика: 9 входов
#   golovka-11-…	соседи golovka-12-…: размерная сетка
node $H/export.js list $W/list.txt $W/gsc.json $W/cards.json    # or «-» for no GSC file
```

`cards.json` is the writer's input and the **rollback**. Each card has
`name`, `brand`, `sku`, `categoryTrail` («Оснастка › Буры › SDS-plus»),
`specs` (paperwork removed), the live texts (`supplierShort`,
`supplierDescription`, `oldSeoTitle`, `oldSeoDescription`), up to three
`photos`, `locked` / `aiFields`, `stock`, `why` and, if Google shows it,
`google.queries`. Unlike the other export modes `list` keeps cards that were
already written: this skill reviews them too.

**Category pages** from `ranked.json` are their own work (section 3).

## 2. Write (read-only until step 5)

**The brief is [WRITING.md](../claude-edit-products/WRITING.md)** — what a
useful card is, where the facts come from, the four fields and their limits.
The run adds only this:

- **From what.** The card's own data above. The photo: download one into `$W`
  and look when the name and specs leave the form unclear (shank, drive, what
  lies in the case) — it shows the form, not the contents of the set. The
  category path says what the buyer is choosing between.
- **Where the supplier gave too little, the manufacturer fills it in**
  (owner, 2026-12-14): a card without the specs this kind is chosen by
  (drive, working length, power, material, standard), an unclear set, an
  unclear compatibility — find the exact article in the manufacturer's
  catalogue, manual or spec sheet (WRITING.md §1–2) and use what it confirms.
  Record each such fact in `$W/manufacturer.json` — `[{id, url, checkedAt,
  specs: {name: value}, kit?, note?, photo?}]`. Since 21.12 the facts also go
  into the spec **table**: `gost.sh post admin/products/<id>/specifications
  '{"specs":[{name,value}]}'` adds only the keys the card lacks (a supplier's
  value is never overwritten), through the parser's own path, so the facets
  see them. A card without photos gets the manufacturer's: `photo` is a direct
  https link to the picture of **this** article on the manufacturer's site,
  posted to `admin/products/<id>/images` `{url}`; the worker's mirror copies
  it into S3. Both survive the re-parse (`admin/product-gap-fill.service.ts`).
  A card where nothing official was found is written from its own data, and
  the report says so. Whole gap lists: `gost.sh get 'admin/data-quality/gaps?kind=images|specs|descriptions&stock=in_stock'`.
- **For which query.** `google.queries` of this URL first, then the search
  journal's queries that led to it, then the way the kind is searched (name,
  article, size, task). The first paragraph answers the main query.
- **Rewrite or keep, field by field.** A weak field is rewritten even when
  filled: supplier text repeating the name or the spec table, the same text in
  both descriptions, a title equal to the name. A good field is **kept**:
  copy its exported value unchanged — the checker skips it and `apply.js` does
  not send it. A field an admin wrote (`locked` and not in `aiFields`) is kept
  unless it is plainly wrong; say why in the report if not.
- **Size families.** Siblings differ by their numbers, so each gets a text from
  its own data — what this size is for, how it differs from the next — not
  one text with the article swapped (WRITING.md §5). Write the family in the
  same run; a sibling that cannot be written honestly is skipped and listed —
  a gap is better than an invented text.
- **A «набор» is not the item.** Count in the right case («19 предметов»), the
  size range verbatim from the name, the drive, no claim about one size.
- **«Подходит для»** is built from the supplier's claim and our text cannot
  erase it: never write «подходит для …» a tool the card's own data does not
  name.
- **The name** is not part of the write. A broken one (quotes, «шмс», a
  supplier's offer label instead of the item) goes into the report; renaming
  it is a separate `gost.sh patch` on the owner's word — never the slug, and a
  size family is renamed whole or not at all (`products/relations/variants.ts`
  groups by brand + the name with sizes and article masked).

Output: `$W/texts.json` — `[{id, descriptionShort, descriptionFull, seoTitle,
seoDescription}]`, all four fields per card. Up to ~30 cards Claude writes
itself; more — one writer subagent in parts of 20 (`/claude-edit-products`:
one writer, not a swarm); another AI (`delegate.mjs`, e.g. Codex) on the
owner's word, with `WRITING.md`, `cards.json` and the exact JSON format as its
brief. **Always validate Codex batches with the same `check.ts`** (never a
stripped validator without uniqueness or the stock-phrase list) and **deduplicate
slugs across batches before assigning** — parent and child category listings
overlap (`GET /products?categorySlug=X` includes descendants, which caused 37
cards to be written twice on 16.12).

## 3. Category pages

Written through `PATCH /admin/categories/:id` (`name`, `description`,
`seoTitle`, `seoDescription`; the PATCH locks what it changes):

- **`description`** — plain text in paragraphs: the first (150–260 characters)
  is the intro under the heading (clamped at ~180 characters, so the direct
  answer goes there), the whole goes under the grid on page 1. No HTML, no
  links. Name what is inside (kinds, sizes, standards, brands), who buys it,
  what to check when choosing; 500–1500 characters in 2–4 paragraphs.
- **`seoDescription`** — 120–160 characters ending «Доставка по Беларуси,
  оплата по безналу для организаций.» (or «Оплата по безналу для организаций.»
  when space is needed for key params). A value equal to the name counts as
  empty (`utils/category-seo.ts`).
- **`seoTitle`** — the template «<Название> купить в Беларуси — цены | Gost.by»
  already beats a bare name; write one only when it says more (a standard, a
  size range, the main brands). Because `CatalogView.vue` drops the template's
  «купить в Беларуси — цены» whenever `seoTitle` is filled, **keep commercial
  intent inside a custom `seoTitle`** (e.g. «<Раздел> купить в Беларуси: <бренды
  или размеры>», 15–70 characters, without «| Gost.by» or «в Минске»). Validate
  category texts with `.claude/skills/google-top-categories/scripts/check.ts`.
- **`name`** — the searched wording wins («Головки торцовые» → «Торцевые
  головки»); the URL does not move. Check `parser/categories/taxonomy-merges.ts`
  first: a department that exists twice wants a merge, not two texts.
- Nothing with a count of 0 may be listed — if you see one, it is a bug, not a
  text task.

## 4. Check (read-only)

```sh
(cd backend && TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node"}' \
  npx ts-node --transpile-only ../$H/check.ts $W/cards.json $W/texts.json --brief)
```

Manufacturer facts are numbers the card's data lacks, so the checker would
flag them: check against `$W/check-cards.json` — a copy of `cards.json` with
the `manufacturer.json` specs merged into `specs` — and keep `cards.json`
untouched for `apply.js` and the rollback.

Every fail fixed, every warning read: a number or code of **this** card that
its data lacks is removed; correct general knowledge stays (on 06.12 it caught
«F-4061» where the card said `F-4063`). Then by eye: two siblings side by
side — would a buyer tell them apart in the search results? — and identical
titles inside the batch (three «Шуруп-глухарь 8х80 DIN 571» differing only by
pack all got one title on 06.12: the pack belongs in the title).

## 5. Publish (owner's «да» for this run)

1. **AI queue.** Check every page of `GET admin/ai/tasks` (`$SK/gost.sh get
   'admin/ai/tasks?entity=PRODUCT&page=1'`): a queued task ignores `lockedFields` and would
   overwrite the new text. Resolve it for these ids first.
2. **One card**: `node $H/apply.js $W/cards.json $W/texts.json --only=1`, open
   `https://gost.by/product/<slug>` (title, meta description, both texts).
3. **The rest**: `node $H/apply.js $W/cards.json $W/texts.json`. It sends only
   the changed fields (the PATCH locks them against the re-parse), skips a card
   written since the export, and flags the written fields «изменено ИИ».
4. **Categories**: `$SK/gost.sh patch admin/categories/<id> $W/cat-<id>.json`
   with only the fields that change.
5. Compare a few with `https://gost.by/api/products/<slug>`; allow for the page
   cache. IndexNow and the sitemap's `lastmod` fire by themselves.

**Rollback**: `node $H/apply.js $W/cards.json $W/rollback.json --rollback`
(the format is in `/claude-edit-products` step 7).

## 6. Push — the levers we have

- **`listingRank`** is not settable: photo 2 + description 1 (hourly), so the
  text pass is the push. A photoless winner is reported, not faked — product
  photos come from suppliers; the route is another supplier's offer for the
  same product (`catalog-identity.md`).
- **Hand-picked blocks** (`PUT /admin/storefront`, `headerCategories`,
  `popularProducts`): the header strip and «Выбирают покупатели» — the
  strongest internal links we control. Put the winners there.
- **Internal links**: the winner named in its category's description, the
  category in a `/spravochnik` article (`articles.md`).
- **Facets** (`PATCH /admin/specifications/:id/filterable`): the deciding spec
  of the department puts its cards on filtered listings. Only within the run's
  categories.
- The recommendation blocks are precomputed in the worker and re-read a
  product when its text changes: look at «Похожие» again in hours, not on the
  next request (`recommendations.md`). An empty «Похожие» is reported, not
  filled — relevance beats a full row.

## 7. Record and re-measure

Into `ai-pilot/traffic-polish-<date>/`, committed: `signals.json`,
`ranked.json`, `neighbours.json`, `list.txt`, `cards.json` (the before),
`final.json` (what was written), `rollback.json`, `manufacturer.json`, the
category patches and a
`README.md` with the report. A re-measure date 2–3 weeks out in `ToDo.md`.

Re-measure with `/seo-measure` (Search Console: impressions, clicks, CTR,
position for the same URLs over equal periods) and `gost.sh signals` (entry
visits per page). Keep product pages, category pages and neighbours apart;
with a few impressions per URL compare the group, not single pages. A contact
click is intent only; cart and checkout miss the offline buyers.

## Don't

- Don't touch the slug, price, status or category of a page that brings
  traffic — the position is the asset.
- Don't widen the run into the catalogue — that is `/claude-edit-products`.
- Don't write what the card's data or the manufacturer's document does not
  say, and never «поставщик», «уточняйте», a made-up country, stock or kit.
- Don't count keyword repeats — write the way the buyer searches, naturally.

## Report

Per card: why it was picked, what was weak, which fields were written and
which kept, what the manufacturer added (with the link) or that nothing
official was found, what was left (no photo, a broken name, an unclear set).
Then: cards with all four fields written vs partly, how many were filled in
from the manufacturer, the neighbourhoods done and left (by block — the
leftover is the next run's queue), the categories written, the levers used,
three URLs to look at, and the re-measure date.
