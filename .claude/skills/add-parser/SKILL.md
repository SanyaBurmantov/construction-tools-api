---
name: add-parser
description: Add a new supplier parser to the backend (construction-tools-api). Use when asked to "add a parser", "add a supplier/source", "parse site X", "sparsit'/добавить парсер/поставщика/источник", or to wire a new product source into the catalog. Covers the queue model, pure parse function, parser service, cron, module wiring, admin endpoints, env vars, and tests.
---

# Add a new supplier parser

This project ingests supplier products into two layers — `Product` (normalized
storefront card) and `SourceProduct` (raw supplier snapshot). A new parser plugs
into a fixed pipeline. **Copy an existing source**: `th-tools` for an HTML site (without its category
crawler, which is th-tool.by specific), `b2bit` for a JSON API.

Reference files (read these before writing anything):
- `backend/src/parser/supplier-queue-parser.ts` — the base class every supplier
  extends: queue stats, listing, retry, batch, per-URL outcome, `fetchSupplier`.
- `backend/src/parser/sites/th-tools-source.parser.ts` — a site read as HTML.
- `backend/src/parser/sites/b2bit-source.parser.ts` — a supplier with a JSON
  API and a login; the smallest one, and the newest: `git show --stat ce7288a`
  is the full list of files a new supplier touches.
- `sites/th-tools.parser.ts` / `sites/b2bit.parse.ts` — the pure halves, with
  their specs and `fixtures/`.
- `.claude/rules/parsing.md` and `catalog-identity.md` — why it is built so.
- `SUPPLIER_PARSER_DEVELOPMENT_GUIDE.md` — field-by-field normalization.

## Pipeline (what you are plugging into)

```
sitemap / listings / API ──refreshSitemaps()──▶ Sitemaps<Source> queue (PENDING)
                                                     │
 cron (every 30 min, worker) ─▶ ParserJobsService ─▶ processSitemapsBatch(limit, 1)
                                                     │  base class: claims rows, sleeps
                                                     │  the delay, watches for a ban
                                                     ▼
                                          parseProductUrl(url)   ← yours
                                            fetchSupplier → parse<Code>(html)  (pure)
                                            → categories (CategoryTreeService)
                                            → ProductIdentityService.save()
                                            → saveSpecifications() → SourceProduct
                                            → OffersService.onProductParsed()  (price)
                                                     ▼
              row DONE / SKIPPED / FAILED, 404/410 → the offer is withdrawn
                                                     ▼
                          ParserRuntimeStatus ──▶ /admin/parsing, GET /health/parser
```

## Decide the identifiers first

- `SOURCE_CODE` — stable kebab/short code, e.g. `tools-by`, `dukon`. Used in `Source.code`,
  settings keys and env names. Pick once, never change.
- `SOURCE_NAME` (display, e.g. `tools.by`), `SOURCE_BASE_URL`, `SOURCE_SITEMAP_URL`.
- Queue model name: `Sitemaps<Pascal>` (e.g. `SitemapsDukon`, `SitemapsToolsBy`).

## Steps

### 1. Queue model + migration
Add a queue model to `backend/prisma/schema.prisma`, identical in shape to
`SitemapsToolsBy` (fields: `id`, `url @unique`, `isVisited`, `status @default("PENDING")`,
`attempts`, `lastError?`, `lastTriedAt?`, `visitedAt?`). Then:
```bash
cd backend && npx prisma migrate dev --name add_<code>_sitemaps
```
Commit the generated migration. (Status values used in code: `PENDING`, `DONE`,
`FAILED`, `SKIPPED`; the UI also treats `PROBLEM` = `FAILED|SKIPPED`.)

### 2. Pure parse function — `sites/<code>.parser.ts`
Export `parse<Code>(html: string): TParsedProduct` (`{ name, price?, images, description?, specifications[] }`).
- Use `cheerio`; prefer **JSON-LD** (`script[type="application/ld+json"]`, walk `@graph`),
  then `h1` / `og:title` for name, gallery + `og:image` for images.
- Filter junk images (`isProductImage`): drop `data:`, `/resize_cache/`,
  `/bitrix/templates/`, `logo`, `sprite`, non `jpg|png|webp`. Dedupe, keep gallery order.
- Keep this function **DB-free and deterministic** so it can be unit-tested.

### 3. Parser service — `sites/<code>-source.parser.ts`
`@Injectable()`, `extends SupplierQueueParser`. The base class already has the
queue (`getQueueStats`, `getSitemaps`, `retry…`, `revalidateAllSitemaps`,
`processSitemapsBatch`, `processSitemapUrl`) — do not copy those bodies. Yours:
- `supplier` (`code`, `name`, `baseUrl`), `canonicalUrl(url)` (the one spelling
  the queue and the offer are keyed by), `isSkippedError(error)`.
- `refreshSitemaps()` — find product URLs, upsert them into the queue. A run
  that read pages and found **no** products throws: otherwise the site changed
  and the run still says SUCCESS.
- `parseProductUrl(url)` — fetch, parse, guard an empty name and anti-bot
  pages, category filter, then save (below).
- `previewProductUrl(url)` — the same reading, **no DB writes**; what
  `POST /admin/source-products/preview` shows.
- `beforeBatch()` if something must hold before rows are claimed (a login).
- **Every request goes through `this.fetchSupplier(url, init, opts)`**, never
  `fetchWithTimeout` or `fetch`: it picks direct or proxy and counts the answer
  towards the «блокирует» state on `/admin/parsing`.

