<script setup lang="ts">
import {
  clampSteps,
  formatMm,
  INSTRUMENTS,
  readMicrometer,
  stepsToMm,
} from '~/utils/vernier'

const props = withDefaults(
  defineProps<{
    modelValue: number
    /** Можно ли крутить барабан пальцем, мышью и с клавиатуры. */
    interactive?: boolean
    /** Подсвечивать ли отсчёт (целые мм, 0,5 мм и совпавшее деление барабана). */
    highlight?: boolean
    /** Показывать ли числовое значение размера на общем виде. */
    showMeasureLabel?: boolean
  }>(),
  {
    interactive: true,
    highlight: true,
    showMeasureLabel: false,
  }
)

const emit = defineEmits<{
  'update:modelValue': [value: number]
}>()

const uid = useId()
const stemClipId = `micro-stem-${uid}`
const drumClipId = `micro-drum-${uid}`

const spec = INSTRUMENTS.mk25
const valueSteps = computed(() => clampSteps('mk25', props.modelValue))
const valueMm = computed(() => stepsToMm('mk25', valueSteps.value))
const reading = computed(() => readMicrometer(valueMm.value))

// ---- Общий вид микрометра МК25 (viewBox 640×194) ----
const OVERVIEW_WIDTH = 640
const OVERVIEW_HEIGHT = 194
const OVERVIEW_ANVIL_X = 128
const OVERVIEW_SCALE = 3.4 // 25 мм * 3.4 = 85 px хода
const OVERVIEW_STEM_X0 = 314

const overviewSpindleX = computed(() => OVERVIEW_ANVIL_X + valueMm.value * OVERVIEW_SCALE)
const overviewDrumX = computed(() => OVERVIEW_STEM_X0 + valueMm.value * OVERVIEW_SCALE)

// ---- Крупный фрагмент: стебель + скошенный барабан (viewBox 640×220) ----
const DETAIL_WIDTH = 640
const DETAIL_HEIGHT = 220
const BASELINE_Y = 110
const DETAIL_SCALE = 24 // 1 мм = 24 SVG-юнита -> на экране 360px это ~12 реальных px/мм
const STEM_START_X = 44
const MAX_VISIBLE_SPAN_MM = 14 // Сколько мм стебля помещается слева от барабана

/**
 * До 14,5 мм стебель неподвижен и барабан уезжает вправо; дальше окно плавно
 * сдвигается, чтобы и при 25 мм барабан оставался на экране, а на стебле были
 * видны 2–3 подписанные пятёрки (10, 15, 20, 25).
 */
const viewStartMm = computed(() => Math.max(0, valueMm.value - MAX_VISIBLE_SPAN_MM))
const xStem = (mm: number) => STEM_START_X + (mm - viewStartMm.value) * DETAIL_SCALE
const drumEdgeX = computed(() => xStem(valueMm.value))

// Сдвиг рисок на полтолщины штриха (-0.6 px) нужен для честной кромки:
// на ровных .00 и .50 риска видна целиком у самой кромки, а на .45 полностью скрыта под барабаном.
const TICK_HALF_STROKE = 0.6

const stemWholeTicks = computed(() => {
  const from = Math.max(0, Math.floor(viewStartMm.value) - 1)
  const to = 25
  const ticks: Array<{ mm: number, x: number, major: boolean, isCurrent: boolean }> = []
  for (let mm = from; mm <= to; mm += 1) {
    ticks.push({
      mm,
      x: xStem(mm) - TICK_HALF_STROKE,
      major: mm % 5 === 0,
      isCurrent: mm === reading.value.wholeMm,
    })
  }
  return ticks
})

const stemHalfTicks = computed(() => {
  const from = Math.max(0, Math.floor(viewStartMm.value) - 1)
  const to = 24
  const ticks: Array<{ mm: number, x: number, isCurrent: boolean }> = []
  for (let mm = from; mm <= to; mm += 1) {
    ticks.push({
      mm: mm + 0.5,
      x: xStem(mm + 0.5) - TICK_HALF_STROKE,
      isCurrent: reading.value.hasHalfMm && mm === reading.value.wholeMm,
    })
  }
  return ticks
})

