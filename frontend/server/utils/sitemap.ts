/**
 * Sitemap data and XML, shared by `/sitemap.xml` (the index) and the child
 * files served by `server/middleware/sitemap-parts.ts`.
 *
 * Why an index: the single file used to list ~55 000 URLs in 9 MB — over the
 * protocol's 50 000-URL limit, so a crawler may reject it outright. The index
 * points at `sitemap-static.xml`, `sitemap-categories.xml`, `sitemap-top-N.xml`,
 * `sitemap-metalworking-N.xml` and `sitemap-products-N.xml` (`PRODUCTS_PER_SITEMAP` URLs each).
 *
 * Why two product groups (14.12): half the products are unknown to Google
 * (URL Inspection, 73 of 150) and the crawl has not come back for a month.
 * `sitemap-top-N` holds the complete cards on sale (in stock, photo and
 * description — the backend's `top`), `sitemap-products-N` the rest, so
 * Search Console's indexing report, filtered by sitemap, shows how each group
 * fares. No URL left the sitemap: the agreed measurement first. The child files
 * live at the site root on purpose: a sitemap may only list URLs at or below
 * its own directory, so `/sitemaps/products-1.xml` could not list `/product/…`.
 *
 * Why one snapshot: the expensive part is the backend call (every published
 * slug, ~52k rows), not the XML. It is fetched once and kept in-process for
 * `SNAPSHOT_TTL_MS`, and the index and every child are cut from that same
 * snapshot — so the index never announces a chunk the children disagree
 * about, and a crawler walking six files costs one backend request.
 *
 * Outage rule (unchanged): a failed fetch is never served as a valid, shorter
 * sitemap. With an earlier snapshot in hand, that snapshot keeps being served
 * (it is still the truth as far as we know); with none, the routes answer 503,
 * which a crawler retries and Nitro never caches.
 */
import { createError } from 'h3'

/**
 * `lastmod`: when the page text or its main photo changed (older APIs sent
 * `updatedAt`); `image`: the main photo, our own copy only.
 */
type ProductEntry = { slug: string, lastmod?: string | null, updatedAt?: string | null, image?: string | null, top?: boolean, metal?: boolean }
type ProductUrl = { slug: string, lastmod?: string, image?: string }
type CategoryTreeNode = { slug: string, children?: CategoryTreeNode[] }
type CategoryLastmod = { slug: string, lastmod?: string | null }
/**
 * `image`: the page's main photo, as `<image:image>` (2026-12-09). On 27.11 every
 * photo got a new URL and Google's product snippets lost their pictures; the
 * sitemap is how it learns the new ones without re-walking 100k pages.
 */
export type SitemapUrl = { loc: string, lastmod?: string, image?: string }

/** Comfortably under the 50 000 limit, and ~1.5 MB of XML per file. */
export const PRODUCTS_PER_SITEMAP = 10_000
const SNAPSHOT_TTL_MS = 60 * 60 * 1000
/** The slug list is one big query; give it room, but never hang a crawler. */
const FETCH_TIMEOUT_MS = 60_000

/** The backend's `ARTICLE_SECTION_PATH` (and `utils/article-section.ts`). */
const ARTICLE_PREFIX: Record<string, string> = { REFERENCE: '/spravochnik', GUIDE: '/stati' }

/**
 * A brand page is worth a sitemap entry once it has some goods to show: it
 * lists the brand's products since 14.12, and the sitemap had only `/brand`,
 * none of the 643 brand pages (SEO audit, 14.12).
 */
const BRAND_MIN_PRODUCTS = 10

const STATIC_PATHS = ['/', '/catalog', '/sales', '/brand', '/delivery', '/organizaciyam', '/snabzhenie-predpriyatii', '/zayavka', '/podbor/rezhimy-rezaniya', '/podbor/ves-krepezha', '/masterskaya', '/masterskaya/kalibr', '/masterskaya/lineika', '/masterskaya/markirovka', '/masterskaya/shtangencirkul', '/masterskaya/moment', '/masterskaya/boks-podemnik', '/masterskaya/profili', '/masterskaya/birki', '/contacts', '/about', '/garantiya', '/usloviya', '/privacy']

