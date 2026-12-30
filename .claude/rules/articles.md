---
paths:
  - "backend/src/articles/**"
  - "frontend/app/components/article/**"
  - "frontend/app/components/catalog/CatalogArticles.vue"
  - "frontend/app/pages/spravochnik/**"
  - "frontend/app/pages/stati/**"
  - "frontend/app/pages/admin/articles.vue"
  - "frontend/app/utils/article-*.ts"
  - "content/articles/**"
  - "scripts/articles-import.mjs"
---

# Справочник и статьи

`/spravochnik` (REFERENCE: стандарты крепежа, таблицы) and `/stati` (GUIDE: СТО, закупки для организаций), backend `articles/`, admin `/admin/articles` «Статьи».

- **Why it exists** (02.12.2026, owner: «делай справочник и гайды»). The
  domain is gost.by and searchers already arrive with «заклепочник ручной
  гост», «din 934 гост», «шпилька м12 класс прочности 8.8» — informational
  demand the catalogue alone cannot rank for. The articles link into the
  catalogue (crawl paths to the 67% of products Google did not know) and the
  catalogue links back (`CatalogArticles.vue`, «Статьи по теме»). The СТО
  guides sit where we already ranked 4–9 in Google (подъёмники б/у,
  опрокидыватели). Measure like the texts: Search Console clicks/impressions
  of the article URLs and of the categories they link, 4–6 weeks after
  publication — not a reason to mass-generate more.

- **The body is a markup subset, never HTML** (`utils/article-markup.ts`,
  tested in `server/utils/article-markup.test.ts`): `##`/`###`, lists,
  `| tables |`, `> note`, `**bold**`, `[text](/site-path or https://…)`,
  `::products search="…" category=slug limit=N title="…"`. Parsed into
  blocks and rendered as Vue nodes (`ArticleBody`, `ArticleInline`) — no
  `v-html`, so a pasted `<script>` is text and `javascript:` links are plain
  labels. Anything unknown is a paragraph. The JSON-LD escapes `<`.

- **Product blocks** (`ArticleProducts.vue`) fetch `GET /products` in stock
  on the server (the links must be in the HTML) and **collapse packs of one
  item** (`distinctProducts`: the name before its first bracket — STARFIX
  lists every pack of a bolt as its own product, and the row was four packs
  of М10×100). An empty or failed answer hides the block — relevance over a
  full row. Check a query on the live catalogue before writing it: «метчик»
  in «Резьбонарезной инструмент» returned only thread-repair taps.

- **«Статьи по теме» ranks the nearest category first** (`nearestFirst`):
  articles tagged on the category or any ancestor, four at most. Newest-first
  alone showed the general tables of «Метрический крепеж» on a DIN 933 leaf
  and dropped the DIN 933 article itself.

- **Addresses.** `ARTICLE_SECTION_PATH` (backend) = `ARTICLE_SECTIONS`
  (frontend) = `ARTICLE_PREFIX` (sitemap) — change all three. Slugs are
  unique across both sections; an article asked for under the other prefix is
  a 301 to its own. `publishedAt` is set once and kept through unpublish →
  publish. A save pings IndexNow with the article, its section list and an
  address it left (`changedPaths`). The sitemap lists published articles and
  a section page only once it has one; an empty section list is `noindex`.
  Route rules `swr: 900`.

- **Content lives in the repo** (`content/articles/*.md`: a `---` header of
  slug, section, title, seoTitle, seoDescription, lead, categories as slugs,
  then the body) and goes in through the admin API:
  `ADMIN_TOKEN=… node scripts/articles-import.mjs [--publish] [--dry-run]`
  (upsert by slug, inside the API container like the category-text scripts,
  `--api` defaults to `http://localhost:8000`). `--dry-run --api https://gost.by/api`
  checks every `/catalog/…` and article link of the bodies against the live
  tree and exits 2 on a broken one. An admin edit on the site is not written
  back to the file: after editing in `/admin/articles`, re-importing the
  file overwrites it.

- **Numbers in the reference are the risk.** Dimensions, strength classes and
  tap-drill sizes are standard values; tightening torques are labelled
  «ориентировочно» (μ ≈ 0.14, ~90% of yield) and send critical joints to the
  equipment's documentation. Any new table gets the same treatment.

- **«Читайте также» — только своя ветка каталога** (`relatedByBranch`, 30.12). Добор свежими ставил под динамометрический ключ воздуходувку и лобзик. Общий корневой раздел темой не считается; своих нет — блока нет. Новую статью привязывать к точному разделу, а не к корню.
