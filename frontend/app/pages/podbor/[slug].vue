<script setup lang="ts">
import type { SizePage } from '~/types/api'

/**
 * Страница «по размеру»: пластины CNMG 1204, метчики М10, болты М10, цанги ER32, BT40.
 * Собирается бэкендом из товара в наличии (`products/size-pages.ts`).
 */
definePageMeta({ validate: route => /^[a-z0-9-]{1,80}$/.test(String(route.params.slug)) })

const route = useRoute()
const router = useRouter()
const { apiBase, absoluteUrl } = useSite()
const slug = computed(() => String(route.params.slug))
const page = computed(() => Math.max(1, Number(route.query.page) || 1))

const { data, error } = await useAsyncData<SizePage>(
  () => `size-page:${slug.value}:${page.value}`,
  () => $fetch<SizePage>(`${apiBase}/size-pages/${slug.value}`, { params: { page: page.value } }),
)
if (error.value) {
  throw isApiUnavailable(error.value)
    ? apiUnavailableError(error.value)
    // Размер распродан: раздела с ним больше нет, остальные — на странице подбора.
    : createError({ statusCode: 404, statusMessage: 'Страница не найдена', fatal: true })
}

const suffix = computed(() => (page.value > 1 ? ` — страница ${page.value}` : ''))
const path = computed(() => `/podbor/${slug.value}${page.value > 1 ? `?page=${page.value}` : ''}`)
useSeoMeta({
  title: () => `${data.value?.seoTitle}${suffix.value}`,
  description: () => data.value?.seoDescription,
  ogTitle: () => data.value?.seoTitle,
  ogDescription: () => data.value?.seoDescription,
  ogUrl: () => absoluteUrl(path.value),
  ogType: 'website',
})
useHead(() => ({ link: [{ rel: 'canonical', href: absoluteUrl(path.value) }] }))

const pageHref = (next: number) =>
  router.resolve({ query: { page: next > 1 ? String(next) : undefined } }).href
/** Крепёж продают и на вес: рядом нужен пересчёт. */
const WEIGHED = ['bolts', 'nuts', 'washers', 'studs']
/** Станочный инструмент и оснастка: рядом нужен калькулятор режимов резания. */
const CUTTING = ['inserts', 'taps', 'dies', 'burrs', 'collets', 'cones']
const message = computed(() => `Здравствуйте! Нужны: ${data.value?.h1}. Количество и марка:`)
</script>

<template>
  <div v-if="data" class="size-page">
    <UiBreadcrumbs
      :items="[
        { label: 'Главная', to: '/' },
        { label: 'Подбор по размеру', to: '/podbor' },
        { label: data.h1 },
      ]"
    />

    <h1>{{ data.h1 }}</h1>

    <section v-if="page === 1" class="about" :class="{ 'has-table': data.table }">
      <div class="text">
        <p v-for="line in data.text" :key="line">{{ line }}</p>
        <NuxtLink :to="`/catalog/${data.categorySlug}`">Весь раздел с фильтрами →</NuxtLink>
        <NuxtLink v-if="CUTTING.includes(data.family)" to="/podbor/rezhimy-rezaniya">Калькулятор режимов резания: обороты и подача →</NuxtLink>
        <NuxtLink v-if="WEIGHED.includes(data.family)" to="/podbor/ves-krepezha">Сколько штук в килограмме →</NuxtLink>
      </div>
      <div v-if="data.table" class="table u-scroll">
        <table>
          <thead>
            <tr><th v-for="cell in data.table.head" :key="cell" scope="col">{{ cell }}</th></tr>
          </thead>
          <tbody>
            <tr v-for="row in data.table.rows" :key="row[0]">
              <td v-for="(cell, i) in row" :key="i">{{ cell }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <nav v-if="data.sameThread?.length" class="same" aria-label="Та же резьба">
      <span>Та же резьба:</span>
      <NuxtLink v-for="item in data.sameThread" :key="item.slug" :to="`/podbor/${item.slug}`">{{ item.h1 }}</NuxtLink>
    </nav>

    <nav v-if="page === 1 && data.siblings?.length" class="siblings" :aria-label="`Другие варианты: ${data.familyTitle}`">
      <span class="siblings-label">{{ data.familyTitle }}:</span>
      <div class="chips u-scroll">
        <NuxtLink v-for="item in data.siblings" :key="item.slug" :to="`/podbor/${item.slug}`" class="chip">
          {{ item.h1.replace(/: патроны и оправки$/, '') }}
        </NuxtLink>
      </div>
    </nav>

    <div class="product-grid">
      <ProductCatalogCard v-for="product in data.data" :key="product.id" :product="product" />
    </div>
    <UiPagination
      :page="data.pagination.page"
      :pages="data.pagination.pages"
      :total="data.pagination.total"
      :href-for="pageHref"
      @change="router.push({ query: { page: $event > 1 ? $event : undefined } })"
    />

    <section v-if="data.pair" class="pair">
      <h2>{{ data.pair.title }}</h2>
      <ProductShelf :items="data.pair.products" source="consumables" :label="data.pair.title" />
    </section>

    <section class="request">
      <div>
        <h2>Нужна партия или другой размер?</h2>
        <p>Пришлите список — менеджер посчитает цену и срок и выставит счёт.</p>
      </div>
      <UiButton to="/zayavka">Заявка списком или Excel</UiButton>
      <StorefrontWriteManager :text="message" />
    </section>

    <CatalogArticles v-if="page === 1" :category-slug="data.categorySlug" />
  </div>
</template>

<style scoped>
.size-page {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.about {
  display: grid;
  align-items: start;
  padding: var(--space-5);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background: var(--surface-card);
  gap: var(--space-5);
}

.about.has-table {
  grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
}

.text p {
  max-width: 70ch;
  margin: 0 0 var(--space-3);
  line-height: 1.6;
}

.text a {
  display: block;
  color: var(--text-link);
  font-weight: 600;
}

.same {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2) var(--space-4);
}

.same span {
  color: var(--text-muted);
}

.same a {
  color: var(--text-link);
}

.siblings {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.siblings-label {
  color: var(--text-muted);
  font-size: var(--text-xs);
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.chips {
  display: flex;
  overflow-x: auto;
  gap: var(--space-2);
}

.chip {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  padding: var(--space-1) var(--space-3);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-full);
  background: var(--surface-card);
  color: var(--text-strong);
  font-size: var(--text-sm);
}

.chip:hover {
  border-color: var(--brand);
}

.table {
  overflow-x: auto;
}

table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--text-sm);
}

th,
td {
  padding: var(--space-2) var(--space-3);
  border-bottom: 1px solid var(--border-subtle);
  text-align: left;
}

th {
  color: var(--text-muted);
  font-weight: 600;
}

h2 {
  margin: 0;
  font-size: var(--text-lg);
}

.pair {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: var(--space-3);
}

.request {
  display: grid;
  align-items: center;
  padding: var(--space-5);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background: var(--surface-card);
  gap: var(--space-4);
  grid-template-columns: minmax(0, 1fr) auto 260px;
}

.request p {
  margin: var(--space-1) 0 0;
  color: var(--text-muted);
}

@media (max-width: 900px) {
  .about.has-table,
  .request {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
