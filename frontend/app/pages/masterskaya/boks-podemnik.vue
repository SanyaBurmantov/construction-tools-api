<script setup lang="ts">
import type { LocationQueryRaw } from 'vue-router'
import type { CatalogProduct } from '~/composables/useProductActions'
import type { ProductsResponse } from '~/types/api'
import { BAY_CARS, BAY_LIFTS, bayMetres, bayMillimetres, matchLifts, type BayPower, type LiftKind } from '~/utils/lift-bay'

usePageSeo({
  title: 'Влезет ли подъёмник в бокс — расчёт для автосервиса',
  description: 'Проверьте высоту потолка, ширину и длину бокса для двухстоечного или ножничного подъёмника. Схема с машиной в масштабе и модели в наличии.',
  path: '/masterskaya/boks-podemnik',
})

const { apiBase } = useSite()
const route = useRoute()
const router = useRouter()
const contact = useContactSheet()
const { share, menuOpen, channels, copyLink, close } = useShare()
const carOptions = Object.entries(BAY_CARS).map(([value, car]) => ({ value, label: car.label }))
const liftOptions = Object.entries(BAY_LIFTS).map(([value, lift]) => ({ value, label: lift.label }))
// Номиналы сети из поля «Напряжение питания» каталога.
const powerOptions = [
  { value: 'unknown', label: 'Не знаю' },
  { value: '220', label: '220 В' },
  { value: '380', label: '380 В' },
]
const kind = ref<LiftKind>('posts')
const vehicle = ref<keyof typeof BAY_CARS>('car')
const power = ref<BayPower>('unknown')
const typical = computed(() => BAY_CARS[vehicle.value])
const labels = { height: 'Потолок, м', width: 'Ширина, м', length: 'Длина, м' }
const fields = reactive({ height: '', width: '', length: '', auto: bayMetres(typical.value.height) })
const fieldKeys = Object.keys(fields) as (keyof typeof fields)[]
const bay = computed(() => {
  const height = bayMillimetres(fields.height)
  const width = bayMillimetres(fields.width)
  const length = bayMillimetres(fields.length)
  return height && width && length ? { width, length, height } : null
})
const car = computed(() => {
  const height = bayMillimetres(fields.auto)
  return height ? { ...typical.value, height } : null
})

const catalogue = shallowReactive<Partial<Record<LiftKind, CatalogProduct[]>>>({})
const error = ref(false)
const loading = ref(false)
let nextRequest = 0
async function load() {
  const type = kind.value
  if (loading.value || catalogue[type]) return
  loading.value = true
  error.value = false
  try {
    const products: CatalogProduct[] = []
    // Ограничение публичного API по ТЗ — не чаще одного запроса в секунду, включая смену типа.
    for (let page = 1; ; page++) {
      if (Date.now() < nextRequest) await new Promise(resolve => setTimeout(resolve, nextRequest - Date.now()))
      nextRequest = Date.now() + 1000
      const result = await $fetch<ProductsResponse>(`${apiBase}/products`, {
        query: { categorySlug: BAY_LIFTS[type].slug, limit: 100, page }, retry: 0,
      })
      products.push(...result.data)
      if (page >= result.pagination.pages) break
    }
    catalogue[type] = products
  } catch {
    error.value = true
  } finally {
    loading.value = false
    if (kind.value !== type) load()
  }
}

const selected = ref('')
const scheme = ref<HTMLElement>()
const matches = computed(() => bay.value && car.value
  ? matchLifts(catalogue[kind.value] ?? [], kind.value, bay.value, car.value, power.value)
  : null)
const current = computed(() => matches.value?.rows.find(row => row.product.id === selected.value))
function showModel(id: string) {
  selected.value = id
  scheme.value?.focus()
  scheme.value?.scrollIntoView({ block: 'center' })
}

onMounted(() => {
  // Общий HTML не должен содержать размеры из чужой ссылки.
  const q = route.query
  if (q.kind === 'scissors') kind.value = q.kind
  if (q.vehicle === 'suv' || q.vehicle === 'van') vehicle.value = q.vehicle
  if (q.power === '220' || q.power === '380') power.value = q.power
  if (typeof q.model === 'string') selected.value = q.model
  fields.auto = bayMetres(typical.value.height)
  for (const key of fieldKeys) {
    const value = q[key]
    if (typeof value === 'string' && bayMillimetres(value)) fields[key] = value
  }
  load()
  watch(kind, () => {
    selected.value = ''
    load()
  })
  watch(vehicle, () => { fields.auto = bayMetres(typical.value.height) })
  watch(matches, () => {
    if (catalogue[kind.value] && matches.value && !current.value) selected.value = ''
  })
  watch([fields, vehicle, power, kind, selected], () => {
    close()
    const query: LocationQueryRaw = { ...route.query, vehicle: vehicle.value, power: power.value, kind: kind.value, model: selected.value || undefined }
    for (const key of fieldKeys) {
      query[key] = bayMillimetres(fields[key]) ? fields[key] : undefined
    }
    router.replace({ query })
  })
})

