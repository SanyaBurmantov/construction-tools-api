<script setup lang="ts">
import { rulerMarks } from '~/utils/screen-gauge'

usePageSeo({
  title: 'Линейка онлайн в реальном размере — см и мм на экране',
  description: 'Линейка на экране телефона или монитора в сантиметрах и миллиметрах. Настройте масштаб по банковской карте, и деления совпадут с настоящими. Бесплатно.',
  path: '/masterskaya/lineika',
})

const PAD = 12 // Чтобы ноль и его подпись не срезало краем.
const VERTICAL_MM = 200

const { scale, calibrated, scaleChanged, zoomed, calibrate } = useScreenScale()
const tuning = ref(false)
const vertical = ref(false)
const field = ref<HTMLElement | null>(null)
const width = useElementWidth(field, 300)
const length = computed(() => vertical.value ? VERTICAL_MM * scale.value : width.value - 2 * PAD)
const marks = computed(() => rulerMarks(length.value, scale.value))

// На узком экране поперёк помещается 5–6 см, вдоль — вдвое больше.
onMounted(() => { vertical.value = window.matchMedia('(max-width: 600px)').matches })

function finish() {
  calibrate()
  tuning.value = false
}
</script>

<template>
  <div class="calc-page">
    <UiBreadcrumbs :items="[{ label: 'Главная', to: '/' }, { label: 'Мастерская', to: '/masterskaya' }, { label: 'Линейка онлайн' }]" />
    <header>
      <h1>Линейка онлайн</h1>
      <p>Приложите предмет к экрану и прочитайте размер в сантиметрах и миллиметрах.</p>
    </header>

    <section class="card tool">
      <p v-if="zoomed" role="alert">Верните масштаб страницы к 100 %, чтобы размеры на экране совпадали с реальными.</p>
      <MasterskayaScreenCalibration v-else-if="tuning" v-model:scale="scale" :scale-changed="scaleChanged" @done="finish" />
      <template v-else>
        <div v-if="!calibrated" class="warning">
          <p><strong>Масштаб пока приблизительный.</strong> У каждого экрана он свой: приложите банковскую карту, и линейка станет точной.</p>
          <UiButton @click="tuning = true">Настроить по карте</UiButton>
        </div>
        <div class="modes" role="group" aria-label="Положение линейки">
          <UiButton :variant="vertical ? 'secondary' : 'primary'" :aria-pressed="!vertical" @click="vertical = false">Поперёк экрана</UiButton>
          <UiButton :variant="vertical ? 'primary' : 'secondary'" :aria-pressed="vertical" @click="vertical = true">Вдоль экрана</UiButton>
        </div>
      </template>

      <div v-show="!zoomed && !tuning" ref="field" class="field">
        <svg width="100%" :height="vertical ? length + 2 * PAD : 120" role="img" aria-label="Линейка с миллиметровыми делениями">
          <g v-if="vertical" :transform="`translate(0 ${PAD})`">
            <line v-for="mark in marks" :key="mark.mm" :y1="mark.at" :y2="mark.at" :x2="mark.size" />
            <text v-for="mark in marks.filter(item => item.mm % 10 === 0)" :key="mark.mm" x="42" :y="mark.at" dominant-baseline="central">{{ mark.mm / 10 }}</text>
          </g>
          <g v-else :transform="`translate(${PAD} 0)`">
            <line v-for="mark in marks" :key="mark.mm" :x1="mark.at" :x2="mark.at" :y2="mark.size" />
            <text v-for="mark in marks.filter(item => item.mm % 10 === 0)" :key="mark.mm" :x="mark.at" y="52" text-anchor="middle">{{ mark.mm / 10 }}</text>
          </g>
        </svg>
      </div>

      <template v-if="!zoomed && !tuning">
        <p class="note">Цифры — сантиметры, мелкие деления — миллиметры. Начало предмета совмещайте с нулевым штрихом, а не с краем экрана.</p>
        <UiButton v-if="calibrated" variant="ghost" @click="tuning = true">Настроить заново</UiButton>
      </template>
    </section>

    <section class="card text">
      <h2>Как получить реальный размер на экране</h2>
      <p>Браузер не знает настоящих размеров экрана, поэтому сантиметр на разных телефонах и мониторах получается разным. Банковская карта везде одинакова: 85,60 × 53,98 мм по ISO/IEC 7810. Совместите с ней контур один раз, и сайт запомнит масштаб в этом браузере.</p>
      <ul>
        <li>Сменили монитор или масштаб в браузере — настройте линейку заново.</li>
        <li>Смотрите на деление прямо, а не сбоку: толщина стекла сдвигает отсчёт.</li>
        <li>Предмет длиннее экрана измерьте рулеткой: перекладывание по частям копит ошибку.</li>
      </ul>
      <h2>Когда линейки мало</h2>
      <p>Для болта важнее диаметр и шаг резьбы. Их покажет <NuxtLink to="/masterskaya/kalibr">экранный калибр</NuxtLink>, он работает с той же настройкой. Десятые и сотые доли миллиметра меряют штангенциркулем и микрометром — читать их шкалы учит <NuxtLink to="/masterskaya/shtangencirkul">тренажёр</NuxtLink>.</p>
    </section>
  </div>
</template>

<style scoped lang="scss" src="~/assets/scss/calculator.scss"></style>
<style scoped lang="scss" src="~/assets/scss/screen-tool.scss"></style>
<style scoped lang="scss">
svg {
  display: block;
}

line {
  stroke: var(--text-strong);
}

text {
  fill: var(--text-strong);
  font-size: var(--text-sm);
  font-weight: 700;
}

.warning {
  display: grid;
  justify-items: start;
  gap: var(--space-3);
}

.text ul {
  padding-left: var(--space-5);
  margin-bottom: var(--space-4);
}
</style>
