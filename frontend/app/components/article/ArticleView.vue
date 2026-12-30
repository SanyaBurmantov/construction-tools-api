<script setup lang="ts">
import type { Article, ArticleSection, BreadcrumbItem } from '~/types/api'
import { articleContents, parseArticle, readingMinutes } from '~/utils/article-markup'
import { ARTICLE_SECTIONS, articleUrl } from '~/utils/article-section'
import { defaultOgImageUrl } from '~/utils/og-image'
import { serializeJsonLd } from '~/utils/seo-helpers'

/**
 * One article of `/spravochnik` or `/stati`. An article asked for under the
 * other section's prefix is a 301 to its real address (one URL per page).
 */
const props = defineProps<{ section: ArticleSection }>()

const route = useRoute()
const { apiBase, absoluteUrl, siteUrl } = useSite()
const slug = computed(() => String(route.params.slug || ''))

const { data: article, error } = await useAsyncData(
  () => `article-${slug.value}`,
  () => $fetch<Article>(`${apiBase}/articles/${encodeURIComponent(slug.value)}`)
)

if (error.value) {
  if (isApiUnavailable(error.value)) throw apiUnavailableError(error.value)
  throw createError({ statusCode: 404, statusMessage: 'Статья не найдена', fatal: true })
}
if (article.value && article.value.section !== props.section) {
  await navigateTo(articleUrl(article.value.section, article.value.slug), { redirectCode: 301 })
}

const sectionMeta = computed(() => ARTICLE_SECTIONS[props.section])
const blocks = computed(() => parseArticle(article.value?.body ?? ''))
const contents = computed(() => articleContents(blocks.value))
const minutes = computed(() => readingMinutes(blocks.value))
const path = computed(() => articleUrl(props.section, slug.value))
const updated = computed(() => (article.value ? formatDate(article.value.updatedAt) : ''))

const breadcrumbs = computed<BreadcrumbItem[]>(() => [
  { label: 'Главная', to: '/' },
  { label: sectionMeta.value.label, to: sectionMeta.value.path },
  { label: article.value?.title ?? '' },
])

usePageSeo({
  title: () => article.value?.seoTitle ?? sectionMeta.value.label,
  description: () => article.value?.seoDescription ?? sectionMeta.value.description,
  path: () => path.value,
})
useSeoMeta({ ogType: 'article' })

const articleLd = computed(() => {
  if (!article.value) return ''
  return serializeJsonLd({
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.value.title,
    description: article.value.seoDescription,
    image: defaultOgImageUrl(siteUrl),
    mainEntityOfPage: absoluteUrl(path.value),
    datePublished: article.value.publishedAt ?? article.value.updatedAt,
    dateModified: article.value.updatedAt,
    inLanguage: 'ru',
    author: { '@type': 'Organization', name: 'Gost.by', url: siteUrl },
    publisher: {
      '@type': 'Organization',
      name: 'Gost.by',
      url: siteUrl,
      logo: { '@type': 'ImageObject', url: absoluteUrl('/icon-512.png') },
    },
  })
})
useHead(() => ({
  script: articleLd.value ? [{ key: 'article-ld', type: 'application/ld+json', innerHTML: articleLd.value }] : [],
}))
</script>

