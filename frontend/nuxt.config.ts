// https://nuxt.com/docs/api/configuration/nuxt-config
import { fileURLToPath } from 'node:url'

/**
 * Яндекс.Метрика. Только в production-сборке: `npm run dev` иначе писал бы
 * localhost-визиты в боевой счётчик. Счётчик сам отслеживает переходы через
 * History API, так что SPA-навигация считается без ручных `ym('hit')`.
 * Хосты, которые он грузит и куда шлёт данные, открыты в CSP (deploy/caddy/Caddyfile).
 *
 * В админке счётчика нет: там были почти все «прямые заходы» — свои же
 * визиты и ссылки из Telegram-уведомлений. Сниппет не грузится на `/admin*`,
 * а переход в админку с витрины — полная загрузка страницы
 * (`plugins/metrika-admin.client.ts`), иначе его засчитал бы уже запущенный
 * на витрине счётчик через History API.
 *
 * Только с согласия посетителя (cookie-баннер, `composables/useCookieConsent.ts`):
 * сниппет лишь объявляет `window.__gostMetrika()` и вызывает его, когда в
 * localStorage `cookie-consent` уже лежит `choice: 'all'`; иначе его вызовет
 * «Принять все» в баннере. Аналитические cookie без согласия — риск по Закону
 * № 99-З, поэтому `<noscript>`-пиксель убран: без JS согласие не спросить.
 *
 * Секреты из адреса (`?token=` подтверждения e-mail, `?id=` заказа) в первом
 * хите заменяются на «-», а страницы сразу убирают их из адресной строки
 * (`utils/private-query.ts`) — иначе вебвизор хранил бы ссылку на чужой
 * заказ, а следующий хит повторял бы её как referrer (аудит 03.11, E02).
 */
/**
 * Нажатия до гидратации. Кнопка «В корзину» приходит в HTML раньше, чем Vue
 * повесит на неё обработчик: на медленном телефоне это секунды, и нажатие в
 * эту щель терялось (робот synthetic.yml поймал это 04.11). Этот скрипт
 * стоит первым в <head>, ловит нажатия по `[data-early-click]` до гидратации,
 * помечает кнопку `data-early-pending` (кнопка тускнеет — нажатие принято), а
 * `plugins/early-clicks.client.ts` повторяет их, как только страница ожила.
 */
const earlyClickScript = {
  key: 'early-clicks',
  innerHTML: `(function(d,w){if(w.__gostEarly)return;var q=w.__gostEarly=[];d.addEventListener('click',function(e){if(w.__gostHydrated)return;var t=e.target,el=t&&t.closest&&t.closest('[data-early-click]');if(!el)return;e.preventDefault();e.stopPropagation();var k=el.getAttribute('data-early-click');if(q.indexOf(k)<0){q.push(k);el.setAttribute('data-early-pending','')}},true)})(document,window);`,
}

const YANDEX_METRIKA_ID = 113800110
/**
 * Google Tag Manager (16.11.2026). Same rules as Metrika above: production
 * only, never on `/admin*`, and only with consent — `window.__gostGtm()` runs
 * on «Принять все», or at load when the stored consent is `v >= 2` (the
 * banner text that names Google; a visitor who accepted the Metrika-only
 * text is asked again). Whoever edits the container can put any script on
 * the storefront, but only hosts opened in the CSP (deploy/caddy/Caddyfile:
 * GTM, Google Analytics, Google Ads) can load or receive anything — a tag for
 * another service needs its hosts added there. GTM shares `dataLayer` with
 * Metrika's e-commerce (`utils/metrika.ts`), so it sees the same `add` /
 * `purchase` pushes. SPA navigation: a container needs a History Change
 * trigger (GA4's enhanced measurement does it by itself).
 */
const GTM_ID = 'GTM-WC86H7DJ'
/** Bump when the consent banner starts naming another service. */
const CONSENT_VERSION = 2
/**
 * Yandex Webmaster ownership of gost.by (account that owns the Metrika
 * counter; host added through the Webmaster API on 2026-11-05). Not a
 * secret — Webmaster only checks that the page carries it. Removing it
 * un-verifies the site.
 */
