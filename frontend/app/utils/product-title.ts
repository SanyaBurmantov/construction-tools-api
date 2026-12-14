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