// ---- Вращающаяся шкала барабана (50 делений, цифры идут снизу вверх) ----
const DRUM_RADIUS_Y = 82
const DRUM_EDGE_HALF = 62
const DRUM_BEVEL_W = 68
const DRUM_BODY_W = 148

const drumTicks = computed(() => {
  const drumPos = valueSteps.value % 50
  const ticks: Array<{
    div: number
    y: number
    major: boolean
    isCurrent: boolean
    opacity: number
    scaleY: number
  }> = []

  for (let div = 0; div < 50; div += 1) {
    // Разность по окружности в диапазоне [-25, +25): положительная — выше базовой линии.
    const delta = ((div - drumPos + 75) % 50) - 25
    if (Math.abs(delta) > 11.5) continue
    const angle = (delta / 50) * Math.PI * 2
    const y = BASELINE_Y - DRUM_RADIUS_Y * Math.sin(angle)
    // Дальше риски выходят за кромку скоса.
    if (Math.abs(y - BASELINE_Y) > DRUM_EDGE_HALF) continue
    const cosA = Math.max(0, Math.cos(angle))
    ticks.push({
      div,
      y,
      major: div % 5 === 0,
      isCurrent: div === reading.value.drumDivision,
      opacity: Number((0.25 + 0.75 * cosA).toFixed(3)),
      scaleY: Number(Math.max(0.35, cosA).toFixed(3)),
    })
  }
  return ticks
})

// ---- Перетаскивание пальцем / мышью ----
const dragging = ref(false)
let dragMode: 'overview' | 'detail' = 'detail'
let dragStartClientX = 0
let dragStartClientY = 0
let dragStartMm = 0
let dragSvgPerPx = 1

function setMm(nextMm: number) {
  const nextSteps = clampSteps('mk25', nextMm)
  emit('update:modelValue', stepsToMm('mk25', nextSteps))
}

function onPointerDown(event: PointerEvent, mode: 'overview' | 'detail') {
  if (!props.interactive || event.button > 0) return
  const svg = event.currentTarget as SVGSVGElement
  const rect = svg.getBoundingClientRect()
  if (!rect.width) return

  svg.setPointerCapture(event.pointerId)
  dragging.value = true
  dragMode = mode
  dragStartClientX = event.clientX
  dragStartClientY = event.clientY
  dragStartMm = valueMm.value
  dragSvgPerPx = (mode === 'overview' ? OVERVIEW_WIDTH : DETAIL_WIDTH) / rect.width
}

function onPointerMove(event: PointerEvent) {
  if (!dragging.value) return
  const dx = event.clientX - dragStartClientX
  const dy = event.clientY - dragStartClientY

  if (dragMode === 'overview') {
    setMm(dragStartMm + (dx * dragSvgPerPx) / OVERVIEW_SCALE)
    return
  }

  // На крупном плане вертикальный жест крутит барабан точно по сотым (вниз = выкручивание = +),
  // а горизонтальный быстро сдвигает размер вдоль стебля.
  if (Math.abs(dy) > Math.abs(dx)) {
    setMm(dragStartMm + (dy / 6) * 0.01)
  } else {
    setMm(dragStartMm + (dx * dragSvgPerPx) / DETAIL_SCALE)
  }
}

function onPointerUp(event: PointerEvent) {
  if (!dragging.value) return
  dragging.value = false
  const svg = event.currentTarget as SVGSVGElement
  if (svg.hasPointerCapture(event.pointerId)) svg.releasePointerCapture(event.pointerId)
}