const message = computed(() => {
  if (!bay.value || !car.value) return ''
  const { width, length, height } = bay.value
  const network = power.value === 'unknown' ? 'не знаю' : power.value + ' В'
  return [
    `Здравствуйте! Помогите подобрать ${BAY_LIFTS[kind.value].label.toLowerCase()} подъёмник.`,
    `Бокс (Ш × Д) ${bayMetres(width)} × ${bayMetres(length)} м, потолок ${bayMetres(height)} м. Сеть — ${network}.`,
    `${car.value.label}, высота ${bayMetres(car.value.height)} м${car.value.height === typical.value.height ? ' (ориентир)' : ''}.`,
    current.value && `Интересует ${current.value.product.name}.`,
    'Уточните габариты, высоту полного подъёма и требования к монтажу.',
  ].filter(Boolean).join('\n')
})
</script>

<template>
  <div class="calc-page">
    <UiBreadcrumbs :items="[{ label: 'Главная', to: '/' }, { label: 'Мастерская', to: '/masterskaya' }, { label: 'Подъёмник в боксе' }]" />
    <header>
      <h1>Влезет ли подъёмник в бокс</h1>
      <p>Измерьте бокс изнутри. Высоту считайте от пола до самого низкого препятствия над машиной, например балки или открытых ворот.</p>
    </header>

    <section class="card calculator">
      <div>
        <h2>Бокс и автомобиль</h2>
        <div class="inputs">
          <UiField
            v-for="(label, key) in labels" :key="key" :label="label" :for="`bay-${key}`"
            :error="fields[key] && !bayMillimetres(fields[key]) ? 'Введите метры с точностью до миллиметра' : ''"
          >
            <UiInput :id="`bay-${key}`" v-model="fields[key]" inputmode="decimal" :invalid="!!fields[key] && !bayMillimetres(fields[key])" />
          </UiField>
          <UiField label="Напряжение" for="power">
            <UiSelect id="power" v-model="power" :options="powerOptions" />
          </UiField>
          <UiField label="Тип машины" for="vehicle">
            <UiSelect id="vehicle" v-model="vehicle" :options="carOptions" />
          </UiField>
          <UiField label="Высота машины, м" for="bay-auto" :error="!car ? 'Укажите высоту в метрах' : ''">
            <UiInput id="bay-auto" v-model="fields.auto" inputmode="decimal" :invalid="!car" />
          </UiField>
          <p class="note full">Ориентир без зеркал (Ш × Д × В) — {{ bayMetres(typical.width) }} × {{ bayMetres(typical.length) }} × {{ bayMetres(typical.height) }} м. Высоту можно изменить.</p>
          <UiField label="Подъёмник" for="kind" class="full">
            <UiSelect id="kind" v-model="kind" :options="liftOptions" />
          </UiField>
        </div>
      </div>
      <div ref="scheme" class="result" tabindex="-1">
        <h2>Схема в масштабе</h2>
        <p v-if="current" class="model">{{ current.product.name }}</p>
        <p v-else>Типовой подъёмник · ориентир</p>
        <p v-if="!bay" class="note">Введите три размера бокса, чтобы увидеть его границы.</p>
        <MasterskayaLiftScheme v-if="car" :bay="bay" :car="car" :kind="kind" :specs="current?.specs" />
        <p v-else>Укажите высоту машины.</p>
        <UiButton v-if="current" variant="link" @click="selected = ''">Вернуть типовую схему</UiButton>
      </div>
      <p class="full note">К высоте машины прибавляем максимальную высоту подъёма без вычета клиренса. Это оценка без монтажных зазоров и места для работы. Перед покупкой сверьте размеры и грузоподъёмность по паспорту модели. Основание под стойки проверяет монтажник.</p>
      <div v-if="matches" class="full actions" @keydown.esc="close">
        <UiButton class="send" @click="contact.show(message)">Отправить размеры менеджеру</UiButton>
        <UiButton variant="secondary" :aria-expanded="menuOpen" @click="share">
          <template #leading><UiIcon name="share" :size="18" /></template>
          Поделиться
        </UiButton>
        <div v-if="menuOpen" class="actions">
          <UiButton variant="secondary" size="sm" @click="copyLink">Скопировать ссылку</UiButton>
          <UiButton v-for="channel in channels" :key="channel.id" :href="channel.href" variant="link" target="_blank" rel="noopener" @click="close">{{ channel.label }}</UiButton>
        </div>
      </div>
    </section>

    <section v-if="matches" class="card stock">
      <h2>Подъёмники в наличии</h2>
      <template v-if="!catalogue[kind]">
        <p v-if="error && !loading" role="alert">
          Каталог не ответил. Схемой можно пользоваться.
          <UiButton variant="secondary" @click="load">Повторить</UiButton>
        </p>
        <p v-else role="status">Проверяем модели…</p>
      </template>
      <template v-else>
        <p aria-live="polite">
          Показано {{ matches.rows.length }}.
          <template v-if="matches.excluded">
            Не проходят по расчёту — {{ matches.excluded }}.
            {{ Object.entries(matches.reasons).map(([label, count]) => `${label} — ${count}`).join(', ') }}.
            У модели может быть несколько причин.
          </template>
          <template v-else-if="!matches.rows.length">Сейчас в наличии нет моделей этого типа.</template>
        </p>
        <p v-if="matches.rows.length" class="note">Ориентиры со схемы не участвуют в отборе моделей. Недостающие размеры и исполнение по питанию нужно уточнить у менеджера.</p>
        <div class="models">
          <article v-for="row in matches.rows" :key="row.product.id">
            <UiBadge :tone="row.unknown ? 'warning' : 'success'">{{ row.unknown ? 'Нужно уточнить' : 'По размерам проходит' }}</UiBadge>
            <h3><NuxtLink :to="`/product/${row.product.slug}`">{{ row.product.name }}</NuxtLink></h3>
            <p v-if="row.specs.rise" class="note">Максимальный подъём {{ row.specs.rise }} мм</p>
            <p v-if="row.specs.capacity" class="note">Грузоподъёмность {{ row.specs.capacity }} · сверьте с массой машины</p>
            <dl>
              <div v-for="check in row.checks" :key="check.label">
                <dt>{{ check.label }} {{ check.value }}</dt>
                <dd :class="check.status">{{ check.status === 'pass' ? 'Проходит' : 'Уточнить' }}</dd>
              </div>
            </dl>
            <UiButton size="sm" variant="secondary" @click="showModel(row.product.id)">Показать на схеме</UiButton>
          </article>
        </div>
      </template>
    </section>

    <MasterskayaShopLinks
      title="Подъёмники в каталоге"
      :links="[
        { to: '/catalog/dvuhstoechnye-podemniki', label: 'Двухстоечные' },
        { to: '/catalog/nozhnichnye-podemniki', label: 'Ножничные' },
        { to: '/catalog/chetyrehstoechnye-podemniki', label: 'Четырёхстоечные' },
        { to: '/stati/kakoi-podemnik-vybrat-dlya-sto', label: 'Какой подъёмник выбрать для СТО' },
      ]"
    />
  </div>
