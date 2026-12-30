<script setup lang="ts">
import type { CatalogProduct } from '~/composables/useProductActions'
import { TORQUE_UNITS, type TorqueUnit, convertTorque, fitsRange, wrenchRange, wrenchSetting } from '~/utils/torque'

usePageSeo({
  title: 'Момент затяжки с насадкой: калькулятор динамометрического ключа',
  description: 'Сколько выставить на динамометрическом ключе с рожковой насадкой или удлинителем вбок. Перевод Н·м, кгс·м, lb-ft и lb-in. Формула и схема плеча.',
  path: '/masterskaya/moment',
})

const { apiBase } = useSite()
const torque = ref('120')
const unit = ref<TorqueUnit>('nm')
const length = ref('400')
const extension = ref('50')
const angle = ref(0)

const number = (value: string) => Number(value.replace(',', '.'))
const show = (value: number) => value.toLocaleString('ru-RU', { maximumFractionDigits: value < 20 ? 2 : 1 })
const units = Object.entries(TORQUE_UNITS).map(([value, { label }]) => ({ value, label }))
const setting = computed(() => wrenchSetting(number(torque.value), number(length.value), number(extension.value), angle.value))
const others = computed(() => setting.value === null ? [] : units
  .filter(({ value }) => value !== unit.value)
  .map(({ value, label }) => `${show(convertTorque(setting.value!, unit.value, value as TorqueUnit))} ${label}`))
const effect = computed(() => {
  const change = setting.value! / number(torque.value) - 1
  if (Math.abs(change) < 0.005) return 'Насадка почти не меняет плечо: выставляйте то, что в инструкции.'
  return change < 0
    ? 'Насадка удлиняет плечо, поэтому на шкале — меньше, чем в инструкции.'
    : 'Насадка укорачивает плечо, поэтому на шкале — больше, чем в инструкции.'
})

/** Схема: ключ слева направо, насадка поворачивается вокруг квадрата. */
const tip = computed(() => {
  const radians = angle.value * Math.PI / 180
  return { x: 230 + 70 * Math.cos(radians), y: 100 - 70 * Math.sin(radians) }
})

const wrenches = ref<CatalogProduct[]>([])
onMounted(async () => {
  try {
    const found = await $fetch<{ data: CatalogProduct[] }>(`${apiBase}/products`, {
      params: { categorySlug: 'dinamometricheskie-klyuchi', limit: 100 },
    })
    wrenches.value = found.data.filter(product => product.stockStatus === 'in_stock')
  } catch {
    // Без списка ключей калькулятор работает как раньше.
  }
})
const suitable = computed(() => {
  if (setting.value === null) return []
  const nm = convertTorque(setting.value, unit.value, 'nm')
  return wrenches.value.filter((product) => {
    const range = wrenchRange(product.name)
    return range && fitsRange(nm, range)
  }).slice(0, 4)
})
</script>

