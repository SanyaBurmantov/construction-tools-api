<script setup lang="ts">
import { useRequestListStore } from '~/stores/request-list'
import type { SizeFamily } from '~/types/api'
import {
  GAUGE_DIAMETER, GAUGE_KEYS, GAUGE_THREADS, METRIC_PITCHES, UNC_TPI,
  gaugeDiameter, gaugeHexagon, gaugeTicks, nearestThread,
} from '~/utils/screen-gauge'

const { apiBase } = useSite()
const requestList = useRequestListStore()
const toast = useAppToast()

usePageSeo({
  title: 'Как измерить болт и определить резьбу — калибр онлайн',
  description: 'Приложите болт или гайку к экрану: калибр покажет диаметр болта, шаг резьбы и размер под ключ. Таблица М3–М24: шаг, ключ ISO и ГОСТ, сверло под резьбу.',
  path: '/masterskaya/kalibr',
})

const { scale, calibrated, scaleChanged, zoomed, calibrate } = useScreenScale()
const field = ref<HTMLElement | null>(null)
const width = useElementWidth(field, 300)

const modes = { diameter: 'Диаметр', pitch: 'Шаг резьбы', key: 'Ключ' }
const mode = ref<keyof typeof modes>('diameter')
const mm = (value: number) => value.toLocaleString('ru-RU')
const diameter = ref(10)
const bolt = computed(() => nearestThread(diameter.value))
const key = ref(16)
const metric = ref(1.5)
const tpi = ref(20)
const unc = ref(false)
const choices = computed(() => mode.value === 'key' ? GAUGE_KEYS : unc.value ? UNC_TPI : METRIC_PITCHES)
const selected = computed({
  get: () => mode.value === 'key' ? key.value : unc.value ? tpi.value : metric.value,
  set(value: number) {
    if (mode.value === 'key') key.value = value
    else if (unc.value) tpi.value = value
    else metric.value = value
  },
})
const index = computed(() => choices.value.indexOf(selected.value))
const options = computed(() => choices.value.map(value => ({
  value, label: mode.value === 'pitch' && unc.value ? `${value} TPI` : `${mm(value)} мм`,
})))
const ticks = computed(() => gaugeTicks(selected.value, unc.value, scale.value))
const hex = computed(() => gaugeHexagon(key.value, scale.value).map(point => point.join(',')).join(' '))
const gap = computed(() => diameter.value * scale.value)
const height = computed(() => mode.value === 'key'
  ? Math.max(200, 36 * scale.value * 2 / Math.sqrt(3) + 32)
  : Math.max(200, 64 + GAUGE_DIAMETER.max * scale.value))
const tickSpan = computed(() => ticks.value[9]!)
const fits = computed(() => mode.value === 'diameter' || (mode.value === 'key'
  ? key.value * scale.value + 4 <= width.value
  : tickSpan.value + 8 <= width.value))

// После замера начинаем сравнение с подходящего ключа и крупного шага.
watch(bolt, (row) => {
  if (!row) return
  key.value = row.iso
  metric.value = row.pitch
  unc.value = false
})

let drag: { id: number, y: number, start: number } | null = null
function startDrag(event: PointerEvent) {
  if (!event.isPrimary || event.button !== 0) return
  const target = event.currentTarget as HTMLElement
  target.setPointerCapture(event.pointerId)
  drag = { id: event.pointerId, y: event.clientY, start: diameter.value }
}
function moveDrag(event: PointerEvent) {
  if (drag?.id === event.pointerId) diameter.value = gaugeDiameter(drag.start, event.clientY - drag.y, scale.value)
}
function adjust(delta: number) {
  diameter.value = gaugeDiameter(diameter.value + delta, 0, scale.value)
}

