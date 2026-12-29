---
paths:
  - "backend/src/parser/**"
  - "backend/src/catalog-normalizer/**"
  - "backend/src/sources/**"
  - "SUPPLIER_PARSER_DEVELOPMENT_GUIDE.md"
  - "frontend/app/components/admin/parsing/**"
  - "frontend/app/pages/admin/parsing.vue"
---

# Parsing (the core of this project)

Queue model, reliability guarantees, runtime parser settings, per-supplier specifics, supplier text cleanup, which specs become filters.

## Flow and configuration

The full flow and the step-by-step playbook for adding a new supplier live in:
- `.claude/skills/add-parser/SKILL.md` — **how to add a new parser** (main skill).
- `.claude/skills/parser-ops/SKILL.md` — run / debug / monitor parsers.
- `SUPPLIER_PARSER_DEVELOPMENT_GUIDE.md` — field-by-field normalization rules.

One-paragraph map: a per-source **queue model** (`Sitemaps<Source>`) holds product
URLs with a `status`. `refreshSitemaps()` fills it from the site's sitemap.xml;
`processSitemapsBatch()` pops `PENDING` rows and calls `parseProductUrl()`, which
fetches HTML, runs a pure `parse<Source>(html)` function (cheerio + JSON-LD),
upserts `Product` + images + specs + `SourceProduct`, and marks the row
`DONE` / `SKIPPED` / `FAILED`. Crons in `sites/<source>.cron.ts` drive this on a
schedule, writing health to `ParserRuntimeStatus` (exposed at
`GET /health/parser`, **behind `AdminGuard`** — it names suppliers, their
offer counts and queue failures, so monitoring sends `x-admin-token`; the
unauthenticated probes are `/health` and `/health/ready`).

**All parser configuration is runtime, not deploy-time.** `ParserSettingsService`
(`parser/parser-settings.service.ts`) resolves every knob as *DB row → env var →
code default*, and the admin writes the rows via `PATCH /admin/parser/cron` and
`PATCH /admin/parser/sources/:code`:

| Setting | DB key | env fallback |
| --- | --- | --- |
| global switch | `cron.enabled` | `PARSER_CRON_ENABLED` |
| per-source switch | `cron.<code>.enabled` | `<SOURCE>_CRON_ENABLED` |
| batch size | `cron.<code>.batchLimit` | `<SOURCE>_CRON_BATCH_LIMIT` |
| request delay | `parser.<code>.requestDelayMs` | `<SOURCE>_REQUEST_DELAY_MS` |
| crawl page cap | `parser.<code>.maxPages` | `<SOURCE>_DISCOVERY_MAX_PAGES` |
| categories per run | `cron.<code>.categoryBatchLimit` | `<SOURCE>_CATEGORY_BATCH_LIMIT` |
| price sweep every N h (0 = off; th-tools, tools-by, dukon) | `cron.<code>.priceSweepHours` | `<SOURCE>_PRICE_SWEEP_HOURS` (default 4; dukon 8) |
| category filters | `parser.<code>.category{Include,Exclude}` | `<SOURCE>_CATEGORY_*_REGEX` |
| proxies | table `ParserProxy` (name + url) | `PARSER_PROXY_URL` (listed last, read-only) |
| proxy of a source | `parser.<code>.proxyId` (`''` = none) | — (default: none, direct) |
| proxy mode | `parser.<code>.proxyMode` (`off`/`auto`/`always`) | — (default `auto`) |
| photos through the proxy | `parser.proxyImages` | — (default off) |

A source runs only when the global switch **and** its own switch are on. Parsers
must read these through the service — **never** `process.env` at module load,
which is what made the delay and the filters need a restart. Regexes are
validated on write: a broken one would throw on every product. Code-level filter
defaults live in `parser/parser-defaults.ts` (a dependency-free module, so the
registry and the parsers can both import them). `PARSER_SOURCES` is the registry
the admin UI iterates — including `host` and `queuePrefix`, which is what lets
`/admin/parsing` grow a queue tab for a new supplier without a frontend change;
a new supplier has to be added there.

**Throughput is the thing people mistake for a hang.** One run every 30 min
means at most `batchLimit × 48` URLs a day. At the code default of 30 that is
1440/day against a ~39k queue — a month, and indistinguishable from
"остановилось" in the UI. `/admin/parsing` shows the resulting ETA per source
next to the switch. **On prod (2026-12-22)**: batch 150, b2bit.by 300; delay
th-tool.by 2.5 s, tools.by 2 s, dukon.by and b2bit.by 3 s. Sweeps and crawls
take slots from the batches, so the real figure is lower: URLs read in a day —
th-tool.by ~5.4k of 41k (a lap of ~8 days), tools.by ~4.5k of 37k (~8),
dukon.by ~3.2k of 52k (~16), b2bit.by its whole 4.9k. A big `PENDING` count is
that lap, not a stall — prices and stock come from the sweeps below.

