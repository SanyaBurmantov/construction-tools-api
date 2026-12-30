/**
 * Логика тренажёра штангенциркуля (ГОСТ 166-89, нониус 0,1 и 0,05 мм)
 * и гладкого микрометра МК25 (ГОСТ 6507-90, шаг винта 0,5 мм, цена деления 0,01 мм).
 *
 * Без импортов из Nuxt — файл тестируется напрямую под Node.
 */

export type CaliperPrecision = '0.1' | '0.05'
export type InstrumentId = 'shc01' | 'shc005' | 'mk25'

export interface InstrumentSpec {
  id: InstrumentId
  label: string
  shortLabel: string
  /** Цена деления, мм. */
  stepMm: number
  /** Сколько шагов в одном миллиметре (10, 20 или 100). */
  stepsPerMm: number
  /** Знаков после запятой при выводе. */
  decimals: 1 | 2
  minMm: number
  maxMm: number
}

export const INSTRUMENTS: Record<InstrumentId, InstrumentSpec> = {
  shc01: {
    id: 'shc01',
    label: 'Штангенциркуль 0,1 мм',
    shortLabel: 'ШЦ 0,1 мм',
    stepMm: 0.1,
    stepsPerMm: 10,
    decimals: 1,
    minMm: 0,
    maxMm: 100,
  },
  shc005: {
    id: 'shc005',
    label: 'Штангенциркуль 0,05 мм',
    shortLabel: 'ШЦ 0,05 мм',
    stepMm: 0.05,
    stepsPerMm: 20,
    decimals: 2,
    minMm: 0,
    maxMm: 100,
  },
  mk25: {
    id: 'mk25',
    label: 'Микрометр МК25 (0,01 мм)',
    shortLabel: 'МК25',
    stepMm: 0.01,
    stepsPerMm: 100,
    decimals: 2,
    minMm: 0,
    maxMm: 25,
  },
}

/**
 * Геометрия нониуса по ГОСТ 166-89 (модуль 2):
 * — 0,1 мм: 10 делений на длине 19 мм (шаг 1,9 мм);
 * — 0,05 мм: 20 делений на длине 39 мм (шаг 1,95 мм).
 * Отступ левого края рамки влево от нулевой риски нониуса — 5 мм:
 * на настоящем ШЦ именно из-за этого отступа новички путают край рамки с нулём.
 */
export const CALIPER_FRAME_OFFSET_MM = 5
export const CALIPER_BEAM_MAX_MM = 150

export interface VernierGeometry {
  precision: CaliperPrecision
  /** Число делений нониуса (10 или 20). */
  divisions: number
  /** Длина шкалы нониуса, мм (19 или 39). */
  lengthMm: number
  /** Шаг между соседними рисками нониуса, мм (1,9 или 1,95). */
  divisionStepMm: number
  /** Шаг нониуса в целых единицах `1 / stepsPerMm` (19 или 39) — для расчётов без погрешности float. */
  divisionStepInSteps: number
  stepsPerMm: number
  stepMm: number
}

export const VERNIER_GEOMETRY: Record<CaliperPrecision, VernierGeometry> = {
  '0.1': {
    precision: '0.1',
    divisions: 10,
    lengthMm: 19,
    divisionStepMm: 1.9,
    divisionStepInSteps: 19,
    stepsPerMm: 10,
    stepMm: 0.1,
  },
  '0.05': {
    precision: '0.05',
    divisions: 20,
    lengthMm: 39,
    divisionStepMm: 1.95,
    divisionStepInSteps: 39,
    stepsPerMm: 20,
    stepMm: 0.05,
  },
}

/** Приводит произвольное значение в мм к допустимому целому числу шагов инструмента. */
export function clampSteps(instrument: InstrumentId, valueMm: number): number {
  const spec = INSTRUMENTS[instrument]
  const raw = Math.round(valueMm * spec.stepsPerMm)
  const maxSteps = Math.round(spec.maxMm * spec.stepsPerMm)
  return Math.max(0, Math.min(maxSteps, raw))
}

