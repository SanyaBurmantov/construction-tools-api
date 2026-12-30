<script setup lang="ts">
import { GAUGE_SCALE, gaugeCard } from '~/utils/screen-gauge'

/** Настройка масштаба экрана по банковской карте. */
defineProps<{ scaleChanged: boolean }>()
defineEmits<{ done: [] }>()
const scale = defineModel<number>('scale', { required: true })

const field = ref<HTMLElement | null>(null)
const width = useElementWidth(field, 300)
const card = computed(() => gaugeCard(scale.value, width.value - 6))
const shift = (delta: number) => { scale.value = +(scale.value + delta).toFixed(2) }
</script>

<template>
  <div class="calibration">
    <h2>Настройка по банковской карте</h2>
    <p v-if="scaleChanged" role="alert">Масштаб экрана изменился. Откалибруйте его заново.</p>
    <p>Положите карту {{ card.portrait ? 'вертикально' : 'горизонтально' }}. Ползунком и кнопками совместите контур с её краями.</p>
    <div class="controls">
      <UiButton variant="secondary" aria-label="Уменьшить карту" :disabled="scale <= GAUGE_SCALE.min" @click="shift(-GAUGE_SCALE.step)">−</UiButton>
      <input v-model.number="scale" type="range" v-bind="GAUGE_SCALE" aria-label="Размер карты" :aria-valuetext="`${scale.toLocaleString('ru-RU')} пикселя на миллиметр`">
      <UiButton variant="secondary" aria-label="Увеличить карту" :disabled="scale >= GAUGE_SCALE.max" @click="shift(GAUGE_SCALE.step)">+</UiButton>
    </div>
    <div ref="field" class="field">
      <div v-if="card.fits" class="bank-card" :style="{ width: card.width + 'px', height: card.height + 'px' }" aria-hidden="true">
        <strong>ID-1</strong>
        <span>{{ card.portrait ? '53,98' : '85,60' }} мм</span>
      </div>
      <p v-else role="alert">Карта не помещается. Уменьшите контур или поверните телефон.</p>
    </div>
    <UiButton block :disabled="!card.fits" @click="$emit('done')">Размер совпал</UiButton>
  </div>
</template>

<style scoped lang="scss" src="~/assets/scss/screen-tool.scss"></style>
<style scoped lang="scss">
.calibration {
  display: grid;
  gap: var(--space-3);
  grid-template-columns: minmax(0, 1fr);
}

h2,
p {
  margin: 0;
}

input[type='range'] {
  width: 100%;
  height: var(--space-12);
  margin: 0;
  accent-color: var(--brand);
  touch-action: pan-y;
}

.bank-card {
  display: grid;
  align-content: center;
  justify-items: center;
  margin: 3px auto;
  outline: 2px solid var(--brand);
  border-radius: var(--radius-md);
  background: var(--brand-soft);
  color: var(--brand-soft-text);
  font-size: var(--text-sm);
}
</style>
