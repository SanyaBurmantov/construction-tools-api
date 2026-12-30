<script setup lang="ts">
import type { Block, Inline } from '~/utils/article-markup'

/** The blocks of `parseArticle()` as markup. Wide tables scroll sideways. */
defineProps<{ blocks: Block[] }>()

/** Размер или номер стандарта («7798-70», «0,5 мм») не рвём, фразы переносим. */
const isShort = (cell: Inline[]) => cell.reduce((length, part) => length + part.v.length, 0) <= 10
</script>

<template>
  <div class="article-body">
    <template v-for="(block, index) in blocks" :key="index">
      <h2 v-if="block.type === 'h2'" :id="block.id">{{ block.text }}</h2>
      <h3 v-else-if="block.type === 'h3'">{{ block.text }}</h3>
      <p v-else-if="block.type === 'p'"><ArticleInline :parts="block.inline" /></p>
      <aside v-else-if="block.type === 'note'" class="note"><ArticleInline :parts="block.inline" /></aside>
      <ul v-else-if="block.type === 'ul'">
        <li v-for="(item, i) in block.items" :key="i"><ArticleInline :parts="item" /></li>
      </ul>
      <ol v-else-if="block.type === 'ol'">
        <li v-for="(item, i) in block.items" :key="i"><ArticleInline :parts="item" /></li>
      </ol>
      <div v-else-if="block.type === 'table'" class="table-wrap" tabindex="0">
        <table>
          <thead>
            <tr>
              <th v-for="(cell, c) in block.head" :key="c" scope="col"><ArticleInline :parts="cell" /></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, r) in block.rows" :key="r">
              <td v-for="(cell, c) in row" :key="c" :class="{ short: isShort(cell) }"><ArticleInline :parts="cell" /></td>
            </tr>
          </tbody>
        </table>
      </div>
      <ArticleProducts v-else-if="block.type === 'products'" :block="block" />
    </template>
  </div>
</template>

<style scoped>
.article-body {
  color: var(--text-default);
  font-size: var(--text-md);
  line-height: 1.7;
}

.article-body > :first-child {
  margin-top: 0;
}

.article-body h2 {
  margin: var(--space-8) 0 var(--space-3);
  color: var(--text-strong);
  font-size: var(--text-xl);
  line-height: var(--leading-snug);
  scroll-margin-top: calc(var(--header-height) + var(--space-4));
}

.article-body h3 {
  margin: var(--space-6) 0 var(--space-2);
  color: var(--text-strong);
  font-size: var(--text-lg);
}

.article-body p,
.article-body ul,
.article-body ol {
  margin: 0 0 var(--space-3);
}

.article-body ul,
.article-body ol {
  padding-left: var(--space-6);
}

.article-body li + li {
  margin-top: var(--space-1);
}

/*
 * The links are rendered by ArticleInline (a fragment, no scope id of its
 * own) — reached with :deep, but only inside text: the product cards of a
 * products block are links too and keep their own look.
 */
.article-body :is(p, li, td, th, .note) :deep(a) {
  color: var(--text-link);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.article-body :is(p, li, td, th, .note) :deep(a:hover) {
  text-decoration: none;
}

.note {
  margin: var(--space-4) 0;
  padding: var(--space-3) var(--space-4);
  border-left: 3px solid var(--brand);
  border-radius: var(--radius-sm);
  background: var(--brand-soft);
  color: var(--text-default);
}

.table-wrap {
  margin: var(--space-4) 0;
  overflow-x: auto;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
}

.table-wrap:focus-visible {
  outline: none;
  box-shadow: var(--shadow-focus);
}

table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--text-sm);
  font-variant-numeric: tabular-nums;
}

th,
td {
  padding: var(--space-2) var(--space-3);
  border-bottom: 1px solid var(--border-subtle);
  text-align: left;
  vertical-align: top;
}

td.short {
  white-space: nowrap;
}

th {
  background: var(--surface-sunken);
  color: var(--text-strong);
  font-weight: 600;
}

tbody tr:last-child td {
  border-bottom: 0;
}

tbody tr:hover {
  background: var(--surface-hover);
}
</style>
