<script setup lang="ts">
import type { SizeFamily } from '~/types/api'
import { hasLength, KINDS, pieceWeight, SIZES, weightText, type KindKey, type Size } from '~/utils/fastener-weight'

/** Калькулятор веса крепежа; всё считается в браузере, запросов нет. */
usePageSeo({
  title: 'Калькулятор веса крепежа: болты, гайки, шайбы — кг и штуки',
  description: 'Сколько весит болт, гайка, шайба или шпилька и сколько штук в килограмме: расчёт онлайн по размеру и длине, таблица веса болтов DIN 933 М5–М24.',
  path: '/podbor/ves-krepezha',
})

const kind = ref<KindKey>('full')
const size = ref<Size>(10)
const length = ref<number | string | null>(30)
const amount = ref<number | string | null>(100)
const unit = ref<'pcs' | 'kg'>('pcs')

const kinds = Object.entries(KINDS).map(([value, label]) => ({ value, label }))
const sizes = SIZES.map(value => ({ value, label: `М${value}` }))

// Шпильку продают метрами, болт такой длины не бывает.
watch(kind, (next, previous) => {
  if (next === 'rod') length.value = 1000
  else if (previous === 'rod') length.value = 30
})

const number = (value: number | string | null) => Number(String(value ?? '').replace(',', '.')) || 0
/** Штуки — целые; дробь нужна, только когда их меньше десяти: «0,33 шпильки в килограмме». */
const piecesText = (value: number) => weightText(value < 10 ? value : Math.round(value))
const result = computed(() => {
  const piece = pieceWeight(kind.value, size.value, number(length.value))
  const count = number(amount.value)
  if (piece === null || count <= 0) return null
  return {
    piece: weightText(piece),
    perKilo: piecesText(1000 / piece),
    main: unit.value === 'pcs'
      ? { label: `Вес ${count.toLocaleString('ru-RU')} шт., кг`, value: weightText((piece * count) / 1000) }
      : { label: `Штук в ${count.toLocaleString('ru-RU')} кг`, value: `≈ ${piecesText((count * 1000) / piece)}` },
  }
})
const message = computed(() => {
  const dimensions = hasLength(kind.value) ? `М${size.value}×${length.value}` : `М${size.value}`
  return `Здравствуйте! Нужен крепёж: ${KINDS[kind.value]}, ${dimensions}, ${amount.value} ${unit.value === 'pcs' ? 'шт.' : 'кг'}. Класс прочности и покрытие:`
})

const LINKS: Record<KindKey, Array<{ label: string, to: string }>> = {
  full: [
    { label: 'Болты DIN 933, прочность 8.8', to: '/catalog/bolt-shestigrannyi-din-933-prochnost-8-8' },
    { label: 'Болты DIN 933, прочность 5.8', to: '/catalog/bolt-shestigrannyi-din-933-prochnost-5-8' },
    { label: 'Болты DIN 933 из нержавейки А2', to: '/catalog/bolt-shestigrannyi-din-933-a2' },
  ],
  partial: [{ label: 'Болты ГОСТ 7798-70, прочность 10.9', to: '/catalog/bolt-shestigrannyi-gost-7798-70-prochnost-10-9' }],
  nut: [
    { label: 'Гайки DIN 934, прочность 8', to: '/catalog/gaika-shestigrannaya-din-934-prochnost-8' },
    { label: 'Гайки DIN 934, прочность 6', to: '/catalog/gaika-shestigrannaya-din-934-prochnost-6' },
    { label: 'Гайки DIN 934 из нержавейки А2', to: '/catalog/gaika-shestigrannaya-din-934-a2' },
  ],
  washer: [
    { label: 'Шайбы DIN 125', to: '/catalog/shaiba-ploskaya-din-125' },
    { label: 'Шайбы DIN 125 из нержавейки А2', to: '/catalog/shaiba-ploskaya-din-125-a2' },
  ],
  rod: [
    { label: 'Шпильки DIN 975', to: '/catalog/shpilka-rezbovaya-din-975' },
    { label: 'Шпильки из нержавейки А2', to: '/catalog/shpilka-rezbovaya-din-976-a2' },
  ],
}

