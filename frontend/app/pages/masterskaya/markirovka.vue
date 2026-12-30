<script setup lang="ts">
import { BOLT_CLASSES, STAINLESS_CLASSES, decodeMarking } from '~/utils/part-marking'

/** Расшифровка маркировок деталей; всё работает в браузере, без запросов к серверу. */
usePageSeo({
  title: 'Маркировка болтов, пластин и кругов — расшифровка онлайн',
  description: 'Введите надпись с детали и узнайте, что она значит: класс прочности болта 8.8, нержавейка A2-70, пластина CNMG 120408, круг A24R, конус BT40, цанга ER32.',
  path: '/masterskaya/markirovka',
})

const query = ref('')
const trimmed = computed(() => query.value.trim())
const result = computed(() => decodeMarking(trimmed.value))
const searchTo = computed(() => result.value?.search && `/catalog?search=${encodeURIComponent(result.value.search)}`)
const helpText = computed(() => result.value
  ? `Нужна такая деталь: ${result.value.normalized} (${result.value.category}). Количество:`
  : `Помогите расшифровать: ${trimmed.value}`)

const EXAMPLES = ['8.8', 'A2-70', 'CNMG 120408', 'M10x1,25', 'A24R', 'WA60K', 'BT40', 'HSK63A', 'ER32']
</script>

