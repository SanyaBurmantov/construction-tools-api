/**
 * Расшифровка маркировки деталей для /masterskaya/markirovka.
 * Чистая логика без импортов из Nuxt — тесты запускаются на голом Node.
 */
import { GAUGE_THREADS } from './screen-gauge.ts'

export type MarkingKind = 'bolt-class' | 'stainless' | 'iso-insert' | 'thread' | 'abrasive' | 'holder'

export interface MarkingPart {
  token: string
  label: string
  value: string
  unknown?: boolean
}

export interface MarkingResult {
  kind: MarkingKind
  category: string
  normalized: string
  summary: string
  parts: MarkingPart[]
  note?: string
  /** Что искать в каталоге: сама надпись «8.8» находит свёрла 8,8 мм. Нет — искать нечего. */
  search?: string
}

// Похожие кириллические буквы и знак умножения приводим к латинице.
const HOMOGLYPHS: Record<string, string> = {
  А: 'A', В: 'B', С: 'C', Е: 'E', Н: 'H', К: 'K', М: 'M', О: 'O', Р: 'P', Т: 'T', Х: 'X', '×': 'X',
}

export function normalizeMarking(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[АВСЕНКМОРТХ×]/g, ch => HOMOGLYPHS[ch] ?? ch)
    .replace(/,/g, '.')
    .replace(/[–—−]/g, '-')
    .replace(/\s+/g, ' ')
}

const fmt = (n: number) => Number(n.toFixed(2)).toLocaleString('ru-RU')

// ISO 898-1: номинальные значения прочности болтов, гайка — не ниже первого числа (ISO 898-2).
export const BOLT_CLASSES = ([[4, 6], [4, 8], [5, 6], [5, 8], [6, 8], [8, 8], [10, 9], [12, 9]] as const).map(
  ([first, second]) => ({
    code: `${first}.${second}`,
    first,
    second,
    tensile: first * 100,
    yieldStrength: first * second * 10,
    nutClass: first,
  })
)

// ISO 3506-1: аустенитные стали A2 и A4; предел прочности Rm = число × 10 МПа.
const STAINLESS_STEEL: Record<'A2' | 'A4', { name: string, alloy: string }> = {
  A2: { name: 'аустенитная нержавейка', alloy: 'AISI 304 (08Х18Н10), для улицы и влажной среды' },
  A4: { name: 'кислотостойкая нержавейка с молибденом', alloy: 'AISI 316 (10Х17Н13М2), для морской и агрессивной среды' },
}
const STAINLESS_YIELD: Record<50 | 70 | 80, number> = { 50: 210, 70: 450, 80: 600 }

export const STAINLESS_CLASSES = ([
  ['A2', 50], ['A2', 70], ['A4', 70], ['A4', 80],
] as const).map(([steel, grade]) => ({
  code: `${steel}-${grade}`,
  steel,
  steelInfo: STAINLESS_STEEL[steel],
  grade,
  tensile: grade * 10,
  yieldStrength: STAINLESS_YIELD[grade],
}))

// ISO 1832: только однозначные коды; незнакомая буква помечается «не расшифровано».
const ISO_SHAPE: Record<string, string> = {
  C: 'ромб 80°', D: 'ромб 55°', V: 'ромб 35°', S: 'квадрат 90°', T: 'треугольник 60°',
  W: 'тригон 80°', R: 'круглая', L: 'прямоугольник 90°', H: 'шестиугольник', O: 'восьмиугольник',
  A: 'параллелограмм 85°', B: 'параллелограмм 82°', K: 'параллелограмм 55°',
}
const ISO_CLEARANCE: Record<string, string> = {
  N: '0° (негативная)', A: '3°', B: '5°', C: '7°', P: '11°', D: '15°', E: '20°', F: '25°', G: '30°', O: 'специальный',
}
const ISO_TOLERANCE: Record<string, string> = {
  M: 'класс M (средний, спечённая)', G: 'класс G (точный, шлифованная)', U: 'класс U (увеличенный допуск, спечённая)',
  E: 'класс E (прецизионный, шлифованная)', H: 'класс H (точный, шлифованная)', C: 'класс C (прецизионный, шлифованная)',
}
const ISO_FIXING: Record<string, string> = {
  N: 'без отверстия, без стружколома', R: 'без отверстия, односторонний стружколом', F: 'без отверстия, двусторонний стружколом',
  A: 'цилиндрическое отверстие, без стружколома', M: 'цилиндрическое отверстие, односторонний стружколом',
  G: 'цилиндрическое отверстие, двусторонний стружколом', W: 'отверстие с зенковкой 40–60°, без стружколома',
  T: 'отверстие с зенковкой 40–60°, односторонний стружколом', B: 'отверстие с зенковкой 70–90°, без стружколома',
  H: 'отверстие с зенковкой 70–90°, односторонний стружколом',
  Q: 'отверстие с двусторонней зенковкой 40–60°, без стружколома',
  U: 'отверстие с двусторонней зенковкой 40–60°, двусторонний стружколом',
}
const ISO_THICKNESS: Record<string, string> = {
  '01': '1,59 мм', T1: '1,98 мм', '02': '2,38 мм', '03': '3,18 мм', T3: '3,97 мм',
  '04': '4,76 мм', '05': '5,56 мм', '06': '6,35 мм', '07': '7,94 мм', '09': '9,52 мм', '12': '12,70 мм',
}