/** Страница того же размера; М4, М18 и М22 есть не у всех видов — без ссылки. */
const PAGES: Record<KindKey, [slug: string, label: string]> = {
  full: ['bolty', 'Все болты'],
  partial: ['bolty', 'Все болты'],
  nut: ['gaiki', 'Все гайки'],
  washer: ['shaiby', 'Все шайбы'],
  rod: ['shpilki', 'Все шпильки'],
}
/** Какие размеры есть в продаже, знает сервер: распроданный — страница 404. */
const { apiBase } = useSite()
const { data: sizeSlugs } = await useAsyncData('fastener-size-slugs', () =>
  $fetch<SizeFamily[]>(`${apiBase}/size-pages`, { params: { category: 'metricheskii-krepezh' } })
    .then(families => families.flatMap(family => family.pages.map(page => page.slug)))
    .catch(() => [] as string[]), { default: () => [] as string[] })
const sizeTo = (family: string, d: number) => {
  const slug = `${family}-m${d}`
  return sizeSlugs.value.includes(slug) ? `/podbor/${slug}` : undefined
}
/** Столбцы второй таблицы: гайка, шайба, шпилька. */
const PART_PAGES = ['gaiki', 'shaiby', 'shpilki']
const sizePage = computed(() => {
  const [slug, label] = PAGES[kind.value]
  const to = sizeTo(slug, size.value)
  return to ? { to, label: `${label} М${size.value}` } : null
})

/** Таблицы видны без выбора — и человеку, и поисковику. */
const TABLE_SIZES: Size[] = [5, 6, 8, 10, 12, 14, 16, 18, 20, 24]
const TABLE_LENGTHS = [10, 16, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100, 120, 150]
/** Болты короче полутора диаметров — редкость, в таблице они лишние. */
const bolts = TABLE_LENGTHS.map(long => ({
  long,
  cells: TABLE_SIZES.map(d => (long >= d * 1.5 ? weightText(pieceWeight('full', d, long)!) : '—')),
}))
const parts = SIZES.map(d => ({
  d,
  cells: [pieceWeight('nut', d)!, pieceWeight('washer', d)!, pieceWeight('rod', d, 1000)!].map(weightText),
}))
</script>