**Category queue** (`parser/categories/category-queue.service.ts` +
`sites/th-tools-category.crawler.ts`). `ParserCategoryQueue` holds the supplier's
category URLs; processing one walks its `?page=N` pagination and pushes every
product URL it finds into the products queue, catching products the sitemap has
not listed yet. The crawler keys off the **URL shape** (`isThToolsProductUrl`),
not CSS classes, because the shop's theme markup churns. Switching a category
off in the admin also sets `SourceCategory.isEnabled = false` for that branch,
and the product parser skips (not fails) anything whose breadcrumb chain hits a
disabled row — so an admin toggle stops the import, not just the crawl.

**Prices and stock come from the listings, not only from product pages**
(th-tool.by, 2026-12-10; owner: «нужны цены и наличие первостепенно»). The
full parse is one product page per request — 150 per half hour behind the
source's delay — so a lap of ~40k products is about a week and a card's price
was that old. A th-tool.by section listing carries 200 cards with price
and availability (cookie `products_per_page=200`; 1000 is ignored and falls
back to 30), so `ThToolsPriceSweepService` (`sites/th-tools-price-sweep*.ts`
+ pure `th-tools-listing.parse.ts`) reads the whole catalogue in ~200
requests (204 pages, 16 min, 260 MB in a full test pass on 2026-12-10; through the paid proxy against ~15 GB for 40k
product pages) and runs every `cron.th-tools.priceSweepHours` hours (cron
at :15, UTC hours divisible by N; job `th-tools-prices`, button «Обновить
цены и наличие»). Same politeness: one request at a time, the source delay,
lock and route. Listing card prices were checked equal to the product
pages' `itemprop` values. Rules (`sweepAction`, tested):
- **A card without a price never withdraws one.** Listings show items out
  of stock without a price (14 716 of 39 650 cards on 2026-12-10) while
  their product pages still quote one (12 of 12 checked); the first
  release nulled those prices through `offerPrice` and was fixed before its
  first scheduled run. Only the full parse nulls a price.
- It writes only an offer's `price`, `stock` (+ the snapshot's
  `source.inStock`, which `pickBestOffer` reads) and `lastSync`, then
  `recomputeFromOffers` — PricingService stays the only price writer.
- **Only live offers**: product `PUBLISHED` and a price on our offer. A
  product the nightly normalizer hid (footwear, a filter) keeps a priced
  offer, and re-pricing it would let `publishIfReady` republish it — the
  listing has no breadcrumbs to apply filters with.
- What it cannot judge goes to the full parse by moving the queue row to
  the front (`visitedAt = epoch`, after never-seen URLs): a live in-stock
  offer **missing from every listing** of a complete pass (listings carry
  out-of-stock items too, so a missing one is likely removed), and a priced card whose offer has no
  price on our side. Unknown listing URLs are queued as new.
- A pass with a failed page is incomplete: nothing is requeued as missing.
  A pass that sees under half the live offers (`MIN_SEEN_SHARE`) is
  reported failed — the markup or the page size changed.
- Sections come from the home page menu (`/category/<one>/`), minus
  `promotion` (a collection of items that live in their own sections).
