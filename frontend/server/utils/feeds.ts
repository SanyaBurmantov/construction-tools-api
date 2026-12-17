/**
 * Product feeds for Yandex Goods (`/yml.xml`) and Google Merchant Center
 * (`/merchant.xml`).
 *
 * Mirrors `server/utils/sitemap.ts`: one hourly in-process snapshot fetched
 * from the internal backend endpoint `GET /products/feed` + `/categories/tree`
 * so parallel crawlers never hammer the API or OOM it. On refresh failure a
 * previously built snapshot keeps being served; on cold outage the route
 * responds with 503.
 */
import { createError } from 'h3'
import { escapeXml } from './sitemap.ts'

export type FeedProduct = {
  id: string
  slug: string
  name: string
  sku: string | null
  brand: string | null
  categoryId: string
  price: number
  oldPrice: number | null
  image: string
  description: string
}

export type FeedCategoryNode = {
  id: string
  name: string
  slug: string
  parentId?: string | null
  children?: FeedCategoryNode[]
}

export type FeedSnapshot = {
  products: FeedProduct[]
  categories: FeedCategoryNode[]
  fetchedAt: number
}

const SNAPSHOT_TTL_MS = 60 * 60 * 1000
const FETCH_TIMEOUT_MS = 60_000
const SHOP_NAME = 'Gost.by'
const COMPANY_NAME = 'ООО «МультиТул»'

let snapshot: FeedSnapshot | undefined
let inflight: Promise<FeedSnapshot> | undefined

/** Strip XML 1.0 illegal control chars, collapse whitespace and escape XML entities. */
export function xmlText(value: string, maxLen?: number): string {
  let clean = value
    // eslint-disable-next-line no-control-regex -- XML 1.0 forbids control characters below 0x20 except tab/LF/CR
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (maxLen && clean.length > maxLen) {
    clean = clean.slice(0, maxLen).replace(/\s+\S*$/, '').trim() || clean.slice(0, maxLen)
  }
  return escapeXml(clean)
}

/** Yandex YML requires offer `id` to be alphanumeric and at most 20 chars. */
export function ymlOfferId(id: string): string {
  const compact = id.replace(/[^a-zA-Z0-9]/g, '')
  return compact.slice(0, 20)
}

function isHttpsUrl(value?: string | null): value is string {
  return typeof value === 'string' && /^https:\/\/[^\s<>"]+$/.test(value)
}

type FlatCategory = { id: string, name: string, slug: string, parentId: string | null }

function flattenCategoryTree(nodes: FeedCategoryNode[], parentId: string | null = null): FlatCategory[] {
  const out: FlatCategory[] = []
  for (const node of nodes) {
    if (!node?.id || !node?.name) continue
    out.push({ id: node.id, name: node.name, slug: node.slug || node.id, parentId: node.parentId ?? parentId })
    if (node.children?.length) {
      out.push(...flattenCategoryTree(node.children, node.id))
    }
  }
  return out
}

/**
 * Yandex YML requires integer positive `<category id>` values. Keep only
 * categories actually referenced by feed products plus their ancestors, and
 * assign deterministic `1..N` IDs so diffs stay stable between builds.
 */
export function buildFeedCategories(tree: FeedCategoryNode[], usedCategoryIds: Set<string>) {
  const flat = flattenCategoryTree(tree)
  const byId = new Map(flat.map(cat => [cat.id, cat]))
  const kept = new Set<string>()
  for (const id of usedCategoryIds) {
    const seen = new Set<string>()
    for (let cur: string | null | undefined = id; cur && !seen.has(cur); cur = byId.get(cur)?.parentId) {
      seen.add(cur)
      if (byId.has(cur)) kept.add(cur)
    }
  }

  const ordered = [...kept]
    .map(id => byId.get(id)!)
    .sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : a.id.localeCompare(b.id)))

  const idToNum = new Map<string, number>()
  ordered.forEach((cat, idx) => idToNum.set(cat.id, idx + 1))

  const ymlList = ordered.map(cat => ({
    numId: idToNum.get(cat.id)!,
    parentNumId: cat.parentId ? idToNum.get(cat.parentId) : undefined,
    name: cat.name,
  }))

  const pathById = new Map<string, string>()
  for (const cat of ordered) {
    const trail: string[] = []
    const seen = new Set<string>()
    for (let cur: FlatCategory | undefined = cat; cur && !seen.has(cur.id); cur = cur.parentId ? byId.get(cur.parentId) : undefined) {
      seen.add(cur.id)
      trail.unshift(cur.name)
    }
    pathById.set(cat.id, trail.join(' > '))
  }

  return { ymlList, idToNum, pathById }
}

/** Format a positive price with two decimal places (`123.40`). */
function formatAmount(value: number): string {
  return value.toFixed(2)
}

