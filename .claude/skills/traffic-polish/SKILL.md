---
name: traffic-polish
description: Take the pages that already bring traffic on gost.by — entry pages and the products people click, search for and buy — and make them the best pages on the site: the name (it is also the <title>), the four text fields, the characteristics a buyer chooses by, the photos, then push them with the levers we have (listingRank, «Выбирают покупатели», the header strip, internal links, IndexNow) and record a before/after for re-measuring. Use when asked to "/traffic-polish", «посмотри страницы входа», «товары входа приведи к идеальному виду», «улучши то, по чему кликают», «подними то, что уже приносит трафик», «причеши и укрась популярные карточки».
---

# /traffic-polish — polish what already ranks

**Why this before another 1 000 new cards** (owner, 2026-12-05): «если они
привлекли и по ним перешли, значит они в индексе и в выдаче поисковиков, и их
можно ещё выше поднять», «товары, по которым кликают, какими интересуются,
нужно двигать и улучшать + украшать». A page with a click already has what a
new card has to earn — an index entry and a position. Improving it moves that
position; the 50 000th card only hopes for one.

**This is about categories as much as products** (owner, 2026-12-05). The
entry pages mostly *are* categories: on 05.12 the top three were
«Оснастка к электроинструменту» (71 visits), «Нержавеющий крепеж» (66) and
«Пневматическое и гидравлическое оборудование» (24), while the best product
page had 9 — a category page ranks for the whole query family and sends the
visitor on to the cards. So every run covers both, with its own checklist
each (below), and a category is often the better place to spend an hour:
one text, one title, and the whole department behind it.

Arguments (all optional): `N` (default **30**), `DAYS` (default 30), scope
`products` | `categories` | `all` (default all). Steps 1–3 are read-only;
step 4 writes to prod and needs the owner's «да» for that run.

## 1. Who gets the work (read-only)

```sh
SK=.claude/skills/traffic-polish/scripts   # W = the session scratchpad
$SK/gost.sh signals            # both counters, the search journal, «Популярное»
$SK/gost.sh cards ${N:-30} > $W/cards.json   # ranked pages + the state of each card
```

`gost.sh` goes over **HTTPS to the admin API** with an account's session, not
SSH: the box bans our address often enough that `/claude-edit-products`'
`prod.sh` cannot be relied on, and every signal here is an admin endpoint.
Credentials from the user's own settings env — `GOST_ADMIN_LOGIN` /
`GOST_ADMIN_PASS`, never the repo, never a command line. One permission rule
covers the run: `Bash(.claude/skills/traffic-polish/scripts/gost.sh *)`.

Four signals, and what each is worth (see `analytics.md`):

- **Страницы входа, Яндекс.Метрика** (`admin/traffic/metrika`) — the page
  that ranked. Read **with robots** (the people filter hides URL rows) and
  **consent-gated**, so its numbers are 2–3× under ours.
- **Страницы входа, наш счётчик** (`admin/traffic/report`) — everyone, 30
  days; the fuller list, no referrer.
- **Журнал поиска** (`admin/search/report?days=N`) — what they type and which
  card they pick; `zero` is the page we do not have. 05.12: 230 searches, 65%
  with a click, «тележк инстру», «замок врезной», «шпатель», «wd 40», and
  bare articles («4932471309», «rt-iw2900») — people search by code.
- **«Популярное»** (`storefront/popular-products`) — the shop's own interest
  weights: orders ×5, cart ×3, search clicks ×2, visitors ×1.

`cards` merges them (entry visits ×2, views ×1, +1 for a popular product),
drops the service pages (`/cart`, `/login`, `/checkout`, info pages…) and
reads every survivor's card: name, `descriptionShort`/`Full` lengths,
`seoTitle`/`seoDescription`, specs (total and **buyerSpecs** — minus
штрихкод/бренд/вес/код/производитель…), photos, `listingRank`,
`lockedFields`/`aiLockedFields`, price, stock. ~9 s for 12 pages.

**What the first run found (05.12), i.e. what to expect**: the top three
entry pages are categories and all have our text; **every** top product had
`seoTitle` and `seoDescription` empty, so its `<title>` is the bare name;
«Манометр … 9пр.» (5th by views, 67) had an **empty** `descriptionShort` and
3 specs of which **0** mean anything to a buyer; «"третья рука" для шмс
4639,5ID NORDBERG 46H» (7th) is the whole naming problem in one line; WD-40
and «Шуруп-шпилька» had the supplier text **copied into both** description
fields (1 490 and 698 characters twice over); and `lockedFields` was `[]`
everywhere — a re-parse may still rewrite all of it.