Texts, photos, specs and new products stay with the full parse.
The database half is shared — `parser/price-sweep-writer.service.ts`
(`PriceSweepWriter`: apply a page, requeue, the seen-share check) over the
pure `parser/price-sweep.ts` (`sweepAction`, `isPriceSweepHour`); a
supplier sweep only fetches its listings and parses its cards.
**tools.by** (`sites/tools-by-price-sweep.service.ts` + pure
`tools-by-listing.parse.ts`, cron :25): the 20 top sections come from the
`catalog.filters` snapshot (the menu is lazy-loaded), 25 rows a request —
the first page, then Livewire `loadMore` (`ToolsByParserService.walkListing`).
A row has its own `.js-markup-price` and a cell per warehouse (Брикета,
Дроздово): an icon (`remainder-b0` none, `remainder-b1…b3` days left,
`reserve-*` «В резерве») or, for a small stock, **the count itself**
(«4») — the first version read only icons and called 9 of 15 such items
out of stock. In stock = any warehouse has it; checked against the product
pages' JSON-LD, 37 of 37. tools.by does show prices for items out of stock.
A section whose `loadMore` fails cannot resume (the snapshot is gone): the
pass is then incomplete. On 2026-12-21/22 every pass (~1 326 pages, 70–75 min)
had exactly one failed page, so tools.by never requeues its missing offers —
the lap of the full parse finds them instead.
**dukon.by** (2026-12-11, `sites/dukon-price-sweep.service.ts` + pure
`dukon-listing.parse.ts`, cron :35, every 8 h): the top sections are the
`/catalog/<one>/` links of `/catalog/` (a section's listing holds its whole
subtree), 24 cards a page, `PAGEN_1` pages from `parseCatalogPaginationUrls`.
A card (`li.prod-list__item[data-detail]`): price `.prod-cost-cur`; sold out
= class `not_avaible` or a shown `.prod-exist .count_title` «Нет в
наличии» (the card's `p.not_avaible_text` is `display: none` even then); in
stock = the buy form `form.add2basketform`; neither = unknown. Fixture
`dukon-listing.html` (cards pasted by the owner — dukon does not answer the
sandbox). It holds the source lock like a batch: it takes the full parse's
slots, it adds no parallel requests. On prod a pass is 2 201 pages in 4.2–4.5 h
and sees 29 897 of 29 977 live offers (2026-12-22) — more than half of the
source's time, which is why its full lap is twice as long as the others';
don't make it more frequent than 8 h. Since it queues unknown listing URLs, dukon's
catalogue crawl went **weekly** the same day (was daily — 2.5–7.5 h of the
source's lock a day; owner: new items need not appear to the second). The
06:00 UTC slot still fires daily and runs the crawl only when
`isWeeklyRunDue` (`job-health.ts`): a week since the last success, or the
last run failed — the release that switched it cut the running crawl short,
and a fixed Sunday would have left it broken (and ERROR) for six days.
`dukon-refresh` ages STALE after 7 d + 36 h.

Canonical, complete example to copy from: **`backend/src/parser/sites/th-tools-source.parser.ts`**
(service) + `th-tools.parser.ts` (pure parse fn) + `th-tools.cron.ts` (cron), with
`th-tools.parser.spec.ts` against `fixtures/` (leave out its category crawler —
th-tool.by specific). Every
supplier service **extends `parser/supplier-queue-parser.ts`**, which owns the
queue (stats, listing, retry, revalidate, claimed batches, per-URL outcome,
delist/withdraw) — a parser supplies only `parseProductUrl`, `canonicalUrl`,
`isSkippedError` and the `supplier` info. dukon's pure HTML functions live in
`dukon.parse.ts`.

**tools.by specifics** (`tools.parser.ts` pure + `tools-by-source.parser.ts`
service + `tools-by.cron.ts`). Our supplier, catalogue export agreed with them —
their `robots.txt` is a blanket `Disallow: /` aimed at competitors, not at us.
Two things make this site different from the others:
- **No sitemap.xml.** `refreshSitemaps()` is a catalog crawl (`/catalog` →
  `/catalog/<id>/<id>` → `/product/<id>`), and it is the only way new products
  ever reach the queue. Bounded by `TOOLS_BY_DISCOVERY_MAX_PAGES`.
- **A product page embeds many other products** (recommendation carousels), each
  with its own `data-price` and gallery. So the price is read from the
  `.js-markup-price` block whose `data-product-id` matches the h1's, and images
  only from `.product__carousel`. "First price on the page" happens to work
  today and would silently put a recommended item's price on our card tomorrow.
Also: JSON-LD carries brand and availability but publishes `"price": "0.00"` —
never take the price from it. The h1 has a nested `.short-description` span that
belongs in the description, not the name; the last breadcrumb is a brand filter
(`?brand_id=…`), not a category; `Штрихкод` in the spec table becomes
`Product.barcode` and is what merges a tools.by offer with the same product from
th-tool.by. Photos come from `content.tools.by` at three sizes — deduplicated by
the size-stripped URL, largest kept.

## Reliability

- **Reliability guarantees worth not undoing.** `fetchWithTimeout` already
  retries transient failures (timeouts, 429, 5xx) with backoff and `Retry-After`,
  and deliberately does **not** retry 404/403. Parsers throw `ParserHttpError`
  so a 404/410 is distinguishable: it means the supplier delisted the product,
  and `OffersService.delistOffer()` withdraws the offer, re-prices from whoever
  still carries it, and hides the product only when no live offer remains.
  A URL that is *skipped* (not a product page any more, a category since
  excluded or switched off) withdraws its offer the same way. **Who set a
  status is recorded** (`Product.statusSource`: `SYSTEM` | `ADMIN`): a delist
  hides only a SYSTEM status, and `OffersService.publishIfReady()` puts a
  SYSTEM `DRAFT`/`HIDDEN` product back on sale as soon as it has a live offer
  and a price — a supplier's brief 404 no longer hides a product forever, and
  nothing an admin decided is touched. A batch where most URLs were delisted
  is reported `ERROR` (a supplier 404ing everything would otherwise empty the
  catalogue while the failure rate stayed at zero). Batches report
  per-run counters (`BatchResult`), which is what lets `getHealth()` call a job
  `ERROR` when most of a run failed — a run that fails on every URL still
  *finishes*, so staleness alone reported the classic silent parser death as
  healthy. **STALE is a pure rule** (`parser/job-health.ts`, 2026-12-11): a
  price sweep has its own 20 h window — under the 2 h batch one every 4-hourly
  sweep read STALE two hours after it ran and Telegram got an alert each
  cycle — and a batch is not stale while its source's crawl or sweep holds
  the lock (its clock restarts when that job finishes): the source was busy,
  not the batch broken. `ParserWatchdogCron` (:07/:37, off the parsing slots) is also what keeps the
  catalogue fresh: `QueueRecoveryService` requeues every `DONE` row older than
  `PARSER_REFRESH_AFTER_HOURS` (24) for **all** sources, keeping `visitedAt`,
  so never-seen URLs go first and then the stalest snapshots. That is what
  re-reads prices. It also requeues `SKIPPED` rows older than
  `PARSER_SKIPPED_RECHECK_DAYS` (7), so a relisted product or a loosened
  category filter comes back without anyone pressing a button, requeues
  `FAILED` rows with `attempts < PARSER_MAX_ATTEMPTS` older than
  `PARSER_RETRY_AFTER_MINUTES`, gives the ones that used up their attempts a fresh
  budget after `PARSER_FAILED_RECHECK_DAYS` (3) — an 11-day th-tool.by outage
  left 16k URLs FAILED for good otherwise — except a row that crashed the process, parks a `PENDING` row that used up its
  attempts without ever finishing (the URL that OOMs the process), and alerts
  Telegram once per breakage. **Everything runs on its own** — the monthly
  `revalidate` cron stays on purpose (it keeps `visitedAt`, so the re-read is
  still stalest-first); the rule for new work is "no step may require a human
  to press a button".
  Batches **claim** their rows (`claimQueueBatch`, `UPDATE … FOR UPDATE SKIP
  LOCKED` with `lastTriedAt` as a 60-minute lease), so two workers never parse
  the same offer; and all jobs of one source share one lock in
  `ParserJobsService` (concurrency 1 per supplier), including the synchronous
  `/admin/queue/*` buttons (`runExclusive`). The daily crawls are started with
  `runFromCron(…, { waitForLock: true })`: they queue behind a running batch
  instead of skipping the slot, queued jobs of one source run in arrival order
  (`isTurnOf`), and `/admin/parsing` shows a queued one as «Ждёт окончания батча». The daily `refresh` crons pass
  `waitForLock`, so a 300-product batch that is still running at 06:00 queues
  the catalogue crawl behind it instead of skipping it — otherwise discovery
  never ran, because the watchdog keeps the queue non-empty. Other cron slots
  still skip a busy source on purpose. The old mutating GET triggers
  (`/products-from-sitemap-initial`, `/sitemap-initial`) are gone. A run left
  `RUNNING` by a killed process is marked failed at boot, and a run `RUNNING`
  for over 6 h is reported `ERROR`. `fetchWithTimeout` reads the **body**
  inside the timeout too (it returns a buffered `Response`), and keeps the
  Telegram bot token out of its error messages.

## Connection to suppliers: bans and the proxy

**Suppliers ban our server's IP** (th-tool.by from 2026-11-01, dukon.by from
2026-11-09: ping answers, TCP 80/443 is dropped) — **th-tool.by is parsed
through its Belarusian proxy ever since and is up to date** (owner,
2026-12-05; `newestSync` minutes old on prod), so "banned" never means "not
imported": check the route in `/admin/parsing` before concluding a source is
gone. **State on 2026-12-22**: th-tool.by answers only through its proxy
(mode `always`, direct BLOCKED), dukon.by, tools.by and b2bit.by answer
directly; offers older than 48 h — 55 of dukon's 29 977, none elsewhere. The
sandbox Claude works in cannot open dukon.by at all: look at its pages through
`POST /admin/source-products/preview`. When the ban began nothing said so: every batch
"finished" `saved: 0, failed: 150` after 90 minutes of retries and was
recorded as SUCCESS. So **every supplier request goes through
`SupplierConnectionService.fetch()`** (`parser/connection/`, `@Global()`):
the parsers via `SupplierQueueParser.fetchSupplier()`, the sitemap reader, the
category crawler and the photo mirror. It matches the URL to a source by host
(`sourceForUrl`, subdomains included), picks the route and counts the answer
per route (DIRECT / PROXY) in `SupplierConnection`: any HTTP answer but 403/429
is OK (a 404 is the site working), 403/429 is DENIED, no answer is
UNREACHABLE; `BLOCKED_AFTER_FAILURES` (5) in a row = **BLOCKED**, one answer =
OK again. Rules are pure and tested (`supplier-connection.ts`).
- **Proxies are a list** (`ParserProxy`, `/admin/parsing`: add, rename, new
  address, delete) and **a source uses one only if it is picked for it**
  (`proxyId`; default «Без прокси»; its proxy deleted = none again). The first
  version handed the first proxy to every source, which read as «every
  supplier is bound to a proxy» with no way to say «this one, never». The env
  proxy has to be picked too (id `env`). The PROXY route
  state is per source — «this supplier through its proxy» — and is reset when
  the source gets another proxy or its proxy gets a new address (renaming
  keeps it). `parser.proxyUrl`, the single proxy of the first release, was
  copied into the list by `20261111150000_parser_proxies` and is no longer
  read (left for the previous release).
- **Route**: mode `off` = direct, `always` = its proxy, `auto` (default) =
  its proxy only while direct is BLOCKED and back once direct answers. No
  proxy at all = always direct. Photos stay direct unless `parser.proxyImages`
  (a paid proxy counts traffic: ~65 KB a photo).
- **A blocked route stops the work, it does not burn it**: `processSitemapsBatch`
  and the category crawl call `assertUsable()` first and fail the run with the
  reason (`SupplierBlockedError`); a ban that starts mid-batch stops the batch
  after the URL that tipped it (in `auto` the route has just moved to the proxy
  and the batch goes on) and hands the untouched rows back (`lastTriedAt = null`).
- **The probe** (`SupplierConnectionCron`, worker, every 10 min at :04) knocks
  on each supplier's home page on every route — it is what notices a lifted
  ban while no batch runs. «Проверить» on `/admin/parsing` does the same from
  the API. The watchdog alerts Telegram once when a source moves to the proxy
  and once when it has nowhere to go.
- **State is shared through the table**: both processes write it (the worker
  on every failure and at most once a minute while healthy, the API on a
  check) and re-read it every 5 s; a row deleted by the other process (a
  proxy reset) is dropped on the next read.
- `fetchWithTimeout` appends the error's `cause` (`ECONNREFUSED: …`, a TLS
  error from a proxy) to undici's bare «fetch failed», URLs stripped — that is
  what the connection table and the run errors show.
