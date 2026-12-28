/**
 * Режимы резания для страницы /podbor/rezhimy-rezaniya. Диапазоны — осторожный
 * старт для обычного станка, а не паспорт инструмента; точение — как в статье
 * rezhimy-rezaniya-gruppy-iso-p-m-k-n-s-h. Без импортов — тесты на голом Node.
 */
export type Range = [from: number, to: number]
export type MaterialKey = 'steel' | 'alloy' | 'stainless' | 'cast' | 'aluminium' | 'titanium' | 'hardened'
export type OperationKey = 'drill' | 'mill' | 'turn' | 'tap'
export type ToolKey = 'hss' | 'cobalt' | 'carbide' | 'insert'

export const MATERIALS: Record<MaterialKey, string> = {
  steel: 'Сталь конструкционная (Ст3, 20, 45)',
  alloy: 'Сталь легированная (40Х, 30ХГСА)',
  stainless: 'Нержавейка (12Х18Н10Т, AISI 304)',
  cast: 'Чугун (СЧ20, ВЧ50)',
  aluminium: 'Алюминий (Д16, АМг)',
  titanium: 'Титан (ВТ6)',
  hardened: 'Закалённая сталь 45–55 HRC',
}

export const TOOLS: Record<ToolKey, string> = {
  hss: 'Быстрорез Р6М5 (HSS)',
  cobalt: 'Кобальт Р6М5К5, М42 (HSS-Co)',
  carbide: 'Твёрдый сплав, цельный',
  insert: 'Сменная пластина с покрытием',
}

type Operation = {
  label: string
  /** Чей диаметр вводят: при точении крутится деталь. */
  diameter: string
  /** Скорость, м/мин; пары, которой нет, так не работают. */
  speeds: Partial<Record<ToolKey, Partial<Record<MaterialKey, Range>>>>
  links: Array<{ to: string, label: string }>
}

export const OPERATIONS: Record<OperationKey, Operation> = {
  drill: {
    label: 'Сверление',
    diameter: 'Диаметр сверла, мм',
    speeds: {
      hss: { steel: [20, 30], alloy: [15, 22], stainless: [8, 14], cast: [18, 28], aluminium: [40, 70] },
      cobalt: { steel: [25, 35], alloy: [18, 28], stainless: [10, 18], cast: [22, 32], aluminium: [50, 80], titanium: [6, 12] },
      carbide: { steel: [60, 100], alloy: [50, 80], stainless: [30, 60], cast: [60, 100], aluminium: [120, 220], titanium: [25, 40] },
    },
    links: [
      { to: '/catalog/sverla-po-metallu', label: 'Свёрла по металлу' },
      { to: '/catalog/sverla-korpusnye', label: 'Корпусные свёрла' },
    ],
  },
  mill: {
    label: 'Фрезерование концевой фрезой',
    diameter: 'Диаметр фрезы, мм',
    speeds: {
      hss: { steel: [20, 30], alloy: [15, 22], stainless: [10, 18], cast: [18, 25], aluminium: [60, 120] },
      carbide: { steel: [80, 140], alloy: [70, 120], stainless: [50, 90], cast: [80, 140], aluminium: [150, 400], titanium: [35, 60], hardened: [40, 80] },
    },
    links: [
      { to: '/catalog/frezy-koncevye-tverdosplavnye', label: 'Концевые твердосплавные фрезы' },
      { to: '/catalog/frezy', label: 'Все фрезы' },
    ],
  },
  turn: {
    label: 'Точение',
    diameter: 'Диаметр детали, мм',
    speeds: {
      insert: { steel: [150, 300], alloy: [150, 220], stainless: [100, 200], cast: [150, 300], aluminium: [300, 1000], titanium: [30, 60], hardened: [40, 100] },
    },
    links: [
      { to: '/catalog/plastiny-tverdosplavnye', label: 'Твердосплавные пластины' },
      { to: '/catalog/tokarnye-derzhavki', label: 'Токарные державки' },
    ],
  },
  tap: {
    label: 'Нарезание резьбы метчиком',
    diameter: 'Диаметр резьбы, мм',
    speeds: {
      hss: { steel: [6, 12], alloy: [5, 8], stainless: [2, 5], cast: [6, 12], aluminium: [11, 18] },
      cobalt: { steel: [8, 14], alloy: [6, 10], stainless: [4, 6], cast: [8, 14], aluminium: [12, 20], titanium: [2, 4] },
    },
    links: [
      { to: '/catalog/metchiki', label: 'Метчики' },
      { to: '/spravochnik/tablica-sverl-pod-rezbu-i-otverstiy-pod-bolt', label: 'Сверло под резьбу: таблица' },
    ],
  },
}

