import { setResponseHeader } from 'h3'
import {
  categoryUrls,
  getSitemapSnapshot,
  latestLastmod,
  latestProductLastmod,
  productChunkCount,
  renderSitemapIndex,
  siteOrigin,
  staticUrls,
  type SitemapUrl,
} from '../utils/sitemap'

/**
 * `/sitemap.xml` is a **sitemap index** — see `server/utils/sitemap.ts` for
 * why, and `server/middleware/sitemap-parts.ts` for the files it lists.
 * robots.txt keeps pointing here; crawlers follow the index on their own.
 *
 * An API outage with no earlier snapshot answers 503 (thrown by
 * `getSitemapSnapshot`), never an index of the static pages alone.
 */
export default defineEventHandler(async (event) => {
  const data = await getSitemapSnapshot()
  const origin = siteOrigin()

  const categories = categoryUrls(origin, data)
  const sitemaps: SitemapUrl[] = [
    { loc: `${origin}/sitemap-static.xml`, lastmod: latestLastmod(staticUrls(origin, data)) },
    ...(categories.length ? [{ loc: `${origin}/sitemap-categories.xml`, lastmod: latestLastmod(categories) }] : []),
  ]
  for (const group of ['top', 'metalworking', 'products'] as const) {
    const chunks = productChunkCount(data, group)
    for (let page = 1; page <= chunks; page += 1) {
      sitemaps.push({
        loc: `${origin}/sitemap-${group}-${page}.xml`,
        lastmod: latestProductLastmod(data, group, page),
      })
    }
  }

  setResponseHeader(event, 'content-type', 'application/xml; charset=utf-8')
  setResponseHeader(event, 'cache-control', 'public, max-age=3600')
  return renderSitemapIndex(sitemaps)
})
