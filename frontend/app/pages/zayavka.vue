<script setup lang="ts">
import { CART_FULL, useCartStore } from '~/stores/cart'
import { useRequestListStore } from '~/stores/request-list'
import { parseCsvRows, parsePurchaseRows, parsePurchaseText, type RequestLine } from '~/utils/purchase-list'
import { differences } from '~/utils/request-check'
import { packRequest, readTag, requestCsv, unpackRequest } from '~/utils/request-link'
import { copyText } from '~/utils/clipboard'
import { readPdfRows } from '~/utils/read-pdf'
import { readXlsxRows } from '~/utils/xlsx-rows'

/**
 * «Заявка списком»: снабженец вставляет артикулы или прикладывает Excel или PDF, сайт
 * находит товары — дальше корзина, КП или сообщение менеджеру. Файл читается
 * в браузере, на сервер уходят только строки.
 */
usePageSeo({
  title: 'Заявка на инструмент и крепёж списком — Excel, PDF, артикулы',
  description: 'Вставьте список артикулов или загрузите Excel или PDF: сайт найдёт товары, покажет цены и наличие, соберёт корзину и коммерческое предложение.',
  path: '/zayavka',
})

type MatchedProduct = {
  id: string
  slug: string
  name: string
  sku: string | null
  price: number | null
  currency: string
  inStock: boolean
  image: string | null
  /** «(5 шт в зип-локе)», «(20 кг)»: цена и количество — за упаковку. */
  pack: { quantity: number, unit: 'шт' | 'кг' } | null
}
type MatchedLine = { status: 'exact' | 'choose' | 'none', products: MatchedProduct[] }
/** `asked` — сколько было в заявке до пересчёта в упаковки. */
type ResultRow = RequestLine & MatchedLine & { selected: string | null, asked?: Pick<RequestLine, 'quantity' | 'unit'> }

/** Как `MATCH_LIST_MAX_LINES` на бэкенде. */
const CHUNK = 10
const MAX_FILE_BYTES = 5 * 1024 * 1024
/** Значение списка выбора «ни один не подходит». */
const NOTHING = ''

const { apiBase } = useSite()
const cart = useCartStore()
const saved = useRequestListStore()
const toast = useAppToast()
const { errorMessage } = useAuth()
const { downloadQuote } = useB2b()
const { formatPrice } = useFormatPrice()

const text = ref('')
const rows = ref<ResultRow[]>([])
const busy = ref(false)
const progress = ref('')
const error = ref('')
const notice = ref('')

/** Русский Excel сохраняет .csv в windows-1251. */
async function readTextFile(file: File): Promise<string> {
  const bytes = await file.arrayBuffer()
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1251').decode(bytes)
  }
}

const parseTextFile = (content: string) =>
  content.includes(';') ? parsePurchaseRows(parseCsvRows(content)) : parsePurchaseText(content)

async function onFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  error.value = ''
  notice.value = ''
  if (file.size > MAX_FILE_BYTES) {
    error.value = 'Файл больше 5 МБ — оставьте в нём только список или вставьте строки в поле.'
    return
  }
  try {
    const isPdf = /\.pdf$/i.test(file.name)
    const lines = isPdf
      ? parsePurchaseRows(await readPdfRows(await file.arrayBuffer()))
      : /\.xlsx$/i.test(file.name)
      ? parsePurchaseRows(await readXlsxRows(await file.arrayBuffer()))
      : /\.(?:csv|txt)$/i.test(file.name)
        ? parseTextFile(await readTextFile(file))
        : null
    if (!lines) {
      error.value = 'Подходят файлы .xlsx, .pdf, .csv и .txt. Старый .xls сохраните как .xlsx или скопируйте строки в поле.'
    } else if (isPdf && !lines.length) {
      error.value = 'В этом PDF нет текста — похоже, это скан. Отправьте его менеджеру в Viber, Telegram или на почту: посчитаем по нему.'
    } else if (!lines.length) {
      error.value = 'В файле не нашлось строк со списком. Проверьте, что он на первом листе.'
    } else {
      // Список виден и правится в поле до поиска.
      text.value = lines.some(line => line.code)
        ? listText(lines)
        : lines.map(line => `${line.name} — ${line.quantity} ${line.unit ?? 'шт'}`).join('\n')
      // В PDF нет ячеек, колонки угаданы по расстояниям: сначала смотрит человек.
      if (isPdf) {
        rows.value = []
        notice.value = `Прочитали строк: ${lines.length}. Проверьте количество и единицы, лишнее удалите — и нажмите «Найти товары».`
      } else await search()
    }
  } catch {
    error.value = 'Не удалось прочитать файл. Скопируйте из него строки и вставьте в поле.'
  }
}

