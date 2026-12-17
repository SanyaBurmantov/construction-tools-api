import { setResponseHeader } from 'h3'
import { getFeedSnapshot, renderYml } from '../utils/feeds'
import { siteOrigin } from '../utils/sitemap'

export default defineEventHandler(async (event) => {
  const data = await getFeedSnapshot()
  setResponseHeader(event, 'content-type', 'application/xml; charset=utf-8')
  setResponseHeader(event, 'cache-control', 'public, max-age=3600')
  return renderYml(siteOrigin(), data)
})