<template>
  <div class="torque">
    <UiBreadcrumbs :items="[{ label: 'Главная', to: '/' }, { label: 'Мастерская', to: '/masterskaya' }, { label: 'Момент с насадкой' }]" />
    <header>
      <h1>Момент затяжки с насадкой на ключ</h1>
      <p>Рожковая насадка вбок меняет плечо динамометрического ключа. Если выставить момент из инструкции, гайка окажется перетянута или недотянута.</p>
    </header>

    <div class="layout">
      <form class="card" novalidate @submit.prevent>
        <div class="pair">
          <UiField label="Момент по инструкции" for="torque"><UiInput id="torque" v-model="torque" inputmode="decimal" /></UiField>
          <UiField label="Единица" for="torque-unit"><UiSelect id="torque-unit" v-model="unit" :options="units" /></UiField>
        </div>
        <UiField label="Длина ключа L, мм" hint="От середины рукоятки, где держите рукой, до центра квадрата." for="wrench-length">
          <UiInput id="wrench-length" v-model="length" inputmode="decimal" />
        </UiField>
        <UiField label="Длина насадки E, мм" hint="От центра квадрата до центра гайки." for="extension-length">
          <UiInput id="extension-length" v-model="extension" inputmode="decimal" />
        </UiField>
        <label class="angle">
          <span>Угол насадки: <strong>{{ angle }}°</strong></span>
          <input v-model.number="angle" type="range" min="0" max="180" step="5">
          <small>0° — продолжает ключ, 90° — вбок, 180° — назад, к рукоятке</small>
        </label>
      </form>

      <section class="card" aria-live="polite">
        <svg viewBox="0 0 320 190" role="img" :aria-label="`Насадка под углом ${angle}° к ключу`">
          <line x1="20" y1="100" x2="230" y2="100" class="wrench" />
          <line x1="20" y1="100" x2="80" y2="100" class="grip" />
          <line x1="230" y1="100" :x2="tip.x" :y2="tip.y" class="extension" />
          <rect x="222" y="92" width="16" height="16" class="square" />
          <circle :cx="tip.x" :cy="tip.y" r="13" class="nut" />
          <path d="M50 126v14M230 116v24M50 134h180" class="size" />
          <text x="140" y="154">L</text>
          <text :x="(230 + tip.x) / 2 + 14" :y="(100 + tip.y) / 2 + 22">E</text>
        </svg>
        <template v-if="setting !== null">
          <p class="answer">Выставить на ключе <strong>{{ show(setting) }} {{ TORQUE_UNITS[unit].label }}</strong></p>
          <p>{{ effect }}</p>
          <p class="muted">Это же: {{ others.join(', ') }}.</p>
        </template>
        <UiAlert v-else tone="warning">Проверьте числа: момент и длины больше нуля, насадка короче ключа.</UiAlert>
      </section>
    </div>

    <section v-if="suitable.length">
      <h2>Ключи под этот момент в наличии</h2>
      <div class="products">
        <ProductCatalogCard v-for="product in suitable" :key="product.id" :product="product" compact />
      </div>
    </section>

    <MasterskayaShopLinks
      title="Ключи и насадки в каталоге"
      :links="[
        { to: '/catalog/dinamometricheskie-klyuchi', label: 'Динамометрические ключи' },
        { to: '/catalog/dinamometricheskie-nasadki', label: 'Насадки для ключа' },
        { to: '/catalog/dinamometricheskie-adaptery', label: 'Электронные адаптеры' },
        { to: '/catalog/torcevye-golovki', label: 'Торцевые головки' },
      ]"
    />

    <section class="notes">
      <h2>Как считается</h2>
      <p>Шкала = M × L ÷ (L + E × cos α). M — момент по инструкции, L — длина ключа, E — длина насадки, α — угол между ними.</p>
      <ul>
        <li>Прямой удлинитель между ключом и головкой плечо не меняет: пересчёт не нужен.</li>
        <li>Держите ключ за середину рукоятки. Взялись ближе или дальше — плечо уже другое.</li>
        <li>Если в инструкции к машине момент указан уже для насадки, пересчитывать его второй раз нельзя.</li>
      </ul>
      <p>Подробнее — в статье <NuxtLink to="/stati/kak-polzovatsya-dinamometricheskim-klyuchom">как пользоваться динамометрическим ключом</NuxtLink> и в таблице <NuxtLink to="/spravochnik/klassy-prochnosti-boltov-i-gaek">моментов затяжки по классу прочности</NuxtLink>.</p>
    </section>
  </div>
</template>

<style scoped lang="scss">
.torque,
.notes {
  display: grid;
  gap: var(--space-5);
  grid-template-columns: minmax(0, 1fr);
}

.notes {
  max-width: 720px;
  gap: var(--space-3);

  ul {
    padding-left: var(--space-5);
    margin: 0;
    list-style: disc;
  }

  a {
    color: var(--text-link);
  }
}

h2,
p {
  margin: 0;
}

header p {
  max-width: 720px;
  margin-top: var(--space-2);
  color: var(--text-muted);
}

.layout {
  display: grid;
  gap: var(--space-4);
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));
}

.card {
  display: grid;
  align-content: start;
  padding: var(--space-5);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background: var(--surface-card);
  gap: var(--space-4);
}

.pair {
  display: grid;
  gap: var(--space-3);
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.angle {
  display: grid;
  gap: var(--space-1);

  input {
    width: 100%;
    height: var(--space-10);
    accent-color: var(--brand);
  }

  small {
    color: var(--text-muted);
  }
}

.answer {
  font-size: var(--text-lg);

  strong {
    white-space: nowrap;
  }
}

.muted {
  color: var(--text-muted);
  font-size: var(--text-sm);
}

svg {
  width: 100%;
  max-width: 420px;
  margin: auto;
}

.wrench,
.grip,
.extension {
  stroke-linecap: round;
  stroke-width: 9;
}

.wrench {
  stroke: var(--text-subtle);
}

.grip {
  stroke: var(--text-strong);
  stroke-width: 16;
}

.extension {
  stroke: var(--brand);
}

.square {
  fill: var(--text-strong);
}

.nut {
  fill: var(--surface-card);
  stroke: var(--brand);
  stroke-width: 5;
}

.size {
  fill: none;
  stroke: var(--text-muted);
}

text {
  fill: var(--text-strong);
  font-size: 14px;
  text-anchor: middle;
}

.products {
  display: grid;
  margin-top: var(--space-3);
  gap: var(--space-4);
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
}
</style>