async function search() {
  const lines = parsePurchaseText(text.value)
  error.value = lines.length ? '' : 'Вставьте список: по одному товару в строке.'
  if (error.value || busy.value) return
  notice.value = ''
  busy.value = true
  rows.value = []
  let checked = 0
  try {
    for (let at = 0; at < lines.length; at += CHUNK) {
      progress.value = `Ищем: ${at} из ${lines.length}`
      const part = lines.slice(at, at + CHUNK)
      const matched = await $fetch<MatchedLine[]>(`${apiBase}/cart/match-list`, {
        method: 'POST',
        body: { lines: part.map(({ code, name }) => ({ code, name })) },
      })
      rows.value.push(...part.map((line, i) => {
        const match = matched[i]!
        // Сам выбирается только товар с тем же артикулом: похожее решает человек.
        const row: ResultRow = { ...line, ...match, selected: match.status === 'exact' ? match.products[0]!.id : null }
        weighToPacks(row)
        return row
      }))
      checked = at + part.length
    }
  } catch (err) {
    error.value = errorMessage(err, 'Не удалось проверить список до конца. Попробуйте ещё раз или отправьте его менеджеру.')
    // Непроверенный хвост не теряется: он уйдёт менеджеру вместе с остальным.
    rows.value.push(...lines.slice(checked).map(line => ({
      ...line, status: 'none' as const, products: [], selected: null,
    })))
  } finally {
    busy.value = false
    progress.value = ''
  }
}

const selectedProduct = (row: ResultRow) => row.products.find(product => product.id === row.selected)

/** «200 шт» в заявке — штуки, а продаётся упаковка: решает покупатель, кнопкой. */
function packsNeeded(row: ResultRow): number | null {
  const pack = selectedProduct(row)?.pack
  return pack && pack.unit === (row.unit ?? 'шт') && pack.quantity > 0 ? Math.ceil(row.quantity / pack.quantity) : null
}

function toPacks(row: ResultRow) {
  const packs = packsNeeded(row)
  if (!packs) return
  row.asked = { quantity: row.quantity, unit: row.unit }
  row.quantity = packs
  row.unit = 'уп'
}

/** «5 кг» двусмысленным не бывает: фасовка на вес пересчитывается сама. */
function weighToPacks(row: ResultRow) {
  if (row.unit === 'кг') toPacks(row)
}

/**
 * Просили килограммы, а товар продаётся штуками, или наоборот: сколько это,
 * посчитает менеджер. «40 шт» болтов на вес превращались в 40 коробок по 25 кг.
 */
function isUnclear(row: ResultRow) {
  const product = selectedProduct(row)
  return Boolean(product) && (row.unit === 'кг' || (row.unit === 'шт' && product!.pack?.unit === 'кг'))
}

/** Другой товар — другая упаковка: количество снова как в заявке. */
function select(row: ResultRow, id: string | number | null | undefined) {
  if (row.asked) Object.assign(row, row.asked)
  row.asked = undefined
  row.selected = id == null ? null : String(id)
  weighToPacks(row)
}

