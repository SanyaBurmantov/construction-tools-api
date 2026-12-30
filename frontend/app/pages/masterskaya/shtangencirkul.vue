<script setup lang="ts">
import { copyText } from '~/utils/clipboard'
import {
  checkAnswer,
  clampSteps,
  EXAM_QUESTION_COUNT,
  formatMm,
  generateExamSet,
  INSTRUMENTS,
  normalizeSetCode,
  parseInstrumentParam,
  parseMeasurementInput,
  randomSetCode,
  readCaliper,
  readMicrometer,
  stepsToMm,
  type AnswerCheck,
  type CaliperPrecision,
  type InstrumentId,
} from '~/utils/vernier'

usePageSeo({
  title: 'Тренажёр штангенциркуля и микрометра онлайн — чтение шкалы',
  description: 'Интерактивный тренажёр штангенциркуля (нониус 0,1 и 0,05 мм) и гладкого микрометра МК25 (0,01 мм): учёба по шагам, экзамен из 10 размеров с разбором ошибок и ссылкой на вариант для группы.',
  path: '/masterskaya/shtangencirkul',
})

const route = useRoute()
const router = useRouter()
const { absoluteUrl } = useSite()
const toast = useAppToast()

const activeTab = ref<'caliper' | 'micrometer'>('caliper')
const caliperPrecision = ref<CaliperPrecision>('0.1')
const mode = ref<'learn' | 'exam'>('learn')

// Страница в общем кэше: набор из ссылки читает только браузер.
onMounted(async () => {
  const code = normalizeSetCode([route.query.nabor].flat()[0])
  if (!code) return
  const tool = parseInstrumentParam(route.query.tool)
  if (tool === 'mk25') activeTab.value = 'micrometer'
  if (tool === 'shc005') caliperPrecision.value = '0.05'
  setCode.value = code
  await nextTick()
  mode.value = 'exam'
})

const instrumentTabs = [
  { value: 'caliper', label: 'Штангенциркуль' },
  { value: 'micrometer', label: 'Микрометр МК25' },
]

const currentInstrument = computed<InstrumentId>(() => {
  if (activeTab.value === 'micrometer') return 'mk25'
  return caliperPrecision.value === '0.1' ? 'shc01' : 'shc005'
})

const currentSpec = computed(() => INSTRUMENTS[currentInstrument.value])

// ---- Состояние режима «Учёба» (стартовые размеры фиксированы, чтобы не было расхождения SSR) ----
const learnValues = reactive<Record<InstrumentId, number>>({
  shc01: 23.7,
  shc005: 18.35,
  mk25: 12.84,
})

const learnMm = computed({
  get: () => learnValues[currentInstrument.value],
  set: (next: number) => {
    const id = currentInstrument.value
    learnValues[id] = stepsToMm(id, clampSteps(id, next))
  },
})

function nudgeLearn(deltaMm: number) {
  learnMm.value = learnMm.value + deltaMm
}

function randomizeLearn() {
  const id = currentInstrument.value
  const spec = INSTRUMENTS[id]
  const minSteps = id === 'mk25' ? 100 : 7 * spec.stepsPerMm
  const maxSteps = id === 'mk25' ? 2350 : 88 * spec.stepsPerMm
  const nextSteps = minSteps + Math.floor(Math.random() * (maxSteps - minSteps + 1))
  learnValues[id] = stepsToMm(id, nextSteps)
}

const learnCaliperReading = computed(() => readCaliper(learnValues[currentInstrument.value === 'shc005' ? 'shc005' : 'shc01'], caliperPrecision.value))
const learnMicroReading = computed(() => readMicrometer(learnValues.mk25))

// ---- Состояние режима «Экзамен» ----
interface ExamHistoryItem {
  targetMm: number
  userMm: number
  check: AnswerCheck
}