export type SitemapSnapshot = {
  /**
   * Complete cards on sale, then the rest. Each sorted by slug, so a product
   * stays in the same chunk between snapshots (until it changes group).
   */
  top: ProductUrl[]
  /** Станочный инструмент из прайсов: свой файл, свой отчёт в Search Console. */
  metalworking: ProductUrl[]
  products: ProductUrl[]
  /** `lastmod`: when the section's own text changed, absent while nobody wrote it. */
  categories: Array<{ slug: string, lastmod?: string }>
  /** Published «категория + бренд» landings: `<category slug>/<brand slug>`. */
  landings: Array<{ path: string, lastmod?: string }>
  /** Published articles: `/spravochnik/<slug>` or `/stati/<slug>`. */
  articles: Array<{ path: string, lastmod?: string }>
  /** Brands with at least `BRAND_MIN_PRODUCTS` products: `/brand/<slug>`. */
  brands: string[]
  /** Страницы «по размеру»: `/podbor/<slug>`. */
  sizePages: string[]
  /** Whether anything is on sale: an empty `/sales` is `noindex` and left out. */
  hasSales: boolean
  fetchedAt: number
}

let snapshot: SitemapSnapshot | undefined
let inflight: Promise<SitemapSnapshot> | undefined

function flattenCategories(nodes: CategoryTreeNode[]): string[] {
  return nodes.flatMap(node => [node.slug, ...flattenCategories(node.children || [])])
}