export function renderYml(origin: string, data: FeedSnapshot): string {
  const base = origin.replace(/\/$/, '')
  const validProducts = data.products.filter(
    p => p.id && p.slug && p.name && p.price > 0 && isHttpsUrl(p.image)
  )
  const usedIds = new Set(validProducts.map(p => p.categoryId))
  const { ymlList, idToNum } = buildFeedCategories(data.categories, usedIds)

  const categoriesXml = ymlList
    .map(cat =>
      cat.parentNumId
        ? `      <category id="${cat.numId}" parentId="${cat.parentNumId}">${xmlText(cat.name)}</category>`
        : `      <category id="${cat.numId}">${xmlText(cat.name)}</category>`
    )
    .join('\n')

  const offersXml: string[] = []
  for (const p of validProducts) {
    const catNum = idToNum.get(p.categoryId)
    const offerId = ymlOfferId(p.id)
    if (!catNum || !offerId) continue
    const lines = [
      `      <offer id="${offerId}" available="true">`,
      `        <url>${escapeXml(`${base}/product/${p.slug}`)}</url>`,
      `        <price>${formatAmount(p.price)}</price>`,
    ]
    if (p.oldPrice && p.oldPrice > p.price) {
      lines.push(`        <oldprice>${formatAmount(p.oldPrice)}</oldprice>`)
    }
    lines.push(
      '        <currencyId>BYN</currencyId>',
      `        <categoryId>${catNum}</categoryId>`,
      `        <picture>${escapeXml(p.image)}</picture>`,
      '        <delivery>true</delivery>',
      '        <pickup>true</pickup>',
      `        <name>${xmlText(p.name, 150)}</name>`,
    )
    if (p.brand) lines.push(`        <vendor>${xmlText(p.brand, 100)}</vendor>`)
    if (p.sku) lines.push(`        <vendorCode>${xmlText(p.sku, 70)}</vendorCode>`)
    if (p.description) lines.push(`        <description>${xmlText(p.description, 500)}</description>`)
    lines.push('      </offer>')
    offersXml.push(lines.join('\n'))
  }

  const dateIso = new Date(data.fetchedAt).toISOString()
  return `<?xml version="1.0" encoding="UTF-8"?>
<yml_catalog date="${dateIso}">
  <shop>
    <name>${SHOP_NAME}</name>
    <company>${xmlText(COMPANY_NAME)}</company>
    <url>${escapeXml(base)}</url>
    <currencies>
      <currency id="BYN" rate="1"/>
    </currencies>
    <categories>
${categoriesXml}
    </categories>
    <offers>
${offersXml.join('\n')}
    </offers>
  </shop>
</yml_catalog>
`
}

export function renderMerchantXml(origin: string, data: FeedSnapshot): string {
  const base = origin.replace(/\/$/, '')
  const validProducts = data.products.filter(
    p => p.id && p.slug && p.name && p.price > 0 && isHttpsUrl(p.image)
  )
  const usedIds = new Set(validProducts.map(p => p.categoryId))
  const { pathById } = buildFeedCategories(data.categories, usedIds)

  const itemsXml: string[] = []
  for (const p of validProducts) {
    const productType = pathById.get(p.categoryId)
    const hasSale = Boolean(p.oldPrice && p.oldPrice > p.price)
    const lines = [
      '    <item>',
      `      <g:id>${xmlText(p.id, 50)}</g:id>`,
      `      <g:title>${xmlText(p.name, 150)}</g:title>`,
      `      <g:description>${xmlText(p.description || p.name, 500)}</g:description>`,
      `      <g:link>${escapeXml(`${base}/product/${p.slug}`)}</g:link>`,
      `      <g:image_link>${escapeXml(p.image)}</g:image_link>`,
      '      <g:availability>in_stock</g:availability>',
      '      <g:condition>new</g:condition>',
      hasSale
        ? `      <g:price>${formatAmount(p.oldPrice!)} BYN</g:price>`
        : `      <g:price>${formatAmount(p.price)} BYN</g:price>`,
    ]
    if (hasSale) {
      lines.push(`      <g:sale_price>${formatAmount(p.price)} BYN</g:sale_price>`)
    }
    if (p.brand) lines.push(`      <g:brand>${xmlText(p.brand, 70)}</g:brand>`)
    if (p.sku) lines.push(`      <g:mpn>${xmlText(p.sku, 70)}</g:mpn>`)
    if (!p.brand && !p.sku) lines.push('      <g:identifier_exists>no</g:identifier_exists>')
    if (productType) lines.push(`      <g:product_type>${xmlText(productType, 750)}</g:product_type>`)
    lines.push('    </item>')
    itemsXml.push(lines.join('\n'))
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>${SHOP_NAME}</title>
    <link>${escapeXml(base)}</link>
    <description>Инструмент, оборудование и крепёж в Беларуси</description>
${itemsXml.join('\n')}
  </channel>
</rss>
`
}

async function fetchFeedSnapshot(): Promise<FeedSnapshot> {
  const config = useRuntimeConfig()
  const apiBase = String(config.apiBaseServer).replace(/\/$/, '')
  const [products, categories] = await Promise.all([
    $fetch<FeedProduct[]>(`${apiBase}/products/feed`, { timeout: FETCH_TIMEOUT_MS }),
    $fetch<FeedCategoryNode[]>(`${apiBase}/categories/tree`, { timeout: FETCH_TIMEOUT_MS }),
  ])
  if (!Array.isArray(products) || !Array.isArray(categories)) {
    throw new Error('Unexpected product feed payload from the API')
  }
  return { products, categories, fetchedAt: Date.now() }
}

function refresh() {
  inflight ??= fetchFeedSnapshot()
    .then((fresh) => {
      snapshot = fresh
      return fresh
    })
    .finally(() => {
      inflight = undefined
    })
  return inflight
}

export async function getFeedSnapshot(): Promise<FeedSnapshot> {
  if (snapshot) {
    if (Date.now() - snapshot.fetchedAt > SNAPSHOT_TTL_MS) {
      refresh().catch((error) => {
        console.error('[feeds] refresh failed, serving the previous snapshot', error)
      })
    }
    return snapshot
  }

  try {
    return await refresh()
  } catch (error) {
    console.error('[feeds] API unavailable', error)
    throw createError({ statusCode: 503, statusMessage: 'Feed temporarily unavailable' })
  }
}