/** Переводит целое число шагов в точное значение в мм (без хвостов вида 23.700000000000003). */
export function stepsToMm(instrument: InstrumentId, steps: number): number {
  const spec = INSTRUMENTS[instrument]
  return Number((steps / spec.stepsPerMm).toFixed(spec.decimals))
}

/** Форматирует размер в мм по-русски (с запятой и фиксированным числом знаков). */
export function formatMm(valueMm: number, decimals: 1 | 2): string {
  return valueMm.toFixed(decimals).replace('.', ',')
}

/**
 * Положение i-й риски нониуса на основной шкале, мм.
 * Считается в целых шагах, чтобы совпавшая риска давала точно целое число миллиметров.
 */
export function vernierTickMm(valueSteps: number, precision: CaliperPrecision, tickIndex: number): number {
  const geo = VERNIER_GEOMETRY[precision]
  return (valueSteps + tickIndex * geo.divisionStepInSteps) / geo.stepsPerMm
}

export interface CaliperReading {
  totalMm: number
  /** Целые миллиметры слева от нулевой риски нониуса. */
  wholeMm: number
  /** Индекс совпавшей риски нониуса (0..9 для 0,1 мм; 0..19 для 0,05 мм). */
  vernierIndex: number
  /** Дробная часть по нониусу, мм. */
  fractionMm: number
  /** Риска на основной шкале, с которой точно совпала риска нониуса, мм. */
  mainMatchMm: number
  /** Подпись совпавшей риски в привычном виде («7», «3,5», «0»). */
  vernierMarkLabel: string
  /** Пошаговое объяснение для режима «Учёба» и разбора ошибок. */
  steps: [string, string, string]
}

/** Пошаговое чтение штангенциркуля. */
export function readCaliper(valueMm: number, precision: CaliperPrecision): CaliperReading {
  const instrument: InstrumentId = precision === '0.1' ? 'shc01' : 'shc005'
  const geo = VERNIER_GEOMETRY[precision]
  const steps = clampSteps(instrument, valueMm)
  const wholeMm = Math.floor(steps / geo.stepsPerMm)
  const vernierIndex = steps % geo.stepsPerMm
  const decimals: 1 | 2 = precision === '0.1' ? 1 : 2
  const fractionMm = Number((vernierIndex * geo.stepMm).toFixed(decimals))
  const totalMm = stepsToMm(instrument, steps)
  // Модуль 2: i-я риска нониуса сдвинута на (2 - step) * i, поэтому при i = vernierIndex
  // сумма whole + vernierIndex*step + vernierIndex*(2 - step) = whole + 2*vernierIndex.
  const mainMatchMm = wholeMm + 2 * vernierIndex

  let vernierMarkLabel: string
  let step2: string
  if (vernierIndex === 0) {
    vernierMarkLabel = '0'
    step2 = `Нулевая риска нониуса совпала точно с риской ${wholeMm} мм → ${formatMm(0, decimals)} мм`
  } else if (precision === '0.1') {
    vernierMarkLabel = String(vernierIndex)
    step2 = `Совпала риска ${vernierMarkLabel} нониуса (с риской ${mainMatchMm} мм) → +${formatMm(fractionMm, 1)} мм`
  } else {
    const tenths = Math.floor(vernierIndex / 2)
    const isHalf = vernierIndex % 2 === 1
    vernierMarkLabel = isHalf ? `между ${tenths} и ${tenths + 1 === 10 ? 0 : tenths + 1}` : String(tenths)
    step2 = `Совпала риска ${vernierMarkLabel} (${vernierIndex}-е деление, риска ${mainMatchMm} мм) → +${formatMm(fractionMm, 2)} мм`
  }

  return {
    totalMm,
    wholeMm,
    vernierIndex,
    fractionMm,
    mainMatchMm,
    vernierMarkLabel,
    steps: [
      `Целых миллиметров — ${wholeMm} (последняя риска слева от нуля нониуса)`,
      step2,
      `Итого ${formatMm(totalMm, decimals)} мм`,
    ],
  }
}

