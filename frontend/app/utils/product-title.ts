/**
 * The product's name as its title and H1 show it. Suppliers list one item
 * under several brands with the very same name («Головка 30мм (6гр.), 1/2''»
 * of Forsage, RockFORCE, FORCEKRAFT, JCB); for such a name the brand and the
 * SKU are added, each only when the name does not say it already. A unique
 * name stays as it is.
 *
 * Pure and import-free so `npm test` can run it under plain Node.
 */
export function productTitleName(
  name: string,
  brand: string | null | undefined,
  sku: string | null | undefined,
  nameShared: boolean | null | undefined
): string {
  if (!nameShared) return name
  const lower = name.toLowerCase()
  const extras = [brand, sku]
    .map(value => value?.trim())
    .filter((value): value is string => Boolean(value) && !lower.includes(value!.toLowerCase()))
  return extras.length ? `${name}, ${extras.join(' ')}` : name
}

/**
 * The name as the search result shows it — `<title>` and the lead of the meta
 * description of a card we have not written a `seoTitle` for (nine of ten,
 * 16.12). The supplier's name is kept word for word, only its typing is
 * cleaned: inches typed as two apostrophes («1/2''», 8 % of names) and a
 * bracket glued to the word before it («1/2''(L-100мм)», 7 %). Capitals stay:
 * in the catalogue they are mostly brands and codes (МАСТАК, «ВОЛАТ ЛЮКС»,
 * «КМНУ АДЕ 000-01СБ»), not shouting.
 */
export function searchTitleName(name: string): string {
  return name
    .replace(/''/g, '"')
    .replace(/([^\s(])\(/g, '$1 (')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\.+$/, '')
}

export type ProductTitleOffer = {
  price?: number | null
  currency?: string | null
  priceFrom?: boolean
}

const BUY_WORD = /(^|[^\p{L}])купить(?![\p{L}])/iu
const HAS_PRICE = /\d[\d\s,.]*\s*(?:byn|руб|р\.)/iu

/** Компактная цена для `<title>` и сниппета: «2 185 BYN», «64,50 BYN». */
export function formatCompactPrice(
  value: number | null | undefined,
  currency?: string | null,
  priceFrom?: boolean,
): string | null {
  if (value == null || !Number.isFinite(value) || value <= 0) return null
  const code = currency?.trim().toUpperCase()
  const unit = code && /^[A-Z]{3}$/.test(code) ? code : 'BYN'
  const hasKopecks = Math.round(value * 100) % 100 !== 0
  const formatted = new Intl.NumberFormat('ru-BY', {
    minimumFractionDigits: hasKopecks ? 2 : 0,
    maximumFractionDigits: hasKopecks ? 2 : 0,
  })
    .format(value)
    .replace(/\u00a0/g, ' ')
  return `${priceFrom ? 'от ' : ''}${formatted} ${unit}`
}

/**
 * Собирает `<title>` карточки товара для Google и Яндекса: добавляет
 * коммерческий маркер «купить», актуальную цену (если есть и ещё не указана)
 * и «| Gost.by» в пределах длины, которую не обрезает выдача.
 */
export function productPageTitle(title: string, offer?: ProductTitleOffer): string {
  const clean = title.trim()
  if (!clean) return 'Товар | Gost.by'

  const price = !HAS_PRICE.test(clean)
    ? formatCompactPrice(offer?.price, offer?.currency, offer?.priceFrom)
    : null

  if (price) {
    const hasBuy = BUY_WORD.test(clean)
    const candidates = hasBuy
      ? [`${clean} — ${price} | Gost.by`, `${clean} — ${price}`]
      : [
          `${clean} — купить, ${price} | Gost.by`,
          `${clean} — ${price} | Gost.by`,
          `${clean} — купить, ${price}`,
          `${clean} — ${price}`,
        ]
    for (const candidate of candidates) {
      const limit = candidate.endsWith('| Gost.by') ? 75 : 78
      if (candidate.length <= limit) return candidate
    }
  }

  const suffixed = `${clean} | Gost.by`
  return suffixed.length <= 70 ? suffixed : clean
}
