<script setup lang="ts">
import { bayMetres, liftDrawing, type BaySize, type LiftKind, type LiftSpecs } from '~/utils/lift-bay'

const props = defineProps<{ bay: BaySize | null, car: BaySize, kind: LiftKind, specs?: LiftSpecs }>()
const posts = computed(() => props.kind === 'posts')
const lift = computed(() => liftDrawing(props.kind, props.specs))
const roof = computed(() => lift.value.rise + props.car.height)
const front = computed(() => Math.max(props.bay?.height ?? 0, roof.value, lift.value.height))
const depth = computed(() => Math.max(props.bay?.length ?? 0, props.car.length, lift.value.length))
// Одинаковый viewBox сохраняет масштаб между проекциями даже при выходе за стены.
const frame = computed(() => {
  const w = Math.max(props.bay?.width ?? 0, props.car.width, lift.value.width)
  const h = Math.max(front.value, depth.value)
  return `${-w / 2} ${-h / 2} ${w} ${h}`
})
const wide = computed(() => props.bay && lift.value.width > props.bay.width)
const tall = computed(() => props.bay && lift.value.height > props.bay.height)
const long = computed(() => props.bay && lift.value.length > props.bay.length)
const carWide = computed(() => props.bay && props.car.width > props.bay.width)
const carTall = computed(() => props.bay && roof.value > props.bay.height)
const carLong = computed(() => props.bay && props.car.length > props.bay.length)
const estimates = computed(() => {
  const values = []
  const s = props.specs
  if (!s?.rise) values.push('подъём')
  if (posts.value && !s?.height) values.push('высота стоек')
  if (!s?.width && (posts.value || !s?.track || !s.between)) values.push('ширина')
  if (!s?.length && (posts.value || !s?.ramps)) values.push('длина')
  return values.join(', ')
})
const mm = (value: number) => bayMetres(value) + ' м'
</script>

