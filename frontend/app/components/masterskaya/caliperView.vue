<script setup lang="ts">
import {
  CALIPER_BEAM_MAX_MM,
  CALIPER_FRAME_OFFSET_MM,
  clampSteps,
  formatMm,
  INSTRUMENTS,
  readCaliper,
  stepsToMm,
  VERNIER_GEOMETRY,
  vernierTickMm,
  type CaliperPrecision,
  type InstrumentId,
} from '~/utils/vernier'

const props = withDefaults(
  defineProps<{
    modelValue: number
    precision: CaliperPrecision
    /** Можно ли двигать рамку пальцем, мышью и с клавиатуры (в «Экзамене» выключено). */
    interactive?: boolean
    /** Подсвечивать ли целые миллиметры и совпавшую риску нониуса. */
    highlight?: boolean
    /** Показывать ли числовое значение размера под деталью на общем виде. */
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
const detailClipId = `caliper-detail-${uid}`

const instrumentId = computed<InstrumentId>(() => (props.precision === '0.1' ? 'shc01' : 'shc005'))
const spec = computed(() => INSTRUMENTS[instrumentId.value])
const geo = computed(() => VERNIER_GEOMETRY[props.precision])
const valueSteps = computed(() => clampSteps(instrumentId.value, props.modelValue))
const valueMm = computed(() => stepsToMm(instrumentId.value, valueSteps.value))
const reading = computed(() => readCaliper(valueMm.value, props.precision))

// ---- Общий вид (viewBox 640×168) ----
const OVERVIEW_WIDTH = 640
const OVERVIEW_HEIGHT = 168
const OVERVIEW_JAW_X0 = 72
const OVERVIEW_SCALE = 2.9 // 150 мм * 2.9 = 435 px
// На настоящем ШЦ-I нулевая риска основной шкалы сдвинута вправо от торца губки,
// чтобы скос окна нониуса (-5 мм от нуля) всегда лежал на теле рамки правее губки.
const OVERVIEW_SCALE_X0 = OVERVIEW_JAW_X0 + 12 * OVERVIEW_SCALE

const overviewJawX = computed(() => OVERVIEW_JAW_X0 + valueMm.value * OVERVIEW_SCALE)
const overviewBeamEndX = OVERVIEW_SCALE_X0 + CALIPER_BEAM_MAX_MM * OVERVIEW_SCALE
const overviewFrameLeftX = computed(() => OVERVIEW_SCALE_X0 + (valueMm.value - CALIPER_FRAME_OFFSET_MM) * OVERVIEW_SCALE)
const overviewFrameRightX = computed(() => OVERVIEW_SCALE_X0 + (valueMm.value + geo.value.lengthMm + 5) * OVERVIEW_SCALE)

const overviewMainTicks = computed(() => {
  const ticks: Array<{ mm: number, x: number, kind: 'cm' | 'half' | 'mm' }> = []
  for (let mm = 0; mm <= CALIPER_BEAM_MAX_MM; mm += 1) {
    ticks.push({
      mm,
      x: OVERVIEW_SCALE_X0 + mm * OVERVIEW_SCALE,
      kind: mm % 10 === 0 ? 'cm' : mm % 5 === 0 ? 'half' : 'mm',
    })
  }
  return ticks
})

const overviewVernierTicks = computed(() => {
  const ticks: Array<{ i: number, x: number, major: boolean }> = []
  for (let i = 0; i <= geo.value.divisions; i += 1) {
    const posMm = vernierTickMm(valueSteps.value, props.precision, i)
    ticks.push({
      i,
      x: OVERVIEW_SCALE_X0 + posMm * OVERVIEW_SCALE,
      major: props.precision === '0.1' ? i % 5 === 0 : i % 2 === 0,
    })
  }
  return ticks
})

// ---- Крупный фрагмент (лупа у нулевой риски нониуса, viewBox 640×210) ----
const DETAIL_WIDTH = 640
const DETAIL_HEIGHT = 210
const JOINT_Y = 96

/**
 * Для 0,1 мм нониус длиной 19 мм — масштаб 20 px/мм (окно 32 мм, отлично читается на 360 px).
 * Для 0,05 мм нониус длиной 39 мм — масштаб 13 px/мм (окно ~49,2 мм, помещается весь нониус и край рамки).
 */
const detailScale = computed(() => (props.precision === '0.1' ? 20 : 13))
const detailLeftMarginMm = computed(() => (props.precision === '0.1' ? 8 : 6.8))
const detailStartMm = computed(() => valueMm.value - detailLeftMarginMm.value)
const detailEndMm = computed(() => detailStartMm.value + DETAIL_WIDTH / detailScale.value)

const xDetail = (mm: number) => (mm - detailStartMm.value) * detailScale.value

const detailMainTicks = computed(() => {
  const from = Math.max(0, Math.floor(detailStartMm.value) - 1)
  const to = Math.min(CALIPER_BEAM_MAX_MM, Math.ceil(detailEndMm.value) + 1)
  const ticks: Array<{
    mm: number
    x: number
    kind: 'cm' | 'half' | 'mm'
    isWhole: boolean
    isMatch: boolean
  }> = []
  for (let mm = from; mm <= to; mm += 1) {
    ticks.push({
      mm,
      x: xDetail(mm),
      kind: mm % 10 === 0 ? 'cm' : mm % 5 === 0 ? 'half' : 'mm',
      isWhole: mm === reading.value.wholeMm,
      isMatch: mm === reading.value.mainMatchMm,
    })
  }
  return ticks
})

const detailVernierTicks = computed(() => {
  const ticks: Array<{
    i: number
    x: number
    long: boolean
    label: string | null
    isZero: boolean
    isMatch: boolean
  }> = []
  for (let i = 0; i <= geo.value.divisions; i += 1) {
    const posMm = vernierTickMm(valueSteps.value, props.precision, i)
    let long = false
    let label: string | null = null
    if (props.precision === '0.1') {
      long = i === 0 || i === 5 || i === 10
      label = String(i)
    } else {
      // На нониусе 0,05 мм подписаны десятые (каждое второе деление: 0, 1, 2, ..., 9, 0).
      long = i % 2 === 0
      label = i % 2 === 0 ? (i === 20 ? '0' : String(i / 2)) : null
    }
    ticks.push({
      i,
      x: xDetail(posMm),
      long,
      label,
      isZero: i === 0,
      isMatch: i === reading.value.vernierIndex,
    })
  }
  return ticks
})

const detailFrameLeftX = computed(() => xDetail(valueMm.value - CALIPER_FRAME_OFFSET_MM))
const detailFrameRightX = computed(() => xDetail(valueMm.value + geo.value.lengthMm + 3))
const detailZeroX = computed(() => xDetail(valueMm.value))
const detailMatchX = computed(() => xDetail(reading.value.mainMatchMm))
const detailBeamLeftX = computed(() => Math.max(0, xDetail(-10)))
const detailBeamRightX = computed(() => Math.min(DETAIL_WIDTH, xDetail(CALIPER_BEAM_MAX_MM + 3)))

// ---- Перетаскивание пальцем / мышью (pointer events) ----
const dragging = ref(false)
let dragStartClientX = 0
let dragStartMm = 0
let dragPxPerMm = 1

function setMm(nextMm: number) {
  const nextSteps = clampSteps(instrumentId.value, nextMm)
  emit('update:modelValue', stepsToMm(instrumentId.value, nextSteps))
}

function onPointerDown(event: PointerEvent, mode: 'overview' | 'detail') {
  if (!props.interactive || event.button > 0) return
  const svg = event.currentTarget as SVGSVGElement
  const rect = svg.getBoundingClientRect()
  if (!rect.width) return

  svg.setPointerCapture(event.pointerId)
  dragging.value = true
  dragStartClientX = event.clientX
  dragStartMm = valueMm.value
  const svgUnitsPerClientPx = (mode === 'overview' ? OVERVIEW_WIDTH : DETAIL_WIDTH) / rect.width
  const scale = mode === 'overview' ? OVERVIEW_SCALE : detailScale.value
  dragPxPerMm = scale / svgUnitsPerClientPx
}

function onPointerMove(event: PointerEvent) {
  if (!dragging.value) return
  const deltaClientX = event.clientX - dragStartClientX
  setMm(dragStartMm + deltaClientX / dragPxPerMm)
}

function onPointerUp(event: PointerEvent) {
  if (!dragging.value) return
  dragging.value = false
  const svg = event.currentTarget as SVGSVGElement
  if (svg.hasPointerCapture(event.pointerId)) svg.releasePointerCapture(event.pointerId)
}

// ---- Управление с клавиатуры ----
function onKeyDown(event: KeyboardEvent) {
  if (!props.interactive) return
  const coarse = event.shiftKey ? 1 : geo.value.stepMm
  if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
    event.preventDefault()
    setMm(valueMm.value + coarse)
  } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
    event.preventDefault()
    setMm(valueMm.value - coarse)
  } else if (event.key === 'PageUp') {
    event.preventDefault()
    setMm(valueMm.value + 5)
  } else if (event.key === 'PageDown') {
    event.preventDefault()
    setMm(valueMm.value - 5)
  } else if (event.key === 'Home') {
    event.preventDefault()
    setMm(spec.value.minMm)
  } else if (event.key === 'End') {
    event.preventDefault()
    setMm(spec.value.maxMm)
  }
}