const YANDEX_WEBMASTER_VERIFICATION = '7a91085be3663873'
const isProdBuild = process.env.NODE_ENV === 'production'
const metrikaHead = isProdBuild
  ? {
      script: [
        earlyClickScript,
        {
          key: 'yandex-metrika',
          innerHTML: `window.__gostGtm=function(){if(window.__gostGtmLoaded||/^\\/admin(\\/|$)/.test(location.pathname))return;window.__gostGtmLoaded=1;var w=window,d=document;w.dataLayer=w.dataLayer||[];w.dataLayer.push({'gtm.start':new Date().getTime(),event:'gtm.js'});var k=d.createElement('script'),a=d.getElementsByTagName('script')[0];k.async=true;k.src='https://www.googletagmanager.com/gtm.js?id=${GTM_ID}';a.parentNode.insertBefore(k,a)};window.__gostMetrika=function(){if(window.ym||/^\\/admin(\\/|$)/.test(location.pathname))return;(function(m,e,t,r,i,k,a){m[i]=m[i]||function(){(m[i].a=m[i].a||[]).push(arguments)};m[i].l=1*new Date();for(var j=0;j<document.scripts.length;j++){if(document.scripts[j].src===r){return;}}k=e.createElement(t),a=e.getElementsByTagName(t)[0],k.async=1,k.src=r,a.parentNode.insertBefore(k,a)})(window,document,'script','https://mc.yandex.ru/metrika/tag.js?id=${YANDEX_METRIKA_ID}','ym');ym(${YANDEX_METRIKA_ID},'init',{ssr:true,webvisor:true,clickmap:true,ecommerce:'dataLayer',referrer:document.referrer,url:location.href.replace(/([?&](?:token|id)=)[^&#]*/g,'$1-'),accurateTrackBounce:true,trackLinks:true});};try{var c=JSON.parse(localStorage.getItem('cookie-consent')||'null');if(c&&c.choice==='all'){window.__gostMetrika();if(c.v>=${CONSENT_VERSION})window.__gostGtm();}}catch(e){}`,
        },
      ],
    }
  : { script: [earlyClickScript] }

