<script setup lang="ts">
/**
 * «Статьи»: the reference (`/spravochnik`) and the guides (`/stati`), backend
 * `articles/`. The body is the markup of `utils/article-markup.ts` — the
 * cheat sheet sits beside the editor and «Просмотр» renders it exactly as the
 * storefront will. A draft is invisible until «Опубликована»; a save of a
 * published article tells Yandex through IndexNow. Open to the SEO role.
 */
import type { AdminArticle, ArticleSection, ArticleSummary } from '~/types/api'
import { parseArticle } from '~/utils/article-markup'
import { ARTICLE_SECTIONS, articleUrl } from '~/utils/article-section'

definePageMeta({ layout: 'admin' })

type Row = ArticleSummary & { isPublished: boolean, categoryIds: string[] }
type Form = {
  section: ArticleSection
  slug: string
  title: string
  seoTitle: string
  seoDescription: string
  lead: string
  body: string
  categoryIds: string[]
  isPublished: boolean
}
type CategoryOption = { id: string, name: string, path: string }

const { adminFetch } = useAdminApi()
const { run, busy } = useAdminAction()
const { apiBase } = useSite()

const rows = ref<Row[]>([])
const loading = ref(true)
const loadError = ref('')
const tab = ref('all')

const editingId = ref<string | null>(null)
const editorOpen = ref(false)
const preview = ref(false)
const form = reactive<Form>(emptyForm())
const slugTouched = ref(false)

const sectionOptions = [
  { value: 'REFERENCE', label: 'Справочник (/spravochnik)' },
  { value: 'GUIDE', label: 'Статьи (/stati)' },
]

function emptyForm(): Form {
  return {
    section: 'REFERENCE',
    slug: '',
    title: '',
    seoTitle: '',
    seoDescription: '',
    lead: '',
    body: '',
    categoryIds: [],
    isPublished: false,
  }
}

const tabs = computed(() => [
  { value: 'all', label: 'Все', count: rows.value.length },
  { value: 'REFERENCE', label: 'Справочник', count: rows.value.filter(r => r.section === 'REFERENCE').length },
  { value: 'GUIDE', label: 'Статьи', count: rows.value.filter(r => r.section === 'GUIDE').length },
  { value: 'draft', label: 'Черновики', count: rows.value.filter(r => !r.isPublished).length },
])
const visibleRows = computed(() => rows.value.filter(row =>
  tab.value === 'all' ? true : tab.value === 'draft' ? !row.isPublished : row.section === tab.value
))

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    rows.value = await adminFetch<Row[]>('/articles')
  } catch {
    loadError.value = 'Не удалось загрузить статьи'
  } finally {
    loading.value = false
  }
}

// --- categories: the full public tree, flattened with its path ---
const categories = ref<CategoryOption[]>([])
const categoryQuery = ref('')
type TreeNode = { id: string, name: string, children?: TreeNode[] }
async function loadCategories() {
  if (categories.value.length) return
  const tree = await $fetch<TreeNode[]>(`${apiBase}/categories/tree`).catch(() => [])
  const out: CategoryOption[] = []
  const walk = (nodes: TreeNode[], trail: string[]) => {
    for (const node of nodes) {
      const path = [...trail, node.name]
      out.push({ id: node.id, name: node.name, path: path.join(' / ') })
      walk(node.children ?? [], path)
    }
  }
  walk(tree, [])
  categories.value = out
}
const categoryById = computed(() => new Map(categories.value.map(c => [c.id, c])))
const categoryMatches = computed(() => {
  const query = categoryQuery.value.trim().toLowerCase()
  if (query.length < 2) return []
  return categories.value
    .filter(c => !form.categoryIds.includes(c.id) && c.path.toLowerCase().includes(query))
    .slice(0, 12)
})
function addCategory(id: string) {
  if (!form.categoryIds.includes(id)) form.categoryIds.push(id)
  categoryQuery.value = ''
}
function removeCategory(id: string) {
  form.categoryIds = form.categoryIds.filter(item => item !== id)
}

// --- editor ---
watch(() => form.title, (title) => {
  if (!editingId.value && !slugTouched.value) form.slug = slugify(title, 90)
})

async function openNew() {
  Object.assign(form, emptyForm())
  editingId.value = null
  slugTouched.value = false
  preview.value = false
  editorOpen.value = true
  await loadCategories()
}

