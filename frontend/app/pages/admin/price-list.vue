<script setup lang="ts">
definePageMeta({ layout: 'admin' })
useHead({ title: 'Прайс Excel' })

type Summary = {
  total: number
  created: number
  updated: number
  unchanged: number
  withdrawn: number
  live: number
  suspicious: Array<{ word: string, count: number, example: string }>
  samples: Array<{ from: string, to: string }>
  sections: Array<{ name: string, count: number }>
}
type Result = {
  created: number
  updated: number
  withdrawn: number
  failed: number
  failures: Array<{ sku: string, error: string }>
}
type Kind = 'tools' | 'cutters' | 'own'
type PriceListImport = {
  id: string
  kind: Kind | null
  fileName: string
  status: 'UPLOADED' | 'READY' | 'APPROVED' | 'RUNNING' | 'DONE' | 'FAILED'
  priceDate: string | null
  summary: Summary | null
  result: Result | null
  error: string | null
  createdAt: string
  finishedAt: string | null
}
type Overview = {
  imports: PriceListImport[]
  brands: string[]
  workerAlive: boolean
  staleAfterDays: number
}

const KINDS: Record<Kind, string> = { tools: 'Станочный инструмент', cutters: 'Резцы и ножи', own: 'Свой импорт' }
const POLL_MS = 3000
const DAY_MS = 24 * 3_600_000
/** Обрезанная выгрузка сняла бы с сайта полкаталога — предупредить заранее. */
const MASS_WITHDRAW_SHARE = 0.3

const { adminFetch, errorMessage } = useAdminApi()
const { run, busy } = useAdminAction()

const data = ref<Overview | null>(null)
const loadError = ref('')
const brandsText = ref('')
const input = ref<HTMLInputElement | null>(null)

const current = computed(() => data.value?.imports[0] ?? null)
const waiting = computed(() => ['UPLOADED', 'APPROVED', 'RUNNING'].includes(current.value?.status ?? ''))
const summary = computed(() => (current.value?.status === 'READY' ? current.value.summary : null))
const lastPublished = (kind: Kind) =>
  data.value?.imports.find(item => item.kind === kind && item.status === 'DONE')
/** Прайс того же вида, что сейчас на сайте, — с ним сравнивается новый. */
const published = computed(() => (current.value?.kind ? lastPublished(current.value.kind) : undefined))

const formatDate = (iso: string) =>
  new Intl.DateTimeFormat('ru-BY', { timeZone: 'Europe/Minsk', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(iso))
const onSite = computed(() => (Object.keys(KINDS) as Kind[]).map((kind) => {
  const last = lastPublished(kind)
  const date = last && (last.priceDate ?? last.createdAt)
  const age = date ? Math.floor((Date.now() - new Date(date).getTime()) / DAY_MS) : 0
  return { kind, title: KINDS[kind], date, age, stale: age > (data.value?.staleAfterDays ?? 0) }
}))

const older = computed(() =>
  Boolean(summary.value && current.value?.priceDate && published.value?.priceDate
    && current.value.priceDate < published.value.priceDate))
const massWithdraw = computed(() =>
  Boolean(summary.value && summary.value.withdrawn > summary.value.live * MASS_WITHDRAW_SHARE))

let timer: ReturnType<typeof setTimeout> | undefined
let left = false
async function load() {
  clearTimeout(timer)
  try {
    const first = !data.value
    data.value = await adminFetch<Overview>('/price-list')
    if (first) brandsText.value = data.value.brands.join('\n')
    loadError.value = ''
  }
  catch (error) {
    loadError.value = errorMessage(error, 'Не удалось загрузить страницу')
  }
  if (waiting.value && !left) timer = setTimeout(load, POLL_MS)
}
onMounted(load)
onBeforeUnmount(() => {
  left = true
  clearTimeout(timer)
})

async function onPick(event: Event) {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]
  target.value = ''
  if (!file) return
  const body = new FormData()
  body.append('file', file)
  await run(() => adminFetch('/price-list', { method: 'POST', body }), {
    key: 'upload',
    error: 'Не удалось загрузить файл',
    after: load,
  })
}