function onKeyDown(event: KeyboardEvent) {
  if (!props.interactive) return
  const step = event.shiftKey ? 0.5 : 0.01
  if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
    event.preventDefault()
    setMm(valueMm.value + step)
  } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
    event.preventDefault()
    setMm(valueMm.value - step)
  } else if (event.key === 'PageUp') {
    event.preventDefault()
    setMm(valueMm.value + 1)
  } else if (event.key === 'PageDown') {
    event.preventDefault()
    setMm(valueMm.value - 1)
  } else if (event.key === 'Home') {
    event.preventDefault()
    setMm(spec.minMm)
  } else if (event.key === 'End') {
    event.preventDefault()
    setMm(spec.maxMm)
  }
}

const ariaValueText = computed(() => `${formatMm(valueMm.value, 2)} миллиметра`)
</script>

<template>
  <div class="micro-view" :class="{ 'is-interactive': interactive, 'is-dragging': dragging }">
    <!-- Общий вид микрометра МК25 -->
    <figure class="panel">
      <figcaption class="panel-caption">
        <span>Общий вид — микрометр МК25 (0–25 мм)</span>
        <span v-if="interactive" class="hint">Тяните барабан влево или вправо</span>
      </figcaption>
      <svg
        class="svg overview-svg"
        :viewBox="`0 0 ${OVERVIEW_WIDTH} ${OVERVIEW_HEIGHT}`"
        role="img"
        aria-label="Общий вид гладкого микрометра МК25"
        @pointerdown="onPointerDown($event, 'overview')"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerUp"
      >
        <!-- С-образная скоба -->
        <path
          class="frame-bow"
          d="
            M 104 42
            C 56 42, 42 104, 70 144
            C 100 186, 224 186, 256 140
            C 272 116, 276 88, 276 76
            L 252 76
            C 252 94, 246 112, 234 128
            C 208 160, 116 160, 92 128
            C 72 100, 82 66, 108 66
            L 108 42
            Z
          "
        />
        <!-- Надпись на скобе -->
        <text class="bow-stamp" x="166" y="164" text-anchor="middle">0–25 мм · 0,01</text>

        <!-- Неподвижная пятка (слева) -->
        <rect class="metal-spindle" x="108" y="47" width="20" height="14" rx="1" />

        <!-- Деталь между пяткой и шпинделем -->
        <g v-if="valueMm > 0">
          <rect
            class="workpiece"
            :x="OVERVIEW_ANVIL_X"
            y="34"
            :width="valueMm * OVERVIEW_SCALE"
            height="40"
            rx="2"
          />
          <line class="dim-line" :x1="OVERVIEW_ANVIL_X" y1="22" :x2="overviewSpindleX" y2="22" />
          <line class="dim-tick" :x1="OVERVIEW_ANVIL_X" y1="17" :x2="OVERVIEW_ANVIL_X" y2="27" />
          <line class="dim-tick" :x1="overviewSpindleX" y1="17" :x2="overviewSpindleX" y2="27" />
          <text
            v-if="valueMm * OVERVIEW_SCALE >= 22"
            class="dim-text"
            :x="OVERVIEW_ANVIL_X + (valueMm * OVERVIEW_SCALE) / 2"
            y="14"
            text-anchor="middle"
          >
            {{ showMeasureLabel ? `${formatMm(valueMm, 2)} мм` : '?' }}
          </text>
        </g>

        <!-- Подвижный шпиндель (микрометрический винт) -->
        <rect
          class="metal-spindle"
          :x="overviewSpindleX"
          y="47"
          :width="Math.max(12, 260 - overviewSpindleX)"
          height="14"
          rx="1"
        />

        <!-- Стопорный узел и стебель -->
        <rect class="metal-dark" x="252" y="38" width="28" height="32" rx="3" />
        <rect class="metal-stem" x="280" y="40" width="132" height="28" rx="2" />
        <!-- Мини-шкала на стебле -->
        <line class="tick-minor" :x1="OVERVIEW_STEM_X0" y1="54" :x2="OVERVIEW_STEM_X0 + 25 * OVERVIEW_SCALE" y2="54" />
        <line
          v-for="m in 6"
          :key="m"
          class="tick-major"
          :x1="OVERVIEW_STEM_X0 + (m - 1) * 5 * OVERVIEW_SCALE"
          :x2="OVERVIEW_STEM_X0 + (m - 1) * 5 * OVERVIEW_SCALE"
          y1="45"
          y2="54"
        />

        <!-- Подвижный барабан и трещотка -->
        <g>
          <!-- Скос барабана -->
          <path
            class="metal-drum-bevel"
            :d="`
              M ${overviewDrumX} 40
              L ${overviewDrumX + 22} 34
              L ${overviewDrumX + 22} 74
              L ${overviewDrumX} 68
              Z
            `"
          />
          <!-- Корпус барабана -->
          <rect
            class="metal-drum"
            :x="overviewDrumX + 22"
            y="34"
            width="92"
            height="40"
            rx="2"
          />
          <!-- Накатка на барабане -->
          <rect
            class="knurl-band"
            :x="overviewDrumX + 54"
            y="36"
            width="52"
            height="36"
            rx="1"
          />
          <!-- Трещотка -->
          <rect
            class="metal-dark"
            :x="overviewDrumX + 114"
            y="43"
            width="28"
            height="22"
            rx="3"
          />
        </g>

        <!-- Рамка-лупа на стебле и барабане -->
        <rect
          class="loupe-box"
          :x="Math.max(276, overviewDrumX - 52)"
          y="29"
          width="102"
          height="50"
          rx="4"
        />
      </svg>
    </figure>

    <!-- Крупный фрагмент: стебель и барабан -->
    <figure class="panel detail-panel">
      <figcaption class="panel-caption">
        <span>Крупный план — стебель (верх 1 мм, низ 0,5 мм) и барабан (0,01 мм)</span>
        <span v-if="interactive" class="hint">Тяните вверх/вниз для сотых, влево/вправо для мм</span>
      </figcaption>
      <div
        class="detail-focus"
        :tabindex="interactive ? 0 : undefined"
        :role="interactive ? 'slider' : undefined"
        :aria-label="interactive ? 'Микрометр МК25, цена деления 0,01 мм' : undefined"
        :aria-valuemin="interactive ? spec.minMm : undefined"
        :aria-valuemax="interactive ? spec.maxMm : undefined"
        :aria-valuenow="interactive ? valueMm : undefined"
        :aria-valuetext="interactive ? ariaValueText : undefined"
        @keydown="onKeyDown"
      >
        <svg
          class="svg detail-svg"
          :viewBox="`0 0 ${DETAIL_WIDTH} ${DETAIL_HEIGHT}`"
          role="img"
          aria-label="Увеличенная шкала стебля и барабана микрометра МК25"
          @pointerdown="onPointerDown($event, 'detail')"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointercancel="onPointerUp"
        >
          <defs>
            <!-- Всё на стебле правее кромки барабана физически скрыто под барабаном -->
            <clipPath :id="stemClipId">
              <rect x="16" y="42" :width="Math.max(0, drumEdgeX - 16)" height="136" />
            </clipPath>
            <clipPath :id="drumClipId">
              <rect :x="drumEdgeX" y="24" :width="DRUM_BEVEL_W + DRUM_BODY_W" height="172" />
            </clipPath>
          </defs>

          <!-- Фон -->
          <rect class="stage-bg" x="0" y="0" :width="DETAIL_WIDTH" :height="DETAIL_HEIGHT" />

          <!-- Корпус стебля (видимая слева от барабана часть) -->
          <rect
            class="metal-stem"
            x="16"
            y="46"
            :width="Math.max(0, drumEdgeX - 16)"
            height="128"
            rx="3"
          />

          <!-- Шкалы стебля (под clipPath до самой кромки барабана) -->
          <g :clip-path="`url(#${stemClipId})`">
            <!-- Подсветка базовой линии -->
            <line class="baseline" x1="20" :y1="BASELINE_Y" :x2="drumEdgeX" :y2="BASELINE_Y" />

            <!-- Верхняя шкала: целые миллиметры -->
            <template v-for="t in stemWholeTicks" :key="`w-${t.mm}`">
              <line
                :x1="t.x"
                :x2="t.x"
                :y1="t.major ? 74 : 86"
                :y2="BASELINE_Y"
                :class="[
                  t.major ? 'tick-cm' : 'tick-mm',
                  { 'is-whole': highlight && t.isCurrent },
                ]"
              />
              <text
                v-if="t.major && t.mm <= valueMm + 0.001"
                class="scale-number"
                :class="{ 'is-whole-text': highlight && t.isCurrent }"
                :x="t.x - 3"
                y="67"
                text-anchor="end"
              >
                {{ t.mm }}
              </text>
            </template>

            <!-- Нижняя шкала: полумиллиметры -->
            <template v-for="t in stemHalfTicks" :key="`h-${t.mm}`">
              <line
                :x1="t.x"
                :x2="t.x"
                :y1="BASELINE_Y"
                y2="136"
                class="tick-half"
                :class="{ 'is-half': highlight && t.isCurrent }"
              />
            </template>
          </g>

          <!-- Скошенный барабан и цилиндрическая часть -->
          <g>
            <!-- Скошенный конус барабана с делениями -->
            <path
              class="metal-drum-bevel"
              :d="`
                M ${drumEdgeX} 46
                L ${drumEdgeX + DRUM_BEVEL_W} 26
                L ${drumEdgeX + DRUM_BEVEL_W} 194
                L ${drumEdgeX} 174
                Z
              `"
            />
            <!-- Корпус барабана правее скоса -->
            <rect
              class="metal-drum"
              :x="drumEdgeX + DRUM_BEVEL_W"
              y="26"
              :width="DRUM_BODY_W"
              height="168"
              rx="3"
            />
            <!-- Декоративная накатка на рукоятке барабана -->
            <rect
              class="knurl-band"
              :x="drumEdgeX + DRUM_BEVEL_W + 24"
              y="34"
              width="104"
              height="152"
              rx="2"
            />
            <line
              v-for="row in 13"
              :key="row"
              class="knurl-line"
              :x1="drumEdgeX + DRUM_BEVEL_W + 26"
              :x2="drumEdgeX + DRUM_BEVEL_W + 126"
              :y1="38 + row * 11"
              :y2="38 + row * 11"
            />

            <!-- Подсветка совпавшей линии барабана в режиме «Учёба» -->
            <rect
              v-if="highlight"
              class="match-band"
              :x="drumEdgeX + 1"
              :y="BASELINE_Y - 7"
              :width="DRUM_BEVEL_W - 2"
              height="14"
              rx="3"
            />

            <!-- Деления барабана 0..49 -->
            <g :clip-path="`url(#${drumClipId})`">
              <template v-for="t in drumTicks" :key="t.div">
                <line
                  :x1="drumEdgeX"
                  :x2="drumEdgeX + (t.major ? 26 : 16)"
                  :y1="t.y"
                  :y2="t.y"
                  :style="{ opacity: t.isCurrent && highlight ? 1 : t.opacity }"
                  :class="[
                    t.major ? 'tick-drum-major' : 'tick-drum-minor',
                    { 'is-match': highlight && t.isCurrent },
                  ]"
                />
                <text
                  v-if="t.major"
                  class="drum-number"
                  :class="{ 'is-match-text': highlight && t.isCurrent }"
                  :x="drumEdgeX + 32"
                  :y="t.y + 4.5"
                  :style="{ opacity: t.isCurrent && highlight ? 1 : t.opacity }"
                >
                  {{ t.div }}
                </text>
              </template>
            </g>

            <!-- Чёткая кромка барабана -->
            <line class="drum-edge-line" :x1="drumEdgeX" y1="46" :x2="drumEdgeX" y2="174" />
          </g>
        </svg>
      </div>
    </figure>
  </div>