<template>
  <div class="marking-page">
    <UiBreadcrumbs :items="[{ label: 'Главная', to: '/' }, { label: 'Мастерская', to: '/masterskaya' }, { label: 'Расшифровка маркировки' }]" />

    <header>
      <h1>Что написано на детали?</h1>
      <p>Введите надпись с болта, гайки, сменной пластины, круга или оправки — разберём её по частям. Регистр, пробелы и раскладка А/A, М/M, Х/x не важны.</p>
    </header>

    <section class="card">
      <form class="decoder-form" @submit.prevent>
        <UiField label="Надпись на детали" for="marking-input">
          <UiInput
            id="marking-input"
            v-model="query"
            size="lg"
            autocomplete="off"
            placeholder="Например: 8.8, CNMG 120408, M10x1,25, BT40"
          >
            <template v-if="query" #trailing>
              <button type="button" class="clear-btn" aria-label="Очистить поле" @click="query = ''">
                <UiIcon name="close" :size="18" />
              </button>
            </template>
          </UiInput>
        </UiField>

        <div class="examples" role="group" aria-label="Примеры маркировок">
          <UiButton
            v-for="sample in EXAMPLES"
            :key="sample"
            size="sm"
            variant="secondary"
            @click="query = sample"
          >
            {{ sample }}
          </UiButton>
        </div>
      </form>

      <div class="output" aria-live="polite">
        <template v-if="result">
          <div class="output-head">
            <UiBadge tone="brand">{{ result.category }}</UiBadge>
            <strong class="code">{{ result.normalized }}</strong>
          </div>
          <p class="summary">{{ result.summary }}</p>

          <dl class="parts">
            <div v-for="(part, idx) in result.parts" :key="`${part.token}-${idx}`" :class="{ 'is-unknown': part.unknown }">
              <dt>
                <span class="token">{{ part.token }}</span>
                <span class="label">{{ part.label }}</span>
              </dt>
              <dd>{{ part.value }}</dd>
            </div>
          </dl>

          <p v-if="result.note" class="note">{{ result.note }}</p>

          <div class="actions">
            <UiButton v-if="searchTo" :to="searchTo">Найти в каталоге: {{ result.search }}</UiButton>
            <StorefrontWriteManager v-else :text="helpText" />
          </div>
        </template>

        <template v-else-if="trimmed">
          <p class="unknown-title">Не удалось расшифровать «{{ trimmed }}».</p>
          <p class="note">
            Сейчас инструмент понимает классы прочности болтов (4.6–12.9), нержавейку (A2/A4), пластины ISO 1832 (например, CNMG 120408), метрическую резьбу (M10, M10x1,25), абразив (A24R, WA60K), конусы BT/SK/ISO/HSK и цанги ER.
          </p>
          <p class="note">Если надпись редкая или заводская — отправьте её менеджеру, подскажем.</p>
          <StorefrontWriteManager :text="helpText" />
        </template>

        <p v-else class="placeholder">Введите маркировку выше или нажмите на любой пример.</p>
      </div>
    </section>

    <MasterskayaShopLinks
      title="Что ищут по маркировке"
      :links="[
        { to: '/podbor/plastiny-cnmg-1204', label: 'Пластины CNMG 1204' },
        { to: '/podbor/osnastka-bt40', label: 'Оснастка BT40' },
        { to: '/podbor/cangi-er32', label: 'Цанги ER32' },
        { to: '/catalog/bolt-shestigrannyi-din-933-prochnost-8-8', label: 'Болты класса 8.8' },
        { to: '/catalog/nerzhaveyushchii-krepezh', label: 'Нержавеющий крепёж' },
      ]"
    />

    <section class="card text">
      <h2>Классы прочности болтов (ISO 898-1)</h2>
      <p>Первое число × 100 — номинальный предел прочности на разрыв (МПа). Произведение первого и второго числа × 10 — предел текучести (МПа). Класс гайки выбирают не ниже первого числа болта.</p>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Класс</th>
              <th>Прочность Rm, МПа</th>
              <th>Текучесть Re, МПа</th>
              <th>Гайка</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in BOLT_CLASSES" :key="row.code">
              <th scope="row">{{ row.code }}</th>
              <td>{{ row.tensile }}</td>
              <td>{{ row.yieldStrength }}</td>
              <td>не ниже {{ row.nutClass }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h2>Нержавеющий крепёж (ISO 3506-1)</h2>
      <p>Буква и первая цифра задают группу стали, число после дефиса × 10 — минимальный предел прочности в МПа.</p>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Маркировка</th>
              <th>Сталь</th>
              <th>Прочность Rm, МПа</th>
              <th>Текучесть Rp0,2, МПа</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in STAINLESS_CLASSES" :key="row.code">
              <th scope="row">{{ row.code }}</th>
              <td>{{ row.steelInfo.alloy }}</td>
              <td>≥ {{ row.tensile }}</td>
              <td>≥ {{ row.yieldStrength }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h2>Подробнее в справочнике</h2>
      <ul>
        <li><NuxtLink to="/spravochnik/klassy-prochnosti-boltov-i-gaek">Классы прочности болтов и гаек, моменты затяжки</NuxtLink></li>
        <li><NuxtLink to="/spravochnik/nerzhaveyushchii-krepezh-a2-a4">Нержавеющий крепёж А2 и А4</NuxtLink></li>
        <li><NuxtLink to="/spravochnik/oboznachenie-plastin-iso-1832-cnmg">Обозначение пластин по ISO 1832</NuxtLink></li>
        <li><NuxtLink to="/spravochnik/konusy-bt-sk-hsk-nt-cangi-er">Конусы BT, SK, HSK и цанги ER</NuxtLink></li>
      </ul>

      <h2>Оговорки</h2>
      <ul>
        <li>Для пластин ISO 1832 расшифровываются только стандартные буквы; незнакомые обозначения помечаются честно, без догадок.</li>
        <li>Для резьбы М3–М24 приведены шаг крупной резьбы, ключ (ISO и DIN) и сверло под режущий метчик. Для мелкого шага диаметр сверла указан ориентировочно как d − P.</li>
        <li>Цифры справочные: для ответственных узлов сверяйте параметры по каталогу производителя или чертежу.</li>
      </ul>
    </section>
  </div>
</template>

<style scoped lang="scss">
.marking-page {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

header p {
  max-width: 760px;
  margin: var(--space-2) 0 0;
  color: var(--text-muted);
}

.card {
  min-width: 0;
  padding: var(--space-5);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background: var(--surface-card);
}

.decoder-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.clear-btn {
  display: grid;
  width: 34px;
  height: 34px;
  border: 0;
  border-radius: var(--radius-xs);
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  place-items: center;
}

.clear-btn:hover {
  background: var(--surface-active);
  color: var(--text-strong);
}

.examples {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.output {
  margin-top: var(--space-4);
  padding: var(--space-4);
  border-radius: var(--radius-md);
  background: var(--surface-active);
}

.output-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3);
}

.code {
  color: var(--text-strong);
  font-family: var(--font-mono);
  font-size: var(--text-xl);
}

.summary {
  margin: var(--space-2) 0 0;
  color: var(--text-default);
  font-weight: 600;
}

.parts {
  margin: var(--space-4) 0 0;
}

.parts div {
  display: grid;
  align-items: baseline;
  padding: var(--space-2) 0;
  border-top: 1px solid var(--border-subtle);
  gap: var(--space-2) var(--space-4);
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.3fr);
}

.parts dt {
  display: flex;
  align-items: baseline;
  gap: var(--space-2);
  color: var(--text-muted);
}

.token {
  display: inline-block;
  padding: 2px var(--space-2);
  border-radius: var(--radius-xs);
  background: var(--surface-card);
  border: 1px solid var(--border-default);
  color: var(--text-strong);
  font-family: var(--font-mono);
  font-size: var(--text-sm);
  font-weight: 700;
  white-space: nowrap;
}

.label {
  font-size: var(--text-sm);
}

.parts dd {
  margin: 0;
  color: var(--text-strong);
  font-weight: 600;
}

.parts .is-unknown dd {
  color: var(--warning-soft-text);
}

.note,
.placeholder {
  margin: var(--space-3) 0 0;
  color: var(--text-muted);
  font-size: var(--text-sm);
  line-height: 1.5;
}

.placeholder {
  margin-top: 0;
}

.unknown-title {
  margin: 0;
  color: var(--text-strong);
  font-weight: 700;
}

.actions {
  margin-top: var(--space-4);
}

.output :deep(.write-manager) {
  margin-top: var(--space-3);
  max-width: 420px;
}

.text h2 {
  margin: 0 0 var(--space-3);
  font-size: var(--text-lg);
}

.text h2:not(:first-child) {
  margin-top: var(--space-6);
}

.text p,
.text li {
  max-width: 75ch;
  line-height: 1.6;
}

.table-wrap {
  margin: var(--space-3) 0;
  overflow-x: auto;
}

table {
  width: 100%;
  min-width: 460px;
  border-collapse: collapse;
  font-size: var(--text-sm);
}

th,
td {
  padding: var(--space-2) var(--space-3);
  border-bottom: 1px solid var(--border-subtle);
  text-align: left;
}

@media (max-width: 560px) {
  .card {
    padding: var(--space-4);
  }

  .parts div {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