Saving, in this order (copy it from `b2bit-source.parser.ts`):
- category: `CategoryTreeService.upsertBranch()` from the breadcrumbs, or the
  supplier category's mapping, or the fallback `unmapped-supplier-products`;
- brand: `identity.upsertBrand()`;
- product: `identity.save({ sourceId, url, baseSlug, data })`. **Identity is
  the offer `(sourceId, url)`, not the slug** — never upsert `Product` by slug;
- specs: `identity.saveSpecifications()`; raw ones also into the offer;
- offer: `SourceProduct` by `sourceId_url`, its price through
  `parser/offer-price.ts`;
- last, `offers.onProductParsed(product.id)` — **it sets the card's price**.
  Never write `priceValue`, `oldPrice`, `status` or `costPrice`: a new card is
  a `DRAFT` that `publishIfReady` puts on sale once it has a price, and a
  `HIDDEN` / `ARCHIVED` one is the admin's decision.

### 4. Cron — `sites/<code>.cron.ts`
Copy `b2bit.cron.ts` with its spec. Schedules only: each method checks
`settings.isSourceCronEnabled(code)` and calls `jobs.runFromCron(code, job)`.
The per-source lock, the runtime status and the run history are
`ParserJobsService`'s — no `isProcessing` flags. Take free minutes (th-tools
:00/:30, categories :05, prices :15; watchdog :07/:37; tools-by :10/:40, prices
:25; b2bit :15/:45; dukon :20/:50, prices :35).

### 5. Register the source
One declaration, then the switches that still list sources by hand:
- `parser/parser-settings.service.ts` — `PARSER_SOURCES` (code, name, `host`,
  `queuePrefix: '/<code>'`, env keys, defaults, `defaultEnabled: false`) and
  `DEFAULT_CATEGORY_FILTERS` (keep the footwear exclude, `parser-defaults.ts`).
  URLs are matched to a source by `host`; `/admin/parsing` builds the switches
  **and the queue tab** from this list — nothing to edit on the frontend.
- `parser/queue-table.ts` — the queue delegate and table name.
- `parser/parser-jobs.service.ts` — `jobsFor(code)`: refresh / process /
  revalidate with their button texts.
- `parser/parser-runtime-status.service.ts` — the queue counts `UNION` and the
  `s.code IN (…)` of offer freshness. Miss it and the health screen is silent
  about the source.
- `parser/parser-admin.controller.ts` — `getQueueStats` switch.
- `parser/parser.module.ts` — the service and the cron.

### 6. Admin endpoints
`admin.controller.ts`: the `queue/<code>` block (stats, rows, refresh, process,
retry-problems, retry one) — one-line calls to `queueStats` / `queueRows` /
`refreshQueue` / `processQueue` / `retryQueueProblems` / `retryQueueRow`.
`admin.service.ts`: the parser in the switch those use, and the source match for
`source-products/preview` and `/import` (the `isB2bit` lines).

### 7. Env vars
Add to `.env.example`, `.env.prod.example` and the shared backend environment
in `docker-compose.prod.yml` (the API and the worker both read it):
`<CODE>_CRON_ENABLED` (default `false`), `<CODE>_CRON_BATCH_LIMIT`,
`<CODE>_REQUEST_DELAY_MS`, `<CODE>_DISCOVERY_MAX_PAGES`, and a login if the
supplier has one. They are only defaults: a value saved in `/admin/parsing`
wins. **An empty env value overrides a code default** — do not pass a category
regex through compose when the default lives in code.

### 8. Tests and the note
- `sites/<code>.parse(r).spec.ts` + fixtures from real pages. The repo is
  public: no dealer prices or logins in fixtures.
- A paragraph about the supplier in `.claude/rules/parsing.md`: where the
  price comes from, which fields lie, how it is discovered.

### 9. Prices between full parses (when the queue lap takes days)
A listing page usually carries price and stock for many products at once. See
«price sweep» in `parsing.md` and `sites/*-price-sweep.service.ts`: pure
listing parser + the shared `price-sweep-writer.service.ts`.

## Before you finish — verify
```bash
cd backend
npm run lint          # prettier rules are errors; npm run lint -- --fix
npm run build
npm test -- --runInBand
npx prisma validate
```
Then a **prod dry-run** before enabling cron: deploy with `<CODE>_CRON_ENABLED=false`,
call `POST /api/admin/source-products/preview { "sourceId", "url" }` (ids: `GET
/api/admin/sources`; the row appears after the first refresh; see
`parser-ops` for the ways to sign in), eyeball the parsed fields, process a
batch of 5, then switch the source on in `/admin/parsing` — no redeploy.

## Definition of done (checklist)
- [ ] `Sitemaps<Source>` model + migration committed
- [ ] Pure `parse<Code>` + fixture test passing
- [ ] Service extends `SupplierQueueParser`; saves through `identity.save()`
      and `offers.onProductParsed()`; writes no price and no status
- [ ] Declared in `PARSER_SOURCES` and in every place of step 5
- [ ] Admin queue endpoints, preview and import work for the source
- [ ] Env vars in both `.env*.example` and `docker-compose.prod.yml`, cron off
- [ ] `parsing.md` has the supplier's paragraph
- [ ] `lint` + `build` + the whole `npm test` green; preview dry-run looks right