/** Вязкому и твёрдому подача меньше, мягкому и хрупкому — больше. */
const FEED_FACTOR: Record<MaterialKey, number> = {
  steel: 1, alloy: 0.85, stainless: 0.7, cast: 1.2, aluminium: 1.3, titanium: 0.7, hardened: 0.5,
}
/** Крупный шаг метрической резьбы по диаметру. */
const PITCH: Record<number, number> = {
  2: 0.4, 3: 0.5, 4: 0.7, 5: 0.8, 6: 1, 8: 1.25, 10: 1.5, 12: 1.75, 14: 2, 16: 2, 18: 2.5, 20: 2.5, 22: 2.5, 24: 3, 27: 3, 30: 3.5, 36: 4,
}

export type CuttingInput = {
  operation: OperationKey
  material: MaterialKey
  tool: ToolKey
  diameter: number
  /** Зубья фрезы. */
  teeth?: number
  /** Радиус при вершине пластины, мм. */
  radius?: number
  /** Предел шпинделя: больше станок не даст. */
  maxRpm?: number
}

export type CuttingResult = {
  speed: Range
  rpm: Range
  /** мм/об; у фрезы — мм на зуб; у метчика — шаг резьбы. */
  feed: Range | null
  /** мм/мин. */
  minuteFeed: Range | null
  limited: boolean
}

const each = (range: Range, change: (value: number) => number): Range => [change(range[0]), change(range[1])]
const round = (value: number, step: number) => Math.round(value / step) * step
/** 3183 → 3180, 412 → 410, 47 → 47: точнее станок всё равно не ставят. */
const roundRpm = (value: number) => (value >= 100 ? round(value, 10) : Math.round(value))
const roundFeed = (value: number) => Number(value.toFixed(value < 0.1 ? 3 : 2))

/** Подача: сверло и фреза — от диаметра, точение — от радиуса пластины. */
function feedOf({ operation, material, tool, diameter, radius = 0.8 }: CuttingInput): Range | null {
  if (operation === 'tap') {
    const pitch = PITCH[diameter]
    return pitch ? [pitch, pitch] : null
  }
  // Не больше половины радиуса — правило из статьи.
  if (operation === 'turn') return [radius * 0.2, radius * 0.5]
  const base = operation === 'drill'
    ? Math.min(diameter * 0.018, 0.18 + diameter * 0.004, 0.35)
    : Math.min(diameter * (tool === 'carbide' ? 0.005 : 0.004), 0.1)
  return each([base * 0.7, base], value => value * FEED_FACTOR[material])
}

export function cuttingData(input: CuttingInput): CuttingResult | null {
  const { operation, material, tool, diameter, teeth = 4, maxRpm } = input
  const speed = OPERATIONS[operation].speeds[tool]?.[material]
  if (!speed || !(diameter > 0)) return null
  const wanted = each(speed, value => (1000 * value) / (Math.PI * diameter))
  const limit = maxRpm && maxRpm > 0 ? maxRpm : Infinity
  const rpm = each(wanted, value => roundRpm(Math.min(value, limit)))
  const feed = feedOf(input)
  const perTurn = operation === 'mill' ? teeth : 1
  return {
    speed,
    rpm,
    feed: feed && each(feed, roundFeed),
    minuteFeed: feed && [Math.round(rpm[0] * feed[0] * perTurn), Math.round(rpm[1] * feed[1] * perTurn)],
    limited: wanted[1] > limit,
  }
}

/** «2 120–3 180», одинаковые концы — одно число. */
export const rangeText = ([from, to]: Range) => {
  const text = (value: number) => value.toLocaleString('ru-RU', { maximumFractionDigits: 3 })
  return from === to ? text(from) : `${text(from)}–${text(to)}`
}
