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

/**
 * Google cuts a title at about 60 characters and puts the site name above it
 * anyway, so « | Gost.by» is added only where it still fits: on 43 % of names
 * it pushed the sizes and the article out of sight.
 */
export function productPageTitle(title: string): string {
  const suffixed = `${title} | Gost.by`
  return suffixed.length <= 70 ? suffixed : title
}