export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: process.env.NODE_ENV !== 'production' },
  modules: ['@pinia/nuxt', '@nuxt/eslint', '@nuxt/image'],
  /**
   * `@nuxt/image` was in `modules` but unused — every product photo was
   * hot-linked straight from the supplier. Measured on one catalogue page:
   * 1.6 MB over 24 images, averaging 68 KB, served at 750x750 / 970x970 /
   * 1200x900 into a box that is ~230px wide on desktop and ~290px on a phone,
   * and with no `Cache-Control` on any of them, so every visit re-downloaded
   * the lot. Resizing the same photos through IPX gives 22 KB and 9 KB.
   *
   * `domains` is the allowlist IPX needs to fetch a remote original; without an
   * entry here the module refuses the URL and the image does not render.
   * Keep it in step with the hosts the parsers store: th-tool.by,
   * content.tools.by (tools.by's media host) and dukon.by — and our own S3
   * (hoster.by), where the worker copies those photos and `ProductImage.url`
   * then points (backend media/image-mirror.service.ts).
   */
  image: {
    domains: ['th-tool.by', 'content.tools.by', 'dukon.by', 'storage-1339.s3hoster.by'],
    // The catalogue grid tops out at ~300px per card and the gallery at 480px;
    // these are the only widths worth generating.
    screens: { card: 300, cardx2: 600, gallery: 480, galleryx2: 960 },
    format: ['webp'],
    quality: 80,
    /**
     * IPX takes the photo's `max-age` from the supplier's own response and
     * that header wins over the `/_ipx/**` route rule below: th-tool.by says
     * 300 s, so every gallery photo was re-fetched after five minutes
     * (PageSpeed: «время жизни кеша 5 мин»). Ignore theirs, send a week.
     */
    ipx: {
      http: { maxAge: 604800, ignoreCacheControl: true },
      /**
       * Modifiers are user input: IPX's default cap is 8192 px, and one
       * `enlarge&s_8192x8192` request OOM-killed the container. 1200 is the
       * og:image width, the largest we generate. The modifier allow-list and
       * the concurrency cap are in server/middleware/ipx-guard.ts.
       */
      maxOutputDimension: 1200,
      // Supplier photos are a few megapixels; sharp's default lets a 268 MP
      // source through, ~1 GB decoded.
      sharpOptions: { limitInputPixels: 40_000_000 },
    },
  },
  css: ['@/assets/scss/main.scss'],
  /**
   * Inline *all* SSR styles, the global `main.scss` included — the default
   * inlines only `.vue` styles and left `entry.css` (12 KB, 3.5 KB gzipped) as
   * the one render-blocking request on every first visit (PageSpeed: «запросы,
   * блокирующие отрисовку»). Costs those 3.5 KB on each HTML response, which
   * Nitro caches anyway. The CSS of components that were imported but not
   * rendered is turned into a non-blocking preload by
   * server/plugins/defer-unused-css.ts.
   */
  features: { inlineStyles: true },
  app: {
    head: {
      htmlAttrs: { lang: 'ru' },
      link: [
        // SVG first for crisp tabs on modern browsers, PNG/ICO as fallback.
        // Yandex wants a big one in the results (Webmaster: BIG_FAVICON_ABSENT)
        // — 120×120 is its size; 48 and 192 for Google and Android.
        // favicon.ico is a real ICO (16/32/48): it used to be a 48 px PNG
        // under that name, which Webmaster reported as FAVICON_ERROR.
        { rel: 'icon', type: 'image/svg+xml', href: '/logo-mark.svg' },
        { rel: 'icon', type: 'image/png', sizes: '120x120', href: '/favicon-120x120.png' },
        { rel: 'icon', type: 'image/png', sizes: '192x192', href: '/icon-192.png' },
        { rel: 'icon', type: 'image/png', sizes: '48x48', href: '/favicon-48x48.png' },
        { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon-32x32.png' },
        { rel: 'icon', type: 'image/png', sizes: '16x16', href: '/favicon-16x16.png' },
        { rel: 'shortcut icon', type: 'image/x-icon', href: '/favicon.ico' },
        { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' },
        { rel: 'manifest', href: '/site.webmanifest' },
        // Self-hosted Manrope (see assets/scss/main.scss). Both subsets are
        // preloaded: the latin one is not optional on a Russian page — it
        // holds the digits, spaces and punctuation, so «95 000+ позиций» in
        // the hero waited for it at the end of HTML → CSS → font (PageSpeed:
        // 2.3 s on the critical path, the LCP element). `crossorigin` is
        // required even same-origin, or the preload is fetched twice.
        { rel: 'preload', as: 'font', type: 'font/woff2', href: '/fonts/manrope-cyrillic.woff2', crossorigin: '' },
        { rel: 'preload', as: 'font', type: 'font/woff2', href: '/fonts/manrope-latin.woff2', crossorigin: '' },
      ],
      meta: [
        { name: 'color-scheme', content: 'light' },
        { name: 'theme-color', content: '#1d4ed8' },
        { name: 'apple-mobile-web-app-title', content: 'Gost.by' },
        // Default social preview: og:image / twitter:image are set in
        // app/app.vue as absolute URLs (the origin is runtime config);
        // pages with their own image override them.
        { property: 'og:image:width', content: '1200' },
        { property: 'og:image:height', content: '630' },
        { property: 'og:site_name', content: 'Gost.by' },
        { property: 'og:locale', content: 'ru_RU' },
        { name: 'yandex-verification', content: YANDEX_WEBMASTER_VERIFICATION },
      ],
      ...metrikaHead,
    },
  },
  routeRules: {
    /**
     * IPX answers with `max-age=300` by default, which defeats the point: the
     * whole win is the browser not re-fetching the photo. A week is safe
     * because a replaced photo almost always lands on a new supplier URL (both
     * th-tool.by and content.tools.by put an image id in the path), and it is
     * deliberately not `immutable` for the cases where it does not.
     */
    '/_ipx/**': {
      headers: {
        'cache-control': 'public, max-age=604800, stale-while-revalidate=86400',
      },
      /**
       * Deliberately NOT `cache: { … }`. Nitro's response cache serialises the
       * body as text: a 14 842-byte WebP came back as 53 088 bytes of invalid
       * data — the hit was 1600x faster and the image was broken. Caching
       * these server-side belongs in a CDN or a caching proxy in front of
       * Nitro, not in a route rule.
       */
    },
    // Self-hosted fonts: plain files, not hashed — rename the file if it is
    // ever replaced, rather than shortening this.
    '/fonts/**': {
      headers: { 'cache-control': 'public, max-age=31536000' },
    },
    '/': { swr: 60 },
    '/catalog': { swr: 30 },
    '/catalog/**': { swr: 30 },
    '/product/**': { isr: 900, swr: 900 },
    // Brand pages are aggregates over the catalogue — they only shift when a
    // parser adds or removes products, so they tolerate a longer window than
    // the catalogue itself.
    '/brand': { isr: 900, swr: 900 },
    '/brand/**': { isr: 900, swr: 900 },
    '/sales': { swr: 300 },
    // Static information pages: they change with a deploy, not with the
    // catalogue, so an hour of cache costs nothing.
    '/delivery': { swr: 3600 },
    '/organizaciyam': { swr: 3600 },
    '/zayavka': { swr: 3600 },
    '/snabzhenie-predpriyatii': { swr: 3600 },
    '/masterskaya': { swr: 3600 },
    '/masterskaya/**': { swr: 3600 },
    '/podbor': { swr: 900 },
    '/podbor/**': { swr: 900 },
    '/about': { swr: 3600 },
    '/contacts': { swr: 3600 },
    '/garantiya': { swr: 3600 },
    '/usloviya': { swr: 3600 },
    '/privacy': { swr: 3600 },
    // Articles change by hand, seldom; their «В наличии» blocks follow stock
    // loosely — 15 minutes, like a product page.
    '/spravochnik': { swr: 900 },
    '/spravochnik/**': { swr: 900 },
    '/stati': { swr: 900 },
    '/stati/**': { swr: 900 },
    '/cart': { ssr: false },
    '/checkout/**': { ssr: false },
    // Wishlist and comparison live in localStorage — nothing to render on the
    // server. Both carry noindex meta of their own.
    '/favorites': { ssr: false },
    '/compare': { ssr: false },
    // The account session is an HttpOnly cookie scoped to /api, so SSR never
    // sees it: these pages have nothing to render on the server (own noindex).
    '/login': { ssr: false },
    '/register': { ssr: false },
    '/account': { ssr: false },
    '/verify-email': { ssr: false },
    // «Публичная оферта» переименована в «Условия продажи»: документ больше не
    // оферта. Оба варианта ключом — route rules срабатывают раньше
    // нормализующего middleware, так что редирект получается в один шаг.
    '/oferta': { redirect: { to: '/usloviya', statusCode: 301 } },
    '/oferta/': { redirect: { to: '/usloviya', statusCode: 301 } },
    '/admin': { ssr: false },
    '/admin/**': { ssr: false },
    // `/sitemap.xml` and its child files carry no route cache on purpose: they
    // are all cut from one in-process snapshot (server/utils/sitemap.ts), which
    // is the expensive part and what keeps the index and children consistent.
  },
  nitro: {
    /**
     * Every `swr` response above is kept in Nitro's `cache` storage, and the
     * default production driver is a memory store that never evicts — so the
     * frontend's heap grew with every distinct URL a crawler fetched until the
     * container hit its `mem_limit` and was killed (502s from Caddy while it
     * restarted). This driver is the same in-memory cache with an LRU budget;
     * see server/storage/bounded-memory.ts. In production the cache is on
     * disk instead (server/storage/bounded-fs.ts, `NUXT_CACHE_DIR`, 1.5 GB
     * gzip-compressed, `NUXT_CACHE_DISK_MB`): ~45k pages instead of ~500, off
     * the heap, and kept across restarts of the same build. Without
     * `NUXT_CACHE_DIR` it is the bounded memory driver (`NUXT_CACHE_MAX_MB`).
     */
    storage: {
      cache: {
        driver: fileURLToPath(new URL('./server/storage/bounded-fs.ts', import.meta.url)),
        maxMb: 1536,
      },
    },
    // Dev (and the build step itself) keep the stock driver.
    devStorage: {
      cache: { driver: 'memory' },
    },
    // `useEvent()` anywhere in a request: server/plugins/ssr-visitor.ts finds
    // the visitor an SSR fetch is made for through it.
    experimental: {
      asyncContext: true,
    },
  },
  runtimeConfig: {
    apiBaseServer: process.env.API_BASE_SERVER || process.env.API_BASE || 'http://localhost:8000',
    // IndexNow ownership key, served at /<key>.txt (server/middleware/indexnow-key.ts).
    // Same value as the backend's INDEXNOW_KEY; NUXT_INDEXNOW_KEY at runtime.
    indexnowKey: '',
    public: {
      apiBase: process.env.NUXT_PUBLIC_API_BASE || '/api',
      siteUrl: process.env.NUXT_PUBLIC_SITE_URL || 'http://localhost:3000',
      // Must mirror the backend's DELIVERY_COST_* — the API is the authority
      // and recomputes them on every order; these only drive what we promise
      // on the storefront, so a mismatch would show the customer a wrong total.
      deliveryCourier: Number(process.env.DELIVERY_COST_COURIER ?? 20),
      deliveryPost: Number(process.env.DELIVERY_COST_POST ?? 10),
      // Terms of sale — the API enforces them (orders/order-terms.ts); these
      // only say them on the storefront.
      minOrderIndividual: Number(process.env.ORDER_MIN_INDIVIDUAL ?? 200),
      minOrderCompany: Number(process.env.ORDER_MIN_COMPANY ?? 50),
      freeDeliveryCompanyFrom: Number(process.env.FREE_DELIVERY_COMPANY_FROM ?? 600),
    },
  }
})
