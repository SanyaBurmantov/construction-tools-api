<script setup lang="ts">
/**
 * На карточке напайного резца — предложение перейти на державку ISO со
 * сменными пластинами (владелец, 24.12.2026): заводу дешевле расход, нам —
 * продажа державок и пластин. Показывается там, где есть `orderNote`:
 * его ставит только прайс резцов.
 */
const props = defineProps<{ product: { name: string, sku?: string | null, slug: string } }>()

const { absoluteUrl } = useSite()
const text = computed(() =>
  `Здравствуйте! Подберите, пожалуйста, державку ISO и твердосплавные пластины вместо резца: ${props.product.name}. `
  + absoluteUrl(`/product/${props.product.slug}`))
</script>

<template>
  <section class="cutter-advice">
    <h2>Дешевле в работе: державка ISO и сменные пластины</h2>
    <p>
      Напайной резец точат несколько раз и выбрасывают целиком. На державке меняется только пластина:
      затупилась кромка — повернули, закончились кромки — поставили новую. Двусторонняя пластина работает
      с обеих сторон. Подберём державку и пластины под ваш станок и материал.
    </p>
    <p class="links">
      <NuxtLink to="/catalog/tokarnye-derzhavki">Токарные державки</NuxtLink>
      <NuxtLink to="/catalog/plastiny-tverdosplavnye">Твердосплавные пластины</NuxtLink>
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

.cutter-advice p {
  margin: 0;
}

.links {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2) var(--space-4);
}

.links a {
  color: var(--text-link);
  text-decoration: underline;
}
</style>