const ariaValueText = computed(() => `${formatMm(valueMm.value, spec.value.decimals)} миллиметра`)
</script>

<template>
  <div class="caliper-view" :class="{ 'is-interactive': interactive, 'is-dragging': dragging }">
    <!-- Общий вид: губки, деталь, штанга, подвижная рамка -->
    <figure class="panel">
      <figcaption class="panel-caption">
        <span>Общий вид</span>
        <span v-if="interactive" class="hint">Тяните рамку пальцем или мышью</span>
      </figcaption>
      <svg
        class="svg overview-svg"
        :viewBox="`0 0 ${OVERVIEW_WIDTH} ${OVERVIEW_HEIGHT}`"
        role="img"
        :aria-label="`Общий вид штангенциркуля, цена деления ${precision.replace('.', ',')} мм`"
        @pointerdown="onPointerDown($event, 'overview')"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerUp"
      >
        <!-- Стержень глубиномера, выдвигающийся справа от штанги ровно на valueMm -->
        <rect
          v-if="valueMm > 0"
          class="depth-rod"
          :x="overviewBeamEndX"
          y="67"
          :width="Math.min(72, valueMm * OVERVIEW_SCALE)"
          height="6"
          rx="1"
        />

        <!-- Деталь, зажатая между наружными губками -->
        <g v-if="valueMm > 0">
          <rect
            class="workpiece"
            :x="OVERVIEW_JAW_X0"
            y="102"
            :width="valueMm * OVERVIEW_SCALE"
            height="34"
            rx="2"
          />
          <line class="dim-line" :x1="OVERVIEW_JAW_X0" y1="147" :x2="overviewJawX" y2="147" />
          <line class="dim-tick" :x1="OVERVIEW_JAW_X0" y1="142" :x2="OVERVIEW_JAW_X0" y2="152" />
          <line class="dim-tick" :x1="overviewJawX" y1="142" :x2="overviewJawX" y2="152" />
          <text
            v-if="valueMm * OVERVIEW_SCALE >= 22"
            class="dim-text"
            :x="OVERVIEW_JAW_X0 + (valueMm * OVERVIEW_SCALE) / 2"
            y="162"
            text-anchor="middle"
          >
            {{ showMeasureLabel ? `${formatMm(valueMm, spec.decimals)} мм` : '?' }}
          </text>
        </g>

        <!-- Неподвижная губка (верхняя для внутренних, нижняя для наружных) + штанга -->
        <path
          class="metal-body"
          :d="`
            M ${OVERVIEW_JAW_X0} 10
            L ${OVERVIEW_JAW_X0 - 10} 26
            L ${OVERVIEW_JAW_X0 - 18} 48
            L ${OVERVIEW_JAW_X0 - 30} 52
            L ${OVERVIEW_JAW_X0 - 30} 118
            L ${OVERVIEW_JAW_X0 - 14} 152
            L ${OVERVIEW_JAW_X0} 152
            L ${OVERVIEW_JAW_X0} 88
            L ${overviewBeamEndX} 88
            L ${overviewBeamEndX} 52
            L ${OVERVIEW_JAW_X0} 52
            Z
          `"
        />

        <!-- Основная шкала на штанге (общий вид) -->
        <g class="ticks">
          <template v-for="t in overviewMainTicks" :key="t.mm">
            <line
              :x1="t.x"
              :x2="t.x"
              :y1="t.kind === 'cm' ? 66 : t.kind === 'half' ? 71 : 75"
              y2="84"
              :class="t.kind === 'cm' ? 'tick-major' : 'tick-minor'"
            />
            <text
              v-if="t.kind === 'cm' && t.mm <= 140 && t.mm % 20 === 0"
              class="overview-label"
              :x="t.x"
              y="62"
              text-anchor="middle"
            >
              {{ t.mm }}
            </text>
          </template>
        </g>

        <!-- Подвижная рамка с губками и окном нониуса -->
        <g class="slider-group">
          <!-- Стопорный винт сверху -->
          <rect
            class="metal-dark"
            :x="overviewFrameLeftX + (overviewFrameRightX - overviewFrameLeftX) * 0.52 - 5"
            y="36"
            width="10"
            height="10"
            rx="1.5"
          />
          <rect
            class="metal-accent"
            :x="overviewFrameLeftX + (overviewFrameRightX - overviewFrameLeftX) * 0.52 - 8"
            y="30"
            width="16"
            height="7"
            rx="2"
          />

          <!-- Верхняя и нижняя подвижные губки + корпус рамки с прорезью окна (evenodd) -->
          <path
            class="metal-slider"
            fill-rule="evenodd"
            :d="`
              M ${overviewJawX} 10
              L ${overviewJawX + 10} 26
              L ${overviewJawX + 18} 46
              L ${overviewFrameRightX} 46
              L ${overviewFrameRightX} 96
              L ${overviewJawX + 22} 96
              L ${overviewJawX + 22} 118
              L ${overviewJawX + 12} 152
              L ${overviewJawX} 152
              L ${overviewJawX} 52
              Z
              M ${overviewFrameLeftX} 52
              L ${overviewFrameRightX - 4} 52
              L ${overviewFrameRightX - 4} 84
              L ${overviewFrameLeftX} 84
              Z
            `"
          />

          <!-- Скошенная площадка нониуса -->
          <rect
            class="vernier-plate"
            :x="overviewFrameLeftX"
            y="84"
            :width="overviewFrameRightX - overviewFrameLeftX"
            height="13"
          />
          <line
            v-for="t in overviewVernierTicks"
            :key="t.i"
            class="tick-minor"
            :x1="t.x"
            :x2="t.x"
            y1="84"
            :y2="t.major ? 93 : 90"
          />
        </g>

        <!-- Зона лупы: показывает, какой участок увеличен ниже -->
        <rect
          class="loupe-box"
          :x="Math.max(4, overviewFrameLeftX - 8)"
          y="46"
          :width="overviewFrameRightX - overviewFrameLeftX + 16"
          height="56"
          rx="4"
        />
      </svg>
    </figure>

    <!-- Крупный фрагмент шкалы у нулевой риски нониуса -->
    <figure class="panel detail-panel">
      <figcaption class="panel-caption">
        <span>Крупный план — нониус {{ precision.replace('.', ',') }} мм ({{ geo.divisions }} дел. на {{ geo.lengthMm }} мм)</span>
        <span v-if="interactive" class="hint">Стрелки ←/→ или свайп</span>
      </figcaption>
      <div
        class="detail-focus"
        :tabindex="interactive ? 0 : undefined"
        :role="interactive ? 'slider' : undefined"
        :aria-label="interactive ? `Штангенциркуль ${precision.replace('.', ',')} мм` : undefined"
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
          :aria-label="`Увеличенная шкала штангенциркуля с нониусом ${precision.replace('.', ',')} мм`"
          @pointerdown="onPointerDown($event, 'detail')"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointercancel="onPointerUp"
        >
          <defs>
            <clipPath :id="detailClipId">
              <rect x="0" y="0" :width="DETAIL_WIDTH" :height="DETAIL_HEIGHT" />
            </clipPath>
          </defs>

          <g :clip-path="`url(#${detailClipId})`">
            <!-- Фон окна -->
            <rect class="stage-bg" x="0" y="0" :width="DETAIL_WIDTH" :height="DETAIL_HEIGHT" />

            <!-- Штанга (основная шкала) -->
            <rect
              class="metal-beam"
              :x="detailBeamLeftX"
              y="18"
              :width="Math.max(0, detailBeamRightX - detailBeamLeftX)"
              height="108"
            />
            <line
              class="beam-edge"
              :x1="detailBeamLeftX"
              y1="18"
              :x2="detailBeamRightX"
              y2="18"
            />
            <line
              class="beam-edge"
              :x1="detailBeamLeftX"
              y1="126"
              :x2="detailBeamRightX"
              y2="126"
            />

            <!-- Подвижная рамка и скос нониуса (левый край строго на -5 мм от нуля!) -->
            <path
              class="metal-slider"
              :d="`
                M ${detailFrameLeftX} ${JOINT_Y}
                L ${detailFrameRightX} ${JOINT_Y}
                L ${detailFrameRightX} 192
                L ${detailFrameLeftX} 192
                Z
              `"
            />
            <!-- Тёмный фасонный край слева от рамки, чтобы отступ -5 мм читался отчётливо -->
            <line
              class="frame-edge-line"
              :x1="detailFrameLeftX"
              :y1="JOINT_Y"
              :x2="detailFrameLeftX"
              y2="192"
            />
            <!-- Граница скоса нониуса -->
            <rect
              class="vernier-bevel"
              :x="detailFrameLeftX"
              :y="JOINT_Y"
              :width="Math.max(0, detailFrameRightX - detailFrameLeftX)"
              height="68"
            />
            <line
              class="joint-line"
              :x1="detailFrameLeftX"
              :y1="JOINT_Y"
              :x2="detailFrameRightX"
              :y2="JOINT_Y"
            />

            <!-- Подсветка совпавшей пары рисок в режиме «Учёба» -->
            <rect
              v-if="highlight"
              class="match-band"
              :x="detailMatchX - 5"
              y="40"
              width="10"
              height="112"
              rx="3"
            />

            <!-- Штрихи основной шкалы (идут точно до JOINT_Y) -->
            <g>
              <template v-for="t in detailMainTicks" :key="t.mm">
                <line
                  :x1="t.x"
                  :x2="t.x"
                  :y1="t.kind === 'cm' ? 44 : t.kind === 'half' ? 56 : 66"
                  :y2="JOINT_Y"
                  :class="[
                    t.kind === 'cm' ? 'tick-cm' : 'tick-mm',
                    { 'is-whole': highlight && t.isWhole, 'is-match': highlight && t.isMatch },
                  ]"
                />
                <text
                  v-if="t.kind === 'cm'"
                  class="scale-number"
                  :class="{ 'is-whole-text': highlight && t.isWhole }"
                  :x="t.x"
                  y="38"
                  text-anchor="middle"
                >
                  {{ t.mm }}
                </text>
              </template>
            </g>

            <!-- Штрихи нониуса (начинаются точно от JOINT_Y) -->
            <g>
              <template v-for="t in detailVernierTicks" :key="t.i">
                <line
                  :x1="t.x"
                  :x2="t.x"
                  :y1="JOINT_Y"
                  :y2="t.long ? 138 : 126"
                  :class="[
                    t.long ? 'tick-vernier-major' : 'tick-vernier-minor',
                    {
                      'is-zero': highlight && t.isZero,
                      'is-match': highlight && t.isMatch,
                    },
                  ]"
                />
                <text
                  v-if="t.label !== null"
                  class="vernier-number"
                  :class="{
                    'is-zero-text': highlight && t.isZero,
                    'is-match-text': highlight && t.isMatch,
                  }"
                  :x="t.x"
                  y="156"
                  text-anchor="middle"
                >
                  {{ t.label }}
                </text>
              </template>
            </g>

            <!-- Подпись цены деления на корпусе рамки (как на реальном ШЦ) -->
            <text
              class="stamp-text"
              :x="detailFrameLeftX + 10"
              y="182"
            >
              {{ precision.replace('.', ',') }} мм
            </text>

            <!-- Маркеры в режиме «Учёба»: ноль нониуса и совпавшая риска -->
            <g v-if="highlight">
              <path
                class="marker-zero"
                :d="`M ${detailZeroX} 164 L ${detailZeroX - 5} 173 L ${detailZeroX + 5} 173 Z`"
              />
              <circle
                class="marker-match"
                :cx="detailMatchX"
                :cy="JOINT_Y"
                r="4"
              />
            </g>
          </g>
        </svg>
      </div>
    </figure>
  </div>
</template>

<style scoped lang="scss">
.caliper-view {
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

/* ---- Палитра инструмента исключительно через токены ---- */
.stage-bg {
  fill: var(--surface-page);
}

.metal-body,
.metal-beam {
  fill: var(--gray-100);
  stroke: var(--gray-500);
  stroke-width: 1.2;
}

.beam-edge {
  stroke: var(--gray-500);
  stroke-width: 1.2;
}

.metal-slider {
  fill: var(--gray-200);
  stroke: var(--gray-500);
  stroke-width: 1.2;
}

.vernier-plate,
.vernier-bevel {
  fill: var(--surface-card);
  stroke: var(--border-strong);
  stroke-width: 1;
}

.metal-dark {
  fill: var(--gray-400);
  stroke: var(--gray-500);
  stroke-width: 1;
}

.metal-accent {
  fill: var(--gray-300);
  stroke: var(--gray-500);
  stroke-width: 1;
}

.depth-rod {
  fill: var(--gray-300);
  stroke: var(--gray-500);
  stroke-width: 1;
}

.frame-edge-line {
  stroke: var(--text-default);
  stroke-width: 2;
}

.joint-line {
  stroke: var(--text-muted);
  stroke-width: 1.1;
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

/* ---- Штрихи и подписи ---- */
.tick-major {
  stroke: var(--text-strong);
  stroke-width: 1.1;
}

.tick-minor {
  stroke: var(--text-default);
  stroke-width: 0.75;
}

.overview-label {
  fill: var(--text-muted);
  font-family: var(--font-mono);
  font-size: 9px;
  font-weight: 600;
}

.tick-cm {
  stroke: var(--text-strong);
  stroke-width: 1.4;
}

.tick-mm {
  stroke: var(--text-default);
  stroke-width: 1.1;
}

.tick-vernier-major {
  stroke: var(--text-strong);
  stroke-width: 1.35;
}

.tick-vernier-minor {
  stroke: var(--text-default);
  stroke-width: 1.1;
}

.scale-number {
  fill: var(--text-strong);
  font-family: var(--font-mono);
  font-size: 14px;
  font-weight: 700;
}

.vernier-number {
  fill: var(--text-strong);
  font-family: var(--font-mono);
  font-size: 13px;
  font-weight: 700;
}

.stamp-text {
  fill: var(--text-muted);
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 600;
}

/* ---- Подсветка в режиме «Учёба» ---- */
.match-band {
  fill: var(--success-soft);
}

.is-whole,
.is-zero {
  stroke: var(--brand);
  stroke-width: 2.2;
}

.is-match {
  stroke: var(--success);
  stroke-width: 2.2;
}

.is-whole-text,
.is-zero-text {
  fill: var(--brand);
}

.is-match-text {
  fill: var(--success);
}

.marker-zero {
  fill: var(--brand);
}

.marker-match {
  fill: none;
  stroke: var(--success);
  stroke-width: 1.8;
}
</style>
