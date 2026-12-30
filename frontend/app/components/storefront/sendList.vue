<script setup lang="ts">
import { listMessage, type MessageItem } from '~/utils/manager-message'

/** «Отправить список менеджеру» — корзина, избранное и заявка списком. */
const props = defineProps<{
  items: Array<{ name: string, slug: string, sku?: string | null, quantity?: number, unit?: string }>
  /** Строки заявки, которых нет в каталоге. */
  missing?: string[]
}>()

const { absoluteUrl } = useSite()
const text = computed(() =>
  listMessage(
    props.items.map<MessageItem>(item => ({ ...item, url: absoluteUrl(`/product/${item.slug}`) })),
    props.missing
  )
)
</script>

<template>
  <section class="send-list">
    <h2>Отправить список менеджеру</h2>
    <p>Готовое сообщение с товарами и количеством — без регистрации и оформления.</p>
    <StorefrontWriteManager :text="text" />
    <ProductAskManager :list="text" />
  </section>
</template>

<style scoped>
.send-list {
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
  font-size: var(--text-md);
}

p {
  margin: 0;
  color: var(--text-muted);
  font-size: var(--text-sm);
}
</style>
