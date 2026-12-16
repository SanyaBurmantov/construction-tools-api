/**
 * A category's own SEO copy, or nothing — one rule for the `<title>` and for
 * the meta description of a category page.
 *
 * The parsers seed `seoTitle` and `seoDescription` with the category's name
 * («Замки велосипедные», `CategoryTreeService.upsertLevel`), so a value equal
 * to the name is the import's placeholder and not a written text: the page's
 * own template («… купить в Беларуси — цены», the count and the price from)
 * says more to a searcher. A value under the field's minimum is the same
 * thing — a half-filled placeholder.
 *
 * Pure and import-free so `npm test` can run it under plain Node.
 */

/** Shortest value counted as written, per field (backend `ai/ai-validate.ts`). */
export const SEO_TITLE_MIN = 15
export const SEO_DESCRIPTION_MIN = 40

export function writtenCategorySeo(
  value: string | null | undefined,
  name: string | null | undefined,
  min: number
): string | null {
  const text = value?.trim()
  if (!text || text.length < min) return null
  return text.toLowerCase() === (name ?? '').trim().toLowerCase() ? null : text
}

/**
 * The category as the title and the template description name it. A name
 * other categories share («Дрели» ×5, «Разное» ×7, «1/4"» ×3) gets its parent,
 * or Google sees several pages titled «Дрели купить в Беларуси — цены» and
 * shows one of them at random (SEO audit, 14.12). A unique name stays as it
 * is — the pages that already rank keep their title.
 */
export function categoryTitleName(
  name: string,
  parentName: string | null | undefined,
  nameShared: boolean | null | undefined
): string {
  return nameShared && parentName ? `${name} (${parentName})` : name
}
