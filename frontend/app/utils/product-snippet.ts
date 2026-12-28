import { formatCompactPrice } from './product-title.ts'

export type ProductSnippetOffer = {
  price?: number | null
  currency?: string | null
  priceFrom?: boolean
  stockStatus?: string | null
}

const MAX_LENGTH = 160
const HAS_PRICE = /\d[\d\s,.]*\s*(?:byn|руб|р\.)/iu
const HAS_STOCK = /в\s+наличии/iu
const STANDARD_TERMS =
  /\s*(?:Доставка по Беларуси,\s*оплата по безналу для организаций\.|Оплата по безналу для организаций\.)$/iu

function truncateAtWord(text: string, max: number): string {
  if (text.length <= max) return text
  const cut = text.slice(0, max - 1)
  const space = cut.lastIndexOf(' ')
  return `${(space > max / 2 ? cut.slice(0, space) : cut).replace(/[\s,.;:–—-]+$/, '')}…`
}

/**
 * Обогащает ручной/ИИ `seoDescription` динамической ценой и «В наличии» на SSR.
 * В БД цену и остаток не хранят (они меняются ежедневно), поэтому без этого
 * шага переписанные карточки теряли цену и наличие в сниппетах Google и Яндекса.
 */
export function enrichProductMetaDescription(
  seoDescription: string,
  offer: ProductSnippetOffer,
): string {
  const base = seoDescription.trim().replace(/\s+/g, ' ')
  if (!base) return ''

  const parts: string[] = []
  const compactPrice = !HAS_PRICE.test(base)
    ? formatCompactPrice(offer.price, offer.currency, offer.priceFrom)
    : null
  if (compactPrice) parts.push(`Цена ${compactPrice}.`)
  if (offer.stockStatus === 'in_stock' && !HAS_STOCK.test(base)) {
    parts.push('В наличии.')
  }
  return parts.length ? withOfferText(base, parts.join(' ')) : base
}

/**
 * То же для написанного `seoDescription` раздела: «Цены от 15 BYN.». Шаблон
 * описания цену называет, а написанный текст её терял — на 28.12 цена была в
 * сниппете у 13 из 199 самых показываемых разделов.
 */
export function enrichCategoryMetaDescription(
  seoDescription: string,
  minPrice: number | null | undefined,
  /** «50 товаров» — вместо цены, когда честной цены «от» нет. */
  countText?: string,
): string {
  const base = seoDescription.trim().replace(/\s+/g, ' ')
  if (!base || HAS_PRICE.test(base)) return base
  const price = formatCompactPrice(minPrice, 'BYN')
  if (price) return withOfferText(base, `Цены от ${price}.`)
  return countText ? withOfferText(base, `В каталоге ${countText}.`) : base
}

/**
 * Минимальная цена раздела, если она похожа на цену его товаров. Одна заглушка
 * за рубль среди стеллажей давала сниппет «Стеллажи… Цены от 1 BYN» (28.12):
 * ниже десятой части медианы первой страницы цену не называем.
 */
export function representativeMinPrice(
  min: number | null | undefined,
  pagePrices: Array<number | null | undefined>,
): number | null {
  if (!min) return null
  const prices = pagePrices.filter((p): p is number => !!p && p > 0).sort((a, b) => a - b)
  const median = prices[Math.floor(prices.length / 2)]
  return median && min < median / 10 ? null : min
}

/** Дописывает цену/наличие, укладываясь в MAX_LENGTH: сначала ужимает условия, потом текст. */
function withOfferText(base: string, offerText: string): string {
  const direct = `${base} ${offerText}`
  if (direct.length <= MAX_LENGTH) return direct

  const hadStandardTerms = STANDARD_TERMS.test(base)
  const body = base.replace(STANDARD_TERMS, '').trim()
  if (hadStandardTerms && body) {
    const variants = [
      `${body} ${offerText} Доставка по Беларуси, безнал.`,
      `${body} ${offerText} Безнал для организаций.`,
      `${body} ${offerText}`,
    ]
    for (const candidate of variants) {
      if (candidate.length <= MAX_LENGTH) return candidate
    }
  }

  const headMax = Math.max(40, MAX_LENGTH - offerText.length - 1)
  // Целые предложения лучше обрывка «По счёту для…», если от текста остаётся большая часть.
  const sentences = (body || base).slice(0, headMax).match(/^.*[.!?](?=\s|$)/u)?.[0]
  if (sentences && sentences.length >= headMax * 0.6) return `${sentences} ${offerText}`
  return `${truncateAtWord(body || base, headMax)} ${offerText}`
}