export interface MicrometerReading {
  totalMm: number
  /** Целые миллиметры по верхней шкале стебля (0..25). */
  wholeMm: number
  /** Видна ли нижняя полумиллиметровая риска за целым миллиметром. */
  hasHalfMm: boolean
  /** Показание по стеблю целиком (wholeMm или wholeMm + 0.5). */
  stemMm: number
  /** Деление барабана на продольной линии стебля (0..49). */
  drumDivision: number
  /** Вклад барабана, мм (0..0.49). */
  drumMm: number
  /** Пошаговое объяснение для режима «Учёба» и разбора ошибок. */
  steps: [string, string, string, string]
}

/** Пошаговое чтение гладкого микрометра МК25 (шаг винта 0,5 мм, барабан 50 делений). */
export function readMicrometer(valueMm: number): MicrometerReading {
  const steps = clampSteps('mk25', valueMm)
  const wholeMm = Math.floor(steps / 100)
  const rem = steps % 100
  const hasHalfMm = rem >= 50
  const drumDivision = rem % 50
  const stemMm = wholeMm + (hasHalfMm ? 0.5 : 0)
  const drumMm = Number((drumDivision * 0.01).toFixed(2))
  const totalMm = stepsToMm('mk25', steps)

  const halfText = hasHalfMm
    ? `Нижняя риска ${formatMm(wholeMm + 0.5, 1)} мм видна → +0,50 мм`
    : `Нижняя риска ${formatMm(wholeMm + 0.5, 1)} мм скрыта под барабаном → +0,00 мм`

  return {
    totalMm,
    wholeMm,
    hasHalfMm,
    stemMm,
    drumDivision,
    drumMm,
    steps: [
      `Верхняя шкала стебля — ${wholeMm} мм`,
      halfText,
      `Барабан — деление ${drumDivision} → +${formatMm(drumMm, 2)} мм`,
      `Итого ${formatMm(totalMm, 2)} мм`,
    ],
  }
}

/**
 * Разбирает введённый ответ пользователя: принимает запятую и точку,
 * допускает пробелы и необязательное «мм» в конце.
 */
export function parseMeasurementInput(raw: string): number | null {
  const cleaned = raw
    .trim()
    .replace(/\s*(?:мм|mm)\.?$/i, '')
    .replace(/\s+/g, '')
    .replace(',', '.')
  if (!cleaned) return null
  if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(cleaned)) return null
  const value = Number(cleaned)
  if (!Number.isFinite(value) || value < 0) return null
  return value
}

export type MistakeKind =
  | 'correct'
  | 'frame_edge'
  | 'half_mm_missed'
  | 'half_mm_extra'
  | 'whole_mm_off'
  | 'hundredths_place'
  | 'fraction_only'
  | 'other'

export interface AnswerCheck {
  correct: boolean
  kind: MistakeKind
  summary: string
  explanation: string
  /** Пошаговое чтение верного значения. */
  steps: string[]
}

type Mistake = [kind: MistakeKind, explanation: string]
const same = (a: number, b: number) => Math.abs(a - b) < 1e-6

/** От частых и точно узнаваемых ошибок — к общим. */
function micrometerMistake(reading: MicrometerReading, user: number): Mistake {
  const { totalMm, wholeMm, hasHalfMm, stemMm, drumDivision } = reading
  const half = formatMm(wholeMm + 0.5, 1)
  if (hasHalfMm && same(user, totalMm - 0.5))
    return ['half_mm_missed', `Забыли прибавить 0,5 мм: нижняя риска ${half} мм уже открылась из-под барабана.`]
  if (!hasHalfMm && same(user, totalMm + 0.5))
    return ['half_mm_extra', `Прибавили лишние 0,5 мм: нижняя риска ${half} мм ещё закрыта барабаном.`]
  if (same(user, totalMm + 1) || same(user, totalMm - 1))
    return ['whole_mm_off', `Ошиблись на целый миллиметр: по верхней шкале видно ${wholeMm} мм.`]
  if (drumDivision > 0 && drumDivision < 10 && same(user, stemMm + drumDivision / 10))
    return ['hundredths_place', `Деление ${drumDivision} барабана — это 0,0${drumDivision} мм, а не 0,${drumDivision} мм.`]
  if (user >= stemMm && user < stemMm + 0.5)
    return ['fraction_only', `Стебель прочитан верно, ${formatMm(stemMm, 1)} мм, но на линии стоит деление ${drumDivision} барабана.`]
  return ['other', 'Сверьте целые миллиметры сверху, полумиллиметровую риску снизу и деление барабана на линии.']
}