## 2. What «идеальный вид» means

## 2a. Products

**The name is the title.** With no `seoTitle` the product page renders
`<name> | Gost.by` and the meta description is built from name + brand +
price — so on a ranking card the name *is* the snippet. Fix: the kind first,
then brand, model/article, this card's main figure; no quotes, no lowercase
abbreviations («шмс»), no supplier's trade-offer label (`parser/product-name.ts`
has the rule for label-only names), nothing invented — every number and Latin
code must already be on the card. Then still write a `seoTitle`: the name
carries the kind, the title carries the way it is searched — and a `seoTitle`
**equal to the name is stored but counts as nothing** (the storefront drops
it, like a category's), so it has to say something the name does not. **Never the
slug** — it is the indexed URL, and a rename only spends the position on a
301.

**The four text fields** — `/random-card-normalize`'s «Card layout» and
`/claude-edit-products`' writing rules are the brief, don't restate them:
`descriptionShort` 1–2 sentences (the storefront cuts it at ~260 characters,
so a 1 490-character "short" is a bug, and the same text in both fields is
the same bug twice), `descriptionFull` a paragraph plus a list of 3–6 figures
when there are three worth listing, `seoTitle` ≤ 70, `seoDescription`
120–160 ending «Доставка по Беларуси, оплата по безналу для организаций.».
Check every field with that skill's `cep.sh check` when SSH is up; without it,
check by hand against the same rules (validator refusals: HTML/Markdown, a
code not in the data, «поставщик», uniqueness < 50%).

**Характеристики.** Specs are the parsers' (`ProductSpecification`), there is
no admin route to type one in — so: put the deciding figures into
`descriptionFull`'s list, where they are visible and indexable; make the
deciding spec a **facet** (`PATCH /admin/specifications/:id/filterable`) so
the card lands in filtered listings; and report a card whose table is
paperwork only — that is a parse gap, not a text gap (`parsing.md`).

**Украшать.** A real photo is half the card and worth +2 of `listingRank`
(photo 2 + description 1, hourly `ListingRankService`), but product photos
come from suppliers — `POST /admin/media/upload` is for banners and category
tiles, not product images. A photoless winner is reported, not faked; the
realistic route is another supplier's offer for the same product
(auto-merge brings its images, `catalog-identity.md`). What we *can* tidy:
the description's shape (short paragraphs, one list — this is what «красиво»
means on this storefront), the brand filled in, the category right
(`products/category-fit.ts`), the variant line so sizes switch instead of
competing, and «Похожие» having something to show.

## 2b. Categories — the same work, other fields

A category page is written through `PATCH /admin/categories/:id`
(`name`, `description`, `seoTitle`, `seoDescription`; the same PATCH locks
what it changes). What «идеально» means there:

- **`description`** — the one text the page has, rendered as **plain text**
  split into paragraphs: the first paragraph is the intro under the heading
  (clamped at ~180 characters, so put the answer there), the whole of it goes
  under the grid on page 1 only. No HTML, no links — a mention of a subtype
  or a brand is what does the work. Name what is inside the department (the
  kinds, the sizes, the standards, the brands), who buys it and what to check
  when choosing; 500–900 characters in 2–4 paragraphs is what the 600 texts
  of 04.12 settled on.
- **`seoDescription`** — 120–160 characters, ending «Доставка по Беларуси,
  оплата по безналу для организаций.» A value **equal to the name counts as
  empty** (the parsers seed it with the name) and the page template is used
  instead.
- **`seoTitle`** — the template already says «<Название> купить в Беларуси —
  цены | Gost.by», which beats a bare name; write one only when it says more
  (a standard, a size range, the main brands) — `utils/category-seo.ts`
  decides what counts as written, for the title and the description alike.
- **`name`** — the searched wording wins over the supplier's
  («Головки торцовые» → «Торцевые головки»); a rename does not move the URL,
  but check `taxonomy-merges.ts` first: if the department exists twice, the
  answer is a merge, not two good texts competing.
- **The page itself**: nothing with a count of 0 may be listed (two layers
  already enforce it — if you see one, that is a bug, not a text task); the
  subcategory names should be ones a buyer recognises; the tile artwork is
  the department's typical product, so a photoless leader makes the tile look
  broken.
- **Facets** (`PATCH /admin/specifications/:id/filterable`) belong to the
  category, not the card: the deciding spec of *this* department turned on
  gives a filtered listing for every size and standard.
- **«Двигать» a category**: the header strip and the home tiles
  (`PUT /admin/storefront` `headerCategories`, `Category.isFeatured`), which
  is the strongest internal link on the site, and the order is the product
  count — so a merge that puts the whole range on one page raises it twice.

