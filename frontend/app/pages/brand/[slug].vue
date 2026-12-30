<script setup lang="ts">
import type { BrandCategoriesResponse, BrandCategory, ProductsResponse } from '~/types/api'
import { toCardProduct } from '~/composables/useProductActions'

// Slugs are `[a-z0-9-]` (prod has no other), and anything else 404s before
// a fetch: `/product/..%2Fprice-list.xlsx` used to send SSR — unthrottled,
// from the private network — to any backend GET (audit 2026-10-30).
definePageMeta({
  validate: route => /^[a-z0-9-]{1,200}$/.test(String(route.params.slug)),
})

const route = useRoute()
const { apiBase, absoluteUrl } = useSite()
const slug = computed(() => String(route.params.slug || ''))

const { data, status, error } = await useAsyncData<BrandCategoriesResponse>(
  () => `brand-categories:${slug.value}`,
  // The key follows the slug, so no `watch` is needed to re-fetch.
  () => $fetch<BrandCategoriesResponse>(`${apiBase}/brands/${encodeURIComponent(slug.value)}/categories`)
)

if (error.value) {
  // «Не ответило» is not «нет такого бренда» — see the product page.
  if (isApiUnavailable(error.value)) throw apiUnavailableError(error.value)
  // A brand merged into another: its old address moves to the survivor.
  const redirectTo = (error.value as { data?: { redirectTo?: unknown } }).data?.redirectTo
  if (typeof redirectTo === 'string' && redirectTo) {
    await navigateTo(`/brand/${redirectTo}`, { redirectCode: 301, replace: true })
  } else {
    throw createError({ statusCode: 404, statusMessage: 'Бренд не найден', fatal: true })
  }
}

const brand = computed(() => data.value?.brand || null)

// The API accepts a brand UUID as well as its slug: redirect to the canonical
// slug URL (301) so `/brand/<uuid>` never competes with `/brand/<slug>`.
if (brand.value?.slug && slug.value !== brand.value.slug) {
  await navigateTo(`/brand/${brand.value.slug}`, { redirectCode: 301, replace: true })
}

/** Two rows of the catalogue's grid. */
const BRAND_PRODUCTS = 12

/**
 * The brand's products in the catalogue's default order (complete cards
 * first), rendered on the server. Every link on this page led to a filtered
 * listing (`?brands=`) and none to a product (0 of 12 brands, SEO audit
 * 14.12), so a crawler never reached the goods from here. Only what a card
 * draws goes into the payload; a failed request just leaves the block out.
 */
const { data: brandProducts } = await useAsyncData(
  () => `brand-products:${slug.value}`,
  () => brand.value?.id
    ? $fetch<ProductsResponse>(`${apiBase}/products`, { params: { brandId: brand.value.id, limit: BRAND_PRODUCTS } })
        .then(page => page.data.map(toCardProduct))
        .catch(() => [])
    : Promise.resolve([]),
  { default: () => [] }
)
const categories = computed(() => data.value?.categories || [])
const totalProducts = computed(() =>
  categories.value.reduce((sum, category) => sum + category.count, 0)
)

/**
 * Category pages take the brand filter through the shared `brands` query param,
 * so the landing page hands off into the normal catalog view already filtered.
 */
function categoryLink(category: BrandCategory) {
  if (!brand.value?.id) return '/catalog'
  // A written landing («Перфораторы Makita») has its own pretty address.
  if (category.slug && category.landing && brand.value.slug) return `/catalog/${category.slug}/${brand.value.slug}`
  if (category.slug) return `/catalog/${category.slug}?brands=${brand.value.id}`
  return `/catalog?brands=${brand.value.id}&categoryId=${category.id}`
}

const allProductsLink = computed(() =>
  brand.value?.id ? `/catalog?brands=${brand.value.id}` : '/catalog'
)

const heroStats = computed(() => [
  { value: totalProducts.value, label: plural(totalProducts.value, ...PLURALS.product) },
  { value: categories.value.length, label: plural(categories.value.length, ...PLURALS.category) },
])

const isBrandStub = (val?: string | null) => {
  const s = (val || '').trim()
  const name = (brand.value?.name || '').trim()
  return !s || (!!name && s.toLowerCase() === name.toLowerCase())
}

const description = computed(() =>
  (!isBrandStub(brand.value?.seoDescription) ? brand.value?.seoDescription : '')
  || (brand.value
    ? `${brand.value.name} в каталоге Gost.by: ${pluralize(totalProducts.value, 'position')} в ${pluralize(categories.value.length, 'categoryIn')}. Цены, наличие, покупка по счёту для организаций в Беларуси.`
    : 'Категории бренда в каталоге Gost.by.')
)
const pageTitle = computed(() =>
  // The same shape as a category's title: the brand's name is what people type.
  (!isBrandStub(brand.value?.seoTitle) ? brand.value?.seoTitle : '')
  || (brand.value ? `${brand.value.name} купить в Беларуси — каталог и цены | Gost.by` : 'Бренд | Gost.by')
)
/** The brand text, paragraph by paragraph, under the categories. */
const brandText = computed(() =>
  (brand.value?.description ?? '').split(/\n+/).map(line => typograf(line.trim())).filter(Boolean)
)
// The API finds a brand by its id too: the canonical is the slug, not what was typed.
const canonical = computed(() => absoluteUrl(`/brand/${brand.value?.slug || slug.value}`))

