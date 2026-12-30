<script setup lang="ts">
import type { Brand } from '~/types/api'

const route = useRoute()
const router = useRouter()
const { apiBase } = useSite()

/**
 * `/brands` answers every brand with every column (`description`, `seoTitle`,
 * `seoDescription` …), and whatever `useAsyncData` returns is serialised into
 * the page. The list draws four fields, so only those are kept — and only
 * brands that have something to show: a tile reading «0 товаров» is a link
 * to an empty page (the same rule as categories).
 *
 * The timeout bounds SSR: without one a backend that accepts the connection
 * and never answers holds the render (and its memory) open indefinitely. A
 * timed-out fetch counts as «API unavailable» → the 503 technical-works page.
 */
const { data: brands, status, error } = await useAsyncData<Brand[]>(
  'brand-list',
  () => $fetch<Brand[]>(`${apiBase}/brands`, { timeout: 15_000 }),
  {
    default: () => [],
    transform: list => (Array.isArray(list) ? list : [])
      .filter(brand => brand?.name && (brand._count?.products ?? 0) > 0)
      .map(brand => ({
        id: brand.id,
        name: brand.name,
        slug: brand.slug ?? null,
        logo: brand.logo ?? null,
        _count: { products: brand._count?.products ?? 0 },
      })),
  }
)

// An empty list and an unreachable API look the same on this page otherwise.
if (import.meta.server && isApiUnavailable(error.value)) throw apiUnavailableError(error.value)

/** The filter lives in the query so a filtered list stays shareable. */
const search = computed(() => {
  const raw = Array.isArray(route.query.search) ? route.query.search[0] : route.query.search
  return String(raw || '')
})
const searchInput = ref(search.value)
watch(search, value => { searchInput.value = value })

function setQuery(key: 'search' | 'sort', value: string) {
  // Пустое значение vue-router в адрес не пишет.
  router.replace({ query: { ...route.query, [key]: value || undefined } })
}

const applySearch = (value: string) => setQuery('search', value.trim())

const SORTS = [
  { value: 'count', label: 'Сначала где больше товаров' },
  { value: 'name', label: 'По алфавиту' },
]
/** По умолчанию — по числу товаров (владелец, 30.12.2026); в адрес попадает только другой выбор. */
const sort = computed({
  get: () => route.query.sort === 'name' ? 'name' : 'count',
  set: value => setQuery('sort', value === 'name' ? value : ''),
})

const sortedBrands = computed(() => {
  const count = (brand: Brand) => brand._count?.products ?? 0
  return [...brands.value].sort((a, b) =>
    (sort.value === 'count' ? count(b) - count(a) : 0) || a.name.localeCompare(b.name, 'ru'))
})

const filteredBrands = computed(() => {
  const query = search.value.trim().toLowerCase()
  if (!query) return sortedBrands.value
  return sortedBrands.value.filter(brand => brand.name.toLowerCase().includes(query))
})

const totalProducts = computed(() =>
  sortedBrands.value.reduce((sum, brand) => sum + (brand._count?.products || 0), 0)
)

function brandLink(brand: Brand) {
  return `/brand/${brand.slug || brand.id}`
}

const description
  = 'Все бренды инструмента и оборудования в каталоге Gost.by — категории и товары каждого производителя.'
const heroStats = computed(() => [
  { value: sortedBrands.value.length, label: plural(sortedBrands.value.length, ...PLURALS.brand) },
])

usePageSeo({ title: 'Бренды инструмента и оборудования — каталог', description, path: '/brand' })
</script>

