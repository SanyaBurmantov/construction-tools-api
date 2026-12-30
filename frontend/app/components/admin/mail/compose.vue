<script setup lang="ts">
import type { MailDraft, MailTemplate, Mailbox, OutgoingMail } from '~/types/mail'

/** Новое письмо, ответ, пересылка или черновик. Пересоздаётся через `key`. */
const props = defineProps<{ draft: MailDraft, mailboxes: Mailbox[] }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ saved: [] }>()

const { adminFetch } = useAdminApi()
const { run, busy } = useAdminAction()

const id = ref(props.draft.id)
const mailboxId = ref(props.draft.mailboxId)
const to = ref(props.draft.to.join(', '))
const cc = ref(props.draft.cc.join(', '))
const subject = ref(props.draft.subject)
const body = ref(props.draft.body)
const branded = ref(props.draft.branded)
const attachments = ref(props.draft.attachments ?? [])

const from = computed(() => props.mailboxes.map(box => ({
  value: box.id,
  label: box.name ? `${box.name} <${box.address}>` : box.address,
})))

/** Черновик на сервере заводится с первым действием, а не с открытием окна. */
async function save() {
  const mail = await adminFetch<OutgoingMail>(id.value ? `/mail/outgoing/${id.value}` : '/mail/outgoing', {
    method: id.value ? 'PUT' : 'POST',
    body: {
      mailboxId: mailboxId.value,
      to: parseAddresses(to.value),
      cc: parseAddresses(cc.value),
      subject: subject.value,
      body: body.value,
      branded: branded.value,
      inReplyTo: props.draft.inReplyTo,
      references: props.draft.references,
    },
  })
  id.value = mail.id
  return mail.id
}

const content = () => JSON.stringify([mailboxId.value, to.value, cc.value, subject.value, body.value, branded.value])
let saved = content()
const close = () => {
  saved = content()
  open.value = false
  emit('saved')
}
/** Клик мимо окна или Escape не теряют набранное: оно уходит в черновики. */
watch(open, async (value) => {
  if (value || content() === saved) return
  if (!await saveDraft()) open.value = true
})

const saveDraft = () => run(save, { key: 'save', error: 'Черновик не сохранился', success: 'Черновик сохранён', after: close })

const send = () => run(
  async () => adminFetch(`/mail/outgoing/${await save()}/send`, { method: 'POST' }),
  { key: 'send', error: 'Письмо не ушло', success: 'Письмо отправлено', after: close },
)

const scheduling = ref(false)
const at = ref('')
function pickTime() {
  // По умолчанию — завтра в 9 утра.
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)
  tomorrow.setHours(9, 0, 0, 0)
  at.value = toLocalInput(tomorrow)
  scheduling.value = true
}
const schedule = () => run(
  async () => adminFetch(`/mail/outgoing/${await save()}/schedule`, {
    method: 'POST',
    body: { at: new Date(at.value).toISOString() },
  }),
  { key: 'schedule', error: 'Не удалось запланировать', success: `Уйдёт ${formatDateTime(new Date(at.value).toISOString())}`, after: close },
)

// ─── вложения ──────────────────────────────────────────────────────────────

const fileInput = ref<HTMLInputElement | null>(null)
async function addFiles() {
  const files = [...(fileInput.value?.files ?? [])]
  if (!files.length) return
  await run(async () => {
    const mailId = await save()
    for (const file of files) {
      const form = new FormData()
      form.append('file', file)
      attachments.value = (await adminFetch<OutgoingMail>(`/mail/outgoing/${mailId}/attachments`, { method: 'POST', body: form })).attachments
    }
  }, { key: 'attach', error: 'Файл не приложился' })
  if (fileInput.value) fileInput.value.value = ''
}
const detach = (attachmentId: string) => run(
  () => adminFetch<OutgoingMail>(`/mail/outgoing/${id.value}/attachments/${attachmentId}`, { method: 'DELETE' }),
  { key: attachmentId, error: 'Не получилось', after: (mail) => { attachments.value = mail.attachments } },
)

onMounted(() => {
  void loadTemplates()
  const source = props.draft.attachFrom
  if (!source) return
  void run(
    async () => adminFetch<OutgoingMail>(`/mail/outgoing/${await save()}/attachments/from-message`, { method: 'POST', body: source }),
    { key: 'attach', error: 'Вложения не приложились', after: (mail) => { attachments.value = mail.attachments } },
  )
})

// ─── шаблоны ───────────────────────────────────────────────────────────────

const templates = ref<MailTemplate[]>([])
const templateId = ref<string | null>(null)
const templateName = ref('')
const naming = ref(false)
const templateOptions = computed(() => templates.value.map(item => ({ value: item.id, label: item.name })))

