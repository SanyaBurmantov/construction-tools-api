<script setup lang="ts">
import {
  cuttingData, MATERIALS, OPERATIONS, rangeText, TOOLS,
  type MaterialKey, type OperationKey, type ToolKey,
} from '~/utils/cutting-data'

/** Калькулятор режимов резания; всё считается в браузере, запросов нет. */
usePageSeo({
  title: 'Калькулятор режимов резания: обороты и подача онлайн',
  description: 'Расчёт режимов резания для сверления, фрезерования, точения и метчиков: обороты и подача по материалу и диаметру, таблица скоростей и формулы.',
  path: '/podbor/rezhimy-rezaniya',
})

const operation = ref<OperationKey>('drill')
const material = ref<MaterialKey>('steel')
const tool = ref<ToolKey>('hss')
const diameter = ref<number | string | null>(10)
const teeth = ref<number | string | null>(4)
const radius = ref(0.8)
const maxRpm = ref<number | string | null>(null)

const entries = <T extends string>(labels: Partial<Record<T, string>>) =>
  (Object.entries(labels) as Array<[T, string]>).map(([value, label]) => ({ value, label }))
const current = computed(() => OPERATIONS[operation.value])
const operations = Object.entries(OPERATIONS).map(([value, { label }]) => ({ value, label }))
const tools = computed(() => entries(TOOLS).filter(({ value }) => current.value.speeds[value]))
const materials = computed(() => entries(MATERIALS).filter(({ value }) => current.value.speeds[tool.value]?.[value]))

// Выбор, которого нет у новой операции или инструмента, встаёт на первый возможный.
watch(operation, () => {
  if (!current.value.speeds[tool.value]) tool.value = tools.value[0]!.value
})
watch([operation, tool], () => {
  if (!current.value.speeds[tool.value]?.[material.value]) material.value = materials.value[0]!.value
}, { flush: 'post' })

const number = (value: number | string | null) => Number(String(value ?? '').replace(',', '.')) || 0
const result = computed(() => cuttingData({
  operation: operation.value,
  material: material.value,
  tool: tool.value,
  diameter: number(diameter.value),
  teeth: number(teeth.value) || 1,
  radius: Number(radius.value),
  maxRpm: number(maxRpm.value),
}))
const feedLabel = computed(() =>
  operation.value === 'mill' ? 'Подача на зуб, мм' : operation.value === 'tap' ? 'Подача = шаг резьбы, мм/об' : 'Подача, мм/об')
const message = computed(() =>
  `Здравствуйте! Подберите инструмент: ${current.value.label.toLowerCase()}, диаметр ${diameter.value} мм, материал — ${MATERIALS[material.value]}. Количество:`)

/** Скорости всех пар — таблицей: её видно без выбора и поисковику. */
const table = entries(MATERIALS).map(({ value, label }) => ({
  label,
  cells: [OPERATIONS.drill.speeds.hss, OPERATIONS.drill.speeds.cobalt, OPERATIONS.drill.speeds.carbide, OPERATIONS.mill.speeds.hss, OPERATIONS.mill.speeds.carbide, OPERATIONS.turn.speeds.insert, OPERATIONS.tap.speeds.hss]
    .map(speeds => (speeds?.[value] ? rangeText(speeds[value]) : '—')),
}))
</script>