</template>

<style scoped lang="scss">
.micro-view {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.panel {
  margin: 0;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background: var(--surface-page);
  overflow: hidden;
}

.panel-caption {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-2) var(--space-3);
  border-bottom: 1px solid var(--border-subtle);
  background: var(--surface-card);
  color: var(--text-muted);
  font-size: var(--text-xs);
  font-weight: 600;
  gap: var(--space-2);
}

.hint {
  color: var(--text-subtle);
  font-weight: 500;
}

.detail-focus {
  outline: none;
}

.detail-focus:focus-visible {
  box-shadow: inset 0 0 0 2px var(--brand);
}

.svg {
  display: block;
  width: 100%;
  height: auto;
  user-select: none;
}

.is-interactive .svg {
  cursor: grab;
  touch-action: none;
}

.is-dragging .svg {
  cursor: grabbing;
}

/* ---- Палитра инструмента через токены ---- */
.stage-bg {
  fill: var(--surface-page);
}

.frame-bow {
  fill: var(--gray-200);
  stroke: var(--gray-500);
  stroke-width: 1.4;
}

.bow-stamp {
  fill: var(--text-muted);
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 700;
}

.metal-spindle {
  fill: var(--gray-100);
  stroke: var(--gray-500);
  stroke-width: 1.2;
}