const result = computed(() => {
  if (mode.value === 'diameter') return bolt.value
  if (mode.value === 'key') return GAUGE_THREADS.find(row => row.iso === key.value || row.din === key.value)
  return null
})
/** Сколько этого размера в наличии: калибр работает и без каталога. */
const { data: families } = useFetch<SizeFamily[]>(`${apiBase}/size-pages`, { key: 'size-pages', server: false, lazy: true })
const inStock = computed(() => {
  const pages = families.value?.flatMap(family => family.pages) ?? []
  return Object.entries({ bolty: 'болты', gaiki: 'гайки', shaiby: 'шайбы' }).flatMap(([slug, label]) => {
    const page = pages.find(item => item.slug === `${slug}-m${result.value?.d}`)
    return page ? [{ ...page, label }] : []
  })
})
async function toRequest() {
  const size = `М${mm(result.value!.d)}`
  const added = ['Болт', 'Гайка', 'Шайба'].every(name => requestList.add({ name: `${name} ${size}`, quantity: 1 }))
  if (added) await navigateTo('/zayavka')
  else toast.warning('В заявке уже слишком много строк')
}
const message = computed(() => {
  const row = result.value
  if (row) return `Нужен крепёж М${mm(row.d)}, шаг ${mm(row.pitch)} мм. Помогите подобрать комплект.`
  if (mode.value === 'pitch') {
    return unc.value ? `Нужен крепёж с резьбой UNC, ${tpi.value} TPI.` : `Нужен крепёж с шагом резьбы ${mm(metric.value)} мм.`
  }
  return `Помогите подобрать крепёж ${mode.value === 'key' ? `под ключ ${mm(key.value)}` : `диаметром около ${mm(diameter.value)}`} мм.`
})
</script>