<template>
  <div class="scheme">
    <div class="views">
      <figure>
        <figcaption>Спереди</figcaption>
        <svg :viewBox="frame" aria-hidden="true">
          <g :transform="`translate(0 ${front / 2})`">
            <rect v-if="bay" class="room" :x="-bay.width / 2" :y="-bay.height" :width="bay.width" :height="bay.height" />
            <g v-for="sign in [-1, 1]" :key="sign" :transform="`scale(${sign} 1)`" class="steel" :class="{ clash: wide || tall }">
              <template v-if="posts">
                <rect :x="lift.gap / 2" :y="-lift.height" :width="(lift.width - lift.gap) / 2" :height="lift.height" />
                <line :y1="-lift.rise" :x2="lift.gap / 2" :y2="-lift.rise" />
              </template>
              <template v-else>
                <line :x1="lift.gap / 2" :x2="lift.width / 2" :y2="-lift.rise" />
                <line :x1="lift.width / 2" :x2="lift.gap / 2" :y2="-lift.rise" />
                <line :x1="lift.gap / 2" :x2="lift.width / 2" :y1="-lift.rise" :y2="-lift.rise" />
              </template>
            </g>
            <g class="vehicle" :class="{ clash: carTall || carWide }" :transform="`translate(0 ${-roof}) scale(${car.width / 100} ${car.height / 100})`">
              <rect x="-46" y="74" width="13" height="26" rx="3" />
              <rect x="33" y="74" width="13" height="26" rx="3" />
              <path d="M-50 80 V54 Q-50 48 -42 43 L-33 8 Q-31 0 -24 0 H24 Q31 0 33 8 L42 43 Q50 48 50 54 V80 Q50 86 44 86 H-44 Q-50 86 -50 80Z" />
              <path class="glass" d="M-36 40 L-28 8 H28 L36 40Z M-44 56 H-23 L-20 65 H-44Z M44 56 H23 L20 65 H44Z" />
              <path d="M-14 73 H14" />
            </g>
            <line v-if="bay" class="ceiling" :x1="-bay.width / 2" :x2="bay.width / 2" :y1="-bay.height" :y2="-bay.height" />
          </g>
        </svg>
        <p v-if="bay">Потолок {{ mm(bay.height) }}</p>
        <p :class="{ bad: carTall }">Крыша {{ mm(roof) }}</p>
        <p v-if="posts" :class="{ bad: tall }">Стойки {{ mm(lift.height) }}</p>
      </figure>
      <figure>
        <figcaption>Сверху</figcaption>
        <svg :viewBox="frame" aria-hidden="true">
          <rect v-if="bay" class="room" :x="-bay.width / 2" :y="-bay.length / 2" :width="bay.width" :height="bay.length" />
          <g v-for="sign in [-1, 1]" :key="sign" :transform="`scale(${sign} 1)`" class="steel" :class="{ clash: wide || long }">
            <rect :x="lift.gap / 2" :y="-lift.length / 2" :width="(lift.width - lift.gap) / 2" :height="lift.length" />
            <path v-if="posts" :d="`M0 ${-car.length / 5} L${lift.gap / 2} 0 L0 ${car.length / 5}`" fill="none" />
          </g>
          <g class="vehicle" :class="{ clash: carWide || carLong }" :transform="`scale(${car.width / 100} ${car.length / 200})`">
            <rect x="-50" y="-100" width="100" height="200" rx="18" />
            <path class="glass" d="M-43 -53 Q0 -67 43 -53 L34 -22 H-34Z M-34 47 H34 L42 73 Q0 83 -42 73Z M-44 -42 L-37 -19 V41 L-44 60Z M44 -42 L37 -19 V41 L44 60Z" />
          </g>
        </svg>
        <p v-if="bay">Бокс {{ bayMetres(bay.width) }} × {{ mm(bay.length) }}</p>
        <p :class="{ bad: wide || long }">{{ posts ? 'Основания' : 'Трапы' }} {{ bayMetres(lift.width) }} × {{ mm(lift.length) }}</p>
      </figure>
    </div>
    <div aria-live="polite">
      <p v-if="carTall && bay" class="bad">Крыша выше потолка на {{ mm(roof - bay.height) }}.</p>
      <p v-if="tall" class="bad">{{ posts ? 'Стойки выше потолка.' : 'Трапы выше потолка.' }}</p>
      <p v-if="wide" class="bad">Подъёмник шире бокса.</p>
      <p v-if="long" class="bad">Подъёмник длиннее бокса.</p>
      <p v-if="carWide" class="bad">Машина шире бокса.</p>
      <p v-if="carLong" class="bad">Машина длиннее бокса.</p>
      <p v-if="bay && !carTall && !tall && !wide && !long && !carWide && !carLong">
        На схеме всё помещается. До потолка от крыши {{ mm(bay.height - roof) }}.
      </p>
    </div>
    <p class="note">
      Подъём {{ mm(lift.rise) }}.
      <span v-if="estimates">Ориентир — {{ estimates }}.</span>
    </p>
  </div>
</template>

<style scoped>
.views {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-3);
  margin-block: var(--space-3);
}

figure {
  margin: 0;
  text-align: center;
  font-size: var(--text-sm);
}

figcaption, .bad {
  font-weight: 700;
}

svg {
  display: block;
  width: 100%;
  height: 240px;
  padding: var(--space-3);
  margin-block: var(--space-2);
  background: var(--surface-card);
  border-radius: var(--radius-sm);
}

svg * {
  vector-effect: non-scaling-stroke;
}

.room, .ceiling {
  stroke: var(--text-strong);
  stroke-width: 2;
  fill: var(--surface-hover);
}

.ceiling {
  stroke-dasharray: 6 3;
}

.steel {
  fill: var(--text-muted);
  stroke: var(--text-muted);
  stroke-width: 3;
}

.vehicle {
  fill: var(--brand-soft);
  fill-opacity: .84;
  stroke: var(--brand);
  stroke-width: 2;
}

.glass {
  fill: var(--brand);
}

.clash {
  fill: var(--danger-soft);
  stroke: var(--danger);
}

.clash .glass {
  fill: var(--danger);
}

.bad {
  color: var(--danger-soft-text);
}

p {
  margin: 0;
}

.note {
  margin-top: var(--space-2);
  font-size: var(--text-sm);
  color: var(--text-muted);
}
</style>
