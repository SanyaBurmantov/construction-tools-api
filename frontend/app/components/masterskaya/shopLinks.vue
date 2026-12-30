<script setup lang="ts">
/**
 * Разделы каталога под инструментом «Мастерской». Ссылки постоянные, в
 * серверном HTML: подборка по расчёту появляется только в браузере, и до
 * ввода размеров со страницы некуда было идти.
 */
defineProps<{ title: string, links: Array<{ to: string, label: string }> }>()
</script>

<template>
  <section class="shop-links">
    <h2>{{ title }}</h2>
    <div class="links">
      <UiButton v-for="link in links" :key="link.to" variant="secondary" :to="link.to">{{ link.label }}</UiButton>
    </div>
  </section>
</template>

<style scoped>
.shop-links {
  display: flex;
  flex-direction: column;
  padding: var(--space-5);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background: var(--surface-card);
  gap: var(--space-3);
}

h2 {
  margin: 0;
  font-size: var(--text-lg);
}

.links {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}
</style>
