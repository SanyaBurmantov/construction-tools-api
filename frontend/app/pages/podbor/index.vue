<script setup lang="ts">
import type { SizeFamily } from '~/types/api'

usePageSeo({
  title: 'Подбор станочного инструмента по размеру и обозначению',
  description: 'Пластины CNMG и WNMG, метчики М3–М45, цанги ER, оснастка BT40 и SK40: выберите размер — покажем, что есть в наличии и что к нему подходит.',
  path: '/podbor',
})

const { apiBase } = useSite()
const { data: families, error } = await useAsyncData('size-pages', () => $fetch<SizeFamily[]>(`${apiBase}/size-pages`))
if (error.value) throw apiUnavailableError(error.value)
</script>

<template>
  <div class="sizes-page">
    <UiBreadcrumbs :items="[{ label: 'Главная', to: '/' }, { label: 'Подбор по размеру' }]" />
    <header>
      <h1>Подбор инструмента по размеру</h1>
      <p>Выберите обозначение — на странице весь товар этого размера в наличии и то, что берут вместе с ним.</p>
    </header>
    <section>
      <h2>Расчёт</h2>
      <ul>
        <li><NuxtLink to="/podbor/rezhimy-rezaniya">Калькулятор режимов резания: обороты и подача</NuxtLink></li>
        <li><NuxtLink to="/podbor/ves-krepezha">Калькулятор веса крепежа: килограммы и штуки</NuxtLink></li>
      </ul>
    </section>
    <section v-for="family in families" :key="family.family">
      <h2>{{ family.title }}</h2>
      <ul>
        <li v-for="item in family.pages" :key="item.slug">
          <NuxtLink :to="`/podbor/${item.slug}`">{{ item.h1 }}</NuxtLink>
          <span>{{ pluralize(item.count, 'product') }}</span>
        </li>
      </ul>
    </section>
    <UiButton to="/zayavka">Заявка списком или Excel</UiButton>
  </div>
</template>

<style scoped>
.sizes-page {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-5);
}

header p {
  max-width: 760px;
  margin: var(--space-2) 0 0;
  color: var(--text-muted);
}

section {
  width: 100%;
  padding: var(--space-5);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background: var(--surface-card);
}

h2 {
  margin: 0 0 var(--space-3);
  font-size: var(--text-lg);
}

ul {
  display: grid;
  padding: 0;
  margin: 0;
  gap: var(--space-2) var(--space-5);
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  list-style: none;
}

li {
  display: flex;
  justify-content: space-between;
  gap: var(--space-3);
}

li a {
  color: var(--text-link);
}

li a:hover {
  text-decoration: underline;
}

li span {
  flex-shrink: 0;
  color: var(--text-muted);
  font-size: var(--text-sm);
}
</style>