<template>
  <div class="cutting-page">
    <UiBreadcrumbs :items="[{ label: 'Главная', to: '/' }, { label: 'Подбор по размеру', to: '/podbor' }, { label: 'Режимы резания' }]" />
    <header>
      <h1>Калькулятор режимов резания</h1>
      <p>Выберите операцию, материал и диаметр — посчитаем обороты и подачу для начала работы.</p>
    </header>

    <section class="card calc">
      <form class="fields" @submit.prevent>
        <UiField label="Операция" for="cut-operation">
          <UiSelect id="cut-operation" v-model="operation" :options="operations" />
        </UiField>
        <UiField label="Инструмент" for="cut-tool">
          <UiSelect id="cut-tool" v-model="tool" :options="tools" />
        </UiField>
        <UiField label="Материал детали" for="cut-material">
          <UiSelect id="cut-material" v-model="material" :options="materials" />
        </UiField>
        <UiField :label="current.diameter" for="cut-diameter">
          <UiInput id="cut-diameter" v-model="diameter" type="number" min="0" step="any" />
        </UiField>
        <UiField v-if="operation === 'mill'" label="Число зубьев" for="cut-teeth">
          <UiInput id="cut-teeth" v-model="teeth" type="number" min="0" />
        </UiField>
        <UiField v-if="operation === 'turn'" label="Радиус при вершине, мм" for="cut-radius">
          <UiSelect id="cut-radius" v-model="radius" :options="[0.4, 0.8, 1.2, 1.6].map(value => ({ value, label: String(value).replace('.', ',') }))" />
        </UiField>
        <UiField label="Предел станка, об/мин" hint="Можно не заполнять" for="cut-max">
          <UiInput id="cut-max" v-model="maxRpm" type="number" min="0" />
        </UiField>
      </form>

      <div class="result" aria-live="polite">
        <template v-if="result">
          <p class="main"><span>Обороты, об/мин</span><strong>{{ rangeText(result.rpm) }}</strong></p>
          <dl>
            <div><dt>Скорость резания, м/мин</dt><dd>{{ rangeText(result.speed) }}</dd></div>
            <div v-if="result.feed"><dt>{{ feedLabel }}</dt><dd>{{ rangeText(result.feed) }}</dd></div>
            <div v-if="result.minuteFeed"><dt>Минутная подача, мм/мин</dt><dd>{{ rangeText(result.minuteFeed) }}</dd></div>
          </dl>
          <p v-if="operation === 'tap' && !result.feed" class="note">Подача равна шагу резьбы: умножьте его на обороты.</p>
          <p v-if="result.limited" class="note">Станок не даёт нужных оборотов — взяли его предел.</p>
          <p class="note">Начинайте с меньшего числа. Режим производителя на упаковке важнее расчёта.</p>
        </template>
        <p v-else>Введите диаметр больше нуля.</p>
      </div>
    </section>

    <section class="card">
      <h2>Инструмент для этой работы</h2>
      <div class="links">
        <UiButton v-for="link in current.links" :key="link.to" variant="secondary" :to="link.to">{{ link.label }}</UiButton>
      </div>
      <p>Не нашли размер — напишите менеджеру, операция и материал уже в сообщении.</p>
      <StorefrontWriteManager :text="message" />
    </section>

    <section class="card text">
      <h2>Скорость резания: таблица, м/мин</h2>
      <div class="table">
        <table>
          <thead>
            <tr>
              <th>Материал</th><th>Сверло Р6М5</th><th>Сверло HSS-Co</th><th>Сверло твердосплавное</th>
              <th>Фреза Р6М5</th><th>Фреза твердосплавная</th><th>Точение пластиной</th><th>Метчик Р6М5</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in table" :key="row.label"><th scope="row">{{ row.label }}</th><td v-for="(cell, i) in row.cells" :key="i">{{ cell }}</td></tr>
          </tbody>
        </table>
      </div>
      <p>Числа ориентировочные: для жёсткого крепления, острого инструмента и охлаждения. Прочерк — так обычно не работают.</p>

      <h2>Формулы</h2>
      <p><strong>Обороты:</strong> n = 1000 × V ÷ (3,14 × D), где V — скорость в м/мин, D — диаметр в мм. При точении это диаметр детали, при сверлении и фрезеровании — инструмента.</p>
      <p><strong>Минутная подача:</strong> для сверла и резца F = n × f, для фрезы F = n × z × fz, где z — число зубьев, fz — подача на зуб. Для метчика подача на оборот равна шагу резьбы.</p>

      <h2>Когда режим надо снизить</h2>
      <ul>
        <li>Глубина отверстия больше трёх диаметров — снизьте обороты на четверть и чаще выводите сверло.</li>
        <li>Нет охлаждения, а материал — нержавейка или титан: обороты вниз, подачу не бросайте, иначе металл наклёпывается.</li>
        <li>Длинный вылет фрезы или тонкая стенка — уменьшите съём, потом обороты.</li>
      </ul>
      <p>
        Подробнее: <NuxtLink to="/spravochnik/rezhimy-rezaniya-gruppy-iso-p-m-k-n-s-h">режимы для пластин по группам ISO</NuxtLink>,
        <NuxtLink to="/spravochnik/tverdosplavnye-koncevye-frezy-kak-vybrat">как выбрать концевую фрезу</NuxtLink>.
      </p>
    </section>
  </div>
</template>

<style scoped>
.cutting-page {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

header p {
  max-width: 760px;
  margin: var(--space-2) 0 0;
  color: var(--text-muted);
}

.card {
  min-width: 0;
  padding: var(--space-5);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background: var(--surface-card);
}

.card h2 {
  margin: 0 0 var(--space-3);
  font-size: var(--text-lg);
}

.calc {
  display: grid;
  gap: var(--space-5);
  grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
}

.fields {
  display: grid;
  align-content: start;
  gap: var(--space-4);
  grid-template-columns: 1fr 1fr;
}

.result {
  padding: var(--space-5);
  border-radius: var(--radius-md);
  background: var(--surface-active);
}

.result p {
  margin: 0;
}

.main span {
  display: block;
  color: var(--text-muted);
  font-size: var(--text-sm);
}

.main strong {
  color: var(--text-strong);
  font-size: var(--text-2xl);
  font-variant-numeric: tabular-nums;
}

dl {
  margin: var(--space-4) 0;
}

dl div {
  display: flex;
  justify-content: space-between;
  padding: var(--space-2) 0;
  border-top: 1px solid var(--border-subtle);
  gap: var(--space-3);
}

dt {
  color: var(--text-muted);
}

dd {
  margin: 0;
  font-weight: 700;
  text-align: right;
}

.result .note {
  margin-top: var(--space-2);
  color: var(--text-muted);
  font-size: var(--text-sm);
}

.links {
  display: flex;
  flex-wrap: wrap;
  margin-bottom: var(--space-4);
  gap: var(--space-3);
}

.table {
  overflow-x: auto;
}

table {
  width: 100%;
  min-width: 860px;
  border-collapse: collapse;
  font-size: var(--text-sm);
}

th,
td {
  padding: var(--space-2) var(--space-3);
  border-bottom: 1px solid var(--border-subtle);
  text-align: left;
}

td {
  white-space: nowrap;
}

.text p,
.text li {
  max-width: 75ch;
  line-height: 1.6;
}

.text h2:not(:first-child) {
  margin-top: var(--space-5);
}

.text a {
  color: var(--text-link);
  font-weight: 600;
}

@media (max-width: 900px) {
  .calc {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 480px) {
  .fields {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
