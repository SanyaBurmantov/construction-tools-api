<script setup lang="ts">
import type { ProductRecommendations } from '~/types/api'

/**
 * На карточке напайного резца — предложение перейти на державку ISO со
 * сменными пластинами (владелец, 24.12.2026): заводу дешевле расход, нам —
 * продажа державок и пластин. Показывается там, где есть `orderNote`:
 * его ставит только прайс резцов.
 *
 * Державки и пластины — из наличия, под сечение и сторону этого резца
 * (backend relations/holder-pick.ts).
 */
const props = defineProps<{
  product: { name: string, slug: string }
  replacement?: ProductRecommendations['cutterReplacement']
}>()

const { absoluteUrl } = useSite()
const lists = computed(() => [
  { title: 'Державки', items: props.replacement?.holders ?? [] },
  { title: 'Пластины к ним', items: props.replacement?.inserts ?? [] },
].filter(list => list.items.length))

const text = computed(() => [
  `Здравствуйте! Подберите, пожалуйста, державку ISO и твердосплавные пластины вместо резца: ${props.product.name}.`,
  ...lists.value.map(list => `${list.title} на сайте: ${list.items.slice(0, 3).map(item => item.name).join('; ')}`),
  absoluteUrl(`/product/${props.product.slug}`),
].join('\n'))
</script>

<template>
  <section class="cutter-advice">
    <h2>Дешевле в работе: державка ISO и сменные пластины</h2>
    <p>
      Напайной резец точат несколько раз и выбрасывают целиком. На державке меняется только пластина:
      затупилась кромка — повернули, закончились кромки — поставили новую. Двусторонняя пластина работает
      с обеих сторон.
    </p>
    <div v-for="list in lists" :key="list.title">
      <h3>{{ list.title }}</h3>
      <ul>
        <li v-for="item in list.items" :key="item.id">
          <NuxtLink :to="`/product/${item.slug}`">{{ item.name }}</NuxtLink>
          <span v-if="item.stockQuantity" class="stock">{{ item.stockQuantity }} шт.</span>
        </li>
      </ul>
    </div>
    <p>
      <template v-if="lists.length">Проверьте паз резцедержателя: державка может быть шире резца.</template>
      Подберём державку и пластины под ваш станок и материал — напишите.
    </p>
    <p class="links">
      <NuxtLink to="/catalog/tokarnye-derzhavki">Все державки</NuxtLink>
      <NuxtLink to="/catalog/plastiny-tverdosplavnye">Все пластины</NuxtLink>
    </p>
    <StorefrontWriteManager :text="text" />
  </section>
</template>

<style scoped>
.cutter-advice {
  display: flex;
  flex-direction: column;
  padding: var(--space-4);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background: var(--surface-sunken);
  gap: var(--space-3);
  font-size: var(--text-sm);
}

.cutter-advice h2 {
  margin: 0;
  font-size: var(--text-md);
}

.cutter-advice h3 {
  margin: 0 0 var(--space-1);
  font-size: var(--text-sm);
}

.cutter-advice ul {
  display: flex;
  flex-direction: column;
  padding: 0;
  margin: 0;
  gap: var(--space-1);
  list-style: none;
}

.cutter-advice li {
  display: flex;
  justify-content: space-between;
  gap: var(--space-3);
}

.stock {
  flex-shrink: 0;
  color: var(--text-muted);
}

.cutter-advice p {
  margin: 0;
}

.links {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2) var(--space-4);
}

.cutter-advice li a,
.links a {
  color: var(--text-link);
  text-decoration: underline;
}
</style>