const downloadTemplate = () => run(
  async () => {
    const file = await adminFetch<Blob>('/price-list/template', { responseType: 'blob' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(file)
    link.download = 'shablon-import.xlsx'
    link.click()
    URL.revokeObjectURL(link.href)
  },
  { key: 'template', error: 'Не удалось скачать шаблон' },
)

const publish = () => run(
  () => adminFetch(`/price-list/${current.value!.id}/approve`, { method: 'POST', body: {} }),
  { key: 'publish', error: 'Не удалось запустить загрузку', after: load },
)

const saveBrands = () => run(
  () => adminFetch('/price-list/brands', { method: 'PUT', body: { brands: brandsText.value.split('\n') } }),
  { key: 'brands', error: 'Не удалось сохранить бренды', success: 'Сохранено, прайс перечитывается', after: load },
)

/** «Это бренд» у подозрительного слова: дописать в список и пересчитать. */
function markAsBrand(word: string) {
  brandsText.value = [brandsText.value.trim(), word].filter(Boolean).join('\n')
  return saveBrands()
}
</script>

<template>
  <div class="admin-page">
    <AdminPageHead
      title="Прайс Excel"
      description="Станочный инструмент — цена по запросу, без производителя. Резцы и ножи — цена прайса плюс НДС и наценка. Свой импорт — по шаблону. Какой это прайс, сайт поймёт сам"
    >
      <input ref="input" type="file" accept=".xlsx,.xls" hidden @change="onPick">
      <UiButton
        :loading="busy === 'upload'"
        :disabled="Boolean(busy) || current?.status === 'APPROVED' || current?.status === 'RUNNING'"
        @click="input?.click()"
      >
        <template #leading><UiIcon name="upload" :size="16" /></template>
        Загрузить прайс
      </UiButton>
      <UiButton variant="secondary" :loading="busy === 'template'" :disabled="Boolean(busy)" @click="downloadTemplate">
        Скачать шаблон для своего импорта
      </UiButton>
    </AdminPageHead>

    <UiAlert v-if="loadError" tone="danger">{{ loadError }}</UiAlert>
    <UiSkeleton v-else-if="!data" height="160px" radius="var(--radius-md)" />

    <template v-if="data">
      <UiAlert v-if="!data.workerAlive" tone="danger">
        Фоновый процесс сайта не отвечает — файл будет обработан, когда он поднимется.
      </UiAlert>

      <UiAlert v-for="item in onSite" :key="item.kind" :tone="!item.date ? 'info' : item.stale ? 'warning' : 'success'">
        {{ item.title }}:
        <template v-if="!item.date">прайс ещё не загружали.</template>
        <template v-else>на сайте прайс от {{ formatDate(item.date) }}.</template>
        <template v-if="item.date && item.stale">
          Ему {{ item.age }} дн. — пора загрузить новый: остатки обновляем не реже раза в две недели.
        </template>
      </UiAlert>

      <UiEmpty
        v-if="!current"
        icon="upload"
        title="Загрузите первый прайс"
        description="Выберите файл .xlsx или .xls. Сначала покажем, что изменится, на сайт он попадёт после вашего подтверждения."
      />

      <UiAlert v-else-if="current.status === 'UPLOADED'">Читаем файл «{{ current.fileName }}»…</UiAlert>
      <UiAlert v-else-if="waiting">
        Загружаем прайс на сайт — несколько минут. Страницу можно закрыть.
      </UiAlert>
      <UiAlert v-else-if="current.status === 'FAILED'" tone="danger" title="Прайс не загружен">
        {{ current.error }}
      </UiAlert>
      <UiAlert
        v-else-if="current.status === 'DONE' && current.result"
        :tone="current.result.failed ? 'warning' : 'success'"
        title="Прайс на сайте"
      >
        Новых: {{ current.result.created }}, изменилось: {{ current.result.updated }}, снято: {{ current.result.withdrawn }}.
        <template v-if="current.result.failed">
          Не записалось: {{ current.result.failed }} (например, {{ current.result.failures[0]?.sku }}:
          {{ current.result.failures[0]?.error }}). Загрузите тот же файл ещё раз.
        </template>
      </UiAlert>

      <template v-if="summary && current">
        <UiCard :title="`Проверьте перед публикацией: ${current.kind ? KINDS[current.kind] : ''}, ${current.fileName}`">
          <dl class="figures">
            <div><dt>Всего в прайсе</dt><dd>{{ summary.total }}</dd></div>
            <div><dt>Новых</dt><dd>{{ summary.created }}</dd></div>
            <div><dt>Изменилось</dt><dd>{{ summary.updated }}</dd></div>
            <div><dt>Без изменений</dt><dd>{{ summary.unchanged }}</dd></div>
            <div><dt>Снимем с сайта</dt><dd>{{ summary.withdrawn }}</dd></div>
          </dl>

          <UiAlert v-if="current.kind === 'cutters'">
            Цена на сайте — цена прайса плюс НДС 20 % (в файле цены без НДС) и наценка из правила «Резцы» на странице
            <NuxtLink to="/admin/pricing">«Цены»</NuxtLink>. Позиции с нулевым количеством на сайт не идут.
          </UiAlert>
          <UiAlert v-if="older" tone="warning">
            Этот прайс старше того, что уже на сайте.
          </UiAlert>
          <UiAlert v-if="massWithdraw" tone="warning">
            Из прайса пропала большая часть товаров ({{ summary.withdrawn }} из {{ summary.live }}).
            Проверьте, что файл выгружен целиком.
          </UiAlert>

          <UiAlert v-if="current.kind === 'own'">
            Цена на сайте — ровно как в файле. Пустая цена — «Цена по запросу».
          </UiAlert>
          <div v-else-if="summary.suspicious.length" class="block">
            <h3>Это не бренды?</h3>
            <p class="admin-muted">
              Незнакомые слова. Если среди них есть производитель, нажмите «Это бренд» — уберём его из названий.
              Остальные при публикации запомним как обычные.
            </p>
            <ul class="words">
              <li v-for="item in summary.suspicious" :key="item.word">
                <strong>{{ item.word }}</strong>
                <span class="admin-muted">{{ item.count }} × {{ item.example }}</span>
                <UiButton size="sm" variant="secondary" :disabled="Boolean(busy)" @click="markAsBrand(item.word)">
                  Это бренд
                </UiButton>
              </li>
            </ul>
          </div>
          <UiAlert v-else tone="success">Незнакомых слов, похожих на бренд, в названиях нет.</UiAlert>

          <div class="block">
            <h3>Как изменятся названия</h3>
            <ul class="samples">
              <li v-for="item in summary.samples" :key="item.from">
                <span class="admin-muted">{{ item.from }}</span>
                <span>{{ item.to }}</span>
              </li>
            </ul>
          </div>

          <details class="block">
            <summary>Разделы: {{ summary.sections.length }}</summary>
            <ul>
              <li v-for="section in summary.sections" :key="section.name">
                {{ section.name }} — {{ section.count }}
              </li>
            </ul>
          </details>

          <UiButton :loading="busy === 'publish'" :disabled="Boolean(busy)" @click="publish">
            Опубликовать на сайте
          </UiButton>
        </UiCard>
      </template>

      <UiCard title="Дополнительные бренды">
        <div class="admin-form">
          <p class="admin-muted">
            По одному в строке. Основные бренды прайса сайт уже знает. После сохранения последний прайс
            пересчитается, и бренд исчезнет из названий.
          </p>
          <UiTextarea v-model="brandsText" :rows="4" placeholder="Например: NEWTOOL" />
          <UiButton
            variant="secondary"
            :loading="busy === 'brands'"
            :disabled="Boolean(busy) || waiting"
            @click="saveBrands"
          >
            Сохранить
          </UiButton>
        </div>
      </UiCard>
    </template>
  </div>
</template>

<style scoped>
.figures {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
  margin: 0 0 var(--space-4);
  gap: var(--space-3);
}

.figures dt {
  color: var(--text-muted);
  font-size: var(--text-xs);
}

.figures dd {
  margin: 0;
  color: var(--text-strong);
  font-size: var(--text-xl);
  font-weight: 700;
}

.block {
  margin: var(--space-4) 0;
}

.block h3 {
  margin: 0 0 var(--space-2);
  font-size: var(--text-md);
}

.words,
.samples {
  display: flex;
  flex-direction: column;
  padding: 0;
  margin: var(--space-2) 0 0;
  gap: var(--space-2);
  list-style: none;
  font-size: var(--text-sm);
}

.words li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-3);
}

.samples li {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: var(--space-1) var(--space-4);
}
</style>