const chosen = computed(() =>
  rows.value.flatMap((row) => {
    const product = selectedProduct(row)
    return product ? [{ ...product, quantity: row.quantity, unit: row.unit, unclear: isUnclear(row) }] : []
  })
)
const missing = computed(() =>
  rows.value
    .filter(row => !selectedProduct(row))
    .map(row => `${[row.code, row.name].filter(Boolean).join(' ')} — ${row.quantity} ${row.unit ?? 'шт'}.`)
)
const buyable = computed(() => chosen.value.filter(item => item.price != null && item.price > 0 && !item.unclear))
const total = computed(() => buyable.value.reduce((sum, item) => sum + item.price! * item.quantity, 0))

/** «Не забыли?»: к державке — пластины, к болтам — гайки и шайбы. */
type Hint = { title: string, for: string, products: MatchedProduct[] }
const hints = ref<Hint[]>([])
const answered = ref(new Set<string>())
const openHints = computed(() => hints.value.filter(hint => !answered.value.has(hint.title)))
const chosenIds = computed(() => (busy.value ? '' : [...new Set(chosen.value.map(item => item.id))].join()))
watch(chosenIds, async (ids) => {
  if (!ids) {
    hints.value = []
    return
  }
  try {
    const found = await $fetch<Hint[]>(`${apiBase}/cart/forgotten`, { method: 'POST', body: { ids: ids.split(',') } })
    if (ids === chosenIds.value) hints.value = found
  } catch {
    // Подсказка необязательна: без неё заявка работает как раньше.
    hints.value = []
  }
})

function addHint({ title, for: target, products }: Hint) {
  answered.value.add(title)
  rows.value.push({ name: `${title} (к ${target})`.slice(0, 200), quantity: 1, status: 'choose', products, selected: products.length === 1 ? products[0]!.id : null })
}

const options = (row: ResultRow) => [
  ...row.products.map(product => ({
    value: product.id,
    label: [
      differences(row.name, product.name) && `Отличается: ${differences(row.name, product.name)}`,
      product.name,
      product.sku,
      product.price && formatPrice(product.price, product.currency),
    ].filter(Boolean).join(' · '),
  })),
  { value: NOTHING, label: 'Ничего не подходит — спросить менеджера' },
]

async function toCart() {
  let overLimit = 0
  for (const { id, slug, name, sku, image, price, currency, quantity } of buyable.value) {
    if (!cart.add({ productId: id, slug, name, sku, image, price: price!, currency }, quantity)) overLimit += 1
  }
  if (overLimit) toast.warning(`${CART_FULL}. Не поместилось: ${overLimit}`)
  await navigateTo('/cart')
}

/** Строки с уже выбранными товарами: по артикулу страница найдёт их сразу. */
const requestLines = (): RequestLine[] =>
  rows.value.map((row) => {
    const product = selectedProduct(row)
    return { code: product?.sku ?? row.code, name: product?.name ?? row.name, quantity: row.quantity, unit: row.unit }
  })

const listText = (lines: RequestLine[]) =>
  ['Артикул\tНаименование\tКол-во\tЕд.', ...lines.map(({ code, name, quantity, unit }) =>
    [code ?? '', name, quantity, unit ?? ''].join('\t'))].join('\n')

async function copyLink() {
  const link = `${location.origin}/zayavka${await packRequest(listText(requestLines()))}`
  if (await copyText(link)) toast.success('Ссылка скопирована — сохраните её или отправьте коллеге')
  else toast.error('Не удалось скопировать ссылку')
}

function downloadTable() {
  const csv = requestCsv(rows.value.map((row) => {
    const product = selectedProduct(row)
    return product
      ? { name: product.name, sku: product.sku, quantity: row.quantity, unit: row.unit, price: product.price }
      : { name: row.name, sku: row.code ?? null, quantity: row.quantity, unit: row.unit, price: null, note: 'подобрать' }
  }))
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  link.download = 'zayavka-gost-by.csv'
  link.click()
  URL.revokeObjectURL(link.href)
}

/** Заявка по ссылке — чужая: свою, собранную по каталогу, она не заменяет. */
const isShared = ref(false)
const scanned = ref('')
/** Последнее, что эта страница прочитала или записала в сохранённую заявку. */
let known: RequestLine[] = []
function save() {
  if (busy.value || isShared.value) return
  const lines = requestLines()
  saved.replace(lines, known)
  known = lines
}

