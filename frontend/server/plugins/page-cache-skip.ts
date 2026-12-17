import { getRequestURL } from 'h3'
import { PAGE_CACHE_SKIP_HEADER } from '../storage/cacheable'
import { shouldSkipPageCache } from '../utils/page-cache-skip'

/**
 * Search and arbitrary filter combinations are rendered on every request
 * instead of cached: each distinct query string was its own entry, so bots
 * probing searches or price/spec filters filled the disk cache and pushed real
 * product pages out of it (audits 2026-10-30, 2026-12-17).
 *
 * Nitro's route-rule cache cannot skip by query, but the cache entry carries
 * the response headers, and both cache drivers refuse an entry marked with
 * `PAGE_CACHE_SKIP_HEADER` (server/storage/cacheable.ts). The header also
 * reaches the browser, which is harmless.
 */
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook('render:response', (response, { event }) => {
    const url = getRequestURL(event)
    if (shouldSkipPageCache(url)) {
      response.headers = { ...response.headers, [PAGE_CACHE_SKIP_HEADER]: 'skip' }
    }
  })
})
