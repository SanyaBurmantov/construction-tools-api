import type { CatalogLanding, CatalogProductsResponse, CategoryPage } from '~/types/api'

/**
 * Всё, что страница каталога говорит поисковику: заголовок и описание,
 * канонический адрес и `prev`/`next`, `robots` и разметка
 * `CollectionPage` + `ItemList` (+ `AggregateOffer`). Жило посреди
 * `CatalogView.vue` между фильтрами и вёрсткой — 150 строк, в которых легко
 * было не заметить, что правило «страницы-ссылки только у нефильтрованного
 * порядка» держится сразу в трёх местах.
 *
 * Ничего не вычисляет само: получает то же реактивное состояние, что было у
 * компонента, и возвращает наружу единственное, что нужно вёрстке, —
 * `crawlablePages` (пагинатор рисует ссылки или кнопки).
 */
export function useCatalogSeo(input: {
  // Только чтение: всё это приходит из `computed` компонента, и писать сюда
  // разметке страницы нечего.
  category: Readonly<Ref<CategoryPage | null | undefined>>
  landing: Readonly<Ref<CatalogLanding | null>>
  products: Readonly<Ref<CatalogProductsResponse | null | undefined>>
  priceRange: Readonly<Ref<{ min: number, max: number } | null>>
  page: Readonly<Ref<number>>
  sort: Readonly<Ref<string>>
  search: Readonly<Ref<string>>
  /** Фильтры сверх адреса: собственный бренд посадочной страницы не в счёт. */
  extraFiltersCount: Readonly<Ref<number>>
  pageSize: number
}) {
  const { absoluteUrl, siteUrl } = useSite()
  const { formatPrice } = useFormatPrice()
  const { category, landing, products, priceRange, page, sort, search, extraFiltersCount } = input
  const PAGE_SIZE = input.pageSize

  /**
   * `?page=N` of an unfiltered listing is its own page for a crawler: it is the
   * only route to the products past the first 24, so it gets a self-referencing
   * canonical (and a title of its own, or every page of a category would share
   * one). Page 1 stays canonical without the parameter. Filtered or re-sorted
   * views keep pointing at the plain category, as before.
   */
  const canonicalPage = computed(() =>
    page.value > 1 && !extraFiltersCount.value && sort.value === 'default' ? page.value : 1
  )
  /**
   * Page links are real `<a href>` only on the unfiltered default order. A
   * filtered or re-sorted page canonicalises to the plain category, and its
   * page links were 49 crawlable addresses of that kind on 30 pages (SEO audit,
   * 14.12); there the pager stays buttons.
   */
  const crawlablePages = computed(() => !extraFiltersCount.value && sort.value === 'default')
  const pageSuffix = computed(() => (page.value > 1 ? ` — страница ${page.value}` : ''))
  /**
   * A written `seoTitle` wins — an SEO specialist (or an AI task) fills it per
   * category. Until then it is the parser's copy of the name, which is what the
   * template already says better («… купить в Беларуси — цены»); the rule is
   * shared with the description, `utils/category-seo.ts`.
   */
  const titleName = computed(() => {
    const current = category.value
    return current ? categoryTitleName(current.name, current.ancestors.at(-1)?.name, current.nameShared) : ''
  })
  const pageTitle = computed(() => {
    if (landing.value) return formatPageTitle(`${landing.value.seoTitle}${pageSuffix.value}`)
    const current = category.value
    const head = (current && writtenCategorySeo(current.seoTitle, current.name, SEO_TITLE_MIN))
      ?? (current ? `${titleName.value} купить в Беларуси — цены` : 'Каталог инструмента и крепежа')
    return formatPageTitle(`${head}${pageSuffix.value}`)
  })
  /**
   * A written description wins — the AI tasks fill `seoDescription` per
   * category. Until then the parser's copy is just the category name
   * («Замки велосипедные»), which is what every snippet showed; that counts as
   * no description, and the template says something a searcher can use.
   */
  const pageDescription = computed(() => {
    if (landing.value) return landing.value.seoDescription + (page.value > 1 ? ` Страница ${page.value}.` : '')
    const current = category.value
    if (!current) return 'Каталог инструментов, крепежа и расходников с фильтрами по категориям, брендам и цене.'
    const written = writtenCategorySeo(current.seoDescription, current.name, SEO_DESCRIPTION_MIN)
    const pageNote = page.value > 1 ? ` Страница ${page.value}.` : ''
    if (written) {
      const min = representativeMinPrice(priceRange.value?.min, (products.value?.data ?? []).map(p => p.priceValue))
      return enrichCategoryMetaDescription(
        written, min, current.productCount > 1 ? pluralize(current.productCount, 'product') : undefined
      ) + pageNote
    }
    const from = priceRange.value?.min ? `, цены от ${formatPrice(priceRange.value.min, 'BYN')}` : ''
    return `${titleName.value} — ${pluralize(current.productCount, 'product')} в каталоге Gost.by${from}. `
      + `Оплата по счёту для организаций, доставка по Беларуси, самовывоз в Витебске.${pageNote}`
  })
  const listingUrl = computed(() =>
    absoluteUrl(category.value
      // A landing is its own page: the brand is part of its address.
      ? `/catalog/${category.value.slug}${landing.value ? `/${landing.value.brand.slug}` : ''}`
      : '/catalog'))
  const canonicalUrl = computed(() =>
    canonicalPage.value > 1 ? `${listingUrl.value}?page=${canonicalPage.value}` : listingUrl.value
  )

  useSeoMeta({
    title: pageTitle,
    description: pageDescription,
    ogTitle: pageTitle,
    ogDescription: pageDescription,
    ogType: 'website',
    ogUrl: canonicalUrl,
    // A shared category link previews its first product rather than the logo.
    ogImage: () => ogImageUrl(siteUrl, mediaLargest(products.value?.data?.[0]?.images?.[0]?.url)),
    ogImageWidth: () => (products.value?.data?.[0]?.images?.[0]?.url ? OG_IMAGE_WIDTH : undefined),
    ogImageHeight: () => (products.value?.data?.[0]?.images?.[0]?.url ? OG_IMAGE_HEIGHT : undefined),
    twitterCard: 'summary_large_image',
    // Search results, hidden branches (or children of hidden branches), and empty
    // categories stay reachable by URL but must not compete in search or index as soft-404s.
    robots: () => (
      search.value
      || category.value?.isVisible === false
      || category.value?.isListable === false
      || (category.value && category.value.productCount === 0)
        ? 'noindex, follow'
        : undefined
    )
  })

  // The BreadcrumbList JSON-LD comes from <UiBreadcrumbs>; add CollectionPage + ItemList
  // (+ AggregateOffer when price bounds exist) on indexable unfiltered listings.
  useHead(() => {
    const links: Array<{ rel: string, href: string }> = [
      { rel: 'canonical', href: canonicalUrl.value },
    ]
    if (crawlablePages.value) {
      const pages = products.value?.pagination.pages ?? 0
      if (page.value > 1) {
        links.push({
          rel: 'prev',
          href: page.value === 2 ? listingUrl.value : `${listingUrl.value}?page=${page.value - 1}`,
        })
      }
      if (pages > 0 && page.value < pages) {
        links.push({
          rel: 'next',
          href: `${listingUrl.value}?page=${page.value + 1}`,
        })
      }
    }

    const isIndexable = !search.value
      && category.value?.isVisible !== false
      && category.value?.isListable !== false
      && !(category.value && category.value.productCount === 0)
    const items = products.value?.data ?? []
    const total = products.value?.pagination.total ?? category.value?.productCount ?? items.length
    const script = isIndexable && crawlablePages.value && items.length
      ? [{
          key: 'catalog-collection-ld',
          type: 'application/ld+json',
          innerHTML: serializeJsonLd({
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            name: landing.value?.h1 || category.value?.name || 'Каталог товаров',
            url: canonicalUrl.value,
            description: pageDescription.value,
            ...(priceRange.value?.min && priceRange.value?.max && total > 0
              ? {
                  offers: {
                    '@type': 'AggregateOffer',
                    priceCurrency: 'BYN',
                    lowPrice: priceRange.value.min,
                    highPrice: priceRange.value.max,
                    offerCount: total,
                  },
                }
              : {}),
            mainEntity: {
              '@type': 'ItemList',
              numberOfItems: total,
              itemListElement: items.map((item, idx) => ({
                '@type': 'ListItem',
                position: (page.value - 1) * PAGE_SIZE + idx + 1,
                url: absoluteUrl(`/product/${item.slug}`),
                name: item.name,
              })),
            },
          }),
        }]
      : []

    return { link: links, script }
  })
  return { crawlablePages }
}