// ISO 525: абразивные круги.
const ABRASIVE_GRAIN: Record<string, string> = {
  A: 'нормальный электрокорунд (для конструкционной стали)',
  WA: 'белый электрокорунд (для закалённой и инструментальной стали)',
  ZA: 'циркониевый электрокорунд (для тяжёлого шлифования и нержавейки)',
  C: 'чёрный карбид кремния (для чугуна, камня, цветных металлов)',
  GC: 'зелёный карбид кремния (для твёрдого сплава, стекла, керамики)',
}
const ABRASIVE_BOND: Record<string, string> = {
  BF: 'бакелитовая с армированием (отрезные и зачистные круги)',
  B: 'бакелитовая (смоляная)', V: 'керамическая', R: 'вулканитовая (резиновая)',
}

// Конусы 7:24, HSK (DIN 69893) и цанги ER (DIN 6499).
const TAPER_7_24_DIA: Record<string, string> = { '30': '31,75 мм', '40': '44,45 мм', '50': '69,85 мм' }
const HSK_FORM: Record<string, string> = {
  A: 'автосмена инструмента, подача СОЖ через шпиндель',
  B: 'тяжёлая обработка, автосмена, увеличенный фланец',
  C: 'ручной зажим, без пазов автосмены',
  D: 'тяжёлая обработка, ручной зажим',
  E: 'высокоскоростная обработка, симметричный без пазов',
  F: 'высокоскоростная обработка, уменьшенный конус',
}
const ER_COLLETS: Record<string, { d: string, l: string, range: string }> = {
  '11': { d: '11,5 мм', l: '18 мм', range: '1–7 мм' },
  '16': { d: '17 мм', l: '27,5 мм', range: '1–10 мм' },
  '20': { d: '21 мм', l: '31,5 мм', range: '1–13 мм' },
  '25': { d: '26 мм', l: '34 мм', range: '1–16 мм' },
  '32': { d: '33 мм', l: '40 мм', range: '2–20 мм' },
  '40': { d: '41 мм', l: '46 мм', range: '3–26 мм' },
}

function decodeBoltClass(norm: string): MarkingResult | null {
  const m = norm.match(/^(\d{1,2})\s*\.\s*(\d)$/)
  if (!m) return null
  const row = BOLT_CLASSES.find(item => item.code === `${m[1]}.${m[2]}`)
  if (!row) return null
  return {
    kind: 'bolt-class',
    category: 'Класс прочности болта',
    normalized: row.code,
    search: `болт ${row.code}`,
    summary: `Прочность ${row.tensile} МПа, текучесть ${row.yieldStrength} МПа, гайка не ниже класса ${row.nutClass}`,
    parts: [
      { token: String(row.first), label: 'Предел прочности Rm', value: `${row.tensile} МПа (${row.first} × 100)` },
      { token: `.${row.second}`, label: 'Предел текучести Re', value: `${row.yieldStrength} МПа (${row.first} × ${row.second} × 10)` },
      { token: 'Гайка', label: 'Подходящая гайка', value: `класс прочности не ниже ${row.nutClass}` },
    ],
    note: 'Номинальные значения по ISO 898-1. Гайка меньшего класса может сорваться раньше болта.',
  }
}

