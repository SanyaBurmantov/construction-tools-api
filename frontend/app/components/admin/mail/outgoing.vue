<script setup lang="ts">
import type { MailDraft, Mailbox, OutgoingMail } from '~/types/mail'

/** Черновики, запланированные и не ушедшие письма всех ящиков. */
defineProps<{ mailboxes: Mailbox[] }>()
const emit = defineEmits<{ compose: [draft: MailDraft] }>()

const { adminFetch } = useAdminApi()
const { run, busy } = useAdminAction()

const rows = ref<OutgoingMail[] | null>(null)
const removing = ref<OutgoingMail | null>(null)

const load = () => run(() => adminFetch<OutgoingMail[]>('/mail/outgoing'), {
  key: 'load',
  error: 'Не удалось загрузить письма',
  after: (list) => { rows.value = list },
})
onMounted(load)
defineExpose({ load })

const STATUS = {
  DRAFT: { label: 'Черновик', tone: 'neutral' },
  SCHEDULED: { label: 'Запланировано', tone: 'info' },
  SENDING: { label: 'Отправляется', tone: 'info' },
  SENT: { label: 'Отправлено', tone: 'success' },
  FAILED: { label: 'Не ушло', tone: 'danger' },
} as const

const edit = (mail: OutgoingMail) => emit('compose', {
  ...mail,
  inReplyTo: mail.inReplyTo ?? undefined,
  references: mail.references ?? undefined,
})

/** Запланированное сначала снимается с отправки, иначе уйдёт во время правки. */
const cancel = (mail: OutgoingMail) => run(
  () => adminFetch<OutgoingMail>(`/mail/outgoing/${mail.id}/cancel`, { method: 'POST' }),
  {
    key: mail.id,
    error: 'Не получилось',
    success: 'Снято с отправки, письмо в черновиках',
    after: async (draft) => {
      await load()
      edit(draft)
    },
  },
)
const remove = () => run(
  () => adminFetch(`/mail/outgoing/${removing.value?.id}`, { method: 'DELETE' }),
  {
    key: 'remove',
    error: 'Не получилось',
    after: () => {
      removing.value = null
      return load()
    },
  },
)
</script>

<template>
  <div>
    <UiSkeleton v-if="!rows" height="240px" radius="var(--radius-md)" />
    <UiEmpty v-else-if="!rows.length" icon="mail" title="Черновиков и отложенных писем нет" />
    <ul v-else class="rows">
      <li v-for="mail in rows" :key="mail.id">
        <div class="info">
          <div class="head">
            <UiBadge :tone="STATUS[mail.status].tone" size="sm">{{ STATUS[mail.status].label }}</UiBadge>
            <strong>{{ mail.subject || 'без темы' }}</strong>
          </div>
          <span class="admin-muted">
            {{ mailboxes.find(box => box.id === mail.mailboxId)?.address }} → {{ mail.to.join(', ') || 'без получателя' }}
            <template v-if="mail.scheduledAt && mail.status === 'SCHEDULED'"> · уйдёт {{ formatDateTime(mail.scheduledAt) }}</template>
            <template v-if="mail.attachments.length"> · вложений: {{ mail.attachments.length }}</template>
          </span>
          <span v-if="mail.lastError" class="error">{{ mail.lastError }}</span>
        </div>
        <div class="head">
          <UiButton v-if="mail.status === 'SCHEDULED'" size="sm" variant="secondary" :loading="busy === mail.id" @click="cancel(mail)">Изменить</UiButton>
          <UiButton v-else-if="mail.status !== 'SENDING'" size="sm" variant="secondary" @click="edit(mail)">Открыть</UiButton>
          <UiButton v-if="mail.status !== 'SENDING'" size="sm" variant="ghost" @click="removing = mail">Удалить</UiButton>
        </div>
      </li>
    </ul>

    <UiConfirm
      :open="Boolean(removing)"
      title="Удалить письмо?"
      :busy="busy === 'remove'"
      @update:open="removing = null"
      @confirm="remove"
    >
      «{{ removing?.subject || 'без темы' }}» не будет отправлено.
    </UiConfirm>
  </div>
</template>

<style scoped>
.rows {
  padding: 0;
  margin: 0;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background: var(--surface-card);
  list-style: none;
}

li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-3);
}

li + li {
  border-top: 1px solid var(--border-subtle);
}

.info {
  display: flex;
  flex: 1 1 300px;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 0;
  font-size: var(--text-sm);
  overflow-wrap: anywhere;
}

.head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.error {
  color: var(--danger);
}
</style>
