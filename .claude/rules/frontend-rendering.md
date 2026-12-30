---
paths:
  - "frontend/nuxt.config.ts"
  - "frontend/server/**"
  - "frontend/app/error.vue"
  - "frontend/app/app.vue"
  - "frontend/app/plugins/**"
  - "frontend/app/middleware/**"
  - "frontend/app/pages/**"
  - "frontend/app/components/ui/UiBreadcrumbs.vue"
  - "frontend/app/utils/api-availability.ts"
  - "backend/src/products/legacy-product-slug.ts"
  - "deploy/warm-cache.sh"
  - "deploy/caddy/**"
---

# Frontend: SSR, cache, URLs

ISR route rules, the bounded page cache, what it does not store and its warm-up, canonical and legacy URLs, CSS/fonts, early clicks, outage vs empty screens, sitemaps, robots, product feeds, the image resizer guard.

- **Frontend ISR**: `nuxt.config.ts` `routeRules` — home `swr: 60`, catalog
  `swr: 30`, product/brand `swr: 900`, `/sales` `swr: 300`, the info pages
  (`/delivery`, `/about`, `/contacts`, `/garantiya`, `/usloviya`, `/privacy`,
  `/organizaciyam`) `swr: 3600`, `/spravochnik` and `/stati` `swr: 900`, admin
  `ssr: false`. Nitro's cache key is a hash of the **full URL including the
  query string**, so two guards keep crawlers from minting entries:
  - `server/middleware/page-cache-key.ts` rewrites the URL before the cache
    sees it: tracking parameters (`utm_*`, `yclid`, `ysclid`, `gclid`,
    `from`…) are dropped everywhere, a `/product/` page drops its whole query.
    The attribution plugin still reads them from `window.location`.
  - `server/utils/page-cache-skip.ts` (with the plugin of the same name):
    `/catalog…` with `search`, `priceMin`, `priceMax`, `specs`, `source`,
    `inStock` or `onSale`, and `/brand…?search=`, are rendered but **not
    stored**; `?page=` and `?brands=` are (they get search clicks). A new
    catalogue query parameter goes on that list unless it earns traffic.
    Redirects (3xx) are not stored either (`server/storage/cacheable.ts`).
  Cached HTML is served cheaply; runtime is light. The build is the
  memory-heavy step.

- **A listing page past the last one is a 404** (17.12): `?page=99999` used to
  be a cached empty 200 with a self-canonical. `CatalogView` and `/sales`
  throw. Page N of the plain listing is canonical to itself (`?page=N`);
  a filtered or re-sorted one points at the plain listing and its pager is
  buttons, not links; search results, hidden and empty sections are
  `noindex, follow`. The titles, canonicals and robots of every listing are in
  `composables/useCatalogSeo.ts`.

- **Product feeds**: `/yml.xml` (Yandex) and `/merchant.xml` (Google Merchant)
  — `server/utils/feeds.ts` over the internal `GET /products/feed`
  (`products/product-feed.service.ts`). At most `FEED_MAX_ITEMS` (5 000)
  complete cards: the frontend container has 384 MB, the whole catalogue does
  not fit. One snapshot an hour, like the sitemaps: a failed refresh serves
  the previous one, with none — 503. The sitemap list itself is read from the
  API in chunks of `SITEMAP_CHUNK` (5 000). Google Merchant does not accept
  Belarus as a country of sale (checked 2026-12), so that file has no
  consumer today.

- **`/robots.txt`, `/llms.txt`, `/healthz`** are server routes
  (`server/routes/`). robots closes the private screens, `/api/`, `/search`
  and any `?search=`, and gives Yandex a `Clean-param` list — keep it in step
  with `TRACKING_PARAM_RE` above.

- **`/_ipx` is a public resizer** (`server/middleware/ipx-guard.ts`): only the
  modifiers our components produce are accepted (anything else is 400), at
  most 3 resizes run at once with 40 waiting, and a photo host that stopped
  answering is skipped for 10 min. One crafted URL took 2.5 GB and killed the
  container (audit 30.10) — don't widen the grammar without a bound.

- **A client-side navigation reads the target page's cached payload**
  (Nuxt 4.6 loads `_payload.json` for cached routes and `useAsyncData` takes
  its data from `nuxtApp.static.data` without asking the API). That payload
  was rendered for nobody — the session cookie is `Path=/api` — so anything
  that depends on who is looking must not be read from it. The admin-only
  supplier filter in `CatalogView` was: clicking a supplier changed the URL
  and the chip but left the unfiltered grid until a reload (2026-11-23,
  reproduced with Playwright against a local build). Its products
  `useAsyncData` now has a `getCachedData` that returns nothing while
  `selectedSource` is set. Any new per-viewer filter needs the same.

