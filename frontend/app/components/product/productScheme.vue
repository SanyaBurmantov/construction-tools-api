<script setup lang="ts">
/** Чертёж инструмента вместо фото; размеры — этого товара, из его названия. */
const props = defineProps<{ name: string }>()

const scheme = computed(() => productScheme(props.name))
const [x, y, width, height] = SCHEME_VIEW_BOX.split(' ')
</script>

<template>
  <svg v-if="scheme" class="scheme" :viewBox="SCHEME_VIEW_BOX" role="img" :aria-label="`Схема: ${name}`">
    <image :href="scheme.src" :x="x" :y="y" :width="width" :height="height" />
    <g v-for="mark in scheme.marks" :key="mark.key">
      <path v-if="mark.d" :d="mark.d" />
      <text :x="mark.x" :y="mark.y" :text-anchor="mark.anchor">{{ mark.text }}</text>
    </g>
  </svg>
</template>

<style scoped>
/* Цвета — как у самих чертежей (scripts/draw-schemes.py), а не у темы сайта. */
.scheme path {
  fill: none;
  stroke: #2563eb;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2.5;
}

.scheme text {
  fill: #2563eb;
  font-family: Arial, sans-serif;
  font-size: 30px;
  font-weight: 700;
}
</style>