## 2c. The first screen of a category that brings traffic

After the entry pages themselves, the next layer is **the cards a visitor sees
on them**: the default order is `listingRank`, so the first screen is the
section's best cards — and on 06.12 29 of the first 30 in «Торцевые головки»
and 22 of 30 in «Оснастка к электроинструменту» still had no short description
or no SEO pair. `GET /products?categorySlug=<slug>&limit=30` is the list.

Such a section is usually one **family**: the cards differ only in their
numbers (буры SDS-plus `10×100×160`, `10×150×210`…; головки `1/4"` 4–14 мм).
Writing those by hand gives 50 nearly identical texts for a day's work —
compose them instead from each card's own data, as
`ai-pilot/traffic-polish-2026-12-06/compose-families.py` does, and keep the
house style of the siblings that already have a text.

- **Every number of the written text must be in the card's data** (name,
  specs, article, its supplier text) — the same rule `ai/ai-validate.ts`
  applies to a model's answer. Check it with a script over the whole batch,
  not by eye: on 06.12 it caught «артикул F-4061» where the card said `F-4063`,
  and a «четыре режущие кромки» that only the series name «QUADRO X» implied.
- **A «набор» is not the item.** A single-item template turns «Набор 6 гр.,
  коротких ударных головок 10-32 мм, 19 пр.» into «Головка торцевая 32 мм».
  Sets get their own shape: the count in the right case («19 предметов»), the
  size range lifted verbatim from the name, the drive — and no claim about one
  size.
- A card of the family whose text was already written (an earlier run) keeps
  it: fill only the empty fields and the SEO pair.

## 3. «Двигать» — the levers we actually have

- **`listingRank`** is not settable: it follows photo + description, so the
  text pass is the push. An explicit sort ignores it.
- **Hand-picked blocks** (`PUT /admin/storefront`,
  `{headerCategories:[{categoryId,…}], popularProducts:[id]}`): the header
  strip on every page and «Выбирают покупатели» on the home page — the
  strongest internal links we control. Put the winners there; empty = automatic.
- **Internal links**: name the winner product in its category's description,
  and the category in a `/spravochnik` article (`articles.md`).
- **IndexNow + sitemap `lastmod`** fire by themselves on an admin text write
  (`contentUpdatedAt`) — nothing to press.
- **Facets** (above) put the card on filtered listings, which are pages too.

## 4. Write (owner's «да» for this run)

```sh
$SK/gost.sh patch admin/products/<id>   $W/patch-<id>.json   # name/texts/SEO
$SK/gost.sh patch admin/categories/<id> $W/patch-cat.json    # name/description/SEO
```
Send **only the fields that change**: an admin PATCH locks every
parser-owned field it changes (`lockedFields`) — that is what keeps the work
from being re-parsed away — and a field sent unchanged is not locked. One
card first, look at `https://gost.by/product/<slug>`, then the rest.
**Two gaps of the HTTPS path, say them in the report**: there is no endpoint
that sets `aiLockedFields`, so the «изменено ИИ» flag needs
`cep.sh mark` over SSH (or the admin AI screens) — and a **queued AI task**
ignores `lockedFields`, so check `/admin/ai` has none pending for these ids,
or dequeue them (`cep.sh dequeue`) when SSH is back.

## 5. Record and re-measure

Keep `$W/cards.json` (the before, with the signal figures) and the patch
bodies in `ai-pilot/traffic-polish-<date>/` and commit them: this is the one
experiment on the site where the page already had a position, so the
after-measurement is worth something. Re-measure in 2–3 weeks with
`/seo-measure` (Search Console: clicks, impressions, average position per
URL) and `gost.sh signals` (entry visits per page), comparing the same
stretch of the month. Note the re-measure date in `ToDo.md`.

## Don't

- Don't touch the slug, the price, the status or the category of a page that
  brings traffic without a separate reason — the position is the asset.
- Don't stuff keywords: once in the title, once in the description, once or
  twice in the text (`/random-card-normalize` «Ad keywords»).
- Don't widen the run into the whole catalogue — that is
  `/claude-edit-products`; this skill is the top of the traffic list.
- Don't write anything a card's own data does not say, and never «поставщик»,
  «уточняйте», a made-up country or stock.

## Report

Per page: the signal (entries / views / popular), what was wrong, what was
written, what was left for a parse or an admin (no photo, paperwork-only
specs, a supplier rename). Then: how many cards got all four fields, the
uniqueness/detector medians if the checks ran, the blocks and facets changed,
three URLs to look at, and the re-measure date.
