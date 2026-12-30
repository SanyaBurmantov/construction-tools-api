---
paths:
  - "backend/src/perf/**"
  - "backend/src/traffic/**"
  - "backend/scripts/metrika-goals.mjs"
  - "frontend/app/utils/metrika.ts"
  - "frontend/app/utils/page-view.ts"
  - "frontend/app/plugins/metrika-goals.client.ts"
  - "frontend/app/plugins/page-views.client.ts"
  - "frontend/app/composables/useCookieConsent.ts"
  - "frontend/app/pages/admin/performance.vue"
  - "frontend/app/pages/admin/traffic.vue"
---

# Measurement: speed, traffic, Metrika

Request timing and SLOs, pg_stat_statements, facets cache, our page-view counter and the 404 journal, Yandex Metrika reports and goals.

- **Speed is measured, not guessed** (`perf/`, `/admin/performance`
  «Скорость»). Three sources: (1) every API request is timed from arrival to
  `finish` by `RequestTimingMiddleware` and aggregated per **route template**
  (`/products/:slug`, so one product is not a row) in the API process's
  memory — count, avg, p50/p95 over a 300-sample ring, max, 5xx, plus the
  last 100 requests over 1 s (`request-stats.ts`, bounded; a deploy resets
  it); (2) **pg_stat_statements** — loaded by the db service's `command`
  in `docker-compose.prod.yml` (with the Postgres sizing for this box:
  256 MB buffers, 1 GB effective cache, SSD costs, `log_min_duration_statement`
  1 s to the container log) and created by a migration — ranked by total
  time, mean time or calls, with a reset button for before/after an
  optimisation; (3) database vital signs: cache hit ratio, connections,
  statements running > 1 s right now, tables read by full scans, dead rows.
  `PerfService` checks every minute in the API: ≥ `PERF_ALERT_SLOW_COUNT`
  (20) requests over 1 s within 5 min **and** ≥ 5% of that window's requests
  → «🐢 Сайт отвечает медленно» in the Telegram alerts topic, at most every
  3 h and never in the first 15 min after a start (`isSlowSite`; owner,
  2026-12-30: a release always starts with empty caches, and 20 of 2 300 is
  a healthy site). A real outage is the uptime check's and the watchdog's. `/health/*` is left out of that
  alert (`ALERT_IGNORED_ROUTES`; owner, 2026-11-23: a slow probe is only an
  echo of the real routes, a failing one is the watchdog's and the uptime
  check's job) but stays on the screen. The external uptime check
  (`deploy/uptime-check.sh`) fails a 200 that is slower than `MAX_SECONDS`
  (5 s; 8 s for the uncached `/api/products` it now also checks).
  Measured 2026-11-03 before any tuning: cached pages ~50 ms (≈30 rps at 20
  parallel cold-TLS clients on a busy box), an uncached catalogue filter
  1–8 s. pg_stat_statements named the causes the same day: Prisma's
  `_count: { sourceProducts }` in the list include grouped every
  SourceProduct row per listing (7.9 s for «Крепеж»; now `offerCounts()` for
  the page's ids, 2 ms), and the `(status, listingRank, name)` index could not
  serve `listingRank DESC, name ASC` (now `listingRank DESC` in the index).
  **Don't put `_count` of a big relation into a list query's include.**
  A listing's total + facets (~0.5 s, most of its cost) are cached in the
  API's memory for **15 min** per filter set (`FACETS_CACHE_TTL_MS`; it was
  2 min) and then served stale for up to 6 h while one background refresh at
  a time renews them (30.12: crawlers walk hundreds of categories and each
  waited 1–3 s for an expired one; `actualTotal` corrects an old total by the
  page just read, or a last page would answer 404). A page is read in two
  steps, ids then cards, over an index that covers the ids — don't put card
  columns back into the paging query (page 5 642 took 2 s). And `FacetsWarmupService` — in the API process, where that cache
  lives — refreshes the whole catalogue, the home page's three rails
  (`HOME_RAIL_FILTERS`: onSale, inStock, core+inStock) and up to 40 category
  pages (header strip, featured, roots) every 10 min, one at a time, before
  they expire. The rails were missing until 2026-11-23: the home page
  re-renders every minute, their three summaries expired together and the
  render fired ~12 heavy queries at once — 2–3 s each on two cores, and every
  request in that second (`/health/ready`, `/products/:slug`) queued behind
  them. Same day: `GET /brands` (a published-product count for all ~650
  brands, asked by every catalogue render) was the database's biggest cost —
  512 000 calls × 164 ms since 03.11 — and is now shared for 10 min
  (`BRANDS_CACHE_TTL_MS`); and `onSale` queries read the whole catalogue to
  find nothing (0 discounted products) until the partial index
  `Product_on_sale_idx` (`WHERE "oldPrice" > "priceValue"`, no bound value in
  the predicate so Prisma's generic plans can use it; not in schema.prisma,
  like the FTS indexes).
  The route table also counts **DB operations per request**
  (`perf/query-context.ts`: an AsyncLocalStorage store opened by the timing
  middleware, counted by a `$use` in `PrismaService`) — a route averaging
  over `N_PLUS_ONE_QUERIES` (15) is flagged «похоже на N+1». And the
  **SLOs** are written down in `request-stats.ts` (`SLO_TARGETS`: catalogue
  99% ≤ 1 s, checkout 99% ≤ 2 s, whole API 95% ≤ 1 s, 5xx budgets) and
  shown met/missed on the same screen.

- **Traffic statistics** (`traffic/`, `PageView`, `/admin/traffic`
  «Посещаемость», 05.11 — the owner wanted Metrika-style numbers in our own
  admin). The browser reports each page shown (`POST /traffic/views`,
  `plugins/page-views.client.ts` + `utils/page-view.ts`): a **visit** starts
  after 30 min without a page (Metrika's rule), the visitor id is a random
  value in localStorage (identifies nobody), the device comes from the
  User-Agent (`traffic/visitor-agent.ts`, a Mac with touch = iPad), bot
  agents are dropped, admins and `/admin` are never counted. **Every 404**
  is a row too, reported by `error.vue` with the page that linked to it
  (`history.state.back` after a client-side move, `document.referrer` on a
  load) — the «Страница не найдена» journal. Months/days are Minsk calendar
  (`traffic-periods.ts`, tested); «this month» is compared with the *same
  stretch* of last month, never the whole of it. The dashboard shows four
  tiles from `GET /admin/traffic/summary`. `TRAFFIC_LOG_TTL_DAYS` (730),
  purged nightly by the worker. Starts empty on 2026-11-05 — Metrika keeps
  the history before that. Entry pages and most viewed pages come in **three
  windows** — today (Minsk day), 7 calendar days, 30 days (`landings` /
  `pages` stay the 30-day lists, `periods.today` / `periods.week` the rest;
  same in Metrika): cards are rewritten from each day's entries, and a page
  that brought people only today was lost under the 30-day leaders (owner,
  2026-12-15). `/traffic-polish` takes today's first, then the week's.
  **Moves into cards** (`transitions`, our counter only, same windows): a
  page that is neither an entry nor a 404 keeps in `referrer` the path of
  our page the visitor came from (the plugin sends it on a client-side move,
  `document.referrer` on a load) — which listing or search opened which
  card, to tune both (owner, 2026-12-15). No new column: `referrer`'s
  meaning is fixed by `isEntry` / `status`.
  **Yandex Metrika on the same screen** (`traffic/metrika.service.ts`,
  `metrika-report.ts` pure + tested): switch «Яндекс.Метрика / Наш счётчик»,
  default Metrika once connected. Counter 113800110 (`METRIKA_COUNTER_ID`),
  read-only OAuth token pasted on the screen → `SiteSetting metrika.token`
  (checked against the counter before it is kept, never sent back; env
  `METRIKA_TOKEN` as fallback). Each block is its own Reporting API request
  (a refused one becomes a warning, a 401 the whole error), cached 15 min in
  the API; 404s there = pageviews titled «…не найден…». The dashboard tiles
  prefer Metrika's summary. **Every Metrika number is people only**
  (`isRobot=='No'`): in the counter's first ten days 1 299 of 1 780 visits
  and 260 of 301 visits to a 404 were robots (headless Chrome, Singapore /
  China, walking old product URLs). Address lists (landings, pages, 404s)
  are read *with* robots and labelled so — under the people filter Metrika
  hides every URL row below its privacy threshold. They ask for **500 rows**,
  not 100: Metrika counts a full URL, so `/catalog` comes back as one row per
  filter combination and per `?page=`, `pathRows` adds them up by path, and a
  row outside the limit is lost from that sum (05.12: `/catalog` read 15
  landing visits against our own counter's 282). Each list is then cut to the
  top **15 paths** for the screen (`pathRows`' default).
  **Metrika is the smaller of the two counters, by design**: it loads only
  after «Принять все», ours counts everyone. Measured 05.12 over 30 days —
  the home page 334 visits in Metrika against 774 in ours,
  `/catalog/osnastka-k-elektroinstrumentu` 71 against 188. So read our
  counter for «which pages bring people»; Metrika is the one that knows
  *where they came from* (that day: 286 visits from Google, 254 direct, 155
  from Google Ads, 151 from `l.threads.com`) and the only one with the
  history before 05.11.
  **A page ours alone counts is a robot until shown otherwise** (16.12):
  `/catalog/hoztovary` had 268 entries in a week in ours and 0 in Metrika —
  every visit one page, «direct», desktop, a new visitor id each time, in the
  week of the 13.12 spike (1 307 visits against ~500 a day). The bot list
  in `visitor-agent.ts` misses a browser that runs our script and lies in its
  User-Agent, and `PageView` keeps neither address nor agent, so it cannot
  be named after the fact. Before taking such a page as a winner
  (`/traffic-polish`), check it against Metrika.

- **Обращения** (28.12, `ContactClick`, `/admin/traffic` → «Обращения, 30
  дней»): клики по телефону, Viber, Telegram и почте — то, ради чего сайт
  работает; в заказах и заявках их не видно. Пишет `POST /traffic/contacts`
  (`plugins/metrika-goals.client.ts` + `utils/contact-channel.ts`), согласие
  на cookie не нужно — как у просмотров. Источник — с первой страницы визита.
  Считаются люди за день, а не нажатия. Клик — ещё не разговор.

- **Metrika goals and e-commerce** (`utils/metrika.ts`, 05.11 — ads learn
  from orders, not clicks). **Metrika loads only after consent** (06.11,
  Закон № 99-З): the head snippet only defines `window.__gostMetrika()` and
  calls it when localStorage `cookie-consent` holds `choice: 'all'`; the
  banner (`LayoutCookieConsent`, `useCookieConsent`) calls it on «Принять
  все», «Настройки cookie» in the footer reopens it, a later refusal wipes
  `_ym*` and reloads. No `<noscript>` pixel. Without consent `window.ym` does
  not exist and goals are skipped — expect fewer visits than before 06.11. The storefront fires «JavaScript-событие» goals:
  `order` / `order_invoice` (with `order_price`), `lead`, `quote`,
  `price_list`, `register` / `register_company`, `checkout`, `add_to_cart`,
  `phone_click` / `messenger_click` (one delegated listener,
  `plugins/metrika-goals.client.ts`), plus `dataLayer` e-commerce `add` and
  `purchase`. The goals themselves are created in the counter by
  `backend/scripts/metrika-goals.mjs` (idempotent, needs a `metrika:write`
  token). Never rename a goal id — its goal stops counting; add a new one.

- **Google Tag Manager** (`GTM-WC86H7DJ`, 16.11 — asked for by the owner's
  side; `nuxt.config.ts` `__gostGtm`). Same rules as Metrika: production
  only, never `/admin*` (`plugins/metrika-admin.client.ts` reloads into the
  admin when either counter runs), **only after «Принять все»**. The consent
  record carries a version (`CONSENT_VERSION`, 2 — in `useCookieConsent.ts`
  *and* `nuxt.config.ts`, keep them equal): an «all» given to the
  Metrika-only banner (no `v`) keeps Metrika running but re-opens the banner,
  and GTM loads only after the new answer. Bump it whenever the banner starts
  naming another service. Refusal wipes `_ym*`, `_ga*`, `_gid`, `_gat*`,
  `_gcl*` and reloads if a counter ran. **CSP is the leash**: whoever edits
  the container can add any tag, but only GTM / GA4 / Google Ads hosts (and
  `tagmanager.google.com` for preview) are open in `deploy/caddy/Caddyfile`
  — a tag for another service is blocked until its hosts are added there on
  purpose. GTM and Metrika share `dataLayer`, so the container sees the
  e-commerce `add` / `purchase` pushes. The banner and `/privacy` (2.7,
  5.3.1, 9.2) name Google; the policy text waits for the lawyer like the
  rest.
