/**
 * Query parameters whose arbitrary combinations can churn the bounded disk page
 * cache without helping SEO or returning visitors.
 *
 * Clean listings, pagination (`?page=`) and brand filters (`?brands=`, which
 * receive search clicks) remain cached.
 */
const UNCACHEABLE_CATALOG_PARAMS = ['search', 'priceMin', 'priceMax', 'specs', 'source', 'inStock', 'onSale']

export function shouldSkipPageCache(url: URL): boolean {
  if (url.pathname.startsWith('/catalog')) {
    return UNCACHEABLE_CATALOG_PARAMS.some(param => url.searchParams.has(param))
  }
  if (url.pathname === '/brand' || url.pathname.startsWith('/brand/')) {
    return url.searchParams.has('search')
  }
  return false
}
