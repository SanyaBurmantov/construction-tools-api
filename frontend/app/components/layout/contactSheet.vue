<script setup lang="ts">
import { company } from '~/data/company'

const { open, text } = useContactSheet()
const route = useRoute()
watch(() => route.path, () => { open.value = false })
</script>

<template>
  <UiModal v-model:open="open" title="Связаться с менеджером" size="sm">
    <div class="sheet">
      <UiButton :href="company.phoneHref" size="lg" block>
        <template #leading><UiIcon name="phone" :size="18" /></template>
        {{ company.phone }}
      </UiButton>
      <StorefrontWriteManager :text="text" />
      <p>{{ company.workingHours }}. Viber и Telegram — на этом же номере.</p>
    </div>
  </UiModal>
</template>

<style scoped>
.sheet {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

p {
  margin: 0;
  color: var(--text-muted);
  font-size: var(--text-sm);
}
</style>