- **The proxy is HTTP(S) only** (undici `ProxyAgent`, CONNECT; SOCKS is
  refused on save). Its password never leaves the server: the API returns
  `maskProxyUrl()`, the audit log and the error log redact `proxyUrl`.
- `undici` is a direct dependency for `ProxyAgent`; its dispatcher is passed to
  Node's own `fetch`, checked with Node 22.
- Specs build parsers with `directConnection()` (`connection/direct-connection.testing.ts`).

## Suppliers

**Sources.** `th-tool.by`, `dukon.by`, `tools.by` and `b2bit.by` (2026-11-17) are the suppliers. The
sample site `7745.by` (never a supplier) and its parser, cron, queue table
(`Sitemaps7745`, dropped in `20261029130000_drop_7745`) and env vars were
removed on 2026-10-29 at the owner's request — don't bring it back.

**th-tool.by specifics** (`th-tools.parser.ts` pure + `th-tools-source.parser.ts`
service): it is a Webasyst shop with ~39k products on
flat one-segment URLs (`/<slug>/`), so `isThToolsProductUrl()` in
`sitemaps.service.ts` filters `/category/` and static pages out of the queue
*before* they cost an HTTP request. The page exposes `Штрихкод` in its spec
table — that becomes `Product.barcode`, which is the only signal besides
brand+sku that auto-merges duplicates, so don't drop it. Availability comes from
`[itemprop="availability"]`, and the gallery serves every photo at three sizes
(`.750x0` / `.970` / `.0x600`), deduplicated by the size-stripped URL. The
supplier also carries car accessories, bikes, garden and toiletries, and
**we import all of it** (owner, 2026-11-05: «пускай заказывает человек всё,
что хочет»). The default exclude regexes of th-tool.by and tools.by are
empty — in `parser-defaults.ts` *and* in `docker-compose.prod.yml`, whose env
defaults used to carry a copy; ~7.7k products were kept out and the hidden
cards answered «Страница не найдена» (migration
`20261105120000_import_every_category` brought them back). A filter is still
a runtime setting per source in `/admin/parsing`; regexes are unit-tested in
`th-tools-category-filter.spec.ts` — a typo there silently empties the catalogue.
**Except footwear** (owner, 2026-12-03: «убрать полностью обувь с сайта»,
work boots included): every source's default exclude is
`FOOTWEAR_EXCLUDE_REGEX` — a breadcrumb *segment* «Обувь»/«Спецобувь», so
shoe horns, shoe racks and brushes stay. New footwear is skipped at parse,
what was imported is hidden by the nightly normalizer (no parse needed — a
full queue lap is a week or two), and the old addresses 301 to СИЗ
(`categories/removed-sections.ts`, see `catalog-identity.md`). A filter
saved in `/admin/parsing` **replaces** the default, footwear included —
keep the pattern in it. A **blank env value counts as unset**
(`envString`): `docker-compose.prod.yml` passes `${…_REGEX:-}`, and the
empty string used to override the code default on prod.

