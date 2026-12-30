<script setup lang="ts">
import type { CatalogProduct } from '~/composables/useProductActions'
import type { ProductsResponse } from '~/types/api'
import {
  DRIVE_PROFILES,
  buildProfileGeometry,
  filterProfileProducts,
  getDriveProfile,
  type DriveGroup,
  type DriveProfileId,
} from '~/utils/drive-profiles'

usePageSeo({
  title: 'Какая это бита или головка — определитель профиля крепежа',
  description: 'Определитель профиля болта и винта: Torx, Torx со штифтом (TR/TS), E-Torx, XZN (Spline), Ribe, Hex, 6- и 12-гранные головки, квадрат 1/4"–1", Phillips и Pozidriv. Размеры по стандартам и контур 1:1 на экране.',
  path: '/masterskaya/profili',
})

const { apiBase } = useSite()
const { scale, calibrated, scaleChanged, zoomed, calibrate } = useScreenScale()

const group = ref<DriveGroup>('internal')
const selectedId = ref<DriveProfileId>('torx')
const selectedSizeCode = ref<string>(getDriveProfile('torx').defaultSize)
const calibrating = ref(false)

const visibleProfiles = computed(() => DRIVE_PROFILES.filter(item => item.group === group.value))
const profile = computed(() => getDriveProfile(selectedId.value))
const selectedSizeIndex = computed(() => {
  const idx = profile.value.sizes.findIndex(item => item.code === selectedSizeCode.value)
  return idx >= 0 ? idx : 0
})
const selectedSize = computed(() => profile.value.sizes[selectedSizeIndex.value]!)

function selectGroup(next: DriveGroup) {
  if (group.value === next) return
  group.value = next
  const first = DRIVE_PROFILES.find(item => item.group === next)!
  selectProfile(first.id)
}

function selectProfile(id: DriveProfileId) {
  selectedId.value = id
  selectedSizeCode.value = getDriveProfile(id).defaultSize
}

function stepSize(delta: number) {
  const next = profile.value.sizes[selectedSizeIndex.value + delta]
  if (next) selectedSizeCode.value = next.code
}

// Размер эскиза на карточке: у шестигранника и 12-гранной описанный диаметр больше ширины по граням в 1,15 раза.
function thumbSize(id: DriveProfileId): number {
  if (id === 'hex-internal') return 36
  if (id === 'e-torx') return 48
  if (id === 'hex-6' || id === 'hex-12') return 46
  if (id === 'square') return 40
  return 42
}

const field = ref<HTMLElement | null>(null)
const fieldWidth = useElementWidth(field, 300)

const realSizePx = computed(() => (selectedSize.value.mm ?? 0) * scale.value)
const innerRatio = computed(() => {
  const size = selectedSize.value
  return size.mm && size.innerMm ? size.innerMm / size.mm : undefined
})
const realGeometry = computed(() => {
  if (!selectedSize.value.mm) return null
  return buildProfileGeometry(profile.value.id, realSizePx.value, innerRatio.value)
})
const fits = computed(() => !realGeometry.value || realGeometry.value.width + 24 <= fieldWidth.value)

function finishCalibration() {
  calibrate()
  calibrating.value = false
}

// Товары грузим только в браузере, чтобы кэшируемый HTML страницы не зависел от каталога и состояния корзины.
const productsCache = new Map<DriveProfileId, CatalogProduct[]>()
const products = ref<CatalogProduct[]>([])
const loadingProducts = ref(false)
let fetchToken = 0

async function loadProducts(id: DriveProfileId) {
  const cached = productsCache.get(id)
  if (cached) {
    products.value = cached
    loadingProducts.value = false
    return
  }
  const token = ++fetchToken
  loadingProducts.value = true
  products.value = []
  try {
    const query = getDriveProfile(id).searchQuery
    const res = await $fetch<ProductsResponse>(`${apiBase}/products`, {
      query: { search: query, inStock: true, limit: 20 },
    })
    const filtered = filterProfileProducts(id, res.data ?? [], 4)
    productsCache.set(id, filtered)
    if (token === fetchToken) products.value = filtered
  } catch {
    if (token === fetchToken) products.value = []
  } finally {
    if (token === fetchToken) loadingProducts.value = false
  }
}