const setCode = ref('1234')
const examQuestions = computed(() => generateExamSet(currentInstrument.value, setCode.value, EXAM_QUESTION_COUNT))
const examIndex = ref(0)
const examInput = ref('')
const examInputError = ref('')
const currentCheck = ref<AnswerCheck | null>(null)
const examHistory = ref<ExamHistoryItem[]>([])
const examFinished = ref(false)

const currentTargetMm = computed(() => examQuestions.value[examIndex.value] ?? 0)
const examCorrectCount = computed(() => examHistory.value.filter(item => item.check.correct).length)

function resetExamState() {
  examIndex.value = 0
  examInput.value = ''
  examInputError.value = ''
  currentCheck.value = null
  examHistory.value = []
  examFinished.value = false
}

function syncExamUrl() {
  if (!import.meta.client || mode.value !== 'exam') return
  const query: Record<string, string> = { nabor: setCode.value }
  if (currentInstrument.value !== 'shc01') query.tool = currentInstrument.value
  void router.replace({ query })
}

// Смена инструмента в экзамене начинает прохождение этого набора для нового инструмента.
watch(currentInstrument, () => {
  resetExamState()
  syncExamUrl()
})

function switchMode(next: 'learn' | 'exam') {
  if (mode.value === next) return
  mode.value = next
  if (next === 'exam') {
    resetExamState()
    syncExamUrl()
  }
}

function startNewExamSet() {
  setCode.value = randomSetCode()
  resetExamState()
  syncExamUrl()
}

function repeatCurrentSet() {
  resetExamState()
}

function submitExamAnswer() {
  if (currentCheck.value) {
    nextExamQuestion()
    return
  }
  const parsed = parseMeasurementInput(examInput.value)
  if (parsed === null) {
    examInputError.value = `Введите число в мм, например ${currentInstrument.value === 'shc01' ? '23,7' : '12,84'}`
    return
  }
  examInputError.value = ''
  const result = checkAnswer(currentInstrument.value, currentTargetMm.value, parsed)
  currentCheck.value = result
  examHistory.value.push({
    targetMm: currentTargetMm.value,
    userMm: parsed,
    check: result,
  })
}

function nextExamQuestion() {
  if (examIndex.value + 1 >= examQuestions.value.length) {
    examFinished.value = true
    currentCheck.value = null
    return
  }
  examIndex.value += 1
  examInput.value = ''
  examInputError.value = ''
  currentCheck.value = null
}

function examShareUrl(): string {
  const params = new URLSearchParams()
  if (currentInstrument.value !== 'shc01') params.set('tool', currentInstrument.value)
  params.set('nabor', setCode.value)
  const pathWithQuery = `/masterskaya/shtangencirkul?${params.toString()}`
  return absoluteUrl(pathWithQuery)
}

async function copySetLink() {
  const url = examShareUrl()
  const ok = await copyText(url)
  if (ok) toast.success(`Ссылка на набор № ${setCode.value} скопирована`)
  else toast.error('Не удалось скопировать ссылку — скопируйте адрес из строки браузера')
}

// Значение, которое сейчас отображает SVG (в учёбе — ползунок, в экзамене — загаданный размер).
const displayedMm = computed(() => (mode.value === 'learn' ? learnMm.value : currentTargetMm.value))
const showSvgHighlight = computed(() => mode.value === 'learn' || currentCheck.value !== null)
const showMeasureLabel = computed(() => mode.value === 'learn' || currentCheck.value !== null)

/** Сводная таблица характеристик (рендерится в HTML без JS). */
const SPEC_ROWS = [
  {
    name: 'Штангенциркуль ШЦ (0,1 мм)',
    standard: 'ГОСТ 166-89',
    step: '0,1 мм',
    scale: 'Нониус: 10 делений на 19 мм (модуль 2)',
    range: '0–125 / 0–150 мм',
  },
  {
    name: 'Штангенциркуль ШЦ (0,05 мм)',
    standard: 'ГОСТ 166-89',
    step: '0,05 мм',
    scale: 'Нониус: 20 делений на 39 мм (модуль 2)',
    range: '0–125 / 0–150 / 0–250 мм',
  },
  {
    name: 'Микрометр гладкий МК25',
    standard: 'ГОСТ 6507-90',
    step: '0,01 мм',
    scale: 'Шаг винта 0,5 мм, барабан 50 делений',
    range: '0–25 мм',
  },
]
</script>