</template>

<style scoped lang="scss" src="~/assets/scss/calculator.scss"></style>
<style scoped>
.calculator, .inputs, .models {
  display: grid;
  gap: var(--space-4);
  grid-template-columns: minmax(0, 1fr);
}

.inputs {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-content: start;
  align-items: start;
}

.full {
  grid-column: 1 / -1;
}

.note, dl {
  margin: 0;
  color: var(--text-muted);
  font-size: var(--text-sm);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.send {
  white-space: normal;
  line-height: 1.3;
}

.models {
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 340px), 1fr));
  margin-top: var(--space-4);
}

article {
  display: flex;
  min-width: 0;
  flex-direction: column;
  align-items: flex-start;
  padding: var(--space-4);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  gap: var(--space-3);
}

h3, .model {
  margin: 0;
  font-size: var(--text-base);
  overflow-wrap: anywhere;
}

dl {
  width: 100%;
  margin-bottom: auto;
}

.pass {
  color: var(--success-soft-text);
}

.unknown {
  color: var(--warning-soft-text);
}

@media (min-width: 900px) {
  .calculator {
    grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
  }
}

@media (max-width: 560px) {
  .card, .result, article {
    padding: var(--space-3);
  }

  .inputs {
    gap: var(--space-3);
  }

  .inputs :deep(input), .inputs :deep(select) {
    font-size: var(--text-md);
  }

  .actions > .ui-button {
    width: 100%;
  }
}
</style>
