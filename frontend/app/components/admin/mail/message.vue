<script setup lang="ts">
import type { MailDraft, MailFolder, Mailbox, MailMessage } from '~/types/mail'

const props = defineProps<{ mailbox: Mailbox, folder: MailFolder, uid: number }>()
const emit = defineEmits<{ back: [], changed: [], compose: [draft: MailDraft] }>()

const { adminFetch, errorMessage } = useAdminApi()
const { run, busy } = useAdminAction()

const message = ref<MailMessage | null>(null)
const error = ref('')
const images = ref(false)
const confirming = ref(false)

async function load() {
  error.value = ''
  try {
    message.value = await adminFetch<MailMessage>(
      `/mail/boxes/${props.mailbox.id}/messages/${props.uid}`,
      { params: { folder: props.folder.path } },
    )
    emit('changed')
  } catch (caught) {
    error.value = errorMessage(caught, 'Письмо не открылось')
  }
}
onMounted(load)

/**
 * Чужой HTML живёт во фрейме без скриптов и без нашего origin (`sandbox`), а
 * CSP не даёт ему ничего грузить: картинка с чужого сервера — это ещё и
 * отметка отправителю «письмо прочитано», поэтому только по кнопке.
 */
const frame = computed(() => {
  if (!message.value?.html) return ''
  const img = images.value ? 'data: https:' : 'data:'
  return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${img}; style-src 'unsafe-inline'"><meta name="referrer" content="no-referrer"><style>body{margin:16px;font:14px/1.5 Arial,sans-serif;color:#1d2939;background:#fff;overflow-wrap:anywhere}img{max-width:100%;height:auto}</style>${message.value.html}`
})
const hasRemoteImages = computed(() =>
  /<img[^>]+src=["']?https?:|url\(\s*["']?https?:|background=["']?https?:/i.test(message.value?.html ?? ''))

/** Текст для цитаты; у письма из одного HTML — из разметки, ничего не загружая. */
function plainText(source: MailMessage) {
  if (source.text) return source.text
  const html = source.html.replace(/<br\s*\/?>|<\/(?:p|div|tr|li|h\d)>/gi, '$&\n')
  const page = new DOMParser().parseFromString(html, 'text/html')
  page.querySelectorAll('style').forEach(node => node.remove())
  return (page.body.textContent ?? '').replace(/[ \t]+/g, ' ').replace(/\s*\n\s*\n\s*/g, '\n\n')
}

function reply(all = false) {
  const source = message.value
  if (source) emit('compose', replyMail(props.mailbox, source, plainText(source), formatDateTimeWithYear(source.date), all))
}
function forward() {
  const source = message.value
  if (source) emit('compose', forwardMail(props.mailbox, source, props.folder.path, plainText(source), formatDateTimeWithYear(source.date)))
}

const act = (action: string) =>
  run(
    () => adminFetch(`/mail/boxes/${props.mailbox.id}/messages/actions`, {
      method: 'POST',
      body: { folder: props.folder.path, uids: [props.uid], action },
    }),
    {
      key: action,
      error: 'Не получилось',
      after: () => {
        emit('changed')
        emit('back')
      },
    },
  )
const remove = () => {
  if (props.folder.use === 'trash') confirming.value = true
  else void act('delete')
}

const download = (file: MailMessage['files'][number]) =>
  run(
    async () => saveBlob(
      await adminFetch<Blob>(
        `/mail/boxes/${props.mailbox.id}/messages/${props.uid}/files/${encodeURIComponent(file.part)}`,
        { params: { folder: props.folder.path }, responseType: 'blob' },
      ),
      file.name,
    ),
    { key: file.part, error: 'Файл не скачался' },
  )

const full = (list: MailMessage['from']) =>
  list.map(({ name, address }) => (name ? `${name} <${address}>` : address)).join(', ')
</script>

<template>
  <article class="mail-message">
    <div class="actions">
      <UiButton size="sm" variant="ghost" @click="emit('back')">← К письмам</UiButton>
      <template v-if="message">
        <UiButton size="sm" @click="reply()">Ответить</UiButton>
        <UiButton v-if="message.to.length + message.cc.length > 1" size="sm" variant="secondary" @click="reply(true)">Ответить всем</UiButton>
        <UiButton size="sm" variant="secondary" @click="forward">Переслать</UiButton>
        <UiButton size="sm" variant="ghost" :loading="busy === 'unseen'" @click="act('unseen')">Не прочитано</UiButton>
        <UiButton v-if="folder.use === 'inbox'" size="sm" variant="ghost" :loading="busy === 'junk'" @click="act('junk')">В спам</UiButton>
        <UiButton size="sm" variant="ghost" :loading="busy === 'delete'" @click="remove">Удалить</UiButton>
      </template>
    </div>

    <UiAlert v-if="error" tone="danger">{{ error }}</UiAlert>
    <UiSkeleton v-else-if="!message" height="360px" radius="var(--radius-md)" />

    <template v-else>
      <header>
        <h2>{{ message.subject || 'без темы' }}</h2>
        <p><strong>{{ full(message.from) }}</strong> · <time :datetime="message.date ?? undefined">{{ formatDateTimeWithYear(message.date) }}</time></p>
        <p class="admin-muted">Кому: {{ full(message.to) || '—' }}<template v-if="message.cc.length"> · Копия: {{ full(message.cc) }}</template></p>
      </header>

      <ul v-if="message.files.length" class="files">
        <li v-for="file in message.files" :key="file.part">
          <UiButton size="sm" variant="secondary" :loading="busy === file.part" @click="download(file)">
            {{ file.name }} · {{ formatBytes(file.size) }}
          </UiButton>
        </li>
      </ul>

      <template v-if="message.html">
        <UiAlert v-if="hasRemoteImages && !images">
          Картинки не загружены: по ним отправитель видит, что письмо открыли.
          <template #actions><UiButton size="sm" variant="secondary" @click="images = true">Показать</UiButton></template>
        </UiAlert>
        <iframe
          :srcdoc="frame"
          sandbox="allow-popups allow-popups-to-escape-sandbox"
          referrerpolicy="no-referrer"
          title="Текст письма"
        />
      </template>
      <pre v-else class="text">{{ message.text || 'Письмо без текста' }}</pre>
    </template>

    <UiConfirm v-model:open="confirming" title="Удалить насовсем?" :busy="busy === 'delete'" @confirm="act('delete')">
      Из корзины письмо уже не вернуть.
    </UiConfirm>
  </article>
</template>

<style scoped>
.mail-message {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  min-width: 0;
}

.actions,
.files {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  padding: 0;
  margin: 0;
  list-style: none;
}

header {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

h2,
p {
  margin: 0;
  overflow-wrap: anywhere;
}

h2 {
  font-size: var(--text-xl);
}

iframe {
  width: 100%;
  height: max(420px, calc(100vh - 360px));
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background: #fff;
}

.text {
  padding: var(--space-4);
  margin: 0;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background: var(--surface-card);
  font-family: var(--font-body);
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
</style>