**dukon.by specifics.** Its sitemap is stale (286 URLs; brand Nordberg showed
29 products against ~3k), so discovery is the catalog crawl: `/brands/` (141
brands over 8 `PAGEN_2` pages, 15 products per brand page) and `/catalog/`
(667 categories, 24 cards per `PAGEN_1` page). Brand cards are
`js-element[data-detail]`, not `.prod-list__item`. The crawl is resumable
(`ParserCatalogCrawl`, shared load/save in `SupplierQueueParser`) because a
full pass is ~10k pages and `DUKON_DISCOVERY_MAX_PAGES` (5000) cannot hold one;
brand pages are discovered first so a resumed pass keeps finding new products.
A page that fails transiently is deferred with an attempt count and dropped
after 3 (`MAX_CATALOG_PAGE_FAILURES`), and the run still reports ERROR rather
than SUCCESS when anything was deferred or dropped. `dukon.parse.ts` filters
off-site `/brands/` and paginator links, and `PAGEN_2` is pagination, not a
category.
**«Цена: уточняйте» is no price** (2026-11-13). Such a dukon page (workbenches,
tool trolleys, cabinets — ~409 offers) still has `.soloprice-wrap` >
`.price.gen` with Bitrix's placeholder «1 руб.», only hidden, and the parser
put a 1 BYN trolley on sale. `isPriceOnRequest` (the «уточняйте» note, or
every `.soloprice-wrap` hidden — a priced page hides one too, the wholesale
OPT3 price, but shows the retail one first) makes `offerPrice(…, true)`
return `null`: the offer is withdrawn and the card goes priceless and out
of stock like any unquoted item. Checked on 25 placeholder + 40 priced live
pages (fixtures `dukon-price-*.html`). Never filter on «price = 1» — a real
item sells at 0.90–1.00.
**The second photo was the section's picture** (2026-12-29). `parseImages` took
the pictures of every JSON-LD block, and dukon describes the catalogue section
there too («Промышленные фены.png»): a MIGHTY SEVEN heat gun showed a RUPES one.
2 924 of 10 039 exported cards had such a shared second photo. Now JSON-LD gives
only the product's main photo, the rest is the gallery; old cards heal as the
full parse re-reads them (a lap is ~16 days).
**dukon's JSON-LD says InStock on every card, sold out or not** (2026-12-11).
`parseStockStatus` trusted it first and read the page only without one, so
every dukon offer was «в наличии» — 154 of 154 in a 240-product sample, a
sold-out MIRKA OS343CV on sale at 1 056 BYN. The buy block is the truth: a
sold-out card shows `p.not_avaible_text2` «Нет в наличии» and «Узнать о
поступлении» (`.buy .open-popup`) — `isShownOutOfStock`, checked before the
JSON-LD's InStock (its OutOfStock is still believed). Only a shown marker
counts: the Bitrix template keeps a hidden «нет на складе»
(`.bx_notavailable`, `display: none`) on every card. Fixture
`dukon-out-of-stock.html`. th-tool.by (`itemprop="availability"`) and
tools.by (JSON-LD) were checked against their live pages the same day — 8/8
and 20/20, both InStock and OutOfStock: their markup is honest.