.metal-dark {
  fill: var(--gray-300);
  stroke: var(--gray-500);
  stroke-width: 1.2;
}

.metal-stem {
  fill: var(--surface-card);
  stroke: var(--gray-500);
  stroke-width: 1.2;
}

.metal-drum-bevel {
  fill: var(--gray-100);
  stroke: var(--gray-500);
  stroke-width: 1.2;
}

.metal-drum {
  fill: var(--gray-200);
  stroke: var(--gray-500);
  stroke-width: 1.2;
}

.knurl-band {
  fill: var(--gray-300);
  stroke: var(--border-strong);
  stroke-width: 1;
}

.knurl-line {
  stroke: var(--gray-400);
  stroke-width: 1;
}

.drum-edge-line {
  stroke: var(--text-default);
  stroke-width: 1.6;
}

.workpiece {
  fill: var(--amber-50);
  stroke: var(--amber-600);
  stroke-width: 1.5;
}

.dim-line,
.dim-tick {
  stroke: var(--amber-600);
  stroke-width: 1.2;
}

.dim-text {
  fill: var(--amber-600);
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 700;
}

.loupe-box {
  fill: none;
  stroke: var(--brand);
  stroke-dasharray: 4 3;
  stroke-width: 1.4;
}

/* ---- Шкалы ---- */
.baseline {
  stroke: var(--text-strong);
  stroke-width: 1.5;
}