/** Бирку с ящика отсканировали: позиция встаёт в заявку, следующая — к ней же. */
function scanTag() {
  const tag = readTag(location.hash)
  if (!tag) return
  // Обновление страницы не должно считаться вторым сканом.
  history.replaceState(history.state, '', location.pathname + location.search)
  const line = { name: tag.code, ...tag }
  if (saved.has(line)) scanned.value = 'Эта позиция уже в заявке — проверьте количество.'
  else if (saved.add(line)) scanned.value = `С бирки добавлено: ${tag.code}, ${tag.quantity}. Проверьте товар и количество.`
  else error.value = 'Заявка полна — отправьте её менеджеру и начните новую.'
}

onMounted(async () => {
  saved.load()
  const shared = await unpackRequest(location.hash)
  isShared.value = Boolean(shared)
  scanTag()
  known = [...saved.items]
  if (!shared && !saved.items.length) return
  text.value = shared ?? listText(saved.items)
  await search()
})

// Правки на странице — количество, удалённая строка — остаются в заявке.
watch(rows, save, { deep: true })
watch(busy, save)

function clearAll() {
  rows.value = []
  text.value = ''
  if (isShared.value) return
  known = []
  saved.clear()
}

const quoteLoading = ref(false)
async function quote() {
  quoteLoading.value = true
  try {
    await downloadQuote(buyable.value.map(item => ({ productId: item.id, quantity: item.quantity })))
    toast.success('Коммерческое предложение скачано')
  } catch (err) {
    toast.error(errorMessage(err, 'Не удалось сформировать предложение'))
  } finally {
    quoteLoading.value = false
  }
}
</script>