**b2bit.by specifics** (added 2026-11-17; `b2bit.parse.ts` pure +
`b2bit-source.parser.ts` service + `b2bit.cron.ts`). The B2B portal of «АйТи
Дистрибуция»; the owner's company «МультиТул» is a dealer there. A React app
over `api.b2bit.by/api/v1` — **there is no HTML**: the parser logs in
(`POST /auth/login`, `B2BIT_LOGIN`/`B2BIT_PASSWORD` in `.env.prod` only, the
repo is public), sends `Authorization: token <token> <partnerId>`, renews on a
401. Discovery = `/categories` + `/category/<leaf>/products` with the four stock
flags (`stock/reserve/under_order/transit=true`, `unavailable=false`; without
them the API answers 500) — ~120 pages, 4 821 products on 2026-11-17, the same
set as the dealer price list. Product = `/product/<id>`, offer URL
`https://b2bit.by/product/<id>`.
- A product without a photo comes with `https://unknown.domain/category/no-image-available.jpg`;
  it is a marker in `PLACEHOLDER_IMAGE_MARKERS` (`common/utils/product-images.ts`),
  so neither the parser nor the storefront takes it for a photo (2026-12-29).
- **We sell at the RRP** (`price_rrc`, owner 2026-11-19; from 2026-11-17 it
  was the struck-through `price_old`, ≈ ×1.33 of the purchase, under the RRP).
  The RRP in the dealer price list (xlsx) is the same number — 4 768 of 4 785
  equal, the rest the API's fresher value, none the API lacks — so the API is
  the source, no file import. No RRP (35 of 4 820 on 2026-11-19) → the higher
  of `price_old` and the offer's current `SourceProduct.price`
  (`withCurrentPrice`: such a price never drops; one under the purchase is not
  kept); neither → priceless. A number under the purchase price is never a
  selling price. Nothing is shown struck through on our storefront. Switching
  to the RRP raised 9 prices by more than 50 % — the (since removed) spike guard held those for
  review in `/admin/pricing`. Dealer price, RRP,
  quantity and promotion are kept in the admin-only `SourceProduct` snapshot.
  Fixtures carry **invented prices** — real dealer prices stay out of git.
- **Only «Стройка и ремонт»** (owner): the default INCLUDE in
  `parser-defaults.ts` is matched against the full b2bit chain. It is
  deliberately not in `docker-compose.prod.yml` — an empty env value would
  override it and import the whole portal (computers, appliances).
- Our category branch starts **below** «Стройка и ремонт»
  (`b2bitCatalogBranch`), so products land in our own «Электроинструмент»,
  «Ручной инструмент»… roots; `SourceCategory` keeps the full chain.
  **So a category filter is matched against `SourceCategory` chains, never
  our tree** — the nightly `CategoryNormalizerService` re-check matched
  `^Стройка и ремонт` against our tree, found it nowhere and hid every b2bit
  product each night from 2026-11-20 (4 777, all of them by 23.11). It now
  reads the supplier's chain like the parser does, and puts back on sale
  what it had hidden once the filter allows it (SYSTEM-hidden, every offer
  in an allowed category, a live offer and a price — `filteredBack`).
- The offer's `available` is the stock flag (`reserve` = not available); the
  product-level `available` is false even for items in stock. `description` is
  spec values joined by « / » without names — never imported, b2bit cards
  have specs and photos only. Spec groups repeat rows (dedupe by
  `property_id`), units are English ids mapped into the name («Мощность, Вт»),
  `True/False` → да/нет.