function decodeStainless(norm: string): MarkingResult | null {
  const m = norm.match(/^(A[24])[\s-]?(50|70|80)$/)
  if (!m) return null
  const steel = m[1] as 'A2' | 'A4'
  const grade = Number(m[2]) as 50 | 70 | 80
  const info = STAINLESS_STEEL[steel]
  const tensile = grade * 10
  return {
    kind: 'stainless',
    category: 'Нержавеющий крепёж',
    normalized: `${steel}-${grade}`,
    // Крепежа А4 в каталоге почти нет.
    search: steel === 'A2' ? 'болт А2' : undefined,
    summary: `${info.name}, прочность от ${tensile} МПа`,
    parts: [
      { token: steel, label: 'Сталь', value: `${info.name} — ${info.alloy}` },
      { token: String(grade), label: 'Предел прочности Rm', value: `не менее ${tensile} МПа (${grade} × 10)` },
      { token: 'Rp0,2', label: 'Предел текучести', value: `не менее ${STAINLESS_YIELD[grade]} МПа (ISO 3506-1)` },
    ],
    note: 'Нержавеющая пара склонна к заеданию резьбы — используйте смазку или гайку другого класса.',
  }
}

function decodeThread(norm: string): MarkingResult | null {
  const m = norm.match(/^M\s*(\d+(?:\.\d+)?)(?:\s*X\s*(\d+(?:\.\d+)?))?(?:\s*X\s*(\d+(?:\.\d+)?))?$/)
  if (!m) return null
  const d = Number(m[1])
  if (!(d >= 1 && d <= 100)) return null
  const row = GAUGE_THREADS.find(t => t.d === d)
  const [second, third] = [m[2], m[3]].map(value => (value ? Number(value) : null)) as [number | null, number | null]
  // Второе число больше крупного шага (или > 6 мм) — это длина болта, а не шаг резьбы.
  const isLength = second !== null && third === null && second > (row ? row.pitch : 6)
  const length = isLength ? second : third
  const pitch = isLength ? row?.pitch ?? null : second ?? row?.pitch ?? null
  const isFine = Boolean(row && pitch !== null && pitch < row.pitch)
  const parts: MarkingPart[] = [{ token: `M${fmt(d)}`, label: 'Наружный диаметр', value: `${fmt(d)} мм (метрическая резьба)` }]
  if (pitch !== null) {
    const pitchLabel = second !== null && !isLength ? (isFine ? 'мелкий' : 'крупный') : 'крупный по умолчанию'
    const coarseHint = isFine && row ? `; крупный — ${fmt(row.pitch)} мм` : ''
    parts.push({ token: `${fmt(pitch)}`, label: 'Шаг резьбы', value: `${fmt(pitch)} мм (${pitchLabel}${coarseHint})` })
  }
  if (length !== null) {
    parts.push({ token: `×${fmt(length)}`, label: 'Длина стержня', value: `${fmt(length)} мм` })
  }
  if (row) {
    const drill = isFine && pitch !== null
      ? `≈ ${fmt(Math.round((d - pitch) * 20) / 20)} мм (расчёт d − P)`
      : `${fmt(row.drill)} мм`
    const key = row.iso === row.din ? `${fmt(row.iso)} мм` : `${fmt(row.iso)} мм (ISO) / ${fmt(row.din)} мм (DIN)`
    parts.push({ token: 'Сверло', label: 'Сверло под режущий метчик', value: drill })
    parts.push({ token: 'Ключ', label: 'Размер под ключ', value: key })
  }
  const numbers = [d, second, third].filter(value => value !== null).map(fmt)
  const normalized = `M${numbers.join('x')}`
  return {
    kind: 'thread',
    category: 'Метрическая резьба',
    normalized,
    // В каталоге «М» и «х» русские; мелкий шаг есть у метчиков и плашек, но не у болтов.
    search: `${second === null || length !== null ? 'болт ' : ''}М${numbers.join('х')}`,
    summary: row
      ? `Диаметр ${fmt(d)} мм, шаг ${fmt(pitch!)} мм, ключ ${row.iso === row.din ? row.iso : `${row.iso}/${row.din}`} мм`
      : `Метрическая резьба диаметром ${fmt(d)} мм`,
    parts,
    note: row ? undefined : 'Справочные данные (шаг, ключ, сверло) в таблице есть для размеров М3–М24.',
  }
}