<template>
  <div class="trainer-page">
    <UiBreadcrumbs
      :items="[
        { label: 'Главная', to: '/' },
        { label: 'Мастерская', to: '/masterskaya' },
        { label: 'Тренажёр штангенциркуля и микрометра' },
      ]"
    />

    <header class="page-header">
      <h1>Тренажёр штангенциркуля и микрометра</h1>
      <p>
        Двигайте рамку или крутите барабан, чтобы понять чтение шкалы по шагам, или пройдите экзамен из 10 размеров.
        Шкалы построены по настоящей геометрии нониуса и винта.
      </p>
    </header>

    <section class="card workspace">
      <!-- Верхняя панель: вкладки инструментов, режим и точность нониуса -->
      <UiTabs v-model="activeTab" :tabs="instrumentTabs" />

      <div class="toolbar">
        <div class="segmented" role="group" aria-label="Режим работы">
          <button
            type="button"
            class="seg-btn"
            :class="{ 'is-active': mode === 'learn' }"
            :aria-pressed="mode === 'learn'"
            @click="switchMode('learn')"
          >
            Учёба
          </button>
          <button
            type="button"
            class="seg-btn"
            :class="{ 'is-active': mode === 'exam' }"
            :aria-pressed="mode === 'exam'"
            @click="switchMode('exam')"
          >
            Экзамен (10)
          </button>
        </div>

        <div
          v-if="activeTab === 'caliper'"
          class="segmented"
          role="group"
          aria-label="Цена деления нониуса"
        >
          <button
            type="button"
            class="seg-btn"
            :class="{ 'is-active': caliperPrecision === '0.1' }"
            :aria-pressed="caliperPrecision === '0.1'"
            @click="caliperPrecision = '0.1'"
          >
            Нониус 0,1 мм
          </button>
          <button
            type="button"
            class="seg-btn"
            :class="{ 'is-active': caliperPrecision === '0.05' }"
            :aria-pressed="caliperPrecision === '0.05'"
            @click="caliperPrecision = '0.05'"
          >
            Нониус 0,05 мм
          </button>
        </div>
      </div>

      <!-- Статус-строка экзамена -->
      <div v-if="mode === 'exam'" class="exam-bar">
        <div class="exam-badges">
          <UiBadge tone="brand">
            {{ examFinished ? 'Экзамен завершён' : `Вопрос ${examIndex + 1} из ${examQuestions.length}` }}
          </UiBadge>
          <UiBadge tone="success">Верно: {{ examCorrectCount }}</UiBadge>
          <UiBadge tone="neutral">Набор № {{ setCode }}</UiBadge>
        </div>
        <div class="exam-bar-actions">
          <UiButton variant="secondary" size="sm" @click="copySetLink">
            <template #leading>
              <UiIcon name="copy" :size="15" />
            </template>
            Скопировать ссылку на набор
          </UiButton>
          <UiButton variant="ghost" size="sm" @click="startNewExamSet">
            Новый набор
          </UiButton>
        </div>
      </div>

      <!-- Рабочая область: SVG инструмента + панель разбора или форма ответа -->
      <div v-if="mode === 'learn' || !examFinished" class="trainer-grid">
        <div class="instrument-col">
          <MasterskayaCaliperView
            v-if="activeTab === 'caliper'"
            :model-value="displayedMm"
            :precision="caliperPrecision"
            :interactive="mode === 'learn'"
            :highlight="showSvgHighlight"
            :show-measure-label="showMeasureLabel"
            @update:model-value="learnMm = $event"
          />
          <MasterskayaMicrometerView
            v-else
            :model-value="displayedMm"
            :interactive="mode === 'learn'"
            :highlight="showSvgHighlight"
            :show-measure-label="showMeasureLabel"
            @update:model-value="learnMm = $event"
          />

          <!-- Крупные кнопки шага в режиме «Учёба» -->
          <div v-if="mode === 'learn'" class="step-controls" role="group" aria-label="Сдвиг шкалы кнопками">
            <UiButton
              variant="secondary"
              size="md"
              :disabled="learnMm <= currentSpec.minMm"
              @click="nudgeLearn(activeTab === 'micrometer' ? -0.5 : -1)"
            >
              {{ activeTab === 'micrometer' ? '−0,5 мм' : '−1 мм' }}
            </UiButton>
            <UiButton
              variant="secondary"
              size="md"
              :disabled="learnMm <= currentSpec.minMm"
              @click="nudgeLearn(-currentSpec.stepMm)"
            >
              −{{ formatMm(currentSpec.stepMm, currentSpec.decimals) }}
            </UiButton>
            <UiButton
              variant="secondary"
              size="md"
              :disabled="learnMm >= currentSpec.maxMm"
              @click="nudgeLearn(currentSpec.stepMm)"
            >
              +{{ formatMm(currentSpec.stepMm, currentSpec.decimals) }}
            </UiButton>
            <UiButton
              variant="secondary"
              size="md"
              :disabled="learnMm >= currentSpec.maxMm"
              @click="nudgeLearn(activeTab === 'micrometer' ? 0.5 : 1)"
            >
              {{ activeTab === 'micrometer' ? '+0,5 мм' : '+1 мм' }}
            </UiButton>
            <UiButton variant="ghost" size="sm" class="span-two" @click="randomizeLearn">
              Случайный размер
            </UiButton>
            <UiButton variant="ghost" size="sm" class="span-two" @click="learnMm = 0">
              Свести в ноль
            </UiButton>
          </div>
        </div>

        <!-- Правая / нижняя колонка: пошаговое чтение в «Учёбе» -->
        <aside v-if="mode === 'learn'" class="side-panel" aria-live="polite">
          <div class="reading-total">
            <span>Показание {{ currentSpec.shortLabel }}</span>
            <strong>{{ formatMm(learnMm, currentSpec.decimals) }} мм</strong>
          </div>

          <ol v-if="activeTab === 'caliper'" class="step-list">
            <li>
              <span class="dot dot-brand" aria-hidden="true" />
              <span>{{ learnCaliperReading.steps[0] }}</span>
            </li>
            <li>
              <span class="dot dot-success" aria-hidden="true" />
              <span>{{ learnCaliperReading.steps[1] }}</span>
            </li>
            <li class="step-final">
              <span class="dot dot-neutral" aria-hidden="true" />
              <strong>{{ learnCaliperReading.steps[2] }}</strong>
            </li>
          </ol>

          <ol v-else class="step-list">
            <li>
              <span class="dot dot-brand" aria-hidden="true" />
              <span>{{ learnMicroReading.steps[0] }}</span>
            </li>
            <li>
              <span
                class="dot"
                :class="learnMicroReading.hasHalfMm ? 'dot-warning' : 'dot-neutral'"
                aria-hidden="true"
              />
              <span>{{ learnMicroReading.steps[1] }}</span>
            </li>
            <li>
              <span class="dot dot-success" aria-hidden="true" />
              <span>{{ learnMicroReading.steps[2] }}</span>
            </li>
            <li class="step-final">
              <span class="dot dot-neutral" aria-hidden="true" />
              <strong>{{ learnMicroReading.steps[3] }}</strong>
            </li>
          </ol>

          <p class="side-note">
            <template v-if="activeTab === 'caliper'">
              Синим отмечены целые миллиметры и нулевая риска нониуса, зелёным — точно совпавшая пара рисок.
            </template>
            <template v-else>
              Синим — целые миллиметры сверху, жёлтым — видимая риска 0,5 мм снизу, зелёным — деление барабана на линии.
            </template>
          </p>
        </aside>

        <!-- Правая / нижняя колонка: форма ответа в «Экзамене» -->
        <aside v-else class="side-panel" aria-live="polite">
          <form class="exam-form" @submit.prevent="submitExamAnswer">
            <UiField
              label="Какой размер на шкале, мм?"
              for="exam-answer-input"
              :hint="currentInstrument === 'shc01' ? 'Точность 0,1 мм — можно с запятой или точкой' : 'Точность до сотых — можно с запятой или точкой'"
              :error="examInputError"
            >
              <UiInput
                id="exam-answer-input"
                v-model="examInput"
                type="text"
                inputmode="decimal"
                autocomplete="off"
                :disabled="currentCheck !== null"
                :invalid="Boolean(examInputError)"
                :placeholder="currentInstrument === 'shc01' ? 'Например, 23,7' : 'Например, 12,84'"
              />
            </UiField>

            <div class="exam-submit-row">
              <UiButton v-if="!currentCheck" type="submit" variant="primary" block>
                Проверить
              </UiButton>
              <UiButton v-else type="submit" variant="primary" block>
                {{ examIndex + 1 >= examQuestions.length ? 'Показать результат' : 'Следующий размер' }}
              </UiButton>
            </div>
          </form>

          <div v-if="currentCheck" class="exam-feedback">
            <UiAlert
              :tone="currentCheck.correct ? 'success' : 'danger'"
              :title="currentCheck.summary"
            >
              {{ currentCheck.explanation }}
            </UiAlert>
            <ol class="feedback-steps">
              <li v-for="(line, idx) in currentCheck.steps" :key="idx">{{ line }}</li>
            </ol>
          </div>
        </aside>
      </div>

      <!-- Итог экзамена после 10 вопросов -->
      <div v-else class="exam-summary">
        <div class="summary-head">
          <div>
            <p class="summary-kicker">Результат · {{ currentSpec.label }} · набор № {{ setCode }}</p>
            <p class="summary-score">
              <strong>{{ examCorrectCount }} из {{ examQuestions.length }}</strong>
              <span>верных ответов</span>
            </p>
          </div>
          <div class="summary-actions">
            <UiButton variant="primary" @click="startNewExamSet">Ещё раз (новый набор)</UiButton>
            <UiButton variant="secondary" @click="repeatCurrentSet">Повторить этот набор</UiButton>
            <UiButton variant="secondary" @click="copySetLink">
              <template #leading>
                <UiIcon name="copy" :size="15" />
              </template>
              Ссылка на набор
            </UiButton>
          </div>
        </div>

        <div class="table" style="--table-width: 440px">
          <table>
            <thead>
              <tr>
                <th>№</th>
                <th>Размер, мм</th>
                <th>Ваш ответ</th>
                <th>Разбор</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(item, idx) in examHistory" :key="idx">
                <td>{{ idx + 1 }}</td>
                <td class="mono">{{ formatMm(item.targetMm, currentSpec.decimals) }}</td>
                <td class="mono">{{ item.userMm.toLocaleString('ru-RU') }}</td>
                <td>
                  <UiBadge :tone="item.check.correct ? 'success' : 'danger'" size="sm">
                    {{ item.check.correct ? 'Верно' : 'Ошибка' }}
                  </UiBadge>
                  <span v-if="!item.check.correct" class="row-reason"> {{ item.check.explanation }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <!-- Полезный текст без JS: инструкция, ошибки, проверка нуля, для преподавателя -->
    <section class="card text">
      <h2>Параметры шкал по стандарту</h2>
      <div class="table" style="--table-width: 620px">
        <table>
          <thead>
            <tr>
              <th>Инструмент</th>
              <th>Стандарт</th>
              <th>Цена деления</th>
              <th>Устройство шкалы</th>
              <th>Диапазон</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in SPEC_ROWS" :key="row.name">
              <th scope="row">{{ row.name }}</th>
              <td>{{ row.standard }}</td>
              <td>{{ row.step }}</td>
              <td>{{ row.scale }}</td>
              <td>{{ row.range }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h2>Как читать штангенциркуль по шагам</h2>
      <ol>
        <li>
          <strong>Найдите целые миллиметры.</strong> Посмотрите на нулевую риску «0» на нониусе (не на левый край рамки)
          и найдите последнюю риску основной шкалы слева от неё. На некоторых штангенциркулях подписаны сантиметры
          (1, 2, 3…): умножайте цифру на 10, чтобы получить миллиметры.
        </li>
        <li>
          <strong>Найдите совпавшую риску нониуса.</strong> Проведите взглядом по шкале нониуса и найдите единственную риску,
          которая стала точным продолжением риски основной шкалы.
        </li>
        <li>
          <strong>Сложите значения.</strong> На нониусе 0,1 мм номер совпавшей риски даёт десятые доли (риска 7 → 0,7 мм).
          На нониусе 0,05 мм каждое деление равно 0,05 мм: подписанные цифры дают десятые, а промежуточный штрих между 3 и 4 —
          это 0,35 мм.
        </li>
      </ol>
      <p>
        <strong>Пример (нониус 0,1 мм):</strong> нулевая риска нониуса правее штриха 23 мм, но не дошла до 24 мм —
        целых 23 мм. С риской на штанге точно совпала 7-я риска нониуса → 0,7 мм. Размер детали — <strong>23,7 мм</strong>.
      </p>

      <h2>Как читать гладкий микрометр МК25</h2>
      <ol>
        <li>
          <strong>Верхняя шкала стебля (целые миллиметры).</strong> Найдите последний целый миллиметр, который открылся
          слева от скошенного края барабана. Длинные подписанные штрихи стоят каждые 5 мм (0, 5, 10, 15, 20, 25).
        </li>
        <li>
          <strong>Нижняя шкала стебля (полмиллиметра).</strong> Проверьте, показалась ли нижняя риска правее найденного
          целого миллиметра. Если видна — прибавьте <strong>0,50 мм</strong>.
        </li>
        <li>
          <strong>Шкала барабана (сотые миллиметра).</strong> Один полный оборот барабана равен 0,5 мм и разделён на
          50 делений, значит одно деление — 0,01 мм. Считайте номер риски барабана, совпавшей с продольной линией стебля,
          и прибавьте столько сотых миллиметра.
        </li>
      </ol>
      <p>
        <strong>Пример:</strong> на верхней шкале открыт штрих 12 мм, правее него видна нижняя риска (+0,50 мм),
        а на барабане с продольной линией совпало деление 34 (+0,34 мм). Итого: 12 + 0,50 + 0,34 = <strong>12,84 мм</strong>.
      </p>

      <h2>Частые ошибки</h2>
      <ul>
        <li>
          <strong>Отсчёт от края рамки штангенциркуля.</strong> Скошенный край рамки всегда стоит левее нулевой риски нониуса
          на несколько миллиметров — смотреть нужно строго на штрих «0».
        </li>
        <li>
          <strong>Пропущенная риска 0,5 мм на микрометре.</strong> Самая частая причина ошибки ровно на полмиллиметра:
          после целого миллиметра всегда проверяйте нижнюю шкалу.
        </li>
        <li>
          <strong>Ошибка на ±1 мм возле границы.</strong> Когда на барабане микрометра 47–49, кромка почти касается следующего
          целого миллиметра, но ноль барабана ещё не перешёл базовую линию — значит, новый миллиметр ещё не начался.
        </li>
        <li>
          <strong>Путаница в сотых и десятых.</strong> Деление 4 на барабане — это 0,04 мм, а не 0,4 мм; на нониусе 0,05 мм
          первое деление равно 0,05 мм, а не 0,5 мм.
        </li>
        <li>
          <strong>Зажим детали без трещотки.</strong> На микрометре деталь дожимают только за трещотку (2–3 щелчка), иначе
          скоба упруго разгибается и прибор занижает размер.
        </li>
      </ul>

      <h2>Как проверить ноль перед измерением</h2>
      <ul>
        <li>
          <strong>Штангенциркуль:</strong> протрите измерительные плоскости губок чистой салфеткой и сомкните их без усилия.
          Между губками не должно быть просвета, а нулевая и последняя риски нониуса должны точно совпадать со штрихами
          0 и 19 мм (для 0,1 мм) или 0 и 39 мм (для 0,05 мм).
        </li>
        <li>
          <strong>Микрометр МК25:</strong> протрите пятку и торец шпинделя, сведите их вращением <em>трещотки</em> до 2–3 щелчков.
          Кромка барабана должна стоять на нулевом штрихе стебля, а риска «0» барабана — точно на продольной базовой линии.
        </li>
      </ul>

      <h2>Преподавателю: как раздать один набор группе</h2>
      <p>
        Переключитесь в режим <strong>«Экзамен (10)»</strong>, выберите нужный инструмент (ШЦ 0,1 мм, ШЦ 0,05 мм или МК25)
        и нажмите <strong>«Скопировать ссылку на набор»</strong>. В адресе появится параметр <code>?nabor=…</code> —
        по этой ссылке у каждого в группе откроются одни и те же 10 размеров в том же порядке. Для следующей группы нажмите
        «Новый набор» и отправьте новую ссылку.
      </p>
    </section>

    <!-- Ненавязчивые ссылки на поиск в каталоге -->
    <section class="card catalog-links">
      <h2>Инструмент в каталоге</h2>
      <p>Если нужен живой инструмент для цеха или учебной мастерской:</p>
      <div class="links">
        <UiButton variant="secondary" to="/search?q=штангенциркуль">
          Найти штангенциркуль
        </UiButton>
        <UiButton variant="secondary" to="/search?q=микрометр">
          Найти микрометр
        </UiButton>
      </div>
    </section>
  </div>
</template>

<style scoped lang="scss">
.trainer-page {
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.page-header h1 {
  margin: 0;
}

.page-header p {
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

.card h2 {
  margin: 0 0 var(--space-3);
  font-size: var(--text-lg);
}

.workspace {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}

.segmented {
  display: inline-flex;
  max-width: 100%;
  padding: 3px;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-sm);
  background: var(--surface-sunken);
  gap: 3px;
}

.seg-btn {
  min-height: 38px;
  padding: 0 var(--space-3);
  border: 0;
  border-radius: var(--radius-xs);
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  font-size: var(--text-sm);
  font-weight: 700;
  transition:
    background var(--duration-fast) var(--ease-out),
    color var(--duration-fast) var(--ease-out),
    box-shadow var(--duration-fast) var(--ease-out);
  white-space: nowrap;
}

.seg-btn:hover {
  color: var(--text-strong);
}

.seg-btn:focus-visible {
  box-shadow: var(--shadow-focus);
  outline: none;
}

.seg-btn.is-active {
  background: var(--surface-card);
  color: var(--text-strong);
  box-shadow: var(--shadow-xs);
}

.exam-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-3);
  border-radius: var(--radius-sm);
  background: var(--surface-page);
  gap: var(--space-3);
}

.exam-badges,
.exam-bar-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}

