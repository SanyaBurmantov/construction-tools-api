<script setup lang="ts">
import type { ArticleSection, ArticleSummary, BreadcrumbItem } from '~/types/api'
import { ARTICLE_SECTIONS, articleUrl } from '~/utils/article-section'

/** The list page of a section: every published article, newest first. */
const props = defineProps<{ section: ArticleSection }>()

const { apiBase } = useSite()
const meta = ARTICLE_SECTIONS[props.section]
const other = ARTICLE_SECTIONS[props.section === 'REFERENCE' ? 'GUIDE' : 'REFERENCE']

const { data, error } = await useAsyncData(
  `articles-${meta.query}`,
  () => $fetch<ArticleSummary[]>(`${apiBase}/articles`, { params: { section: meta.query } }),
  { default: () => [] as ArticleSummary[] }
)
// An outage is a 503, never an empty section (see frontend-rendering rules).
if (import.meta.server && isApiUnavailable(error.value)) throw apiUnavailableError(error.value)

const breadcrumbs: BreadcrumbItem[] = [{ label: 'Главная', to: '/' }, { label: meta.label }]
// An empty section is not a page worth indexing yet.
usePageSeo({
  title: meta.title,
  description: meta.description,
  path: meta.path,
  ...(data.value.length ? {} : { robots: 'noindex, follow' }),
})
</script>

<template>
  <section class="article-index">
    <UiBreadcrumbs :items="breadcrumbs" />
    <h1>{{ meta.title }}</h1>
    <p class="intro">{{ meta.description }}</p>

    <ul v-if="data.length" class="cards">
      <li v-for="article in data" :key="article.id">
        <NuxtLink :to="articleUrl(article.section, article.slug)" class="card">
          <span class="card-title">{{ article.title }}</span>
          <span class="card-lead">{{ article.lead }}</span>
        </NuxtLink>
      </li>
    </ul>
    <p v-else class="empty">Материалы готовятся.</p>

    <p class="other">
      Ещё: <NuxtLink :to="other.path">{{ other.label.toLowerCase() }}</NuxtLink> ·
      <NuxtLink to="/podbor">подбор по размеру</NuxtLink> ·
      <NuxtLink to="/masterskaya">мастерская</NuxtLink> ·
      <NuxtLink to="/catalog">каталог</NuxtLink>
    </p>
  </section>
</template>

<style scoped>
.article-index {
  margin: var(--space-3) 0 var(--space-16);
}

h1 {
  margin: var(--space-4) 0 var(--space-2);
  color: var(--text-strong);
  font-size: clamp(24px, 3.6vw, 34px);
  line-height: var(--leading-tight);
}

.intro {
  max-width: 760px;
  margin: 0 0 var(--space-6);
  color: var(--text-muted);
  line-height: 1.6;
}

.cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(320px, 100%), 1fr));
  gap: var(--space-4);
  margin: 0;
  padding: 0;
  list-style: none;
}

.card {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  height: 100%;
  padding: var(--space-5);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-lg);
  background: var(--surface-card);
  color: inherit;
  text-decoration: none;
  transition: box-shadow var(--duration-fast) var(--ease-out), border-color var(--duration-fast) var(--ease-out);
}

.card:hover {
  border-color: var(--border-default);
  box-shadow: var(--shadow-md);
}

.card-title {
  color: var(--text-strong);
  font-size: var(--text-md);
  font-weight: 600;
  line-height: var(--leading-snug);
}

.card-lead {
  color: var(--text-muted);
  font-size: var(--text-sm);
  line-height: 1.6;
}

.empty,
.other {
  margin-top: var(--space-6);
  color: var(--text-muted);
}

.other a {
  color: var(--text-link);
}
</style>