## Supplier text and specs

**Supplier sales boilerplate never reaches our product text.** dukon.by's meta
description is a template — «Купить … в Минске с гарантией и доставкой … ☎ +375
(29) 668-00-11» — and its titles end in «купить в Минске»: a competitor's phone
and the wrong city on our pages and in the JSON-LD. `parser/supplier-text.ts`
(pure, unit-tested against the real production strings) drops those marketing
sentences and phone numbers and leaves anything without its markers
byte-for-byte alone; `ProductIdentityService.save()` applies it to every
parser's `descriptionShort/Full` + `seoTitle/Description`. Rows imported before
a rule are fixed by `ProductTextCleanupService` (worker only) — the same tested
function rather than a SQL copy of it: **once per `SUPPLIER_TEXT_RULE_VERSION`**
it reads every product (ids in chunks, then one row), resumable through the
`productTextCleanup.cursor.v<N>` setting, a minute after boot and nightly at
04:27 until done; it skips `lockedFields`/`aiLockedFields` and writes only
text (+ `contentUpdatedAt`). **Bump the version when a rule changes what
`cleanProductTexts` returns** — that is the only way stored cards (whose
supplier may ban us and never re-parse them) get the new rule.
`PRODUCT_TEXT_CLEANUP_ON_BOOT=false` skips the boot run.

**A SEO field that only repeats the card is stored empty** (v5, 2026-12-06).
Every parser wrote `seoTitle: parsed.name`, and the SEO description fell back
to the short text, the full text or the name — on 100 random published cards in
stock that was **84 titles equal to the name and 78 descriptions copying the
supplier description**. The storefront never showed them (a stored SEO text
reaches a public payload only when we wrote it — `OWN_SEO_FIELDS` in
`products.service.ts`), but the admin showed the field as filled and every AI
task's «пустое поле» filter (`missing: 'seoTitle'` = `null | ''`,
`ai.service.ts`) skipped exactly the cards that need a title. `repeatsCard` in
`supplier-text.ts` now clears a SEO field that equals the name, the short or
the full description — or is one of them cut short, which is how the parsers
built it — and the fallback chains that produced the echo are gone. The
parsers may keep passing the name: the funnel clears it.

**The chip row in front of «Описание:» goes with the heading** (v5,
2026-12-06). `stripTabHeaders` only knew the tools.by shape that starts with
the «Файлы» tab; the same row comes without it — «MAKITA Электроинструмент
Описание: …», «STARFIX Крепеж Описание: …», «GEPARD Оснастка к
электроинструменту Описание: …» — and **36 of 200 random cards opened their
description with it**. Any short prefix without sentence punctuation in front
of the heading is now part of it; a real sentence mentioning «Описание:»
further on keeps its full stop and stays.

**No links in product text** (v5): GEPARD's vacuum bags carried «Сайт для
подбора нужного мешка: https://podborka.online/…» — the supplier's own helper
site on our card. A sentence that is mostly a link goes; a sentence with facts
keeps them and loses the address.

**A description that is only the name is not a description** (v5):
«Ремкомплект для трещотки 2760 (32 зубца), до 2020г. KING TONY 2760DK» as the
whole «Описание», or «Купить » plus the start of the name as the short text
(11 of 200 cards). It also *counted* as one — `ListingRankService` gives a card
with a description a point, so those cards stood in the default order in front
of cards with real text. A description that **begins** with the name and goes
on is the normal shape and is left alone.

**Two sentences the supplier glued together get their space back**
(`spaceAfterGluedSentence`, v5): «…именуют пистонами.Их задача…»,
«Производитель:RUPES» — 7 of those 100 cards. Two lowercase letters before the
mark and a capital after it, so «т.д.», «рис.1», «4.0 TFSI», initials and
domains are left alone.

**A supplier's trade-offer label is not the product's name** (v3,
2026-12-04). dukon.by prints the offer's label in the product `h1`, and
`cheerio`'s `.text()` joins it to the name without a space: 44 of 600
«Головки торцовые» cards read `(к-т 10шт.)Головка 10мм (6гр.), 3/8''`, and
some read **only** the label — `(1/2", 24 мм, L=38 мм)`, the item missing
from the card, the title and the listing. `parser/product-name.ts` (pure)
holds three rules: `pickProductName` lets a parser skip a candidate that is
only a label and take the next (JSON-LD, og:title) — that is the cause, fixed
in `dukon.parse.ts` `parseProductName`; `normalizeProductName` moves a leading
label behind the name; and a label-only name is rebuilt from the card's own
category and brand («Торцевые головки 1/2", 24 мм, L=38 мм JTC»), never from
the fallback category. It is applied for every parser inside
`cleanProductTexts` (so `seoTitle` built from the broken name follows it) and
by `ProductTextCleanupService`, which now also writes `name` — unless an admin
or an AI task locked it (`keepName`).

**A name is not a price-list line** (v6, 2026-12-15, owner: «"в чем." это
норм?»). One supplier names its BULL / WORTEX / MAKITA items like a price
list — «Аккум. дрель-шуруповерт BULL SR 1203 в чем. БЕСЩЕТ., 12 В» — and the
name is the h1, the breadcrumb and the title Google shows: «в чем.» reads as
«в чём?», nobody searches «аккум.». On 3 710 names fetched by substring
(the admin list, `search=`): «в кор.» 1 176, «Аккум.» ~1 090, «в чем.» 346,
«БЕСЩЕТ.» ~350; the rule rewrites 1 931 of them. `expandAbbreviations`
(`product-name.ts`, inside `normalizeProductName`) spells out only
abbreviations that mean one thing, each with its period; «Аккум.»,
«БЕСЩЕТ.» and «САМОХОД.» agree with the item's noun («Аккумуляторная
дрель», «Пылесос аккумуляторный»), counts with their number («3 режима»).
Common short forms stay: «шт.», «мм», «макс.», «з/у», «акб», «БЗП», and
so does whatever the rule cannot decline («Аккум. УШМ», «с 2 аккум.»,
«акк.» inside a name — the battery). The slug does not move: it is minted
once, at creation. A name an admin or an AI task wrote is not touched; fix
those by hand.