.trainer-grid {
  display: grid;
  align-items: start;
  gap: var(--space-5);
  grid-template-columns: minmax(0, 1.75fr) minmax(0, 1fr);
}

.instrument-col {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: var(--space-3);
}

.step-controls {
  display: grid;
  gap: var(--space-2);
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.step-controls :deep(.ui-button) {
  min-height: 44px;
  padding-inline: var(--space-2);
}

.span-two {
  grid-column: span 2;
}

.side-panel {
  display: flex;
  min-width: 0;
  flex-direction: column;
  padding: var(--space-4);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background: var(--surface-page);
  gap: var(--space-4);
}

.reading-total span {
  display: block;
  color: var(--text-muted);
  font-size: var(--text-sm);
}

.reading-total strong {
  color: var(--text-strong);
  font-family: var(--font-mono);
  font-size: var(--text-2xl);
  font-variant-numeric: tabular-nums;
}

.step-list {
  display: flex;
  flex-direction: column;
  padding: 0;
  margin: 0;
  gap: var(--space-3);
  list-style: none;
}

.step-list li {
  display: flex;
  align-items: baseline;
  color: var(--text-default);
  font-size: var(--text-sm);
  gap: var(--space-2);
  line-height: 1.45;
}

.step-final {
  padding-top: var(--space-2);
  border-top: 1px solid var(--border-subtle);
  color: var(--text-strong);
}

.dot {
  flex: none;
  width: 9px;
  height: 9px;
  border-radius: var(--radius-full);
}

.dot-brand {
  background: var(--brand);
}

.dot-success {
  background: var(--success);
}

.dot-warning {
  background: var(--amber-600);
}

.dot-neutral {
  background: var(--gray-400);
}

.side-note {
  margin: 0;
  color: var(--text-muted);
  font-size: var(--text-xs);
  line-height: 1.5;
}

.exam-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.exam-feedback {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.feedback-steps {
  padding-left: var(--space-5);
  margin: 0;
  color: var(--text-default);
  font-size: var(--text-sm);
  line-height: 1.5;
}

.feedback-steps li + li {
  margin-top: var(--space-1);
}

.exam-summary {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.summary-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-4);
  border-radius: var(--radius-md);
  background: var(--surface-page);
  gap: var(--space-4);
}

.summary-kicker {
  margin: 0;
  color: var(--text-muted);
  font-size: var(--text-sm);
}

.summary-score {
  display: flex;
  align-items: baseline;
  margin: var(--space-1) 0 0;
  gap: var(--space-2);
}

.summary-score strong {
  color: var(--text-strong);
  font-size: var(--text-2xl);
  font-variant-numeric: tabular-nums;
}

.summary-score span {
  color: var(--text-muted);
  font-size: var(--text-sm);
}

.summary-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}