<template>
  <div class="request-page">
    <UiBreadcrumbs :items="[{ label: 'Главная', to: '/' }, { label: 'Заявка списком' }]" />

    <header class="head">
      <h1>Заявка на инструмент и крепёж списком</h1>
      <p>
        Вставьте артикулы или названия, скопируйте ячейки таблицы или загрузите файл Excel или PDF. Найдём товары,
        покажем цены, соберём корзину и КП. Файл читается на вашем устройстве. Чего нет на сайте — подберёт менеджер.
      </p>
    </header>

    <UiAlert v-if="scanned" tone="info">{{ scanned }} Можно сканировать следующий ящик: позиции копятся в одной заявке.</UiAlert>

    <form class="card" novalidate @submit.prevent="search">
      <UiField label="Список" hint="Один товар в строке, количество — в конце. Крепёж можно по ГОСТ или DIN." for="request-text">
        <UiTextarea
          id="request-text"
          v-model="text"
          :rows="8"
          placeholder="571207 — 10 шт&#10;Шайба М12 ГОСТ 11371-78 — 200 шт&#10;Круг отрезной 125х1,0 — 50 шт"
        />
      </UiField>
      <UiAlert v-if="error" tone="danger">{{ error }}</UiAlert>
      <UiAlert v-else-if="notice" tone="info">{{ notice }}</UiAlert>
      <div class="form-actions">
        <UiButton type="submit" size="lg" :loading="busy">Найти товары</UiButton>
        <label class="file">
          <UiIcon name="upload" :size="18" />
          Загрузить Excel или PDF
          <input type="file" accept=".xlsx,.pdf,.csv,.txt" :disabled="busy" @change="onFile">
        </label>
        <span v-if="progress" class="progress" aria-live="polite">{{ progress }}</span>
      </div>
    </form>

    <template v-if="rows.length">
      <section class="card">
        <h2>Найдено {{ chosen.length }} из {{ rows.length }}</h2>
        <p v-if="rows.some(row => row.status === 'choose' && row.selected === null)" class="hint">
          Где артикул не совпал точно, выберите подходящий товар из списка.
        </p>
        <ul class="rows">
          <li v-for="(row, index) in rows" :key="index" :class="{ 'is-missing': !selectedProduct(row) }">
            <div class="asked">
              <span>{{ [...new Set([row.code, row.name])].filter(Boolean).join(' · ') }}<template v-if="row.asked || row.unit"> — {{ row.asked?.quantity ?? row.quantity }} {{ (row.asked ?? row).unit ?? 'шт' }}</template></span>
              <button type="button" aria-label="Убрать строку" @click="rows.splice(index, 1)">
                <UiIcon name="trash" :size="16" />
              </button>
            </div>
            <div class="answer">
              <NuxtLink v-if="row.status === 'exact'" :to="`/product/${row.products[0]!.slug}`" target="_blank" class="product">
                {{ row.products[0]!.name }}
              </NuxtLink>
              <UiSelect
                v-else-if="row.products.length"
                :model-value="row.selected"
                size="sm"
                :options="options(row)"
                placeholder="Выберите товар"
                :aria-label="`Товар для строки «${row.name}»`"
                @update:model-value="id => select(row, id)"
              />
              <span v-else class="none">На сайте нет — уйдёт менеджеру на подбор</span>
              <UiQuantity v-model="row.quantity" size="sm" />
              <strong v-if="selectedProduct(row)" class="sum">
                {{ isUnclear(row) ? 'посчитает менеджер' : selectedProduct(row)!.price
                  ? formatPrice(selectedProduct(row)!.price! * row.quantity, selectedProduct(row)!.currency)
                  : 'цена по запросу' }}
              </strong>
              <span v-else class="sum">—</span>
            </div>
            <ProductRequestCheck v-if="selectedProduct(row)" :request="row.name" :name="selectedProduct(row)!.name" />
            <NuxtLink
              v-if="row.status !== 'exact' && selectedProduct(row)"
              :to="`/product/${selectedProduct(row)!.slug}`"
              target="_blank"
              class="check-card"
            >
              Сверить характеристики на карточке
            </NuxtLink>
            <p v-if="isUnclear(row)" class="pack">
              В заявке — {{ row.unit === 'кг' ? 'килограммы, а товар продаётся не на вес' : 'штуки, а товар продаётся на вес' }}. Уйдёт менеджеру как «{{ row.quantity }} {{ row.unit }}», в сумму не входит.
              <button v-if="row.unit === 'шт'" type="button" @click="row.unit = 'уп'">
                Нужно {{ row.quantity }} уп. по {{ selectedProduct(row)!.pack!.quantity }} кг
              </button>
              <NuxtLink to="/podbor/ves-krepezha" target="_blank">Перевести в {{ row.unit === 'кг' ? 'штуки' : 'килограммы' }}</NuxtLink>
            </p>
            <p v-else-if="selectedProduct(row)?.pack" class="pack">
              Продаётся упаковкой по {{ selectedProduct(row)!.pack!.quantity }} {{ selectedProduct(row)!.pack!.unit }}, количество — в упаковках.
              <button v-if="packsNeeded(row)" type="button" @click="toPacks(row)">
                Нужно {{ row.quantity }} шт — поставить {{ packsNeeded(row) }} уп.
              </button>
            </p>
          </li>
        </ul>
        <div v-if="buyable.length && !busy" class="result-actions">
          <strong>Итого: {{ formatPrice(total, 'BYN') }}</strong>
          <UiButton @click="toCart">Добавить в корзину</UiButton>
          <UiButton variant="secondary" :loading="quoteLoading" @click="quote">Скачать КП (PDF)</UiButton>
        </div>
      </section>

      <section v-if="openHints.length && !busy" class="card">
        <h2>Не забыли?</h2>
        <ul class="hints">
          <li v-for="hint in openHints" :key="hint.title">
            <span><strong>{{ hint.title }}</strong> — к «{{ hint.for }}»</span>
            <UiButton size="sm" variant="secondary" @click="addHint(hint)">Добавить</UiButton>
            <UiButton size="sm" variant="ghost" @click="answered.add(hint.title)">Не нужно</UiButton>
          </li>
        </ul>
      </section>

      <!-- Пока идёт поиск, в списке не все строки: отправлять и сохранять рано. -->
      <section v-if="!busy" class="card">
        <h2>Сохранить заявку</h2>
        <p class="hint">По ссылке список откроется снова с сегодняшними ценами и остатками — удобно повторять закупку или передать коллеге.</p>
        <div class="form-actions">
          <UiButton variant="secondary" @click="copyLink">Скопировать ссылку</UiButton>
          <UiButton variant="secondary" @click="downloadTable">Скачать таблицу для Excel</UiButton>
          <UiButton v-if="!isShared" variant="secondary" to="/masterskaya/birki">Бирки с QR на ящики</UiButton>
          <UiButton variant="ghost" @click="clearAll">Очистить заявку</UiButton>
        </div>
      </section>

      <StorefrontSendList v-if="!busy" :items="chosen" :missing="missing" />
    </template>
  </div>