onMounted(() => {
  loadProducts(selectedId.value)
})

watch(selectedId, (id) => {
  if (import.meta.client) loadProducts(id)
})

const searchTo = computed(() => `/catalog?search=${encodeURIComponent(profile.value.searchQuery)}`)
const managerMessage = computed(() => `Нужна оснастка под профиль ${profile.value.name}, размер ${selectedSize.value.code}. Подскажите, что есть в наличии.`)
</script>

<template>
  <div class="calc-page profiles-page">
    <UiBreadcrumbs :items="[{ label: 'Главная', to: '/' }, { label: 'Мастерская', to: '/masterskaya' }, { label: 'Определитель профиля' }]" />

    <header>
      <h1>Какая это бита или головка</h1>
      <p>Выберите, где находится профиль — внутри шляпки винта или снаружи головки болта, — и нажмите на похожий рисунок. Покажем отличия от соседних профилей и размеры по стандартам.</p>
    </header>

    <section class="card selector">
      <div class="group-switch" role="group" aria-label="Тип шлица или головки">
        <UiButton
          :variant="group === 'internal' ? 'primary' : 'secondary'"
          :aria-pressed="group === 'internal'"
          @click="selectGroup('internal')"
        >
          Внутренний шлиц (нужна бита)
        </UiButton>
        <UiButton
          :variant="group === 'external' ? 'primary' : 'secondary'"
          :aria-pressed="group === 'external'"
          @click="selectGroup('external')"
        >
          Наружная головка болта (нужна торцевая головка)
        </UiButton>
      </div>

      <div class="profile-grid" role="group" aria-label="Профили крепежа">
        <button
          v-for="item in visibleProfiles"
          :key="item.id"
          type="button"
          class="profile-tile"
          :class="{ 'is-active': selectedId === item.id }"
          :aria-pressed="selectedId === item.id"
          @click="selectProfile(item.id)"
        >
          <MasterskayaProfileShape :profile-id="item.id" :group="item.group" :size-px="thumbSize(item.id)" />
          <span class="tile-title">
            <strong>{{ item.shortName }}</strong>
            <UiBadge size="sm" :tone="selectedId === item.id ? 'brand' : 'neutral'">{{ item.code }}</UiBadge>
          </span>
          <span class="tile-sub">{{ item.subtitle }}</span>
        </button>
      </div>
    </section>

    <section class="card detail" aria-live="polite">
      <div class="detail-head">
        <div>
          <div class="detail-tags">
            <UiBadge tone="brand">{{ profile.code }}</UiBadge>
            <span class="standard">{{ profile.standard }}</span>
          </div>
          <h2>{{ profile.name }}</h2>
          <p class="summary">{{ profile.summary }}</p>
        </div>
      </div>

      <div class="diff-block">
        <h3>Чем отличается от похожего</h3>
        <dl class="diff-list">
          <div v-for="diff in profile.differences" :key="diff.other">
            <dt>{{ diff.other }}</dt>
            <dd>{{ diff.difference }}</dd>
          </div>
        </dl>
        <p class="tip">{{ profile.tip }}</p>
      </div>

      <div class="sizes-block">
        <h3>Ряд размеров</h3>
        <div class="size-pills" role="group" :aria-label="`Размеры ${profile.shortName}`">
          <button
            v-for="size in profile.sizes"
            :key="size.code"
            type="button"
            class="size-pill"
            :class="{ 'is-active': selectedSize.code === size.code }"
            :aria-pressed="selectedSize.code === size.code"
            @click="selectedSizeCode = size.code"
          >
            {{ size.code }}
          </button>
        </div>

        <div class="size-readout">
          <strong>{{ selectedSize.code }}</strong>
          <span>{{ selectedSize.dimLabel }}</span>
          <span v-if="selectedSize.note" class="size-note">· {{ selectedSize.note }}</span>
        </div>
      </div>

      <!-- Контур 1:1 показываем только для профилей с точными размерами из стандартов -->
      <div v-if="selectedSize.mm" class="tool scale-block">
        <h3>Контур 1:1 на экране</h3>
        <p v-if="zoomed" role="alert">Верните масштаб страницы к 100 %, чтобы контур совпадал с реальным размером.</p>
        <MasterskayaScreenCalibration
          v-else-if="calibrating"
          v-model:scale="scale"
          :scale-changed="scaleChanged"
          @done="finishCalibration"
        />
        <template v-else>
          <div v-if="!calibrated" class="cal-warning">
            <p><strong>Масштаб пока приблизительный.</strong> Настройте экран по банковской карте один раз — настройка общая с калибром и линейкой.</p>
            <UiButton size="sm" variant="secondary" @click="calibrating = true">Настроить 1:1 по карте</UiButton>
          </div>

          <div ref="field" class="field">
            <p v-if="!fits" role="alert">Контур {{ selectedSize.code }} не помещается по ширине. Поверните телефон.</p>
            <MasterskayaProfileShape
              v-else
              :profile-id="profile.id"
              :group="profile.group"
              :size-px="realSizePx"
              :inner-ratio="innerRatio"
              real-scale
              :canvas-width="fieldWidth"
            />
          </div>

          <div class="controls">
            <UiButton
              variant="secondary"
              :disabled="selectedSizeIndex === 0"
              aria-label="Предыдущий размер"
              @click="stepSize(-1)"
            >
              −
            </UiButton>
            <output class="scale-output">{{ selectedSize.code }} · {{ selectedSize.mm.toLocaleString('ru-RU') }} мм</output>
            <UiButton
              variant="secondary"
              :disabled="selectedSizeIndex === profile.sizes.length - 1"
              aria-label="Следующий размер"
              @click="stepSize(1)"
            >
              +
            </UiButton>
          </div>

          <p class="note">{{ profile.measureLabel }}. Прикладывайте деталь аккуратно, чтобы не поцарапать стекло.</p>
          <p class="caveat">Мелкие размеры (T10–T20, H1,5–H3, M4–M5) на глаз по экрану спутать легко — сверьте штангенциркулем. Погрешность экранного контура до 0,5 мм.</p>
          <UiButton v-if="calibrated" size="sm" variant="ghost" @click="calibrating = true">Перекалибровать экран</UiButton>
        </template>
      </div>

      <div v-else-if="profile.noScaleReason" class="no-scale-note">
        <strong>Контур 1:1 для {{ profile.shortName }} не показываем</strong>
        <p>{{ profile.noScaleReason }}</p>
      </div>

      <div v-if="products.length" class="products-block">
        <div class="products-head">
          <h3>В наличии в каталоге</h3>
          <UiButton :to="searchTo" size="sm" variant="secondary">Все {{ profile.searchLabel }}</UiButton>
        </div>
        <div class="products-grid">
          <ProductCatalogCard v-for="item in products" :key="item.id" :product="item" compact />
        </div>
      </div>

      <div class="help-block">
        <p class="note">
          {{ !loadingProducts && !products.length ? 'Подходящие позиции по этому запросу уточняйте у менеджера.' : 'Нужен редкий размер, удлинённая бита или ударная головка — напишите менеджеру.' }}
        </p>
        <StorefrontWriteManager :text="managerMessage" />
      </div>
    </section>

    <MasterskayaShopLinks
      title="Биты, ключи и головки в каталоге"
      :links="[
        { to: '/catalog/torcevye-nasadki-i-vstavki-bity', label: 'Биты и вставки' },
        { to: '/catalog/bity-dlya-shurupoverta', label: 'Биты для шуруповёрта' },
        { to: '/catalog/shestigrannye-klyuchi', label: 'Шестигранные ключи' },
        { to: '/catalog/klyuchi-torx', label: 'Ключи Torx' },
        { to: '/catalog/golovki-torcovye-e-profil', label: 'Головки E-профиль' },
      ]"
    />

    <section class="card text">
      <h2>Torx, XZN (Spline) и Ribe: быстрая шпаргалка</h2>
      <p>Эти три внутренних шлица путают чаще всего — особенно на грязных или утопленных болтах. Перед тем как вставить биту, посчитайте лучи и посмотрите на форму вершины:</p>
      <div class="table">
        <table>
          <thead>
            <tr>
              <th>Профиль</th>
              <th>Лучей</th>
              <th>Форма луча</th>
              <th>Обозначение</th>
              <th>Стандарт</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Torx</th>
              <td>6</td>
              <td>Плавные скруглённые лепестки</td>
              <td>T6–T60</td>
              <td>ISO 10664</td>
            </tr>
            <tr>
              <th scope="row">Torx TR</th>
              <td>6 (у TS — 5)</td>
              <td>Как Torx, но штифт по центру</td>
              <td>TR / T..H</td>
              <td>ISO 10664 (контур)</td>
            </tr>
            <tr>
              <th scope="row">XZN / Spline</th>
              <td>12</td>
              <td>Острые зубья под углом 90°</td>
              <td>M4–M18</td>
              <td>DIN 34824</td>
            </tr>
            <tr>
              <th scope="row">Ribe</th>
              <td>6</td>
              <td>Прямые стенки, плоский срез сверху</td>
              <td>R / RM4–RM14</td>
              <td>Фирменный RIBE</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        Нужно измерить диаметр стержня, шаг резьбы или длину болта — откройте
        <NuxtLink to="/masterskaya/kalibr">экранный калибр</NuxtLink> или
        <NuxtLink to="/masterskaya/lineika">линейку онлайн</NuxtLink> (калибровка экрана общая).
        Полная таблица ключей — в <NuxtLink to="/spravochnik/razmery-pod-klyuch-din-iso-gost">справочнике размеров под ключ</NuxtLink>.
      </p>
    </section>
  </div>
