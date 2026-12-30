<script setup lang="ts">
import type { MailDraft, MailFolder, Mailbox } from '~/types/mail'

definePageMeta({ layout: 'admin' })

/**
 * Почтовые ящики. Письма живут у хостера и читаются по IMAP
 * (backend `mailbox/`). `?with=адрес` — переписка с клиентом, `?to=адрес` —
 * новое письмо ему: ссылки с заказов и заявок.
 */
const OUTGOING = 'outgoing'

const { adminFetch, errorMessage } = useAdminApi()
const { inbox } = useAdminInbox()
const route = useRoute()

const mailboxes = ref<Mailbox[] | null>(null)
const mailboxId = ref('')
const folders = ref<MailFolder[]>([])
const current = ref('')
const uid = ref<number | null>(null)
const search = ref(typeof route.query.with === 'string' ? route.query.with : '')
const error = ref('')

const mailbox = computed(() => mailboxes.value?.find(box => box.id === mailboxId.value))
const folder = computed(() => folders.value.find(item => item.path === current.value))
const mailboxOptions = computed(() => (mailboxes.value ?? []).map(box => ({
  value: box.id,
  label: box.unseen ? `${box.address} (${box.unseen})` : box.address,
})))

async function loadMailboxes() {
  try {
    mailboxes.value = await adminFetch<Mailbox[]>('/mail/boxes')
    if (!mailbox.value) mailboxId.value = mailboxes.value[0]?.id ?? ''
  } catch (caught) {
    error.value = errorMessage(caught, 'Ящики не загрузились')
  }
}

async function loadFolders() {
  const id = mailboxId.value
  if (!id) return
  error.value = ''
  try {
    const list = await adminFetch<MailFolder[]>(`/mail/boxes/${id}/folders`)
    if (id !== mailboxId.value) return
    folders.value = [...list].sort((a, b) => mailFolderOrder(a) - mailFolderOrder(b))
    const unseen = list.find(item => item.use === 'inbox')?.unseen ?? 0
    mailboxes.value = mailboxes.value?.map(box => (box.id === id ? { ...box, unseen } : box)) ?? null
    if (current.value !== OUTGOING && !folder.value) current.value = folders.value[0]?.path ?? ''
  } catch (caught) {
    if (id === mailboxId.value) error.value = errorMessage(caught, 'Почта не ответила')
  }
}

watch(mailboxId, () => {
  folders.value = []
  uid.value = null
  if (current.value !== OUTGOING) current.value = ''
  void loadFolders()
})

function select(path: string) {
  current.value = path
  uid.value = null
}

// Новое письмо заметил воркер — список обновляется, пока экран открыт.
const list = ref<{ refresh: () => Promise<void> } | null>(null)
watch(() => inbox.value?.unseenMail, (next, previous) => {
  if (previous === undefined || next === previous) return
  void loadFolders()
  void list.value?.refresh()
})

const draft = ref<MailDraft | null>(null)
const draftKey = ref(0)
const composing = ref(false)
function compose(next: MailDraft) {
  draft.value = next
  draftKey.value++
  composing.value = true
}
const outgoing = ref<{ load: () => Promise<unknown> } | null>(null)
function onSaved() {
  void outgoing.value?.load()
  void loadFolders()
}

const settings = ref<{ mailbox?: Mailbox } | null>(null)
async function onSettings(saved: Mailbox | null) {
  await loadMailboxes()
  if (saved) mailboxId.value = saved.id
  void loadFolders()
}

onMounted(async () => {
  await loadMailboxes()
  if (typeof route.query.to === 'string' && mailbox.value) compose(newMail(mailbox.value, [route.query.to]))
})
</script>

<template>
  <div class="admin-page">
    <AdminPageHead title="Почта">
      <UiButton variant="secondary" size="sm" @click="settings = {}">Подключить ящик</UiButton>
      <UiButton v-if="mailbox" size="sm" @click="compose(newMail(mailbox))">Написать</UiButton>
    </AdminPageHead>

    <UiAlert v-if="error" tone="danger">
      {{ error }}
      <template #actions><UiButton size="sm" variant="secondary" @click="mailboxes ? loadFolders() : loadMailboxes()">Повторить</UiButton></template>
    </UiAlert>

    <UiSkeleton v-if="!mailboxes && !error" height="420px" radius="var(--radius-md)" />
    <UiEmpty
      v-else-if="mailboxes && !mailboxes.length"
      icon="mail"
      title="Ящиков пока нет"
      description="Подключите ящик адресом и паролем — теми же, что на сайте хостера."
    />

    <div v-else-if="mailboxes && mailbox" class="layout">
      <aside>
        <div class="box">
          <UiSelect v-model="mailboxId" :options="mailboxOptions" size="sm" aria-label="Ящик" />
          <UiButton size="sm" variant="ghost" @click="settings = { mailbox }">Настроить</UiButton>
        </div>
        <nav aria-label="Папки">
          <button
            v-for="item in folders"
            :key="item.path"
            type="button"
            :class="{ 'is-active': item.path === current }"
            @click="select(item.path)"
          >
            <span>{{ mailFolderLabel(item) }}</span>
            <strong v-if="item.unseen && item.use !== 'junk' && item.use !== 'trash'">{{ item.unseen }}</strong>
          </button>
          <button type="button" :class="{ 'is-active': current === OUTGOING }" @click="select(OUTGOING)">
            Неотправленные
          </button>
        </nav>
      </aside>

      <AdminMailOutgoing v-if="current === OUTGOING" ref="outgoing" :mailboxes="mailboxes" @compose="compose" />
      <template v-else-if="folder">
        <!-- Список остаётся на месте: «К письмам» возвращает на ту же страницу. -->
        <AdminMailList
          v-show="uid === null"
          ref="list"
          :key="mailbox.id"
          v-model:search="search"
          :mailbox-id="mailbox.id"
          :folder="folder"
          :folders="folders"
          @open="uid = $event"
          @changed="loadFolders"
        />
        <AdminMailMessage
          v-if="uid !== null"
          :key="`${mailbox.id}:${folder.path}:${uid}`"
          :mailbox="mailbox"
          :folder="folder"
          :uid="uid"
          @back="uid = null"
          @changed="loadFolders(), list?.refresh()"
          @compose="compose"
        />
      </template>
    </div>

    <AdminMailCompose
      v-if="draft && mailboxes"
      :key="draftKey"
      v-model:open="composing"
      :draft="draft"
      :mailboxes="mailboxes"
      @saved="onSaved"
    />
    <AdminMailSettings
      v-if="settings"
      :key="settings.mailbox?.id ?? 'new'"
      :open="true"
      :mailbox="settings.mailbox"
      @update:open="settings = null"
      @saved="onSettings"
    />
  </div>
</template>

<style scoped>
.layout {
  display: grid;
  grid-template-columns: 220px minmax(0, 1fr);
  align-items: start;
  gap: var(--space-5);
}

.box {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin-bottom: var(--space-3);
}

nav {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

nav button {
  display: flex;
  justify-content: space-between;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-sm);
  text-align: left;
}

nav button:hover {
  background: var(--surface-hover);
}

nav button.is-active {
  background: var(--brand-soft);
  color: var(--brand-soft-text);
  font-weight: 600;
}

@media (max-width: 900px) {
  .layout {
    grid-template-columns: minmax(0, 1fr);
  }

  nav {
    flex-direction: row;
    flex-wrap: wrap;
  }
}
</style>
