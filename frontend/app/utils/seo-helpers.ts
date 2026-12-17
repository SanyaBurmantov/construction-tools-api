/**
 * Maximum `?page=` accepted by `GET /products` (`ProductFilterDto` `@Max(10000)`).
 * A higher number causes a 400 from the API; checking it up front on SSR turns
 * `?page=99999` into a real 404 instead of an empty cached 200.
 */
export const MAX_CATALOG_PAGE = 10_000

/**
 * Safe `<script type="application/ld+json">` body: escaping `<` keeps any
 * admin or supplier text containing `</script>` from closing the tag early.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c')
}

/**
 * Adds the « | Gost.by» brand suffix unless the title already names the site,
 * so hand-written SEO titles mentioning Gost.by never double it.
 */
export function formatPageTitle(title: string): string {
  const trimmed = title.trim()
  if (!trimmed) return 'Gost.by'
  return /\bgost\.by\b/i.test(trimmed) ? trimmed : `${trimmed} | Gost.by`
}
