---
paths:
  - "backend/src/products/**"
  - "backend/src/categories/**"
  - "backend/src/storefront/**"
  - "backend/src/brands/**"
  - "backend/src/seo/**"
  - "frontend/app/components/catalog/**"
  - "frontend/app/components/home/**"
  - "frontend/app/components/storefront/**"
  - "frontend/app/components/ui/UiCategoryCard.vue"
  - "frontend/app/composables/useCategory*.ts"
  - "frontend/app/pages/index.vue"
  - "frontend/app/pages/snabzhenie-predpriyatii.vue"
  - "frontend/app/pages/catalog/**"
  - "frontend/app/pages/brand/**"
  - "frontend/app/pages/product/**"
  - "frontend/app/pages/admin/categories.vue"
  - "frontend/app/pages/admin/storefront.vue"
---

# Catalogue on the storefront

Category tree and browsing API, facets, curated blocks, the home page, category cards, default order, SEO bits.

- **Catalog browsing**: categories are a tree (parsers build it from supplier
  breadcrumbs; products attach to leaves). Public API: `GET /categories/tree`
  (aggregated counts, empty branches pruned), `GET /categories/:slug`
  (ancestors + children for a category page), `GET /brands/:slug/categories`.
  `GET /products` filters by `categorySlug`/`categoryId` **including the whole
  subtree**, supports comma-separated `brandId`, `inStock`, `onSale`, and returns
  filter-aware facets (each dimension excluded from its own counts) plus
  `facets.priceRange`. `sortBy` accepts `name|price|rating|createdAt|updatedAt`
  — note that Prisma only allows the `nulls: 'last'` option on **nullable**
  columns, so it is applied to `priceValue`/`ratingAvg` only. Frontend:
  `/catalog` + `/catalog/<category-slug>` pages share
  `components/catalog/CatalogView.vue`; filters live in query params
  (`brands`, `source`, `priceMin/Max`, `inStock`, `onSale`, `sort`, `page`).

- **A listed category always has something in it.** Nothing in the storefront
  may render a category whose count is 0 — it is a link to the "ничего не
  найдено" screen, not a choice. Two layers enforce it: `pruneUnlistable()`
  drops empty *and* admin-hidden branches from the tree and from a category
  page's children, and `GET /products` leaves a category out of
  `facets.categories` entirely instead of reporting `0`, so the subcategory
  strip beside the grid stays filter-aware (switch on `onSale` at the top level
  and only categories that actually have a discounted product remain).

