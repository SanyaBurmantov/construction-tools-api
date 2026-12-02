<script setup lang="ts">
import type { ArticleSummary } from '~/types/api'
import { ARTICLE_SECTIONS, articleUrl } from '~/utils/article-section'

/**
 * «Статьи по теме» under a category: articles about it or one of its
 * ancestors (`GET /articles?category=`, at most four). Rendered on the server
 * — these links are how a crawler finds the articles from the catalogue, and
 * the articles link back. Nothing to show, or the API failed: no block.
 */
const props = defineProps<{ categorySlug: string }>()
const { apiBase } = useSite()

const { data } = await useAsyncData(
  () => `category-articles:${props.categorySlug}`,
  () => $fetch<ArticleSummary[]>(`${apiBase}/articles`, { params: { category: props.categorySlug } }).catch(() => []),
  { default: () => [] as ArticleSummary[], watch: [() => props.categorySlug] }
)
</script>

<template>
  <section v-if="data.length" class="category-articles" aria-labelledby="category-articles-title">
    <h2 id="category-articles-title">Статьи по теме</h2>
    <ul>
      <li v-for="article in data" :key="article.id">
        <NuxtLink :to="articleUrl(article.section, article.slug)" class="item">
          <span class="kind">{{ ARTICLE_SECTIONS[article.section].label }}</span>
          <span class="name">{{ article.title }}</span>
        </NuxtLink>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.category-articles h2 {
  margin: 0 0 var(--space-3);
  color: var(--text-strong);
  font-size: var(--text-lg);
}

ul {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(280px, 100%), 1fr));
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}

.item {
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

.item:hover {
  border-color: var(--border-default);
  box-shadow: var(--shadow-sm);
}

.kind {
  color: var(--text-subtle);
  font-size: var(--text-xs);
  text-transform: uppercase;
  letter-spacing: var(--tracking-wide);
}

.name {
  color: var(--text-link);
  font-weight: 600;
  line-height: var(--leading-snug);
}
</style>
