import type { MaybeRefOrGetter } from 'vue'
import { absoluteImageUrl } from '~/utils/og-image'
import { formatPageTitle } from '~/utils/seo-helpers'

/**
 * Site origin and API base, resolved once instead of in every page.
 *
 * - `siteUrl` — the public origin without a trailing slash, for canonicals,
 *   og:url and JSON-LD.
 * - `apiBase` — `API_BASE_SERVER` during SSR (straight to the backend),
 *   `/api` in the browser.
 */
export function useSite() {
  const config = useRuntimeConfig()
  const siteUrl = String(config.public.siteUrl).replace(/\/$/, '')
  const apiBase = import.meta.server
    ? String(config.apiBaseServer)
    : String(config.public.apiBase)
  return { siteUrl, apiBase, absoluteUrl: (path: string) => `${siteUrl}${path}` }
}

/**
 * Title, description, Open Graph, Twitter Card and canonical for a page in one
 * call. `title` is the bare page name; the « | Gost.by» suffix is added here
 * unless the title already contains `Gost.by`. Accepts reactive getters so
 * shared views (e.g. ArticleView) update metadata on route change.
 */
export function usePageSeo(options: {
  title: MaybeRefOrGetter<string>
  description: MaybeRefOrGetter<string>
  path: MaybeRefOrGetter<string>
  image?: MaybeRefOrGetter<string | undefined>
  robots?: MaybeRefOrGetter<string | undefined>
}) {
  const { siteUrl, absoluteUrl } = useSite()
  const title = () => formatPageTitle(toValue(options.title))
  const description = () => toValue(options.description)
  const url = () => absoluteUrl(toValue(options.path))
  const image = () => {
    const src = toValue(options.image)
    return src ? absoluteImageUrl(siteUrl, src) : undefined
  }
  useSeoMeta({
    title,
    description,
    ogTitle: title,
    ogDescription: description,
    ogUrl: url,
    ogType: 'website',
    twitterCard: 'summary_large_image',
    ...(options.image !== undefined ? { ogImage: image } : {}),
    ...(options.robots !== undefined ? { robots: () => toValue(options.robots) } : {}),
  })
  useHead(() => ({ link: [{ rel: 'canonical', href: url() }] }))
}