- **Categories are curatable, identity is not.** `Category.isVisible` /
  `isFeatured` are admin presentation settings, editable per row
  in `/admin/categories`. **Order is the product count, biggest first,
  everywhere** — tree, menu, category page, the catalogue's subcategory
  strip (by the count under the current filters) and the admin tree (owner,
  2026-11-05). `sortOrder` stays in the table but orders nothing: the old
  ↑/↓ buttons renumbered all 42 roots almost alphabetically and put
  «Косметика, уход» first; the buttons and the field are gone
  (`PATCH /admin/categories/order` remains for scripts, the normalizer still
  treats `sortOrder > 0` as «curated» when pruning empties). `isVisible: false` hides a branch from the menu, the tree, the
  facets and search suggestions while leaving its URL working;
  `isFeatured` pins it into the home page grid's automatic part (after the
  header strip's picks). None of this touches `pathKey`,
  so the parsers keep upserting the same rows. Admin edits that *do* move a
  category (`parentId`, `slug`) rebuild `path`/`level`/`pathKey` for the whole
  subtree (old keys kept as aliases, see `catalog-identity.md`) and leave the old slug behind
  as a `CategoryRedirect`.
  **A section with one or two products is hidden** (owner, 16.12.2026:
  «дублирующие категории надо скрывать»). We import every supplier category,
  and some of them are packaging, not departments: «Гайка шестигранная 6
  поштучно», «Дюбель для гипсокартона DRIVA зип-лок / картон / пакет /
  пластиковый контейнер» — 238 leaves of the 3 058 held ≤ 2 published
  products each, every one its own page in `sitemap-categories.xml` next to
  128k cards that could actually rank. They were set `isVisible: false`
  (admin PATCH, list and rollback in `ai-pilot/seo-2026-12-16`), which is the
  right tool and not a delete: the URL keeps answering, the products stay in
  the parent's grid — `loadCategoryScope()` walks descendants without looking
  at visibility — and the breadcrumb still names the section, while the tree,
  the menu, the facets, the search suggestions and the sitemap lose it.
  Two things to know: a hidden section does **not** come back by itself when
  the supplier fills it (nothing watches that), and the sections with 3–5
  products (~370) were left alone on purpose — four jacks are still a
  department. On 2026-12-22: 3 104 sections, 243 hidden, 2 825 in the tree.

  **Phones (≤ 560px)**: category tiles three to a row, product cards two to
  a row (`.product-grid`, `storefront.scss`) with the spec preview hidden and
  «В корзину» as a cart icon beside the price; a card's name is clamped to
  three lines everywhere.
  Frontend: one `components/ui/UiCategoryCard.vue` renders every "link to a
  category" — `tile` (shop window: photo on a soft plate in one scale,
  count as a label, lift on hover; home + `/catalog`), `compact` (64px
  photo + name + count; a category page's subcategories, first 8 then
  «Показать все», the rest rendered hidden for crawlers), `row` (brand
  page), `chip` (the strip once a filter is on). Tile artwork is the
  category's **typical** product — first with a real photo in the default
  order (`listingRank`, name), placeholders skipped — and a parent borrows
  its biggest part's picture (owner, 2026-11-05; the dearest product was the
  odd one out — a stand, a watermarked station). The map is cached 15 min
  and refreshed in the background.
  `composables/useCategoryTree.ts` is the single tree fetch (one shared
  `useAsyncData` key for header, home and catalogue). That SSR fetch is
  **roots only** (`GET /categories/tree?depth=1`, trimmed to the fields drawn):
  it is embedded in every page's `__NUXT_DATA__`, and the full ~3k-node tree
  made /delivery 1.15 MB of HTML. The roots' children, drawn only in the closed
  catalogue menu / mobile drawer, come client-side from `useCategoryMenu()`
  (`depth=2`, on idle or intent). Counts are aggregated before the cut;
  without `depth` the endpoint still returns the full tree (the sitemap uses it).

- **Hand-picked storefront blocks** (`storefront/`, `/admin/storefront`
  «Витрина»). Two lists in `SiteSetting` (`storefront.headerCategories`,
  `storefront.popularProducts`, JSON): the strip under the header on every
  page — categories of **any level**, own order, optional shorter label and
  «выделить» (accent colour, `.nav-link.is-accent`); it also sets the order
  of the home page's «Каталог» tiles (9, the automatic grid fills the rest;
  artwork and count come in the same answer, read under the home page's own
  key `useHomeCategoryTiles()` so they stay out of every other page's
  payload), whose first four are «Популярное:» under the home search — and
  the home page's «Выбирают покупатели» row. Public `GET /storefront/header-categories` and
  `/storefront/popular-products` answer only what may be shown right now
  (`CategoriesService.listableByIds()`: visible, non-empty, no hidden
  ancestor; `ProductService.cardsByIds()`: published with a price), so a pick
  can never put a dead link on every page. **Empty = automatic**: the strip
  falls back to the first 7 roots, the row to the best-rated products —
  exactly what the site did before. The header strip is one small SSR fetch
  (`useHeaderCategories()`, shared key with the home page), cached 30 s in
  the API.

