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

**The name is the title.** With no `seoTitle` the product page renders
`<name> | Gost.by` and the meta description is built from name + brand +
price — so on a ranking card the name *is* the snippet. Fix: the kind first,
then brand, model/article, this card's main figure; no quotes, no lowercase
abbreviations («шмс»), no supplier's trade-offer label (`parser/product-name.ts`
has the rule for label-only names), nothing invented — every number and Latin
code must already be on the card. Then still write a `seoTitle`: the name
carries the kind, the title carries the way it is searched. **Never the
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

**Categories** that bring entries (the three biggest do) need their own pass:
the description we wrote, `seoDescription` 120–160 (one equal to the name
counts as empty), the subcategory names a buyer would recognise, and nothing
with a count of 0 on the page. The page title is templated («… купить в
Беларуси — цены | Gost.by»), so leave `seoTitle` alone unless it is wrong.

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
$SK/gost.sh patch admin/products/<id>  $W/patch-<id>.json   # name/texts/SEO
$SK/gost.sh patch admin/categories/<id> $W/patch-cat.json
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