async function loadTemplates() {
  await run(() => adminFetch<MailTemplate[]>('/mail/templates'), {
    key: 'templates',
    error: 'Шаблоны не загрузились',
    after: (list) => { templates.value = list },
  })
}

/** Текст шаблона встаёт над подписью и цитатой. */
function applyTemplate(value: string | number | null | undefined) {
  const template = templates.value.find(item => item.id === value)
  if (!template) return
  templateId.value = template.id
  if (!subject.value.trim()) subject.value = template.subject
  const rest = body.value.replace(/^\s+/, '')
  body.value = rest ? `${template.body}\n\n${rest}` : template.body
}
const saveTemplate = () => run(
  () => adminFetch<MailTemplate>('/mail/templates', {
    method: 'POST',
    body: { name: templateName.value, subject: subject.value, body: body.value },
  }),
  {
    key: 'template',
    error: 'Шаблон не сохранился',
    success: 'Шаблон сохранён',
    after: () => {
      naming.value = false
      templateName.value = ''
      return loadTemplates()
    },
  },
)
const removeTemplate = () => run(
  () => adminFetch(`/mail/templates/${templateId.value}`, { method: 'DELETE' }),
  {
    key: 'template',
    error: 'Не получилось',
    success: 'Шаблон удалён',
    after: () => {
      templateId.value = null
      return loadTemplates()
    },
  },
)
</script>

<template>
  <UiModal v-model:open="open" title="Письмо" size="lg">
    <form id="mail-compose" class="admin-form" @submit.prevent="send">
      <div class="admin-form-row">
        <UiField label="От кого" for="mail-from"><UiSelect id="mail-from" v-model="mailboxId" :options="from" /></UiField>
        <UiField label="Шаблон" for="mail-template">
          <UiSelect id="mail-template" :model-value="templateId" :options="templateOptions" placeholder="Вставить текст…" @update:model-value="applyTemplate" />
        </UiField>
      </div>
      <UiField label="Кому" for="mail-to"><UiInput id="mail-to" v-model="to" placeholder="zakaz@zavod.by" /></UiField>
      <UiField label="Копия" for="mail-cc"><UiInput id="mail-cc" v-model="cc" /></UiField>
      <UiField label="Тема" for="mail-subject"><UiInput id="mail-subject" v-model="subject" maxlength="300" /></UiField>
      <UiField label="Текст" for="mail-body"><UiTextarea id="mail-body" v-model="body" :rows="14" /></UiField>

      <UiCheckbox v-model="branded" label="В оформлении сайта: шапка с логотипом и реквизиты" />

      <div class="line">
        <input ref="fileInput" type="file" multiple hidden @change="addFiles">
        <UiButton size="sm" variant="secondary" :loading="busy === 'attach'" @click="fileInput?.click()">
          Приложить файл
        </UiButton>
        <span v-for="file in attachments" :key="file.id" class="file">
          {{ file.name }} · {{ formatBytes(file.size) }}
          <button type="button" :aria-label="`Убрать ${file.name}`" @click="detach(file.id)"><UiIcon name="close" :size="14" /></button>
        </span>
      </div>

      <div class="line">
        <template v-if="naming">
          <UiInput v-model="templateName" size="sm" placeholder="Название шаблона" aria-label="Название шаблона" maxlength="100" />
          <UiButton size="sm" variant="secondary" :disabled="!templateName.trim()" :loading="busy === 'template'" @click="saveTemplate">Сохранить</UiButton>
          <UiButton size="sm" variant="ghost" @click="naming = false">Отмена</UiButton>
        </template>
        <template v-else>
          <UiButton size="sm" variant="ghost" @click="naming = true">Сохранить как шаблон</UiButton>
          <UiButton v-if="templateId" size="sm" variant="ghost" :loading="busy === 'template'" @click="removeTemplate">Удалить выбранный шаблон</UiButton>
        </template>
      </div>
    </form>

    <template #footer>
      <template v-if="scheduling">
        <UiInput v-model="at" type="datetime-local" aria-label="Когда отправить" :min="toLocalInput(new Date())" />
        <UiButton variant="ghost" @click="scheduling = false">Отмена</UiButton>
        <UiButton :disabled="!at" :loading="busy === 'schedule'" @click="schedule">Запланировать</UiButton>
      </template>
      <template v-else>
        <UiButton variant="ghost" :loading="busy === 'save'" @click="saveDraft">В черновики</UiButton>
        <UiButton variant="secondary" @click="pickTime">Отправить позже</UiButton>
        <UiButton type="submit" form="mail-compose" :loading="busy === 'send'" :disabled="Boolean(busy)">Отправить</UiButton>
      </template>
    </template>
  </UiModal>
</template>

<style scoped>
.line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.file {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  padding: var(--space-1) var(--space-2);
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
  font-size: var(--text-sm);
}
</style>
