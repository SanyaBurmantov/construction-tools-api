<script setup lang="ts">
import type { ProductsResponse } from '~/types/api'
import { distinctProducts, productsFetchLimit, type ProductsBlock } from '~/utils/article-markup'
import { toCardProduct } from '~/composables/useProductActions'

/**
 * «В наличии» inside an article: products found by the block's search and/or
 * category, in stock first. Rendered on the server so the links are in the
 * HTML. An empty or failed answer hides the block — an article is not the
 * shop, and an empty frame is worse than none (relevance over a full row).
 * Packs of one item collapse into one card (`distinctProducts`).
 */
const props = defineProps<{ block: ProductsBlock }>()
const { apiBase } = useSite()

const params = computed(() => ({
  limit: productsFetchLimit(props.block.limit),
  inStock: true,
  ...(props.block.search ? { search: props.block.search } : {}),
  ...(props.block.category ? { categorySlug: props.block.category } : {}),
}))

const { data } = await useAsyncData(
  `article-products-${props.block.category ?? ''}-${props.block.search ?? ''}-${props.block.limit}`,
  () => $fetch<ProductsResponse>(`${apiBase}/products`, { params: params.value }).catch(() => null),
  {
    transform: page => (page ? { items: distinctProducts(page.data, props.block.limit).map(toCardProduct) } : null),
  }
)

const items = computed(() => data.value?.items ?? [])
const moreLink = computed(() =>
  props.block.category
    ? `/catalog/${props.block.category}`
    : `/catalog?search=${encodeURIComponent(props.block.search ?? '')}`
)
</script>

<template>
  <section v-if="items.length" class="article-products">
    <header class="head">
      <h2 class="title">{{ block.title || 'В наличии' }}</h2>
      <!-- Search-only fallback points to `?search=` (closed in robots.txt). -->
      <UiButton variant="link" :to="moreLink" :rel="block.category ? undefined : 'nofollow'">Смотреть все →</UiButton>
    </header>
    <div class="product-grid">
      <ProductCatalogCard v-for="product in items" :key="product.id" :product="product" />
    </div>
  </section>
</template>

<style scoped>
.article-products {
  margin: var(--space-6) 0;
}

.head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-3);
  margin-bottom: var(--space-3);
}

.title {
  margin: 0;
  color: var(--text-strong);
  font-size: var(--text-lg);
}
</style>