<template>
  <div class="calc-page">
    <UiBreadcrumbs :items="[{ label: 'Главная', to: '/' }, { label: 'Мастерская', to: '/masterskaya' }, { label: 'Экранный калибр' }]" />
    <header>
      <h1>Экранный калибр</h1>
      <p>Приложите болт, гайку, сверло или шестигранник к экрану. Кладите деталь аккуратно, чтобы не поцарапать стекло.</p>
    </header>

    <section class="card tool">
      <p v-if="zoomed" role="alert">Верните масштаб страницы к 100 %, чтобы размеры на экране совпадали с реальными.</p>
      <MasterskayaScreenCalibration v-else-if="!calibrated" v-model:scale="scale" :scale-changed="scaleChanged" @done="calibrate" />
      <template v-else>
        <div class="modes" role="group" aria-label="Что измерить">
          <UiButton
            v-for="(label, name) in modes" :key="name" :aria-pressed="mode === name"
            :variant="mode === name ? 'primary' : 'secondary'" @click="mode = name"
          >{{ label }}</UiButton>
        </div>
        <p v-if="mode === 'diameter'">Положите стержень вдоль верхней линии. Ведите пальцем вверх или вниз в любом месте поля.</p>
        <template v-else-if="mode === 'pitch'">
          <div class="modes" role="group" aria-label="Вид резьбы">
            <UiButton :variant="unc ? 'secondary' : 'primary'" :aria-pressed="!unc" @click="unc = false">Метрическая</UiButton>
            <UiButton :variant="unc ? 'primary' : 'secondary'" :aria-pressed="unc" @click="unc = true">UNC</UiButton>
          </div>
          <p>Совместите первую риску с вершиной витка. Меняйте шаг до совпадения всех десяти рисок.</p>
        </template>
        <p v-else>Приложите гайку или головку болта. Подберите контур по двум параллельным граням.</p>
      </template>

      <div v-show="calibrated && !zoomed" ref="field" class="field">
        <div
          v-if="mode === 'diameter'" class="drag" role="slider" tabindex="0" aria-label="Диаметр в миллиметрах"
          aria-orientation="vertical" :aria-valuemin="GAUGE_DIAMETER.min" :aria-valuemax="GAUGE_DIAMETER.max"
          :aria-valuenow="diameter" :aria-valuetext="`${mm(diameter)} мм`"
          @pointerdown="startDrag" @pointermove="moveDrag" @lostpointercapture="drag = null"
          @keydown.up.prevent="adjust(0.1)" @keydown.right.prevent="adjust(0.1)"
          @keydown.down.prevent="adjust(-0.1)" @keydown.left.prevent="adjust(-0.1)"
          @keydown.home.prevent="diameter = GAUGE_DIAMETER.min" @keydown.end.prevent="diameter = GAUGE_DIAMETER.max"
        >
          <svg width="100%" :height="height" aria-hidden="true">
            <rect y="32" width="100%" :height="gap" fill="var(--brand-soft)" />
            <line y1="32" y2="32" x2="100%" stroke="var(--text-strong)" />
            <line :y1="32 + gap" :y2="32 + gap" x2="100%" stroke="var(--brand)" />
          </svg>
        </div>
        <p v-else-if="!fits" role="alert">Шаблон не помещается. Поверните телефон.</p>
        <svg v-else-if="mode === 'pitch'" width="100%" :height="height" aria-hidden="true">
          <g :transform="`translate(${Math.min(width * 0.25, (width - tickSpan) / 2)} ${height / 2})`">
            <line v-for="x in ticks" :key="x" :x1="x" :x2="x" y2="56" stroke="var(--text-strong)" />
            <line :x2="tickSpan" stroke="var(--brand)" />
          </g>
        </svg>
        <svg v-else width="100%" :height="height" aria-hidden="true">
          <polygon :transform="`translate(${width / 2} ${height / 2})`" :points="hex" fill="var(--brand-soft)" stroke="var(--brand)" />
        </svg>
      </div>

      <template v-if="!zoomed && calibrated">
        <div v-if="mode === 'diameter'" class="controls">
          <UiButton variant="secondary" :disabled="diameter <= GAUGE_DIAMETER.min" aria-label="Уменьшить на 0,1 мм" @click="adjust(-0.1)">−0,1</UiButton>
          <output>{{ diameter.toLocaleString('ru-RU', { minimumFractionDigits: 1 }) }} мм</output>
          <UiButton variant="secondary" :disabled="diameter >= GAUGE_DIAMETER.max" aria-label="Увеличить на 0,1 мм" @click="adjust(0.1)">+0,1</UiButton>
        </div>
        <div v-else class="controls">
          <UiButton variant="secondary" :disabled="index === 0" aria-label="Предыдущий размер" @click="selected = choices[index - 1]!">−</UiButton>
          <label class="sr-only" for="gauge-size">{{ modes[mode] }}</label>
          <UiSelect id="gauge-size" v-model="selected" :options="options" />
          <UiButton variant="secondary" :disabled="index === choices.length - 1" aria-label="Следующий размер" @click="selected = choices[index + 1]!">+</UiButton>
        </div>
      </template>
      <p class="note">Ориентир, погрешность до полумиллиметра. Ответственные размеры проверьте штангенциркулем.</p>
      <UiButton v-if="calibrated && !zoomed" variant="ghost" @click="calibrated = false">Перекалибровать</UiButton>
    </section>

    <section v-if="calibrated && !zoomed && fits" class="card">
      <div class="result" aria-live="polite">
        <template v-if="result">
          <p class="main"><span>Ближайшая резьба с крупным шагом</span><strong>М{{ mm(result.d) }} × {{ mm(result.pitch) }}</strong></p>
          <dl>
            <div><dt>Ключ ISO</dt><dd>{{ mm(result.iso) }} мм</dd></div>
            <div v-if="result.din !== result.iso"><dt>Ключ ГОСТ / DIN</dt><dd>{{ result.din }} мм</dd></div>
            <div><dt>Сверло под резьбу</dt><dd>{{ mm(result.drill) }} мм</dd></div>
          </dl>
          <p class="note">Проверьте шаг отдельно. У одного диаметра бывает несколько шагов.</p>
        </template>
        <p v-else-if="mode === 'pitch'">{{ unc ? `UNC, ${tpi} витков на дюйм (≈ ${mm(25.4 / tpi)} мм)` : `Шаг ${mm(metric)} мм` }}. Для подбора крепежа измерьте и диаметр.</p>
        <p v-else>В таблице нет близкого размера. Проверьте калибровку и измерьте деталь ещё раз.</p>
      </div>
      <p v-if="result && inStock.length" class="stock">
        Есть в наличии М{{ mm(result.d) }}:
        <NuxtLink v-for="page in inStock" :key="page.slug" :to="`/podbor/${page.slug}`">{{ page.label }} ({{ page.count }})</NuxtLink>
        <UiButton size="sm" variant="secondary" @click="toRequest">В заявку</UiButton>
      </p>
      <StorefrontWriteManager :text="message" />
    </section>

    <section class="card text">
      <h2>Как измерить болт и определить резьбу</h2>
      <p>Для настройки нужна обычная банковская карта формата ID-1 по ISO/IEC 7810 (85,60 × 53,98 мм). При смене экрана повторите настройку.</p>
      <ul>
        <li><strong>Диаметр.</strong> Измеряйте болт по вершинам резьбы, сверло — по цилиндрическому хвостовику того же диаметра. Наружная резьба чуть меньше номинала. Например, при 9,7–10 мм вероятна М10.</li>
        <li><strong>Шаг резьбы.</strong> Положите болт вдоль гребёнки. Если к десятой риске витки сместились, попробуйте соседний шаг. Для UNC от № 1 до 1″ шаг указан в витках на дюйм (TPI).</li>
        <li><strong>Ключ.</strong> Сравните расстояние между противоположными гранями шестигранника. По углам размер будет больше.</li>
      </ul>
      <p>Нужна длина болта или шпильки — приложите её к <NuxtLink to="/masterskaya/lineika">экранной линейке</NuxtLink>.</p>
      <h2>Крупный шаг, ключ и сверло под резьбу, мм</h2>
      <table>
        <thead>
          <tr><th>Резьба</th><th>Шаг</th><th>Ключ<br>ISO</th><th>Ключ<br>ГОСТ/DIN</th><th>Сверло</th></tr>
        </thead>
        <tbody>
          <tr v-for="row in GAUGE_THREADS" :key="row.d">
            <th scope="row">М{{ mm(row.d) }}</th><td>{{ mm(row.pitch) }}</td><td>{{ mm(row.iso) }}</td><td>{{ mm(row.din) }}</td><td>{{ mm(row.drill) }}</td>
          </tr>
        </tbody>
      </table>
      <p>Ключи указаны для шестигранных головок и гаек по ISO 4017/4032 и DIN 933/934. Для М10, М12, М14 и М22 в ГОСТ 7798-70 и 5915-70 встречаются оба ряда. В столбце ГОСТ/DIN приведены прежние размеры.</p>
      <p>Диаметр сверла дан для режущего метчика. Для раскатника подберите отверстие по таблице производителя.</p>
      <p>
        Полные таблицы:
        <NuxtLink to="/spravochnik/shag-metricheskoi-rezby-tablica">шаг резьбы, крупный и мелкий</NuxtLink>,
        <NuxtLink to="/spravochnik/razmery-pod-klyuch-din-iso-gost">размеры под ключ</NuxtLink>,
        <NuxtLink to="/spravochnik/tablica-sverl-pod-rezbu-i-otverstiy-pod-bolt">свёрла под резьбу</NuxtLink>,
        <NuxtLink to="/spravochnik/dyuimovaya-i-trubnaya-rezba-v-mm-tablica">дюймовая и трубная резьба</NuxtLink>.
      </p>
    </section>
  </div>
</template>

<style scoped lang="scss" src="~/assets/scss/calculator.scss"></style>
<style scoped lang="scss" src="~/assets/scss/screen-tool.scss"></style>
<style scoped lang="scss">
output {
  font-size: var(--text-xl);
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.drag {
  cursor: ns-resize;
  touch-action: none;

  &:focus-visible {
    outline: 2px solid var(--brand);
    outline-offset: -2px;
  }
}

.stock {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  font-size: var(--text-sm);
  gap: var(--space-2) var(--space-3);
}

.result,
table,
.text ul {
  margin-bottom: var(--space-4);
}

.text ul {
  padding-left: var(--space-5);
}

.text p + p {
  margin-top: var(--space-3);
}

table {
  min-width: 0;
  font-variant-numeric: tabular-nums;
}

@media (max-width: 480px) {
  th,
  td {
    padding-inline: 2px;
    font-size: var(--text-xs);
  }
}
</style>