function isHttpsUrl(value?: string | null): value is string {
  return typeof value === 'string' && /^https:\/\/[^\s<>"]+$/.test(value)
}

function toLastmod(value?: string | null) {
  if (!value) return undefined
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
}

/**
 * Keep the previous snapshot's optional list when a background refresh hits a
 * transient failure, instead of overwriting a valid cache with `[]` for an hour.
 */
export function resolveOptional<T>(fresh: T | undefined, previous: T | undefined, fallback: T): T {
  if (fresh !== undefined) return fresh
  return previous !== undefined ? previous : fallback
}

async function fetchSnapshot(previous?: SitemapSnapshot): Promise<SitemapSnapshot> {
  const config = useRuntimeConfig()
  const apiBase = String(config.apiBaseServer).replace(/\/$/, '')

  // No `?depth=`: the full tree is what the sitemap needs.
  const [products, categories, categoryDates, landings, articles, brands, sales, sizes] = await Promise.all([
    $fetch<ProductEntry[]>(`${apiBase}/products/sitemap`, { timeout: FETCH_TIMEOUT_MS }),
    $fetch<CategoryTreeNode[]>(`${apiBase}/categories/tree`, { timeout: FETCH_TIMEOUT_MS }),
    // `lastmod` per category, additive like the landings below: on a cold start
    // an older API leaves the URLs without dates; on refresh a failure keeps the
    // previous snapshot's dates instead of wiping them for an hour.
    $fetch<CategoryLastmod[]>(`${apiBase}/categories/sitemap`, { timeout: FETCH_TIMEOUT_MS })
      .catch(() => undefined),
    $fetch<Array<{ categorySlug: string, brandSlug: string, updatedAt?: string }>>(
      `${apiBase}/storefront/landings`,
      { timeout: FETCH_TIMEOUT_MS },
    ).catch(() => undefined),
    $fetch<Array<{ slug: string, section: string, updatedAt?: string }>>(
      `${apiBase}/articles/sitemap`,
      { timeout: FETCH_TIMEOUT_MS },
    ).catch(() => undefined),
    $fetch<Array<{ slug?: string | null, _count?: { products?: number } }>>(
      `${apiBase}/brands`,
      { timeout: FETCH_TIMEOUT_MS },
    ).catch(() => undefined),
    // Additive: unknown counts as «есть акции» (or preserves previous snapshot).
    $fetch<{ pagination?: { total?: number } }>(`${apiBase}/products`, {
      params: { onSale: true, limit: 1 },
      timeout: FETCH_TIMEOUT_MS,
    }).catch(() => undefined),
    $fetch<Array<{ pages: Array<{ slug: string }> }>>(`${apiBase}/size-pages`, { timeout: FETCH_TIMEOUT_MS })
      .catch(() => undefined),
  ])

  if (!Array.isArray(products) || !Array.isArray(categories)) {
    throw new Error('Unexpected sitemap payload from the API')
  }

  const toUrl = (product: ProductEntry): ProductUrl => ({
    slug: product.slug,
    lastmod: toLastmod(product.lastmod ?? product.updatedAt),
    image: isHttpsUrl(product.image) ? product.image : undefined,
  })
  const bySlug = (a: ProductUrl, b: ProductUrl) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0)
  const listed = products.filter(product => product.slug)
  const prevCategoryDates = new Map(
    (previous?.categories ?? [])
      .filter(row => row.lastmod)
      .map(row => [row.slug, row.lastmod as string]),
  )
  const categoryLastmods = Array.isArray(categoryDates)
    ? new Map(
        categoryDates
          .filter(row => row.slug && row.lastmod)
          .map(row => [row.slug, row.lastmod as string]),
      )
    : prevCategoryDates

  const freshLandings = Array.isArray(landings)
    ? landings
        .filter(landing => /^[a-z0-9-]+$/.test(landing.categorySlug) && /^[a-z0-9-]+$/.test(landing.brandSlug))
        .map(landing => ({
          path: `${landing.categorySlug}/${landing.brandSlug}`,
          lastmod: toLastmod(landing.updatedAt),
        }))
    : undefined

  const freshArticles = Array.isArray(articles)
    ? articles
        .filter(article => /^[a-z0-9-]+$/.test(article.slug) && ARTICLE_PREFIX[article.section])
        .map(article => ({
          path: `${ARTICLE_PREFIX[article.section]}/${article.slug}`,
          lastmod: toLastmod(article.updatedAt),
        }))
    : undefined

  const freshBrands = Array.isArray(brands)
    ? brands
        .filter(brand => (brand._count?.products ?? 0) >= BRAND_MIN_PRODUCTS)
        .map(brand => brand.slug ?? '')
        .filter(slug => /^[a-z0-9-]+$/.test(slug))
        .sort()
    : undefined

  const freshHasSales = sales?.pagination?.total !== undefined
    ? sales.pagination.total !== 0
    : undefined

  return {
    top: listed.filter(product => product.top).map(toUrl).sort(bySlug),
    metalworking: listed.filter(product => product.metal && !product.top).map(toUrl).sort(bySlug),
    products: listed.filter(product => !product.top && !product.metal).map(toUrl).sort(bySlug),
    categories: [...new Set(flattenCategories(categories).filter(Boolean))].map(slug => ({
      slug,
      lastmod: toLastmod(categoryLastmods.get(slug)),
    })),
    landings: resolveOptional(freshLandings, previous?.landings, []),
    articles: resolveOptional(freshArticles, previous?.articles, []),
    brands: resolveOptional(freshBrands, previous?.brands, []),
    sizePages: resolveOptional(
      Array.isArray(sizes) ? sizes.flatMap(family => family.pages.map(page => page.slug)) : undefined,
      previous?.sizePages,
      [],
    ),
    hasSales: resolveOptional(freshHasSales, previous?.hasSales, true),
    fetchedAt: Date.now(),
  }
}

function refresh() {
  inflight ??= fetchSnapshot(snapshot)
    .then((fresh) => {
      snapshot = fresh
      return fresh
    })
    .finally(() => {
      inflight = undefined
    })
  return inflight
}

/**
 * The current snapshot. Fresh → returned as is. Stale → returned at once while
 * a refresh runs in the background (a failed refresh keeps the stale one).
 * None → fetched now; a failure is a 503.
 */
export async function getSitemapSnapshot(): Promise<SitemapSnapshot> {
  if (snapshot) {
    if (Date.now() - snapshot.fetchedAt > SNAPSHOT_TTL_MS) {
      refresh().catch((error) => {
        console.error('[sitemap] refresh failed, serving the previous snapshot', error)
      })
    }
    return snapshot
  }

  try {
    return await refresh()
  } catch (error) {
    console.error('[sitemap] API unavailable', error)
    throw createError({ statusCode: 503, statusMessage: 'Sitemap temporarily unavailable' })
  }
}

/** The product files: `sitemap-top-N.xml` and `sitemap-products-N.xml`. */
export type ProductGroup = 'top' | 'metalworking' | 'products'

