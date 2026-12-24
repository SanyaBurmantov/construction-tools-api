<script setup lang="ts">
import { company } from '~/data/company'
import { copyText } from '~/utils/clipboard'
import { messengerLinks } from '~/utils/manager-message'

/**
 * «Написать в Viber / Telegram» с готовым текстом. Клиенты и так пишут и
 * звонят, а не оформляют заказ на сайте (владелец, 24.12.2026) — кнопка
 * избавляет их от пересказа товара. Обычные ссылки: работают до гидратации,
 * цель `messenger_click` ставит общий обработчик (plugins/metrika-goals).
 */
const props = defineProps<{ text: string }>()

const toast = useAppToast()
const links = computed(() => messengerLinks(props.text, company.viberHref, company.telegramHref))

/** Viber на компьютере черновик может не подставить — текст ждёт в буфере. */
async function copyDraft() {
  const text = props.text
  const { fits } = links.value
  if (!(await copyText(text))) return
  toast.push(
    fits
      ? 'Текст сообщения скопирован — если его нет в чате, просто вставьте'
      : 'Список скопирован — вставьте его в чат',
    { timeout: 6000 }
  )
}
</script>

<template>
  <div class="write-manager">
    <a :href="links.viber" class="messenger is-viber" @click="copyDraft">
      <UiIcon name="chat" :size="18" /> Viber
    </a>
    <a :href="links.telegram" class="messenger is-telegram" target="_blank" rel="noopener nofollow" @click="copyDraft">
      <UiIcon name="chat" :size="18" /> Telegram
    </a>
  </div>
</template>

<style scoped>
.write-manager {
  display: grid;
  gap: var(--space-2);
  grid-template-columns: 1fr 1fr;
}

.messenger {
  display: flex;
  min-height: 42px;
  align-items: center;
  justify-content: center;
  padding: 0 var(--space-3);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-sm);
  background: var(--surface-card);
  color: var(--text-strong);
  font-size: var(--text-sm);
  font-weight: 600;
  gap: var(--space-2);
  transition:
    border-color var(--duration-fast) var(--ease-out),
    background var(--duration-fast) var(--ease-out);
}

.messenger:hover {
  border-color: var(--brand);
  background: var(--surface-hover);
}

.messenger svg {
  color: var(--brand);
}
</style>
