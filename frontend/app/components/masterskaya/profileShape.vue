<script setup lang="ts">
import { buildProfileGeometry, type DriveGroup, type DriveProfileId } from '~/utils/drive-profiles'

/**
 * Точный SVG-контур профиля крепежа: в режиме карточки — условная иконка,
 * в режиме 1:1 — натуральный размер в CSS-пикселях (1 единица SVG = 1 px).
 */
const props = withDefaults(defineProps<{
  profileId: DriveProfileId
  group: DriveGroup
  sizePx: number
  innerRatio?: number
  realScale?: boolean
  canvasWidth?: number
}>(), {
  innerRatio: undefined,
  realScale: false,
  canvasWidth: 280,
})

const geom = computed(() => buildProfileGeometry(props.profileId, props.sizePx, props.innerRatio))
const canvasHeight = computed(() => Math.max(150, Math.ceil(geom.value.height) + 48))
const isHorizontalSpan = computed(() => props.profileId === 'hex-internal' || props.profileId === 'hex-6' || props.profileId === 'square')
</script>

<template>
  <svg
    v-if="!realScale"
    class="thumb"
    viewBox="-36 -36 72 72"
    width="64"
    height="64"
    aria-hidden="true"
  >
    <!-- Внутренний шлиц: контур шляпки винта и углубление внутри -->
    <template v-if="group === 'internal'">
      <circle r="31" class="head-outer" />
      <path :d="geom.path" class="recess" />
      <circle v-if="geom.pinRadius" :r="geom.pinRadius" class="pin" />
      <line
        v-for="(tick, idx) in geom.ticks"
        :key="idx"
        :x1="tick.x1"
        :y1="tick.y1"
        :x2="tick.x2"
        :y2="tick.y2"
        class="pz-tick"
      />
    </template>

    <!-- Наружная головка / посадочный квадрат -->
    <template v-else>
      <circle v-if="profileId === 'e-torx'" r="31" class="flange" />
      <path :d="geom.path" class="head-solid" />
      <circle
        v-if="profileId === 'hex-6' || profileId === 'hex-12'"
        :r="geom.outerRadius * 0.62"
        class="head-chamfer"
      />
      <circle
        v-else-if="profileId === 'square'"
        :r="geom.width * 0.14"
        class="head-chamfer"
      />
    </template>
  </svg>

  <svg
    v-else
    class="scale-svg"
    :width="canvasWidth"
    :height="canvasHeight"
    aria-hidden="true"
  >
    <g :transform="`translate(${canvasWidth / 2} ${canvasHeight / 2})`">
      <!-- Осевые линии помогают совместить центр детали с контуром -->
      <line :x1="-canvasWidth / 2 + 12" :x2="canvasWidth / 2 - 12" y1="0" y2="0" class="axis" />
      <line x1="0" x2="0" :y1="-canvasHeight / 2 + 12" :y2="canvasHeight / 2 - 12" class="axis" />

      <!-- Границы измеряемого размера: для шестигранника и квадрата — по горизонтали (s), для звёзд — по вершинам -->
      <template v-if="isHorizontalSpan">
        <line :x1="-geom.width / 2" :x2="-geom.width / 2" :y1="-geom.height / 2 - 12" :y2="geom.height / 2 + 12" class="guide" />
        <line :x1="geom.width / 2" :x2="geom.width / 2" :y1="-geom.height / 2 - 12" :y2="geom.height / 2 + 12" class="guide" />
      </template>
      <template v-else>
        <line :x1="-geom.width / 2 - 12" :x2="geom.width / 2 + 12" :y1="-geom.height / 2" :y2="-geom.height / 2" class="guide" />
        <line :x1="-geom.width / 2 - 12" :x2="geom.width / 2 + 12" :y1="geom.height / 2" :y2="geom.height / 2" class="guide" />
      </template>

      <path :d="geom.path" class="contour" />
      <circle v-if="geom.pinRadius" :r="geom.pinRadius" class="contour-pin" />
    </g>
  </svg>
</template>

<style scoped>
.thumb {
  display: block;
  flex-shrink: 0;
}

.head-outer {
  fill: var(--surface-sunken);
  stroke: var(--border-strong);
  stroke-width: 1.75;
}

.recess {
  fill: var(--text-strong);
  stroke: var(--text-strong);
  stroke-linejoin: round;
  stroke-width: 1;
}

.pin {
  fill: var(--surface-card);
  stroke: var(--text-strong);
  stroke-width: 1.5;
}

.pz-tick {
  stroke: var(--text-strong);
  stroke-linecap: round;
  stroke-width: 2.2;
}

.flange {
  fill: var(--surface-sunken);
  stroke: var(--border-default);
  stroke-dasharray: 3 2;
  stroke-width: 1.5;
}

.head-solid {
  fill: var(--brand-soft);
  stroke: var(--text-strong);
  stroke-linejoin: round;
  stroke-width: 2;
}

.head-chamfer {
  fill: none;
  stroke: var(--border-strong);
  stroke-width: 1.25;
}

.scale-svg {
  display: block;
  margin: 0 auto;
}

.axis {
  stroke: var(--border-subtle);
  stroke-dasharray: 3 3;
  stroke-width: 1;
}

.guide {
  stroke: var(--border-strong);
  stroke-dasharray: 4 3;
  stroke-width: 1;
}

.contour {
  fill: var(--brand-soft);
  stroke: var(--brand);
  stroke-linejoin: round;
  stroke-width: 1.5;
}

.contour-pin {
  fill: var(--surface-sunken);
  stroke: var(--brand);
  stroke-width: 1.5;
}
</style>