<template>
  <article v-if="article" class="article-page">
    <UiBreadcrumbs :items="breadcrumbs" />

    <header class="article-head">
      <h1>{{ article.title }}</h1>
      <p class="lead">{{ article.lead }}</p>
      <p class="meta">
        <span>Обновлено {{ updated }}</span>
        <span>· {{ minutes }} мин чтения</span>
      </p>
    </header>

    <div class="article-layout" :class="{ 'has-contents': contents.length > 1 }">
      <nav v-if="contents.length > 1" class="contents" aria-label="Содержание">
        <p class="contents-title">Содержание</p>
        <ol>
          <li v-for="item in contents" :key="item.id">
            <a :href="`#${item.id}`">{{ item.text }}</a>
          </li>
        </ol>
      </nav>

      <div class="article-main">
        <ArticleBody :blocks="blocks" />

        <section v-if="article.categories.length" class="article-categories">
          <h2>Разделы каталога</h2>
          <ul>
            <li v-for="category in article.categories" :key="category.slug">
              <NuxtLink :to="`/catalog/${category.slug}`">{{ category.name }}</NuxtLink>
              <span class="count">{{ category.productCount }}</span>
            </li>
          </ul>
        </section>

        <div v-if="article.categories.length" class="article-sizes">
          <CatalogSizeLinks :categories="article.categories.map(category => category.slug)" />
        </div>

        <section v-if="article.landings?.length" class="article-categories">
          <h2>Популярные бренды по теме</h2>
          <ul>
            <li v-for="item in article.landings" :key="item.path">
              <NuxtLink :to="item.path">{{ item.h1 }}</NuxtLink>
              <span class="count">{{ item.productCount }}</span>
            </li>
          </ul>
        </section>

        <section v-if="article.related?.length" class="article-related" aria-labelledby="article-related-title">
          <h2 id="article-related-title">Читайте также</h2>
          <ul>
            <li v-for="item in article.related" :key="item.id">
              <NuxtLink :to="articleUrl(item.section, item.slug)" class="related-item">
                <span class="related-kind">{{ ARTICLE_SECTIONS[item.section].label }}</span>
                <span class="related-name">{{ item.title }}</span>
              </NuxtLink>
            </li>
          </ul>
        </section>

        <aside class="article-cta">
          <p>
            <strong>Нужна партия для организации?</strong>
            Пришлём счёт на оплату и подберём аналоги, если нужного размера нет в наличии.
          </p>
          <div class="cta-actions">
            <UiButton to="/zayavka">Заявка списком или Excel</UiButton>
            <UiButton variant="secondary" to="/organizaciyam">Для организаций</UiButton>
            <UiButton variant="secondary" to="/contacts">Контакты</UiButton>
          </div>
        </aside>
      </div>
    </div>
  </article>
</template>

<style scoped>
.article-page {
  margin: var(--space-3) 0 var(--space-16);
}

.article-head {
  margin: var(--space-4) 0 var(--space-5);
}

.article-head h1 {
  margin: 0 0 var(--space-3);
  color: var(--text-strong);
  font-size: clamp(24px, 3.6vw, 34px);
  line-height: var(--leading-tight);
}

.lead {
  max-width: 900px;
  margin: 0 0 var(--space-2);
  color: var(--text-default);
  font-size: var(--text-lg);
  line-height: 1.6;
}

.meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
  margin: 0;
  color: var(--text-subtle);
  font-size: var(--text-sm);
}

.article-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-6) var(--space-10);
}

/* Содержание едет сбоку, чтобы текст, таблицы и товары заняли остальную ширину. */
@media (min-width: 1024px) {
  .has-contents {
    grid-template-columns: minmax(0, 1fr) 280px;
  }

  .has-contents .contents {
    position: sticky;
    top: calc(var(--header-height) + var(--space-4));
    order: 1;
    max-height: calc(100vh - var(--header-height) - var(--space-8));
    overflow-y: auto;
  }
}

.contents {
  align-self: start;
  padding: var(--space-4) var(--space-5);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background: var(--surface-card);
}

.contents-title {
  margin: 0 0 var(--space-2);
  color: var(--text-strong);
  font-weight: 600;
}

.contents ol {
  margin: 0;
  padding-left: var(--space-5);
  line-height: 1.8;
}

.contents a,
.article-categories a {
  color: var(--text-link);
}

.article-categories {
  margin-top: var(--space-10);
}

.article-sizes {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin-top: var(--space-6);
}

.article-sizes:not(:has(> *)) {
  display: none;
}

.article-categories h2 {
  margin: 0 0 var(--space-3);
  color: var(--text-strong);
  font-size: var(--text-lg);
}

.article-categories ul {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.article-categories li {
  display: inline-flex;
  align-items: baseline;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-full);
  background: var(--surface-card);
}

.count {
  color: var(--text-subtle);
  font-size: var(--text-xs);
}

.article-related {
  margin-top: var(--space-10);
}

.article-related h2 {
  margin: 0 0 var(--space-3);
  color: var(--text-strong);
  font-size: var(--text-lg);
}

.article-related ul {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(260px, 100%), 1fr));
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.related-item {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  height: 100%;
  padding: var(--space-4);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background: var(--surface-card);
  color: inherit;
  text-decoration: none;
}

.related-item:hover {
  border-color: var(--border-default);
  box-shadow: var(--shadow-sm);
}

.related-kind {
  color: var(--text-subtle);
  font-size: var(--text-xs);
  text-transform: uppercase;
  letter-spacing: var(--tracking-wide);
}

.related-name {
  color: var(--text-link);
  font-weight: 600;
  line-height: var(--leading-snug);
}

.article-cta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-4);
  margin-top: var(--space-10);
  padding: var(--space-5);
  border-radius: var(--radius-lg);
  background: var(--surface-sunken);
}

.article-cta p {
  flex: 1 1 320px;
  margin: 0;
  color: var(--text-default);
  line-height: 1.6;
}

.cta-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}
</style>