</template>

<style scoped lang="scss" src="~/assets/scss/calculator.scss"></style>
<style scoped lang="scss" src="~/assets/scss/screen-tool.scss"></style>
<style scoped lang="scss">
.selector,
.detail {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.group-switch {
  display: grid;
  gap: var(--space-2);
  grid-template-columns: repeat(2, minmax(0, 1fr));

  :deep(.ui-button) {
    min-height: 46px;
    padding-block: var(--space-2);
    white-space: normal;
    line-height: 1.25;
  }
}

.profile-grid {
  display: grid;
  gap: var(--space-3);
  grid-template-columns: repeat(auto-fill, minmax(156px, 1fr));
}

.profile-tile {
  display: flex;
  min-width: 0;
  flex-direction: column;
  align-items: center;
  padding: var(--space-3);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background: var(--surface-card);
  color: var(--text-default);
  text-align: center;
  cursor: pointer;
  gap: var(--space-2);
  transition:
    border-color var(--duration-fast) var(--ease-out),
    background var(--duration-fast) var(--ease-out),
    box-shadow var(--duration-fast) var(--ease-out);

  &:hover {
    border-color: var(--border-strong);
    background: var(--surface-hover);
  }

  &:focus-visible {
    outline: none;
    box-shadow: var(--shadow-focus);
  }

  &.is-active {
    border-color: var(--brand);
    background: var(--brand-soft);
  }
}

.tile-title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: var(--space-1);
  color: var(--text-strong);
  font-size: var(--text-sm);
}