useSeoMeta({
  title: () => pageTitle.value,
  description: () => description.value,
  ogTitle: () => pageTitle.value,
  ogDescription: () => description.value,
  ogType: 'website',
  ogUrl: () => canonical.value,
  twitterCard: 'summary_large_image',
  robots: () => (totalProducts.value ? undefined : 'noindex, follow'),
})

// A getter, so the canonical and CollectionPage JSON-LD follow the slug.
useHead(() => {
  const items = brandProducts.value
  const script = totalProducts.value > 0 && items.length
    ? [{
        key: 'brand-collection-ld',
        type: 'application/ld+json',
        innerHTML: serializeJsonLd({
          '@context': 'https://schema.org',
          '@type': 'CollectionPage',
          name: brand.value?.name || 'Бренд',
          url: canonical.value,
          description: description.value,
          about: { '@type': 'Brand', name: brand.value?.name, ...(brand.value?.logo ? { logo: brand.value.logo } : {}) },
          mainEntity: {
            '@type': 'ItemList',
            numberOfItems: totalProducts.value,
            itemListElement: items.map((item, idx) => ({
              '@type': 'ListItem',
              position: idx + 1,
              url: absoluteUrl(`/product/${item.slug}`),
              name: item.name,
            })),
          },
        }),
      }]
    : []
  return {
    link: [{ rel: 'canonical', href: canonical.value }],
    script,
  }
})
</script>

<template>
  <div class="brand-page">
    <UiBreadcrumbs
      :items="[
        { label: 'Главная', to: '/' },
        { label: 'Бренды', to: '/brand' },
        { label: brand?.name || 'Бренд' }
      ]"
    />

    <StorefrontPageHero eyebrow="Бренд" :title="brand?.name" :stats="heroStats">
      <img v-if="brand?.logo" :src="brand.logo" :alt="`Логотип ${brand.name}`" class="brand-logo">
      <p>Выберите категорию, чтобы открыть каталог с товарами этого бренда.</p>
      <div class="hero-actions">
        <UiButton :to="allProductsLink" size="sm">Все товары бренда</UiButton>
        <UiButton to="/brand" variant="secondary" size="sm">Все бренды</UiButton>
      </div>
    </StorefrontPageHero>

    <div v-if="status === 'pending'" class="grid">
      <UiSkeleton v-for="i in 6" :key="i" height="96px" radius="var(--radius-md)" />
    </div>

    <UiEmpty
      v-else-if="!categories.length"
      icon="box"
      title="У этого бренда пока нет товаров"
      description="Товары появятся здесь, как только они попадут в каталог."
    >
      <UiButton to="/catalog">Перейти в каталог</UiButton>
    </UiEmpty>

    <section v-else class="grid">
      <UiCategoryCard
        v-for="category in categories"
        :key="category.id"
        :name="category.name"
        :to="categoryLink(category)"
        :count="category.count"
        variant="row"
      />
    </section>

    <section v-if="brandProducts.length" class="brand-products">
      <h2>Товары {{ brand?.name }}</h2>
      <div class="product-grid">
        <ProductCatalogCard v-for="product in brandProducts" :key="product.id" :product="product" />
      </div>
    </section>

    <section v-if="brandText.length" class="brand-about">
      <h2>О бренде {{ brand?.name }}</h2>
      <p v-for="(paragraph, index) in brandText" :key="index">{{ paragraph }}</p>
    </section>
  </div>
</template>

<style scoped>
.brand-page {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.hero-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin-top: var(--space-2);
}

.brand-products h2 {
  margin-bottom: var(--space-3);
  color: var(--text-strong);
  font-size: var(--text-lg);
}

.brand-about {
  max-width: 80ch;
  margin-top: var(--space-4);
  color: var(--text-muted);
  font-size: var(--text-sm);
  line-height: 1.6;
}

.brand-about h2 {
  margin-bottom: var(--space-3);
  color: var(--text-strong);
  font-size: var(--text-lg);
}

.brand-about p + p {
  margin-top: var(--space-3);
}

.grid {
  display: grid;
  /* 260px is wider than the page container on the narrowest phones, and a bare
     minmax() floor overflows rather than collapsing to one column. */
  grid-template-columns: repeat(auto-fill, minmax(min(260px, 100%), 1fr));
  gap: var(--space-3);
}

.brand-logo {
  display: block;
  max-width: 180px;
  max-height: 64px;
  object-fit: contain;
}
</style>
