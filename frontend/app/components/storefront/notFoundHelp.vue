<script setup lang="ts">
import { company } from '~/data/company'
import { searchMessage } from '~/utils/manager-message'

/** «Не нашли нужное?» под выдачей каталога и на пустом поиске. */
const props = defineProps<{ term?: string }>()
const text = computed(() => searchMessage(props.term ?? ''))
</script>

<template>
  <aside class="not-found-help">
    <div class="text">
      <h2>Не нашли нужное?</h2>
      <p>
        Пришлите название, список или фото — менеджер подберёт и ответит по наличию и сроку.
        Телефон: <a :href="company.phoneHref">{{ company.phone }}</a>
      </p>
    </div>
    <div class="actions">
      <StorefrontWriteManager :text="text" />
      <UiButton to="/zayavka" variant="ghost" size="sm" block>Загрузить список или Excel</UiButton>
    </div>
  </aside>
</template>

<style scoped>
.not-found-help {
  display: grid;
  align-items: center;
  padding: var(--space-5);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background: var(--brand-soft);
  gap: var(--space-4) var(--space-6);
  grid-template-columns: minmax(0, 1fr) minmax(260px, 320px);
}

h2 {
  margin: 0 0 var(--space-1);
  font-size: var(--text-md);
}

p {
  margin: 0;
  color: var(--text-muted);
  font-size: var(--text-sm);
}

p a {
  white-space: nowrap;
}

.actions {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

@media (max-width: 640px) {
  .not-found-help {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