async function openEdit(row: Row) {
  await run(() => adminFetch<AdminArticle>(`/articles/${row.id}`), {
    error: 'Не удалось открыть статью',
    after: (article) => {
      Object.assign(form, {
        section: article.section,
        slug: article.slug,
        title: article.title,
        seoTitle: article.seoTitle,
        seoDescription: article.seoDescription,
        lead: article.lead,
        body: article.body,
        categoryIds: [...article.categoryIds],
        isPublished: article.isPublished,
      })
      editingId.value = article.id
      slugTouched.value = true
      preview.value = false
      editorOpen.value = true
    },
  })
  await loadCategories()
}

const missing = computed(() =>
  (['title', 'slug', 'seoTitle', 'seoDescription', 'lead', 'body'] as const).filter(field => !form[field].trim())
)

async function save() {
  const body = { ...form }
  await run(
    () => editingId.value
      ? adminFetch<AdminArticle>(`/articles/${editingId.value}`, { method: 'PATCH', body })
      : adminFetch<AdminArticle>('/articles', { method: 'POST', body }),
    {
      error: 'Не удалось сохранить',
      success: form.isPublished ? 'Сохранено и опубликовано' : 'Черновик сохранён',
      after: async (article) => {
        editingId.value = article.id
        await load()
      },
    }
  )
}

const confirmDelete = ref(false)
async function remove() {
  if (!editingId.value) return
  await run(() => adminFetch(`/articles/${editingId.value}`, { method: 'DELETE' }), {
    error: 'Не удалось удалить',
    success: 'Статья удалена',
    after: async () => {
      confirmDelete.value = false
      editorOpen.value = false
      editingId.value = null
      await load()
    },
  })
}

const previewBlocks = computed(() => (preview.value ? parseArticle(form.body) : []))
const publicUrl = computed(() => articleUrl(form.section, form.slug))

onMounted(load)
</script>

<template>
  <div class="admin-page">
    <AdminPageHead
      title="Статьи"
      description="Справочник стандартов (ГОСТ, DIN, ISO, таблицы) и статьи для покупателей. Черновик на сайте не виден; после публикации статья попадает в sitemap, в «Статьи по теме» на страницах выбранных категорий и отправляется в Яндекс через IndexNow."
    >
      <UiButton v-if="!editorOpen" size="sm" @click="openNew">Новая статья</UiButton>
      <UiButton v-else variant="secondary" size="sm" @click="editorOpen = false">← К списку</UiButton>
    </AdminPageHead>

    <UiAlert v-if="loadError" tone="danger">{{ loadError }}</UiAlert>

    <template v-if="!editorOpen">
      <UiTabs v-model="tab" :tabs="tabs" />
      <UiTable
        :columns="[
          { key: 'title', label: 'Заголовок' },
          { key: 'section', label: 'Раздел', width: '140px', nowrap: true },
          { key: 'status', label: 'Статус', width: '140px', nowrap: true },
          { key: 'updatedAt', label: 'Обновлена', width: '120px', nowrap: true }
        ]"
        :rows="visibleRows"
        row-key="id"
        :loading="loading"
        empty-text="Статей нет — новая статья кнопкой справа вверху."
        @row-click="openEdit"
      >
        <template #cell-title="{ row }">
          <strong>{{ row.title }}</strong>
          <div class="admin-muted">{{ articleUrl(row.section, row.slug) }}</div>
        </template>
        <template #cell-section="{ row }">{{ ARTICLE_SECTIONS[row.section as ArticleSection].label }}</template>
        <template #cell-status="{ row }">
          <UiBadge :tone="row.isPublished ? 'success' : 'neutral'" size="sm">
            {{ row.isPublished ? 'Опубликована' : 'Черновик' }}
          </UiBadge>
        </template>
        <template #cell-updatedAt="{ row }"><span class="admin-muted">{{ formatDate(row.updatedAt) }}</span></template>
      </UiTable>
    </template>

    <div v-else class="editor">
      <UiCard>
        <div class="grid">
          <UiField label="Раздел" required>
            <UiSelect v-model="form.section" :options="sectionOptions" />
          </UiField>
          <UiField label="Адрес" required :hint="publicUrl">
            <UiInput v-model="form.slug" placeholder="din-933-gost-7798" @focus="slugTouched = true" />
          </UiField>
        </div>
        <UiField label="Заголовок (H1)" required>
          <UiInput v-model="form.title" />
        </UiField>
        <UiField label="Вступление" required hint="1–2 предложения под заголовком и в списке статей.">
          <UiTextarea v-model="form.lead" :rows="2" :maxlength="600" />
        </UiField>
        <div class="grid">
          <UiField label="Title для поиска" required :hint="`${form.seoTitle.length} симв., к нему добавится « | Gost.by»`">
            <UiInput v-model="form.seoTitle" />
          </UiField>
          <UiField label="Description" required :hint="`${form.seoDescription.length} симв., лучше 120–160`">
            <UiTextarea v-model="form.seoDescription" :rows="2" :maxlength="400" />
          </UiField>
        </div>

        <UiField label="Категории каталога" hint="Статья появится в «Статьи по теме» на этих категориях и их подкатегориях.">
          <div class="chips">
            <span v-for="id in form.categoryIds" :key="id" class="chip">
              {{ categoryById.get(id)?.path ?? id }}
              <button type="button" :aria-label="`Убрать ${categoryById.get(id)?.name ?? id}`" @click="removeCategory(id)">×</button>
            </span>
          </div>
          <UiInput v-model="categoryQuery" placeholder="Найти категорию: болт, подъёмник…" aria-label="Найти категорию" />
          <ul v-if="categoryMatches.length" class="matches">
            <li v-for="option in categoryMatches" :key="option.id">
              <button type="button" @click="addCategory(option.id)">{{ option.path }}</button>
            </li>
          </ul>
        </UiField>
      </UiCard>

      <UiCard>
        <div class="body-head">
          <h2>Текст</h2>
          <UiButton variant="secondary" size="sm" @click="preview = !preview">{{ preview ? 'Редактировать' : 'Просмотр' }}</UiButton>
        </div>
        <div v-if="preview" class="preview">
          <ArticleBody :blocks="previewBlocks" />
        </div>
        <div v-else class="body-grid">
          <UiTextarea v-model="form.body" :rows="28" class="body-input" />
          <aside class="cheat">
            <p><code>## Раздел</code>, <code>### Подраздел</code></p>
            <p><code>- пункт</code>, <code>1. пункт</code></p>
            <p><code>| A | B |</code><br><code>|---|---|</code><br><code>| 1 | 2 |</code></p>
            <p><code>&gt; заметка</code></p>
            <p><code>**жирный**</code></p>
            <p><code>[текст](/catalog/slug)</code></p>
            <p><code>::products search="DIN 933" category=slug limit=8 title="В наличии"</code></p>
          </aside>
        </div>
      </UiCard>

      <div class="actions">
        <UiCheckbox v-model="form.isPublished" label="Опубликована" />
        <UiButton :loading="busy" :disabled="missing.length > 0" @click="save">Сохранить</UiButton>
        <UiButton v-if="editingId && form.isPublished" variant="link" :href="publicUrl" target="_blank">Открыть на сайте</UiButton>
        <span v-if="missing.length" class="admin-muted">Не заполнено: {{ missing.length }}</span>
        <UiButton v-if="editingId" variant="danger" size="sm" class="delete" @click="confirmDelete = true">Удалить</UiButton>
      </div>
    </div>

    <UiConfirm
      v-model:open="confirmDelete"
      title="Удалить статью?"
      confirm-label="Удалить"
      tone="danger"
      :busy="Boolean(busy)"
      @confirm="remove"
    >
      Страница перестанет открываться. Если нужно временно убрать её с сайта — снимите «Опубликована».
    </UiConfirm>
  </div>