- **One URL per page: lowercase, no trailing slash** (`/catalog`, not
  `/catalog/`). `server/middleware/canonical-url.ts` 301s every other form
  (query kept; `/api`, `/_*`, files with an extension untouched), matching the
  canonicals and the sitemap — so write internal links without the slash.
  **Old addresses of the domain** — an OpenCart workwear shop (2017–2019:
  `/spetsodezhda`, `/siz`, `/spetsobuv`, `index.php?route=…`) and a Bitrix
  site (until 2025) lived on gost.by, and visitors still arrive by their links:
  `server/middleware/0.legacy-urls.ts` (runs first) 301s each old section to
  our closest category (`utils/legacy-urls.ts`, tested) — they were the
  «Страница не найдена» views in Metrika.
  **Article-first product addresses** (`products/legacy-product-slug.ts`):
  robots visit ~250 `/product/<article>-<name in kh/ts/yy translit>` URLs
  that were never ours; `getProductBySlug` falls back to the article (ILIKE
  on the trigram-indexed `sku`, exact slug compare, name words to tell
  same-article products apart, nothing when still ambiguous) and answers
  `redirectTo`, which the product page turns into a 301 — 119 of 258 found.
  Second chance, **by item code** (STARFIX «pack-code-qty»: `SMP-63731-1` is
  the 63731 screw in a pack we do not carry): products whose article holds
  the code *and* whose name backs more than half of the address's words —
  one → 301 to it, several packs → `searchTo` = their common name, a 302 to
  the catalogue search (19 more; 138 of 258).
  **No render-blocking CSS**: `features.inlineStyles: true` inlines every SSR
  style (global `main.scss` included) and `server/plugins/defer-unused-css.ts`
  turns the remaining `<link rel=stylesheet>` — CSS of components imported but
  not rendered (`<ClientOnly>`, `v-if`) — into `preload`; Vite's import helper
  attaches it on the client. Keep component styles `scoped` for that to hold.
  **«Поделиться» on every page** (header, `composables/useShare.ts`): the
  system share sheet on a touch device, a menu (Telegram, Viber, WhatsApp,
  VK, mail, copy link) elsewhere; channel links carry
  `utm_source=<channel>&utm_medium=share`, the copied link is clean. The
  product page puts the article beside the brand, copied on click
  (`utils/clipboard.ts`).
  **A press before hydration is not lost**: an inline script first in
  `<head>` (`earlyClickScript`, nuxt.config.ts) catches clicks on
  `[data-early-click="<key>"]` while the page is still server HTML, dims the
  button (`data-early-pending`) and `plugins/early-clicks.client.ts` replays
  each key once after `app:suspense:resolve`. Every buy button carries a key
  (catalogue card/row, buy box, sticky bar, packs) — give one to any new
  button whose press must not vanish on a slow phone.
  Manrope is self-hosted from `public/fonts/` (no Google Fonts, and the CSP in
  `deploy/caddy/Caddyfile` no longer allows it). That cache lives in the
  frontend's heap, and Nitro's stock production driver never evicts — a crawl
  over 52k products filled the 384 MB container until it was OOM-killed (502s
  while it restarted). `nitro.storage.cache` is therefore a **bounded LRU** — in production **on
  disk** (`server/storage/bounded-fs.ts`, volume `page_cache` at
  `NUXT_CACHE_DIR`, gzip, 1.5 GB = ~45k pages, `NUXT_CACHE_DISK_MB`; stops
  writing below 1 GB free disk), one directory per frontend build (a cached
  page points at that build's `/_nuxt/` hashes) — so a restart of the same
  build keeps the cache and serves pages even with the API down; without
  `NUXT_CACHE_DIR` it is `bounded-memory.ts` (`NUXT_CACHE_MAX_MB`). Don't swap
  it back for the plain memory driver.
  **After a release the cache is warmed** (`deploy/warm-cache.sh`, started by
  auto-deploy as the transient unit `construction-tools-warmup`, not waited
  for): home, catalogue, info pages, header strip + root categories, «Выбирают
  покупатели» and the first products of every root category round-robin —
  one page at a time, ≤ `WARM_MAX_PAGES` (220). The cache is per build, so
  every deploy used to start cold for visitors and crawlers.
  `/sitemap.xml` is asked after the sections, before the products (30.12): its
  snapshot is in the process memory and takes 45–60 s to build after a
  release; asked in the first second, it slowed every visitor's request.

- **Breadcrumbs** (`components/ui/UiBreadcrumbs.vue`, 05.11): crumbs cut
  with «…» past a width (full name in `title` and the JSON-LD), the trail
  wraps instead of scrolling, two or more middle levels fold into «…» on a
  phone. A crumb with `category` (`BreadcrumbItem`: a slug, `''` for
  «Каталог» = the roots) opens its subcategories on hover/focus — hover
  devices only, fetched once per category (`useCategoryChildren`, `GET
  /categories/:slug`). The product page shows the **whole** path:
  `GET /products/:slug` carries `categoryAncestors` (recursive CTE by
  `parentId`, root first) — it used to jump from «Каталог» to the leaf.
  The product's Описание / Характеристики / Отзывы tabs render every panel
  and hide the inactive ones (`v-show`), so the specs are in the HTML.
  **Every listing page is a few clicks deep** (`UiPagination`,
  `utils/pagination.ts`, tested): besides «1 … p-1 p p+1 … last» the pager
  links p ± 4, 16, 64, … — page 90 of 178 was 88 clicks from page 1, now any
  page is ≤ 6 (Search Console, 12.11: 67% of products «URL неизвестен
  Google»). Don't shrink it back to the window. Anchors only for a pager
  of links (`hrefFor`: catalogue, `/sales`); a pager of buttons (admin
  tables, account orders, reviews) is never crawled and keeps the compact
  window (`{ anchors: false }`). Each number wraps together with its «…»,
  the first/last with the arrow, the last with «N шт.» (`.unit`, nowrap):
  checked at 320–1440 px, an arrow, a «…» or the total used to be left
  alone on a line (12.11).

- **«Пусто» and «не ответило» are different screens.** The storefront fetches
  softly (a failed rail degrades to an empty rail, so cached pages always
  render), which is right for a legitimately empty result and wrong for an
  outage — with the database down the customer was shown a shop with nothing
  in it. `utils/api-availability.ts` tells the two apart (no answer at all, or
  a 5xx; a 4xx is the API working and saying no), the home page and
  `CatalogView` turn an outage into a **503**, and `error.vue` renders that as
  the technical-works screen with a retry. The same rule covers the pages that
  used to answer **404** for an outage — `/product/:slug` («Товар не найден»
  for the whole catalogue while the DB is down is a lie to the visitor and a
  signal to search engines to drop the pages), `/brand/:slug`, plus `/sales`
  and `/brand`, which degraded to an empty page. `/sitemap.xml` is a
  **sitemap index** (one file was 55k URLs, over the protocol's 50k) pointing
  at `/sitemap-static.xml`, `/sitemap-categories.xml`, `/sitemap-top-N.xml`,
  `/sitemap-metalworking-N.xml` (24.12: cards of the Excel price lists, never in
  top — no photo) and `/sitemap-products-N.xml` (10k each; **top** = complete cards on sale —
  in stock, photo and description, the backend's `isCompleteCard` — and
  **products** = the rest, since 14.12, so Search Console's indexing report
  filtered by sitemap compares the two groups; half the products were unknown
  to Google and no URL may leave the sitemap before that measurement; served by
  `server/middleware/sitemap-parts.ts` — the router cannot match a partial
  segment, and children must sit at the root to list `/product/…`). All are
  cut from one in-process snapshot (`server/utils/sitemap.ts`, 1 h): a failed
  refresh keeps the previous snapshot, and with none they answer 503 instead
  of a sitemap listing only the static URLs. Product URLs carry their main
  photo as `<image:image>` (Google image-sitemap namespace, only in a file that
  has one) and a `lastmod` that moves with the photo too — see `media.md`.
  The index gives every child file the newest `lastmod` inside it, the static
  and categories files included (17.12: they had none). `/sales` with nothing
  on sale is `noindex, follow` and left out of `sitemap-static.xml` (the
  snapshot asks `GET /products?onSale=true&limit=1`; no answer keeps it listed). Nitro never caches a 4xx/5xx, so the
  outage page cannot outlive the outage. On the client the catalogue keeps its
  inline alert instead — the page is already rendered and a blip must not throw
  the visitor out of it.

- **A category URL carries a `lastmod` too** (16.12.2026). It never had one:
  `categoryUrls()` listed `/catalog/<slug>` bare, `Category` had no timestamp
  at all and `updateCategory` queued nothing for IndexNow — so the ~640
  section texts written by hand since 04.12 gave Google no reason to re-read
  the page and Yandex no ping, while every rewritten *card* got both. Now
  `Category.contentUpdatedAt` moves when the section's own text changes
  (name, `description`, `seoTitle`, `seoDescription`, or a re-slug) and
  `/catalog/<slug>` is queued for IndexNow, exactly as a product is
  (`admin.service.ts`, spec `admin-update-category.spec.ts`); the sitemap
  reads the dates from **`GET /categories/sitemap`** — internal-only like
  `/products/sitemap`, and fetched *beside* the tree rather than instead of
  it, so the set of listed URLs still comes from `pruneUnlistable()` and an
  older API simply leaves them dateless instead of breaking the file. Sending
  the same text again is not a change (the admin form posts every field), and
  a presentation-only change (`isVisible`, `isFeatured`, `sortOrder`) is not
  either. The migration backfilled the sections that already had a text with
  its own timestamp — there was no record of when each was edited, and the
  alternative was leaving them dateless for ever.