function caliperMistake(reading: CaliperReading, user: number): Mistake {
  const { totalMm, wholeMm, vernierIndex, vernierMarkLabel } = reading
  if (Math.floor(user + 1e-6) === wholeMm - CALIPER_FRAME_OFFSET_MM)
    return ['frame_edge', 'Похоже, вы считали от левого края рамки, а не от нулевой риски нониуса.']
  if (same(user, totalMm + 1) || same(user, totalMm - 1))
    return ['whole_mm_off', `Ошиблись на целый миллиметр: ближайшая риска слева от нуля нониуса — ${wholeMm} мм.`]
  if (vernierMarkLabel.startsWith('между') && vernierIndex === 1 && same(user, wholeMm + 0.5))
    return ['hundredths_place', 'Первое деление нониуса — это 0,05 мм, а не 0,5 мм.']
  if (Math.floor(user + 1e-6) === wholeMm)
    return ['fraction_only', `Целые миллиметры верны, но совпала другая риска нониуса: ${vernierMarkLabel}.`]
  return ['other', 'Сначала найдите целые миллиметры слева от нуля нониуса, затем прибавьте совпавшую риску.']
}

/** Проверяет ответ и объясняет типичную ошибку. */
export function checkAnswer(instrument: InstrumentId, targetMm: number, userMm: number): AnswerCheck {
  const target = stepsToMm(instrument, clampSteps(instrument, targetMm))
  const text = `${formatMm(target, INSTRUMENTS[instrument].decimals)} мм`
  const correct = same(userMm, target)
  const micrometer = instrument === 'mk25' ? readMicrometer(target) : null
  const caliper = readCaliper(target, instrument === 'shc01' ? '0.1' : '0.05')
  const [kind, explanation]: Mistake = correct
    ? ['correct', 'Размер прочитан точно.']
    : micrometer ? micrometerMistake(micrometer, userMm) : caliperMistake(caliper, userMm)
  return {
    correct,
    kind,
    summary: correct ? `Верно: ${text}` : `Неверно, правильно ${text}`,
    explanation,
    steps: (micrometer ?? caliper).steps,
  }
}

/** Приводит строку параметра `?nabor=` к аккуратному идентификатору набора (до 16 символов). */
export function normalizeSetCode(raw: string | null | undefined): string {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/[^0-9a-zA-Zа-яА-Я_-]/g, '')
    .slice(0, 16)
  return cleaned
}

/** Детерминированный 32-битный хэш FNV-1a для превращения кода набора в сид PRNG. */
function hashSeed(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** Простой детерминированный PRNG Mulberry32 — один и тот же код набора даёт одинаковые числа везде. */
function createRng(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function pickInt(rng: () => number, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1))
}

function shuffle<T>(items: T[], rng: () => number): T[] {
  const arr = [...items]
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j]!, arr[i]!]
  }
  return arr
}

export const EXAM_QUESTION_COUNT = 10

/**
 * Генерирует 10 методически разнообразных размеров для экзамена.
 * Для одинаковых `instrument` и `setCode` результат всегда один и тот же —
 * преподаватель раздаёт ссылку `?nabor=1234`, и вся группа решает один вариант.
 */