</template>

<style scoped>
.editor {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.editor :deep(.ui-field) + :deep(.ui-field) {
  margin-top: var(--space-3);
}

.grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--space-3);
  margin-bottom: var(--space-3);
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  margin-bottom: var(--space-2);
}

.chip {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  padding: var(--space-1) var(--space-2);
  border-radius: var(--radius-full);
  background: var(--brand-soft);
  color: var(--brand-soft-text);
  font-size: var(--text-sm);
}

.chip button {
  border: 0;
  background: none;
  color: inherit;
  cursor: pointer;
  font-size: var(--text-md);
  line-height: 1;
}

.matches {
  margin: var(--space-1) 0 0;
  padding: 0;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-sm);
  list-style: none;
}

.matches button {
  width: 100%;
  padding: var(--space-2) var(--space-3);
  border: 0;
  background: none;
  color: var(--text-default);
  cursor: pointer;
  font-size: var(--text-sm);
  text-align: left;
}

.matches button:hover {
  background: var(--surface-hover);
}

.body-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--space-3);
}

.body-head h2 {
  margin: 0;
  font-size: var(--text-md);
}

.body-grid {
  display: grid;
  grid-template-columns: 1fr 260px;
  gap: var(--space-4);
}

.body-input :deep(textarea) {
  font-family: var(--font-mono);
  font-size: var(--text-sm);
}

.cheat {
  color: var(--text-muted);
  font-size: var(--text-xs);
}

.cheat p {
  margin: 0 0 var(--space-2);
}

.preview {
  max-width: 820px;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3);
}

.delete {
  margin-left: auto;
}

@media (max-width: 900px) {
  .grid,
  .body-grid {
    grid-template-columns: 1fr;
  }
}
</style>