.tile-sub {
  color: var(--text-muted);
  font-size: var(--text-xs);
  line-height: 1.35;
}

.detail-tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  margin-bottom: var(--space-2);
  gap: var(--space-2);
}

.standard {
  color: var(--text-muted);
  font-size: var(--text-xs);
  font-weight: 600;
}

.detail h2 {
  margin: 0;
  font-size: var(--text-xl);
}

.detail h3 {
  margin: 0 0 var(--space-2);
  font-size: var(--text-md);
  color: var(--text-strong);
}

.summary {
  max-width: 75ch;
  margin: var(--space-2) 0 0;
  color: var(--text-default);
  line-height: 1.55;
}

.diff-block,
.sizes-block,
.scale-block,
.products-block,
.help-block {
  min-width: 0;
}

.diff-list {
  margin: 0;
}

.diff-list div {
  display: grid;
  align-items: baseline;
  padding: var(--space-2) 0;
  border-top: 1px solid var(--border-subtle);
  gap: var(--space-1) var(--space-4);
  grid-template-columns: minmax(0, 180px) minmax(0, 1fr);
}

.diff-list dt {
  color: var(--text-strong);
  font-size: var(--text-sm);
  font-weight: 700;
  text-align: left;
}

.diff-list dd {
  margin: 0;
  color: var(--text-default);
  font-size: var(--text-sm);
  font-weight: 400;
  line-height: 1.5;
  text-align: left;
}