- **Home page** (05.11, `pages/index.vue`): [the advertised promo code,
  when there is one — see `orders.md`] → hero → terms → «Каталог»
  (12 tiles: 6 × 2 on a computer, 4 × 3 on a tablet, 3 × 4 on a phone) → «Популярное у организаций» →
  `HomeForCompanies` (three steps of a purchase by invoice, cart / price
  list / supply contract, the seller's requisites) → «Новинки» → brands.
  Since every supplier category is imported, the automatic rows skip the
  **non-core departments** (`products/core-catalog.ts`
  `NON_CORE_ROOT_NAMES`: cosmetics, household, home, garden, bikes, car
  cosmetics, the fallback) — `GET /products?core=1`; «Новинки» are core,
  in stock, at most two per category out of 40. «Популярное» is the curated
  list when there is one, else `StorefrontService.autoPopularIds()`
  (`storefront/auto-popular.ts`, hourly, stale-while-revalidate): orders ×5,
  cart lines ×3, search clicks ×2, our visitors ×1 — Metrika cannot do it
  (people-only hides URL rows, with robots it is crawler noise) — then a
  daily-rotating fill from the biggest core departments, ≤2 per department.
  **Brands** (owner, 2026-12-03): 12 tiles from `GET /brands/showcase`
  (`brands/brand-showcase.ts`, cached 30 min) — ranked by products in the
  **core** catalogue (by the raw count KING's car accessories and
  th-tool.by's «Forsage клипса» led the row, Makita and Bosch were out),
  each with its three biggest sections one level below the root; a logo
  plate of one height, the name as a wordmark when there is no logo.
  th-tool.by's car-accessories root «Аксессуары» is non-core since then.
  A merged brand's old `/brand/<slug>` 301s to the survivor (`BrandAlias`).
  `/brand` opens sorted by product count (owner, 2026-12-30); «По алфавиту» is
  `?sort=name`. A brand without a logo shows its name in the tile, not a letter.
  The brand on a catalogue card, a row and the product page links to
  `/brand/<slug>` (the product page shows the logo when there is one).
  Logos live in our S3, never hot-linked from a supplier.
  `/brand` («Все бренды в каталоге») is **two tiles a row on a phone**
  (owner, 2026-12-04): its `auto-fill, minmax(190px, 1fr)` grid fitted one
  column in a 360 px viewport, so 141 brands read as one plate per screen.
  «Популярное:» under the search is `GET /search/popular` (terms ≥2
  visitors in 30 days) once there are three, else the first tiles.

**«Смотрите также» on a few category pages** (14.12,
`utils/category-see-also.ts`, a written slug → slugs list): the used-equipment
pages bring a fifth of the catalogue's search clicks at positions 6–7 and
held one or two items, both used lifts out of stock — the block links the new
lifts, tyre and alignment sections. Each target is fetched with
`GET /categories/:slug` (only id, name, slug, count, image reach the payload);
a hidden, empty or vanished one drops out. Hidden while a filter is on. Their
texts and titles were rewritten the same day (backup of the old ones taken
before the PATCH).

**The catalogue size is never typed in** (12.11): the pages said «95 000+»
and «более 50 тысяч» at once. Home hero, /organizaciyam (text + meta),
/about, the 404 and `/llms.txt` print `catalogSizeText()`
(`composables/useCatalogSize.ts`, pure part `utils/catalog-size.ts`, tested):
the sum of the root counts from `/categories/tree`, rounded down to thousands
(«95 000+ позиций»); unknown → the sentence goes without a number.

**Default catalogue order: complete cards first.** `Product.listingRank`
(real photo 2 + description 1; a card with neither but with characteristics
also gets 1, so a tool holder precedes the screws for it; a complete card **in
stock** gets 4 — since 28.12.2026, «под заказ» used to lead by name: 17 of the
first 24 in «Съёмники ступицы»; compare with `>= 3`, never `= 3`) is recomputed hourly by `ListingRankService`;
the default sort and search ties order by it before the name, so the cards
without a photo or text sink to the end. An explicit sort ignores it.
Supplier tab labels in front of a description («Файлы BULL Электроинструмент
Описание: …», «Описание:») are stripped by `stripTabHeaders` in
`supplier-text.ts`.

**Links in a category text** (28.12.2026): `[текст](/catalog/slug)` in
`Category.description` becomes a link in «О разделе» (`ArticleInline`, the
articles' parser). Not in the first paragraph — it is also the plain intro
under the heading. A list of sections for a buyer who goes elsewhere is
`category-see-also.ts`.

**SEO bits worth not undoing.** `robots.txt` closes the client-rendered
private screens (their `noindex` exists only after JS) and has Yandex
`Clean-param` for tracking tags and `sort`. og:image is our own
`/_ipx/…&s_1200x630&fit_contain&b_ffffff` (`utils/og-image.ts`), never the
supplier URL, and always **absolute** — the default `/og-image.png` is set in
`app.vue` from `siteUrl` (in `nuxt.config` `app.head` it was relative: the
home page, /brand, /sales). Product JSON-LD carries `gtin*` from the barcode,
`priceValidUntil` = last offer sync (`priceCheckedAt`) + 7 days **only while
that date is after today** — otherwise the field is left out, never
re-dated (`utils/product-jsonld.ts`; a past date makes Google drop the
offer, 12.11: tens of thousands of cards of unparsed suppliers), shipping
(no return policy: Merchant listings are closed to BY); `description` is cut
to ~1000 characters at a sentence. A card with neither a price nor a rating
gets no Product JSON-LD at all — Google counts one without `offers` as an
error (SEO audit, 17.12).
Product pages are `og:type=product` with `product:price:*`. The product
meta description (`utils/product-meta.ts`, unless we wrote `seoDescription`)
is the name, then by priority while ≤160 chars: up to two characteristics a
buyer chooses by (`utils/snippet-specs.ts` — a deny list drawn from 339 spec
names on 300 random cards, 14.12: identity, shipping, flags, «Назначение»,
«Тип», the bogus «Размеры ключей, мм»; ~30 % of cards have one), price,
stock, «По счёту для организаций и ИП», delivery, brand, phone. Baseline
CTR before it: 9.6 % at positions 1–3 (GSC 14.11–11.12). `Offer.itemCondition` is
`UsedCondition` when the name or a section on the product's path says «б/у»
(`offerItemCondition`); it used to be NewCondition for the б/у lifts too
(14.12). A category whose name another listable category carries
(`nameShared` from `GET /categories/:slug`; 90 names × 212 categories in Dec
2026) gets its parent in the template title and description — «Дрели
(Электроинструмент)» — `categoryTitleName` in `utils/category-seo.ts`; a
written `seoTitle` still wins. `Offer.availability` is InStock / BackOrder only
for `in_stock` / `out_of_stock`; «Уточняйте наличие» leaves it out. The
listing order always ends in `id` (`DEFAULT_LISTING_ORDER`): same-named twins
tied on rank and name and OFFSET paging repeated one and lost the other.
A product whose exact name another published product carries (`nameShared`,
by `@@index([status, name])`) shows brand and SKU in its title, H1, meta and
JSON-LD name (`utils/product-title.ts`). The pager is real links only on the
unfiltered default order (`crawlablePages`); `?search=` is closed in
robots.txt. Brand filters (`?brands=`) stay followable: Google shows 288 such
addresses (31 clicks in 28 days, 14.12) despite the canonical. The brand page
renders 12 of the brand's products, and brands with ≥10 products are in
sitemap-static. Product cards show «Статьи по теме» of their section. A category's `seoDescription` equal to its name counts as
empty and the template is used until an AI task writes one — and **nothing
seeds that echo any more**: `CategoryTreeService` created every category with
`seoTitle`/`seoDescription` = its own name (2 715 of 3 312 rows on prod,
2026-12-05), which the storefront ignored but the admin showed as written, so
the «пустое поле» filter never offered those categories for a text. New rows
are created empty and the nightly normalizer clears the stored echoes
(`seoEchoesCleared`, compared case- and «ё»-insensitively). **A product's SEO
echo is cleared the same way** (2026-12-06), by `repeatsCard` in
`supplier-text.ts` — see `parsing.md`: the page already ignored it
(`OWN_SEO_FIELDS` passes on only a text we wrote), the admin and the AI tasks'
«пустое поле» filter did not.

- **`/snabzhenie-predpriyatii`** (24.12) lists existing categories by the
  workplace (цех, ОТК, склад, автосервис), because the industrial branches lie
  deep and Google hardly showed them. The slugs are in the page; one that is
  renamed, merged or empty silently drops out — after a category merge check
  the list. A failed tree request is a 503, not an empty cached page.

## Перелинковка (30.12.2026)

- **Инструменты «Мастерской» у раздела и карточки** — `utils/category-tools.ts` (тест рядом с остальными). Ссылка только там, где расчёт решает покупку: подъёмник → бокс, насадка → момент, резание → режимы; не больше двух. Калькулятор веса — по точному списку: винты и саморезы он не считает. Статьи получают те же ссылки по своим разделам.
- **Парные разделы** — `utils/category-see-also.ts`: болт → гайка и шайбы той же прочности или стали, державка ↔ пластины, цанга ↔ патрон. Метчики и плашки — не пара (внутренняя и наружная резьба).
- **Размеры** (`SizeLinks.vue`) видны и при фильтре «В наличии», и на посадочной раздел × бренд (`/size-pages?category=&brand=` — только размеры, где есть товар марки; подписано «все марки»). В корневом «Крепеже» — болты, гайки и шайбы М6–М12.
- **Не делаем**: инструмент → ремкомплекты той же марки (марка не значит, что подойдёт), блок ссылок на `/zayavka` (уводит от отправки).
