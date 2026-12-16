import { formatPrice } from '~/composables/useFormatPrice'
import { snippetSpecs, type SnippetSpec } from '~/utils/snippet-specs'

/**
 * Meta description of a product page, built from our own data only.
 *
 * It used to be the supplier's `descriptionShort`, which on some sources is
 * the supplier's own SEO blurb — «Купить … в Минске с гарантией… ☎ <their
 * phone>». That put another shop's phone and city into our search snippet and
 * our og:description, and duplicated their text. The template says what the
 * snippet is for: what it is, the price, whether it is in stock, and how to
 * get it — terms taken from the delivery page (courier, post across Belarus,
 * free pickup in Vitebsk), nothing promised that the site does not.
 *
 * Since 14.12 it also carries what a buyer chooses by — up to three short
 * characteristics (`snippet-specs.ts`) — and who we sell to: 84 of 100 random
 * cards had only the name and the delivery phrase, and product pages at
 * positions 1–3 drew a 9.6 % CTR (Search Console, 14.11–11.12). Facts go in
 * by priority while they fit.
 *
 * 16.12: it ends the way the texts we write do («Доставка по Беларуси, оплата
 * по безналу для организаций.»), without «самовывоз в Витебске» and our phone:
 * a snippet is not where anyone dials, and a city in it narrows a shop that
 * delivers to the whole country. «Под заказ» is left to the page — Google
 * prints the stock from the JSON-LD on two thirds of our impressions (Search
 * Console, product snippets), and the words alone read as «not available».
 */
export type ProductMetaInput = {
  name: string
  brand?: string | null
  price?: number | null
  currency?: string | null
  /** Several supplier offers: the price shown is the best one, «от X». */
  priceFrom?: boolean
  stockStatus?: string | null
  /** The card's characteristics in display order (`productSpecs`). */
  specs?: SnippetSpec[] | null
}

const MAX_LENGTH = 160
/** Registration and `POST /orders` take organisations and ИП only (06.11). */
const TERMS = 'Доставка по Беларуси, оплата по безналу для организаций.'
const TERMS_SHORT = 'Оплата по безналу для организаций.'

function truncateAtWord(text: string, max: number) {
  if (text.length <= max) return text
  const cut = text.slice(0, max - 1)
  const space = cut.lastIndexOf(' ')
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s,.;:–—-]+$/, '')}…`
}

export function buildProductMetaDescription(input: ProductMetaInput) {
  const name = input.name.trim().replace(/[\s.]+$/, '')

  const core: string[] = []
  if (input.price != null && input.price > 0) {
    core.push(`Цена ${input.priceFrom ? 'от ' : ''}${formatPrice(input.price, input.currency)}.`)
  }
  if (input.stockStatus === 'in_stock') core.push('В наличии.')

  const tail = core.join(' ')
  // The name always leads; it gives way to the price and stock, not the other
  // way round.
  const shortName = truncateAtWord(name, Math.max(40, MAX_LENGTH - tail.length - 2))
  const lead = shortName.endsWith('…') ? shortName : `${shortName}.`

  // Then each extra while it fits, most useful first: the characteristics,
  // the terms, the brand when the name does not say it.
  const brand = input.brand?.trim()
  const parts = { specs: '', brand: '', terms: '' }
  const render = () => [lead, parts.brand, parts.specs, tail, parts.terms].filter(Boolean).join(' ')
  const tryAdd = (key: keyof typeof parts, text: string) => {
    const before = parts[key]
    parts[key] = text
    if (render().length > MAX_LENGTH) parts[key] = before
  }

  // Three characteristics if they fit, else fewer.
  const specs = snippetSpecs(input.specs, name, 3).map(spec => `${spec.name}: ${spec.value}`)
  for (let count = specs.length; count > 0 && !parts.specs; count -= 1) {
    tryAdd('specs', `${specs.slice(0, count).join(', ')}.`)
  }
  tryAdd('terms', TERMS)
  if (!parts.terms) tryAdd('terms', TERMS_SHORT)
  if (brand && !name.toLowerCase().includes(brand.toLowerCase())) tryAdd('brand', `Бренд ${brand}.`)

  return render()
}