<template>
  <div class="calc-page">
    <UiBreadcrumbs :items="[{ label: 'Главная', to: '/' }, { label: 'Подбор по размеру', to: '/podbor' }, { label: 'Вес крепежа' }]" />
    <header>
      <h1>Калькулятор веса крепежа</h1>
      <p>Выберите крепёж и размер — переведём штуки в килограммы и килограммы в штуки.</p>
    </header>

    <section class="card calc">
      <form class="fields" @submit.prevent>
        <UiField label="Крепёж" for="weight-kind">
          <UiSelect id="weight-kind" v-model="kind" :options="kinds" />
        </UiField>
        <UiField label="Резьба" for="weight-size">
          <UiSelect id="weight-size" v-model="size" :options="sizes" />
        </UiField>
        <UiField v-if="hasLength(kind)" label="Длина, мм" :hint="kind === 'rod' ? undefined : 'Без головки'" for="weight-length">
          <UiInput id="weight-length" v-model="length" type="number" min="0" step="any" />
        </UiField>
        <UiField label="Что известно" for="weight-unit">
          <UiSelect id="weight-unit" v-model="unit" :options="[{ value: 'pcs', label: 'Количество, шт.' }, { value: 'kg', label: 'Вес, кг' }]" />
        </UiField>
        <UiField :label="unit === 'pcs' ? 'Количество, шт.' : 'Вес, кг'" for="weight-amount">
          <UiInput id="weight-amount" v-model="amount" type="number" min="0" step="any" />
        </UiField>
      </form>

      <div class="result" aria-live="polite">
        <template v-if="result">
          <p class="main"><span>{{ result.main.label }}</span><strong>{{ result.main.value }}</strong></p>
          <dl>
            <div><dt>Одна штука, г</dt><dd>{{ result.piece }}</dd></div>
            <div><dt>Штук в килограмме</dt><dd>≈ {{ result.perKilo }}</dd></div>
          </dl>
          <p class="note">Вес справочный, для стали. Партия может отличаться на несколько процентов из-за допусков и покрытия.</p>
        </template>
        <p v-else>Введите длину и количество больше нуля.</p>
      </div>
    </section>

    <section class="card">
      <h2>Этот крепёж в каталоге</h2>
      <div class="links">
        <UiButton v-if="sizePage" variant="secondary" :to="sizePage.to">{{ sizePage.label }}</UiButton>
        <UiButton v-for="link in LINKS[kind]" :key="link.to" variant="secondary" :to="link.to">{{ link.label }}</UiButton>
      </div>
      <p>Нужна партия — напишите менеджеру: размер и количество уже в сообщении.</p>
      <StorefrontWriteManager :text="message" />
    </section>

    <section class="card text">
      <h2>Вес болтов DIN 933: таблица, кг за 1 000 шт.</h2>
      <div class="table" style="--table-width: 760px">
        <table>
          <thead>
            <tr><th>Длина, мм</th><th v-for="d in TABLE_SIZES" :key="d"><NuxtLink v-if="sizeTo('bolty', d)" :to="sizeTo('bolty', d)">М{{ d }}</NuxtLink><template v-else>М{{ d }}</template></th></tr>
          </thead>
          <tbody>
            <tr v-for="row in bolts" :key="row.long"><th scope="row">{{ row.long }}</th><td v-for="(cell, i) in row.cells" :key="i">{{ cell }}</td></tr>
          </tbody>
        </table>
      </div>
      <p>Число в таблице — это и вес одного болта в граммах. Болт М10×30 весит около 28 г, в килограмме их примерно 35.</p>

      <h2>Вес гаек, шайб и шпилек</h2>
      <div class="table" style="--table-width: 480px">
        <table>
          <thead>
            <tr><th>Резьба</th><th>Гайка DIN 934, г</th><th>Шайба DIN 125, г</th><th>Шпилька DIN 975, г за метр</th></tr>
          </thead>
          <tbody>
            <tr v-for="row in parts" :key="row.d"><th scope="row">М{{ row.d }}</th><td v-for="(cell, i) in row.cells" :key="i"><NuxtLink v-if="sizeTo(PART_PAGES[i]!, row.d)" :to="sizeTo(PART_PAGES[i]!, row.d)">{{ cell }}</NuxtLink><template v-else>{{ cell }}</template></td></tr>
          </tbody>
        </table>
      </div>

      <h2>Как посчитать вручную</h2>
      <p><strong>Штуки в килограммы:</strong> вес одной штуки в граммах × количество ÷ 1 000.</p>
      <p><strong>Килограммы в штуки:</strong> килограммы × 1 000 ÷ вес одной штуки в граммах.</p>
      <ul>
        <li>Болт с неполной резьбой тяжелее: гладкая часть стержня толще, чем с нарезкой. При длине 100 мм разница — около 7 % у М20 и 16 % у М8.</li>
        <li>Крепёж из нержавейки А2 тяжелее стального примерно на 1 %: этой разницей можно пренебречь.</li>
        <li>Если нужно точное число штук, заказывайте поштучно: пересчёт с веса всегда даёт погрешность.</li>
      </ul>
      <p>
        Подробнее: <NuxtLink to="/spravochnik/ves-boltov-gaek-i-shaib">вес болтов, гаек и шайб с примерами комплектов</NuxtLink>.
        Расчёт сверен с таблицами веса <a href="https://www.aspenfasteners.com/content/pdf/Metric_DIN_933_spec.pdf" rel="nofollow noopener" target="_blank">DIN 933</a>
        и <a href="https://www.aspenfasteners.com/content/pdf/Metric_DIN_931_spec.pdf" rel="nofollow noopener" target="_blank">DIN 931</a>.
      </p>
    </section>
  </div>
</template>

<style scoped lang="scss" src="~/assets/scss/calculator.scss"></style>