.tick-major {
  stroke: var(--text-strong);
  stroke-width: 1.1;
}

.tick-minor {
  stroke: var(--text-default);
  stroke-width: 0.9;
}

.tick-cm {
  stroke: var(--text-strong);
  stroke-width: 1.5;
}

.tick-mm,
.tick-half {
  stroke: var(--text-default);
  stroke-width: 1.2;
}

.tick-drum-major {
  stroke: var(--text-strong);
  stroke-width: 1.4;
}

.tick-drum-minor {
  stroke: var(--text-default);
  stroke-width: 1.1;
}

.scale-number {
  fill: var(--text-strong);
  font-family: var(--font-mono);
  font-size: 15px;
  font-weight: 700;
}

.drum-number {
  fill: var(--text-strong);
  font-family: var(--font-mono);
  font-size: 14px;
  font-weight: 700;
}

/* ---- Подсветка в режиме «Учёба» ---- */
.match-band {
  fill: var(--success-soft);
}

.is-whole {
  stroke: var(--brand);
  stroke-width: 2.3;
}

.is-whole-text {
  fill: var(--brand);
}

.is-half {
  stroke: var(--amber-600);
  stroke-width: 2.3;
}

.half-badge {
  fill: var(--amber-600);
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 700;
}

.is-match {
  stroke: var(--success);
  stroke-width: 2.3;
}

.is-match-text {
  fill: var(--success);
}
</style>
