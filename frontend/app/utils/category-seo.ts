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