function decodeIsoInsert(norm: string): MarkingResult | null {
  const m = norm.match(/^([A-Z])([A-Z])([A-Z])([A-Z])\s*(\d{2})(T\d|\d{2})(\d{2}|M0)(?:[\s-]+([A-Z0-9]{1,8}))?$/)
  if (!m) return null
  const [, c1, c2, c3, c4, len, thick, rad, extra] = m as [string, string, string, string, string, string, string, string, string | undefined]
  const knownCount = [ISO_SHAPE[c1], ISO_CLEARANCE[c2], ISO_TOLERANCE[c3], ISO_FIXING[c4]].filter(Boolean).length
  // Отсекаем случайные наборы букв, похожие по длине на код пластины.
  if (knownCount < 2) return null

  const lookup = (token: string, label: string, dict: Record<string, string>): MarkingPart =>
    dict[token] ? { token, label, value: dict[token] } : { token, label, value: 'не расшифровано', unknown: true }

  const radiusValue = rad === 'M0'
    ? 'круглая пластина (метрический размер)'
    : rad === '00'
      ? 'острая вершина (0 мм)'
      : `${fmt(Number(rad) / 10)} мм`

  const parts: MarkingPart[] = [
    lookup(c1, 'Форма пластины', ISO_SHAPE),
    lookup(c2, 'Задний угол', ISO_CLEARANCE),
    lookup(c3, 'Класс точности (допуск)', ISO_TOLERANCE),
    lookup(c4, 'Крепление и стружколом', ISO_FIXING),
    { token: len, label: c1 === 'R' ? 'Диаметр пластины' : 'Длина режущей кромки', value: `≈ ${Number(len)} мм` },
    lookup(thick, 'Толщина пластины', ISO_THICKNESS),
    { token: rad, label: 'Радиус при вершине', value: radiusValue },
  ]
  if (extra) parts.push({ token: extra, label: 'Доп. код', value: 'стружколом или исполнение производителя' })

  const normalized = `${c1}${c2}${c3}${c4} ${len}${thick}${rad}${extra ? `-${extra}` : ''}`
  return {
    kind: 'iso-insert',
    category: 'Сменная пластина ISO 1832',
    normalized,
    search: `${c1}${c2}${c3}${c4}${len}${thick}${rad}`,
    summary: `${ISO_SHAPE[c1] ?? `форма ${c1}`}, толщина ${ISO_THICKNESS[thick] ?? thick}, радиус ${radiusValue}`,
    parts,
  }
}

function decodeAbrasive(norm: string): MarkingResult | null {
  const m = norm.match(/^(WA|ZA|GC|A|C)\s*(\d{2,3})\s*([A-Z])(?:[\s-]*(\d{1,2})?[\s-]*(BF|B|V|R))?$/)
  if (!m) return null
  const [, grain, gritStr, grade, struct, bond] = m as [string, string, string, string, string | undefined, string | undefined]
  const grit = Number(gritStr)
  if (!(grit >= 10 && grit <= 600)) return null
  const gritGroup = grit <= 24 ? 'грубое зерно (обдирка, резка)' : grit <= 60 ? 'среднее зерно' : grit <= 120 ? 'мелкое зерно (чистовое, заточка)' : 'тонкое зерно (доводка)'
  const hardness = grade <= 'G' ? 'очень мягкая (A–G)' : grade <= 'K' ? 'мягкая (H–K)' : grade <= 'O' ? 'средняя (L–O)' : grade <= 'S' ? 'твёрдая (P–S)' : 'очень твёрдая (T–Z)'

  const parts: MarkingPart[] = [
    { token: grain, label: 'Материал зерна', value: ABRASIVE_GRAIN[grain]! },
    { token: gritStr, label: 'Зернистость', value: `F${grit} — ${gritGroup}` },
    { token: grade, label: 'Твёрдость связки', value: hardness },
  ]
  if (struct) parts.push({ token: struct, label: 'Структура', value: `номер ${struct} (чем больше число, тем пористее круг)` })
  if (bond) parts.push({ token: bond, label: 'Связка', value: ABRASIVE_BOND[bond]! })

  const normalized = `${grain}${gritStr}${grade}${struct ?? ''}${bond ? `-${bond}` : ''}`
  return {
    kind: 'abrasive',
    category: 'Абразивный круг (ISO 525)',
    normalized,
    summary: `${ABRASIVE_GRAIN[grain]!.split(' (')[0]}, зерно F${grit}, связка ${hardness.split(' (')[0]}`,
    parts,
    note: 'Чем меньше число зернистости — тем крупнее зерно. Чем дальше буква твёрдости по алфавиту — тем твёрже связка.',
  }
}