<template>
  <div class="brands-page">
    <UiBreadcrumbs :items="[{ label: 'Главная', to: '/' }, { label: 'Бренды' }]" />

    <StorefrontPageHero eyebrow="Бренды" title="Все бренды в каталоге" :stats="heroStats">
      <p>{{ description }}</p>
    </StorefrontPageHero>

    <div class="toolbar">
      <label class="sr-only" for="brand-search">Поиск по названию бренда</label>
      <UiInput
        id="brand-search"
        v-model="searchInput"
        class="toolbar-search"
        type="search"
        size="sm"
        placeholder="Поиск по названию бренда"
        @update:model-value="applySearch(String($event ?? ''))"
      />
      <label class="sr-only" for="brand-sort">Сортировка</label>
      <UiSelect id="brand-sort" v-model="sort" class="toolbar-sort" size="sm" :options="SORTS" />
      <span class="toolbar-count">
        {{ search ? `Найдено: ${filteredBrands.length}` : pluralize(totalProducts, 'product') }}
      </span>
    </div>

    <div v-if="status === 'pending'" class="grid">
      <UiSkeleton v-for="i in 12" :key="i" height="196px" radius="var(--radius-md)" />
    </div>

    <UiEmpty
      v-else-if="!sortedBrands.length"
      icon="box"
      title="Бренды пока не добавлены"
      description="Как только товары появятся в каталоге, здесь будут их производители."
    >
      <UiButton to="/catalog">Перейти в каталог</UiButton>
    </UiEmpty>

    <UiEmpty
      v-else-if="!filteredBrands.length"
      icon="search"
      :title="`По запросу «${search}» ничего не нашлось`"
      description="Проверьте написание или сбросьте поиск, чтобы увидеть весь список."
    >
      <UiButton variant="secondary" @click="applySearch('')">Сбросить поиск</UiButton>
    </UiEmpty>

    <section v-else class="grid">
      <NuxtLink
        v-for="brand in filteredBrands"
        :key="brand.id"
        :to="brandLink(brand)"
        class="brand-tile"
      >
        <span class="tile-media">
          <img
            v-if="brand.logo"
            :src="brand.logo"
            :alt="brand.name"
            width="120"
            height="80"
            loading="lazy"
            decoding="async"
          >
          <span v-else class="tile-wordmark" aria-hidden="true">{{ brand.name }}</span>
        </span>

        <span class="tile-body">
          <span class="tile-name">{{ brand.name }}</span>
          <span class="tile-count">{{ pluralize(brand._count?.products || 0, 'product') }}</span>
        </span>
      </NuxtLink>
    </section>
  </div>
</template>

<style scoped>
.brands-page {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
}

.toolbar-search {
  width: 320px;
  max-width: 100%;
}

.toolbar-sort {
  width: 260px;
  max-width: 100%;
  margin-right: auto;
}

.toolbar-count {
  color: var(--text-muted);
  font-size: var(--text-sm);
  white-space: nowrap;
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(190px, 100%), 1fr));
  gap: var(--space-4);
}

.brand-tile {
  display: flex;
  overflow: hidden;
  flex-direction: column;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background: var(--surface-card);
  text-decoration: none;
  transition:
    border-color var(--duration-fast) var(--ease-out),
    box-shadow var(--duration-fast) var(--ease-out),
    transform var(--duration-fast) var(--ease-out);
}

.brand-tile:hover {
  border-color: var(--brand);
  box-shadow: var(--shadow-md);
  transform: translateY(-2px);
}

/* Fixed ratio keeps the tiles on a rhythm whether a brand has a logo or not. */
.tile-media {
  display: grid;
  aspect-ratio: 3 / 2;
  padding: var(--space-4);
  border-bottom: 1px solid var(--border-subtle);
  background: var(--surface-sunken);
  place-items: center;
}

.tile-media img {
  width: auto;
  height: auto;
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  mix-blend-mode: var(--image-blend);
}

/* Логотипа нет — пишем само название: плитка с одной буквой ничего не говорит. */
.tile-wordmark {
  max-width: 100%;
  color: var(--text-muted);
  font-family: var(--font-heading);
  font-size: var(--text-lg);
  font-weight: 800;
  line-height: 1.15;
  overflow-wrap: anywhere;
  text-align: center;
}

.tile-body {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 2px;
  padding: var(--space-3) var(--space-4);
}

.tile-name {
  overflow: hidden;
  color: var(--text-strong);
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tile-count {
  color: var(--text-muted);
  font-size: var(--text-xs);
}

@media (max-width: 640px) {
  .toolbar {
    flex-direction: column;
    align-items: stretch;
  }

  .toolbar-search,
  .toolbar-sort {
    width: 100%;
  }

  /*
   * Two tiles a row on a phone (owner, 2026-12-04). `auto-fill` with a 190px
   * minimum fits one column in a 360px viewport, so «Все бренды» read as a
   * single column of big plates — 141 brands, one screen each.
   */
  .grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-3);
  }

  .tile-media {
    padding: var(--space-3);
  }

  .tile-body {
    padding: var(--space-2) var(--space-3);
  }
}
</style>