export function generateExamSet(instrument: InstrumentId, setCode: string, count = EXAM_QUESTION_COUNT): number[] {
  const normalized = normalizeSetCode(setCode) || '1234'
  const rng = createRng(hashSeed(`${instrument}:${normalized}`))
  const used = new Set<number>()
  const result: number[] = []

  const addUnique = (steps: number) => {
    const clamped = clampSteps(instrument, steps / INSTRUMENTS[instrument].stepsPerMm)
    if (used.has(clamped)) return false
    used.add(clamped)
    result.push(stepsToMm(instrument, clamped))
    return true
  }

  if (instrument === 'shc01') {
    // 10 разных дробных окончаний 0..9: есть и целый размер, и сложные .8/.9 у границы миллиметра.
    const fracs = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], rng)
    for (let i = 0; i < count; i += 1) {
      const frac = fracs[i % fracs.length]!
      // Минимум 7 мм, чтобы край рамки (-5 мм) всегда оставался на шкале.
      for (let tries = 0; tries < 50; tries += 1) {
        const whole = pickInt(rng, 7, 88)
        if (addUnique(whole * 10 + frac)) break
      }
    }
    return shuffle(result, rng)
  }

  if (instrument === 'shc005') {
    // Половина заданий на «половинки» (сотые с 5 на конце), часть на ровные десятые и один целый.
    const oddFracs = shuffle([1, 3, 5, 7, 9, 11, 13, 15, 17, 19], rng).slice(0, 5)
    const evenFracs = shuffle([2, 4, 6, 8, 10, 12, 14, 16, 18], rng).slice(0, 4)
    const fracs = shuffle([0, ...oddFracs, ...evenFracs], rng)
    for (let i = 0; i < count; i += 1) {
      const frac = fracs[i % fracs.length]!
      for (let tries = 0; tries < 50; tries += 1) {
        const whole = pickInt(rng, 7, 88)
        if (addUnique(whole * 20 + frac)) break
      }
    }
    return shuffle(result, rng)
  }

  // Микрометр МК25: 5 размеров с видимой нижней риской 0,5 мм и 5 без неё,
  // включая малые сотые (.01..09) и пограничные значения (.43..48, .93..98).
  const buckets: Array<{ hasHalf: boolean, minDrum: number, maxDrum: number }> = [
    { hasHalf: false, minDrum: 0, maxDrum: 0 },
    { hasHalf: false, minDrum: 2, maxDrum: 9 },
    { hasHalf: false, minDrum: 12, maxDrum: 29 },
    { hasHalf: false, minDrum: 30, maxDrum: 42 },
    { hasHalf: false, minDrum: 43, maxDrum: 48 },
    { hasHalf: true, minDrum: 0, maxDrum: 0 },
    { hasHalf: true, minDrum: 2, maxDrum: 9 },
    { hasHalf: true, minDrum: 12, maxDrum: 29 },
    { hasHalf: true, minDrum: 30, maxDrum: 42 },
    { hasHalf: true, minDrum: 43, maxDrum: 48 },
  ]
  for (let i = 0; i < count; i += 1) {
    const bucket = buckets[i % buckets.length]!
    for (let tries = 0; tries < 50; tries += 1) {
      const whole = pickInt(rng, 1, 23)
      const drum = pickInt(rng, bucket.minDrum, bucket.maxDrum)
      const steps = whole * 100 + (bucket.hasHalf ? 50 : 0) + drum
      if (addUnique(steps)) break
    }
  }
  return shuffle(result, rng)
}

/** Четырёхзначный код набора для кнопки «Новый набор» (легко продиктовать в аудитории). */
export function randomSetCode(random = Math.random): string {
  return String(1000 + Math.floor(random() * 9000))
}

/** Возвращает допустимый код инструмента из query-параметра. */
export function parseInstrumentParam(raw: unknown): InstrumentId | null {
  const value = Array.isArray(raw) ? raw[0] : raw
  if (value === 'shc01' || value === 'shc005' || value === 'mk25') return value
  return null
}