.mono {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
}

.row-reason {
  display: inline-block;
  margin-left: var(--space-1);
  color: var(--text-muted);
  font-size: var(--text-xs);
  white-space: normal;
}

/* ---- Таблицы и текстовый блок (в стиле calculator.scss) ---- */
.table {
  margin-bottom: var(--space-3);
  overflow-x: auto;
}

table {
  width: 100%;
  min-width: var(--table-width, 520px);
  border-collapse: collapse;
  font-size: var(--text-sm);
}

th,
td {
  padding: var(--space-2) var(--space-3);
  border-bottom: 1px solid var(--border-subtle);
  text-align: left;
  vertical-align: top;
}

.text p,
.text li {
  max-width: 75ch;
  line-height: 1.6;
}

.text h2:not(:first-child) {
  margin-top: var(--space-5);
}

.text code {
  padding: 1px var(--space-1);
  border-radius: var(--radius-xs);
  background: var(--surface-sunken);
  font-family: var(--font-mono);
  font-size: var(--text-xs);
}

.catalog-links p {
  margin: 0 0 var(--space-3);
  color: var(--text-muted);
}

.links {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-3);
}

@media (max-width: 960px) {
  .trainer-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 480px) {
  .card {
    padding: var(--space-4) var(--space-3);
  }

  .segmented {
    width: 100%;
  }

  .seg-btn {
    flex: 1;
    padding: 0 var(--space-2);
    font-size: var(--text-xs);
  }

  .step-controls :deep(.ui-button) {
    font-size: var(--text-sm);
  }
}
</style>
