<script setup lang="ts">
import type { MailFolder, MailSummary } from '~/types/mail'

/**
 * Письма одной папки. Ящик меняется через `key` на экране: у списка свой
 * адрес запроса.
 */
const props = defineProps<{ mailboxId: string, folder: MailFolder, folders: MailFolder[] }>()
const search = defineModel<string>('search', { required: true })
const emit = defineEmits<{ open: [uid: number], changed: [] }>()

const { adminFetch } = useAdminApi()
const { run, busy } = useAdminAction()

const unseen = ref(false)
const selected = ref<number[]>([])
const confirming = ref(false)
const outbound = computed(() => props.folder.use === 'sent' || props.folder.use === 'drafts')

const { rows, pagination, loading, error, load, refresh, setPage } = useAdminList<MailSummary>(
  `/mail/boxes/${props.mailboxId}/messages`,
  {
    params: () => ({ folder: props.folder.path, search: search.value, unseen: unseen.value || undefined }),
    limit: 25,
    debounce: 400,
    errorText: 'Почта не ответила',
    onResponse: () => {
      selected.value = []
    },
  },
)
defineExpose({ refresh })

const allSelected = computed({
  get: () => rows.value.length > 0 && selected.value.length === rows.value.length,
  set: (value) => {
    selected.value = value ? rows.value.map(row => row.uid) : []
  },
})
const toggle = (uid: number) => {
  selected.value = selected.value.includes(uid)
    ? selected.value.filter(item => item !== uid)
    : [...selected.value, uid]
}

const moveOptions = computed(() =>
  props.folders
    .filter(folder => folder.path !== props.folder.path)
    .map(folder => ({ value: folder.path, label: mailFolderLabel(folder) })))

async function act(action: string, target?: string) {
  await run(
    () => adminFetch(`/mail/boxes/${props.mailboxId}/messages/actions`, {
      method: 'POST',
      body: { folder: props.folder.path, uids: selected.value, action, target },
    }),
    {
      key: action,
      error: 'Не получилось',
      after: async () => {
        confirming.value = false
        await load()
        emit('changed')
      },
    },
  )
}

/** Из корзины письмо уходит насовсем — переспрашиваем. */
const remove = () => {
  if (props.folder.use === 'trash') confirming.value = true
  else void act('delete')
}

const people = (row: MailSummary) =>
  outbound.value ? row.to.map(personLabel).join(', ') || 'без получателя' : personLabel(row.from[0])
</script>

<template>
  <div class="mail-list">
    <div class="bar">
      <UiCheckbox v-model="allSelected" label="Все" :disabled="!rows.length" />
      <template v-if="selected.length">
        <UiButton size="sm" variant="secondary" :loading="busy === 'seen'" @click="act('seen')">Прочитано</UiButton>
        <UiButton size="sm" variant="secondary" :loading="busy === 'unseen'" @click="act('unseen')">Не прочитано</UiButton>
        <UiSelect
          v-if="moveOptions.length"
          :model-value="null"
          :options="moveOptions"
          placeholder="Переместить в…"
          size="sm"
          @update:model-value="act('move', String($event))"
        />
        <UiButton size="sm" variant="ghost" :loading="busy === 'delete'" @click="remove">Удалить</UiButton>
      </template>
      <UiCheckbox v-else v-model="unseen" label="Только непрочитанные" />
      <UiInput v-model="search" placeholder="Поиск: адрес, тема, текст" size="sm" class="search" aria-label="Поиск по письмам" />
    </div>

    <UiAlert v-if="error" tone="danger">
      {{ error }}
      <template #actions><UiButton size="sm" variant="secondary" @click="load()">Повторить</UiButton></template>
    </UiAlert>
    <UiSkeleton v-else-if="loading" height="320px" radius="var(--radius-md)" />
    <UiEmpty v-else-if="!rows.length" icon="mail" :title="search || unseen ? 'Ничего не найдено' : 'Писем нет'" />

    <ul v-else class="rows">
      <li v-for="row in rows" :key="row.uid" class="row" :class="{ 'is-unseen': !row.seen }">
        <UiCheckbox :model-value="selected.includes(row.uid)" :aria-label="`Выбрать: ${row.subject}`" @update:model-value="toggle(row.uid)" />
        <button type="button" class="open" @click="emit('open', row.uid)">
          <span class="who">{{ people(row) }}</span>
          <span class="subject">
            <span v-if="row.answered" title="Отвечено">↩ </span>{{ row.subject || 'без темы' }}
          </span>
          <span v-if="row.attachments" class="files" title="Есть вложения">
            <UiIcon name="clip" :size="16" />
          </span>
          <time :datetime="row.date ?? undefined">{{ formatDateTime(row.date) }}</time>
        </button>
      </li>
    </ul>

    <UiPagination :page="pagination.page" :pages="pagination.pages" :total="pagination.total" @change="setPage" />

    <UiConfirm v-model:open="confirming" title="Удалить насовсем?" :busy="busy === 'delete'" @confirm="act('delete')">
      Писем: {{ selected.length }}. Из корзины их уже не вернуть.
    </UiConfirm>
  </div>
</template>

<style scoped>
.mail-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  min-width: 0;
}

.bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-3);
  min-height: 40px;
}

.search {
  width: min(280px, 100%);
  margin-left: auto;
}

.rows {
  padding: 0;
  margin: 0;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background: var(--surface-card);
  list-style: none;
  overflow: hidden;
}

.row {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding-left: var(--space-3);
}

.row + .row {
  border-top: 1px solid var(--border-subtle);
}

.row:hover {
  background: var(--surface-hover);
}

.open {
  display: grid;
  flex: 1;
  grid-template-columns: minmax(120px, 200px) minmax(0, 1fr) auto auto;
  align-items: center;
  gap: var(--space-3);
  min-width: 0;
  padding: var(--space-3) var(--space-3) var(--space-3) 0;
  text-align: left;
}

.who,
.subject {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.is-unseen .who,
.is-unseen .subject {
  color: var(--text-strong);
  font-weight: 700;
}

.files {
  color: var(--text-muted);
}

time {
  grid-column: 4;
  color: var(--text-muted);
  font-size: var(--text-sm);
  white-space: nowrap;
}

@media (max-width: 720px) {
  .open {
    grid-template-columns: minmax(0, 1fr) auto;
    gap: var(--space-1) var(--space-2);
  }

  .subject {
    grid-column: 1;
    grid-row: 2;
  }

  .files {
    grid-column: 2;
    grid-row: 2;
  }

  time {
    grid-column: 2;
    grid-row: 1;
  }
}
</style>