</template>

<style scoped>
.request-page {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.head p,
.hint {
  max-width: 760px;
  margin: var(--space-2) 0 0;
  color: var(--text-muted);
}

.card {
  display: flex;
  flex-direction: column;
  padding: var(--space-5);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background: var(--surface-card);
  gap: var(--space-4);
}

.card h2 {
  margin: 0;
  font-size: var(--text-lg);
}

.form-actions,
.result-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3);
}

.file {
  position: relative;
  display: inline-flex;
  min-height: 50px;
  align-items: center;
  padding: 0 var(--space-5);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-sm);
  color: var(--text-strong);
  cursor: pointer;
  font-weight: 600;
  gap: var(--space-2);
}

.file:hover {
  background: var(--surface-hover);
}

.file:focus-within {
  outline: 2px solid var(--brand);
  outline-offset: 2px;
}

/* Не display: none — иначе до поля не дойти с клавиатуры. */
.file input {
  position: absolute;
  width: 100%;
  height: 100%;
  cursor: pointer;
  inset: 0;
  opacity: 0;
}

.progress {
  color: var(--text-muted);
  font-size: var(--text-sm);
}

.rows {
  display: flex;
  flex-direction: column;
  padding: 0;
  margin: 0;
  list-style: none;
}

.rows li {
  display: flex;
  flex-direction: column;
  padding: var(--space-3) 0;
  border-top: 1px solid var(--border-subtle);
  gap: var(--space-2);
}

.asked {
  display: flex;
  justify-content: space-between;
  color: var(--text-muted);
  font-size: var(--text-sm);
  gap: var(--space-3);
  overflow-wrap: anywhere;
}

.asked button {
  flex-shrink: 0;
  padding: var(--space-1);
  color: var(--text-subtle);
}

.asked button:hover {
  color: var(--danger);
}

.answer {
  display: grid;
  align-items: center;
  gap: var(--space-3);
  grid-template-columns: minmax(0, 1fr) auto 130px;
}

.product {
  color: var(--text-strong);
  font-weight: 600;
}

.product:hover {
  color: var(--text-link);
}

.pack {
  margin: 0;
  color: var(--warning);
  font-size: var(--text-sm);
}

.check-card {
  color: var(--text-link);
  font-size: var(--text-sm);
}

.pack a,
.pack button {
  color: var(--text-link);
  font-weight: 600;
  text-decoration: underline;
}

.none {
  color: var(--text-muted);
}

.sum {
  text-align: right;
}

.result-actions strong {
  margin-right: auto;
}

@media (max-width: 640px) {
  .answer {
    grid-template-columns: auto minmax(0, 1fr);
  }

  .answer > :first-child {
    grid-column: 1 / -1;
  }

  .result-actions strong {
    width: 100%;
  }
}

.hints {
  display: flex;
  flex-direction: column;
  padding: 0;
  margin: 0;
  gap: var(--space-3);
  list-style: none;
}

.hints li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.hints span {
  flex: 1 1 260px;
  font-size: var(--text-sm);
}
</style>
