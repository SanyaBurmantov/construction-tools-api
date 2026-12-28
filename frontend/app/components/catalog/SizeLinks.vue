<script setup lang="ts">
import type { SizeFamily } from '~/types/api'

/** Ссылки на страницы «по размеру» в разделах, где размер и ищут. */
const props = defineProps<{ category: string }>()

/** Как `SIZE_FAMILIES[…].categories` на бэкенде: остальным разделам запрос не нужен. */
const WITH_SIZES = [
  'plastiny-tverdosplavnye', 'tokarnye-derzhavki', 'metchiki', 'plashki', 'frezy-borfrezy',
  'cangi', 'patrony-cangovye', 'stanochnaya-osnastka-i-prisposobleniya',
]

const { apiBase } = useSite()
const { data: families } = await useAsyncData<SizeFamily[]>(
  () => `size-links:${props.category}`,
  () => WITH_SIZES.includes(props.category)
    ? $fetch<SizeFamily[]>(`${apiBase}/size-pages`, { params: { category: props.category } }).catch(() => [])
    : Promise.resolve([]),
  { default: () => [] },
)
</script>

<template>
  <nav v-for="family in families" :key="family.family" class="sizes" :aria-label="family.title">
    <span class="label">{{ family.title }}</span>
    <div class="chips">
      <NuxtLink v-for="item in family.pages" :key="item.slug" :to="`/podbor/${item.slug}`" class="chip">
        {{ item.h1.replace(/: патроны и оправки$/, '') }} <span>{{ item.count }}</span>
      </NuxtLink>
    </div>
  </nav>
</template>

<style scoped>
.sizes {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.label {
  color: var(--text-muted);
  font-size: var(--text-xs);
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.chip {
  display: inline-flex;
  align-items: center;
  padding: var(--space-1) var(--space-3);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-full);
  background: var(--surface-card);
  color: var(--text-strong);
  font-size: var(--text-sm);
  gap: var(--space-2);
}

.chip:hover {
  border-color: var(--brand);
}

.chip span {
  color: var(--text-muted);
  font-size: var(--text-xs);
}
</style>