**«Купить в Минске» is not part of a name** (v7, 2026-12-17):
`stripNameSalesBoilerplate` (`product-name.ts`) cuts the supplier's SEO title
tail — «Торцевые головки купить в Минске, JTC …» — from the name;
«купить/заказать/приобрести» only together with «в Минске / в Беларуси» or
«недорого», so a real word is not lost.

**An impossible term is no data** (`IMPOSSIBLE_YEARS`, `spec-canonical.ts`,
2026-12-23): dukon.by fills «Гарантия: 2000 лет» for King Tony, МАСТАК and
AFFIX (61 cards in our exports alone). `normalizeSpecValue` drops «N лет» from
200 up — «100 лет» stays, pipes really promise it; the nightly normalizer
(03:45) removes the rows already stored. The same for a placeholder of one
characteristic (`PLACEHOLDER_VALUES`, by canonical key): dukon's «Размеры
ключей, мм: 110» on presses, lamps and jacks — 486 of 515 cards that had it.

**A text repeated back to back is one text** (`collapseRepeatedText`, v2,
2026-11-12). dukon.by renders the description once per trade offer (1 л /
5 л / 20 кг, all but the shown one `display:none`) and the parser read the
container: Complex car shampoos 3–4 copies, СМ benches 32, tyre changers and
alignment stands 2–3 — 32 of 1 548 sampled cards. `dukon.parse.ts` now reads
the shown `.contentinner-detail-info` block; `sanitizeSupplierText` collapses
the rest for every parser: the whole text = one block × N (whitespace
between copies ignored), or a paragraph equal to the one before it. Blocks
under `MIN_REPEAT_BLOCK` (80 non-space chars) stay — «Да Да», equal spec
rows. A text that only *partly* repeats stays too: suppliers restate a
sentence further down, and tools.by's «Преимущества» tab differs from its
«Описание» in bullets — neither is an exact copy (sample: 0 false positives).
The short text cut from a repeated full one is re-cut.

**dukon.by's PHP var_dump never reaches our text either**: its product page
prints a `var_dump` of the catalogue record (up to 2.5 MB, 1 480 cards
showed it until 2026-11-06); `stripVarDump` in `supplier-text.ts` cuts it by
its own grammar (brace depth, `string(N)` skipped by byte length) for every
parser, and the boot cleanup picks old rows up. **A batch pass never loads
text columns in bulk**: the first version selected 500 rows with their
descriptions — dumps of up to 2.5 MB each — and the worker ran out of heap a
minute after every start (crash loop 11:45–13:24 on 2026-11-06; parsing and
outbox sweeps stood still, no order was affected). Select ids, then read one
row at a time.

- **Not every characteristic becomes a filter.** `shouldBeFilterable()`
  (`parser/spec-filterable.ts`) decides `Specification.filterable` when a spec
  first appears in a category. Parsers used to set it to `true` unconditionally,
  which turned "Штрихкод" (unique per product) and "Производитель" (a legal
  address) into catalogue facets. Identity/paperwork names are blocked by list,
  and any value over 60 characters is treated as prose. It is only the default:
  admins flip specs in `/admin/specifications` — a hand-made choice sets
  `Specification.filterableLocked`, and the nightly normalizer leaves locked
  rows alone (it used to flip admin choices back every night) — and
  `auto-select` still applies the distinct-value heuristic over real data. The same module has three tiers:
  **supplier paperwork** (`isSupplierPaperworkSpec`: «Поставщик»,
  «Импортер/Продавец», «Производитель», the supplier's «Код») is stripped from
  every **public** product payload by `publicSpecs()` — it stays in the DB and
  the admin API; **identity** (`isIdentitySpec`: + barcode, article, brand) can
  never be a filter, not even by hand; **weight/dimensions**
  (`isOffByDefaultSpec`) start out off and the nightly normalizer never turns
  them on, but an admin may. `publicSpecs()` also orders consumer properties
  first, because the card shows only the first three.