function decodeHolder(norm: string): MarkingResult | null {
  const taper = norm.match(/^(BT|SK|ISO)\s*(30|40|50)$/)
  if (taper) {
    const [, kind, size] = taper as [string, 'BT' | 'SK' | 'ISO', string]
    const desc = kind === 'BT'
      ? 'симметричный конус 7:24 (MAS 403 / JIS B 6339)'
      : kind === 'SK'
        ? 'крутой конус 7:24 (DIN 69871 / DIN 2080)'
        : 'крутой конус 7:24 (ISO 7388 / DIN 2080)'
    return {
      kind: 'holder',
      category: 'Инструментальный конус',
      normalized: `${kind}${kind === 'ISO' ? ' ' : ''}${size}`,
      search: `${kind}${size}`,
      summary: `${kind}${size} — конус 7:24, большой диаметр ${TAPER_7_24_DIA[size]}`,
      parts: [
        { token: kind, label: 'Стандарт конуса', value: desc },
        { token: size, label: 'Типоразмер', value: `большой диаметр конуса ${TAPER_7_24_DIA[size]}` },
      ],
    }
  }

  const hsk = norm.match(/^HSK[\s-]*(?:(\d{2,3})[\s-]*([A-F])?|([A-F])[\s-]*(\d{2,3}))$/)
  if (hsk) {
    const size = hsk[1] ?? hsk[4]
    const form = hsk[2] ?? hsk[3]
    if (!size || !['25', '32', '40', '50', '63', '80', '100', '125'].includes(size)) return null
    const parts: MarkingPart[] = [
      { token: 'HSK', label: 'Стандарт конуса', value: 'полый короткий конус 1:10 (DIN 69893 / ISO 12164)' },
      { token: size, label: 'Диаметр фланца', value: `${size} мм` },
    ]
    if (form) parts.push({ token: form, label: 'Исполнение', value: HSK_FORM[form] ?? 'не расшифровано', unknown: !HSK_FORM[form] })
    return {
      kind: 'holder',
      category: 'Инструментальный конус HSK',
      normalized: `HSK${size}${form ?? ''}`,
      search: `HSK${size}${form ?? ''}`,
      summary: `Полый конус 1:10, фланец ${size} мм${form ? `, форма ${form}` : ''}`,
      parts,
    }
  }

  const er = norm.match(/^ER[\s-]*(11|16|20|25|32|40)(?:[\s-]+(\d+(?:\.\d+)?))?$/)
  if (er) {
    const [, size, bore] = er as [string, string, string | undefined]
    const spec = ER_COLLETS[size]!
    const parts: MarkingPart[] = [
      { token: 'ER', label: 'Тип цанги', value: 'пружинная цанга стандарта DIN 6499 / ISO 15488' },
      { token: size, label: 'Типоразмер', value: `наружный диаметр ${spec.d}, длина ${spec.l}, диапазон зажима ${spec.range}` },
    ]
    if (bore) parts.push({ token: bore, label: 'Диаметр инструмента', value: `${fmt(Number(bore))} мм` })
    return {
      kind: 'holder',
      category: 'Цанга ER',
      normalized: bore ? `ER${size}-${bore}` : `ER${size}`,
      search: `цанга ER${size}`,
      summary: `Цанга ER${size} (DIN 6499): зажим ${spec.range}, ⌀${spec.d} × ${spec.l}`,
      parts,
    }
  }
  return null
}

export function decodeMarking(input: string): MarkingResult | null {
  const norm = normalizeMarking(input)
  if (!norm) return null
  return decodeBoltClass(norm)
    ?? decodeStainless(norm)
    ?? decodeThread(norm)
    ?? decodeHolder(norm)
    ?? decodeIsoInsert(norm)
    ?? decodeAbrasive(norm)
}