.tip {
  margin: var(--space-3) 0 0;
  padding: var(--space-3);
  border-radius: var(--radius-sm);
  background: var(--surface-active);
  color: var(--text-default);
  font-size: var(--text-sm);
  line-height: 1.5;
}

.size-pills {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.size-pill {
  min-width: 44px;
  min-height: 36px;
  padding: 0 var(--space-3);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-sm);
  background: var(--surface-card);
  color: var(--text-strong);
  font-size: var(--text-sm);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  touch-action: manipulation;
  transition:
    border-color var(--duration-fast) var(--ease-out),
    background var(--duration-fast) var(--ease-out),
    color var(--duration-fast) var(--ease-out);

  &:hover {
    border-color: var(--border-strong);
    background: var(--surface-hover);
  }

  &:focus-visible {
    outline: none;
    box-shadow: var(--shadow-focus);
  }

  &.is-active {
    border-color: var(--brand);
    background: var(--brand);
    color: var(--text-inverse);
  }
}

.size-readout {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  margin-top: var(--space-3);
  padding: var(--space-3);
  border-radius: var(--radius-sm);
  background: var(--surface-active);
  gap: var(--space-1) var(--space-2);
  font-size: var(--text-sm);
  font-variant-numeric: tabular-nums;
}

.size-readout strong {
  color: var(--text-strong);
  font-size: var(--text-md);
}

.size-note {
  color: var(--text-muted);
}

.cal-warning {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-3);
  border: 1px solid var(--border-default);
  border-radius: var(--radius-sm);
  background: var(--warning-soft);
  color: var(--text-default);
  font-size: var(--text-sm);
  gap: var(--space-3);

  p {
    margin: 0;
    max-width: 60ch;
    line-height: 1.45;
  }
}

.scale-output {
  color: var(--text-strong);
  font-size: var(--text-md);
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.caveat {
  margin: 0;
  padding: var(--space-3);
  border-radius: var(--radius-sm);
  background: var(--warning-soft);
  color: var(--warning-soft-text);
  font-size: var(--text-sm);
  line-height: 1.45;
}

.no-scale-note {
  padding: var(--space-4);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-sm);
  background: var(--surface-active);
  font-size: var(--text-sm);
  line-height: 1.5;

  strong {
    display: block;
    margin-bottom: var(--space-1);
    color: var(--text-strong);
  }

  p {
    margin: 0;
    color: var(--text-muted);
  }
}

.products-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--space-3);
  gap: var(--space-2);

  h3 {
    margin: 0;
  }
}

.products-grid {
  display: grid;
  gap: var(--space-3);
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.help-block {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding-top: var(--space-3);
  border-top: 1px solid var(--border-subtle);

  p {
    margin: 0;
  }

  :deep(.write-manager) {
    max-width: 420px;
  }
}

.text table {
  min-width: 520px;
}

@media (max-width: 900px) {
  .products-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 560px) {
  .group-switch {
    grid-template-columns: minmax(0, 1fr);
  }

  .profile-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-2);
  }

  .profile-tile {
    padding: var(--space-2);
  }

  .diff-list div {
    grid-template-columns: minmax(0, 1fr);
  }

  .products-grid {
    gap: var(--space-2);
  }
}
</style>