/** At least one `products` file, as before; the others only while they hold something. */
export function productChunkCount(data: SitemapSnapshot, group: ProductGroup) {
  const chunks = Math.ceil(data[group].length / PRODUCTS_PER_SITEMAP)
  return group === 'products' ? Math.max(1, chunks) : chunks
}

export function siteOrigin() {
  return String(useRuntimeConfig().public.siteUrl).replace(/\/$/, '')
}

/**
 * The fixed pages (`/sales` only while something is on sale), plus the
 * article sections — a section's list only once it has an article (an empty
 * one is `noindex`).
 */
export function staticUrls(origin: string, data?: SitemapSnapshot): SitemapUrl[] {
  const articles = data?.articles ?? []
  const sections = [...new Set(articles.map(article => article.path.slice(0, article.path.lastIndexOf('/'))))]
  return [
    ...STATIC_PATHS
      .filter(path => path !== '/sales' || data?.hasSales !== false)
      .map(path => ({ loc: `${origin}${path}` })),
    ...sections.map(path => ({ loc: `${origin}${path}` })),
    ...articles.map(article => ({ loc: `${origin}${article.path}`, lastmod: article.lastmod })),
    ...(data?.sizePages.length ? ['/podbor', ...data.sizePages.map(slug => `/podbor/${slug}`)] : [])
      .map(path => ({ loc: `${origin}${path}` })),
    ...(data?.brands ?? []).map(slug => ({ loc: `${origin}/brand/${slug}` })),
  ]
}

export function categoryUrls(origin: string, data: SitemapSnapshot): SitemapUrl[] {
  return [
    ...data.categories.map(category => ({ loc: `${origin}/catalog/${category.slug}`, lastmod: category.lastmod })),
    ...data.landings.map(landing => ({ loc: `${origin}/catalog/${landing.path}`, lastmod: landing.lastmod })),
  ]
}

/** `page` is 1-based; an out-of-range page is an empty list. */
export function productUrls(origin: string, data: SitemapSnapshot, group: ProductGroup, page: number): SitemapUrl[] {
  const start = (page - 1) * PRODUCTS_PER_SITEMAP
  return data[group]
    .slice(start, start + PRODUCTS_PER_SITEMAP)
    .map(product => ({ loc: `${origin}/product/${product.slug}`, lastmod: product.lastmod, image: product.image }))
}

/** The newest `lastmod` of a chunk — what the index reports for that file. */
export function latestLastmod(urls: SitemapUrl[]) {
  let latest: string | undefined
  for (const url of urls) {
    if (url.lastmod && (!latest || url.lastmod > latest)) latest = url.lastmod
  }
  return latest
}

/**
 * The same date for a product chunk the index names, without building its URLs.
 * `/sitemap.xml` reported every chunk's date through `productUrls`, so one
 * request to the index built a `{ loc, lastmod, image }` object for all ~126k
 * products — the whole catalogue allocated and thrown away, in a container
 * with 384 MB — only to take the largest of their dates.
 */
export function latestProductLastmod(data: SitemapSnapshot, group: ProductGroup, page: number) {
  const start = (page - 1) * PRODUCTS_PER_SITEMAP
  const products = data[group]
  const end = Math.min(start + PRODUCTS_PER_SITEMAP, products.length)
  let latest: string | undefined
  for (let i = start; i < end; i += 1) {
    const lastmod = products[i]?.lastmod
    if (lastmod && (!latest || lastmod > latest)) latest = lastmod
  }
  return latest
}

export function escapeXml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function entry(tag: 'url' | 'sitemap', url: SitemapUrl) {
  const lastmod = url.lastmod ? `\n    <lastmod>${url.lastmod}</lastmod>` : ''
  const image = tag === 'url' && url.image
    ? `\n    <image:image>\n      <image:loc>${escapeXml(url.image)}</image:loc>\n    </image:image>`
    : ''
  return `  <${tag}>\n    <loc>${escapeXml(url.loc)}</loc>${lastmod}${image}\n  </${tag}>`
}

export function renderUrlset(urls: SitemapUrl[]) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"${urls.some(url => url.image) ? ' xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"' : ''}>
${urls.map(url => entry('url', url)).join('\n')}
</urlset>
`
}

export function renderSitemapIndex(sitemaps: SitemapUrl[]) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemaps.map(sitemap => entry('sitemap', sitemap)).join('\n')}
</sitemapindex>
`
}
