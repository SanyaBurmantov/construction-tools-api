/**
 * Справочник профилей крепежа, построение SVG-контура от размера и фильтр выдачи каталога
 * для /masterskaya/profili. Чистая логика без импортов из Nuxt — тесты запускаются на голом Node.
 */

export type DriveGroup = 'internal' | 'external'

export type DriveProfileId =
  | 'torx'
  | 'torx-tr'
  | 'xzn'
  | 'ribe'
  | 'hex-internal'
  | 'phillips'
  | 'pozidriv'
  | 'e-torx'
  | 'hex-6'
  | 'hex-12'
  | 'square'

export interface DriveSize {
  code: string
  /** Размер в мм для построения 1:1 (для шестигранника — ключ s, для Torx/E-Torx — A, для XZN — d1, для квадрата — фактическая сторона). */
  mm?: number
  /** Внутренний диаметр по впадинам в мм (B по ISO 10664, d3 по DIN 34824). */
  innerMm?: number
  /** Подпись размера в таблице и под контуром 1:1. */
  dimLabel: string
  /** Краткая подсказка: резьба, номинал ISO или сфера применения. */
  note?: string
}

export interface ProfileComparison {
  other: string
  difference: string
}

export interface DriveProfile {
  id: DriveProfileId
  group: DriveGroup
  name: string
  shortName: string
  code: string
  subtitle: string
  summary: string
  /** Стандарт, из которого взяты размеры. */
  standard: string
  /** Что именно измеряется в мм (для подписи под контуром 1:1). */
  measureLabel: string
  /** Честное пояснение, если для профиля не показываем контур 1:1 на экране. */
  noScaleReason?: string
  /** Отличия от похожих профилей. */
  differences: ProfileComparison[]
  /** Типичные ошибки и советы механику. */
  tip: string
  /** Ряд размеров из стандарта (или ходовой ряд без мм для фирменных/конических профилей). */
  sizes: DriveSize[]
  /** Размер по умолчанию при открытии карточки. */
  defaultSize: string
  /** Проверенный запрос к GET /api/products?search=... */
  searchQuery: string
  /** Подпись кнопки перехода в каталог. */
  searchLabel: string
}

export interface ProfilePoint {
  x: number
  y: number
}

export interface ProfileSegment {
  x1: number
  y1: number
  x2: number
  y2: number
}

export interface ProfileGeometry {
  path: string
  vertices: ProfilePoint[]
  width: number
  height: number
  outerRadius: number
  pinRadius?: number
  ticks?: ProfileSegment[]
}

export interface SearchableProduct {
  id: string
  name: string
  stockStatus?: string | null
}

// Источник: ISO 10664 (Hexalobular internal driving feature), размеры A (по вершинам) и B (по впадинам), мм.
const ISO_10664_SIZES: Array<[string, number, number, string]> = [
  ['T6', 1.75, 1.27, 'винты ≈ М2'],
  ['T8', 2.40, 1.75, 'винты ≈ М2,5'],
  ['T10', 2.80, 2.05, 'винты ≈ М3'],
  ['T15', 3.35, 2.40, 'винты ≈ М3,5'],
  ['T20', 3.95, 2.85, 'винты ≈ М4'],
  ['T25', 4.50, 3.25, 'винты ≈ М5'],
  ['T27', 5.10, 3.68, 'винты ≈ М5–М6'],
  ['T30', 5.60, 4.05, 'винты ≈ М6'],
  ['T40', 6.75, 4.85, 'винты ≈ М8'],
  ['T45', 7.93, 5.64, 'винты ≈ М8–М10'],
  ['T50', 8.95, 6.45, 'винты ≈ М10'],
  ['T55', 11.35, 8.05, 'винты ≈ М12'],
  ['T60', 13.45, 9.60, 'винты ≈ М14'],
]

// Источник: DIN 34800 / стандартная таблица внешнего профиля E-Torx (размер по вершинам лучей, мм).
const ETORX_SIZES: Array<[string, number, string]> = [
  ['E4', 3.83, 'болты ≈ М3'],
  ['E5', 4.72, 'болты ≈ М4'],
  ['E6', 5.69, 'болты ≈ М5'],
  ['E7', 6.17, 'спецкрепёж'],
  ['E8', 7.47, 'болты ≈ М6'],
  ['E10', 9.37, 'болты ≈ М8'],
  ['E12', 11.12, 'болты ≈ М10'],
  ['E14', 12.85, 'болты ≈ М12'],
  ['E16', 14.71, 'болты ≈ М14'],
  ['E18', 16.64, 'болты ≈ М16'],
  ['E20', 18.41, 'болты ≈ М18'],
  ['E24', 22.10, 'болты ≈ М20–М22'],
]

// Источник: DIN 34824 (12-гранный внутренний шлиц XZN / Triple Square).
// В таблице стандарта заданы поля допусков d1 (наружный) и d3 (внутренний); для контура 1:1 берём середину допуска.
const DIN_34824_SIZES: Array<[string, [number, number], [number, number]]> = [
  ['M4', [3.62, 3.68], [3.06, 3.18]],
  ['M5', [4.86, 4.94], [4.10, 4.22]],
  ['M6', [6.06, 6.16], [5.12, 5.24]],
  ['M8', [7.28, 7.40], [6.14, 6.29]],
  ['M10', [9.69, 9.84], [8.18, 8.33]],
  ['M12', [11.51, 11.70], [9.82, 9.97]],
  ['M14', [13.32, 13.54], [11.25, 11.43]],
  ['M16', [15.73, 15.99], [13.28, 13.46]],
  ['M18', [16.94, 17.18], [14.30, 14.48]],
]

// Источник: ISO 2936 (бывш. DIN 911) — ключи шестигранные; соответствие винтам с цилиндрической головкой по ISO 4762 (DIN 912).
const ISO_2936_HEX_INTERNAL: Array<[string, number, string]> = [
  ['H1,5', 1.5, 'винт М2 (ISO 4762)'],
  ['H2', 2, 'винт М2,5'],
  ['H2,5', 2.5, 'винт М3'],
  ['H3', 3, 'винт М4'],
  ['H4', 4, 'винт М5'],
  ['H5', 5, 'винт М6'],
  ['H6', 6, 'винт М8'],
  ['H8', 8, 'винт М10'],
  ['H10', 10, 'винт М12'],
  ['H12', 12, 'винт М14'],
  ['H14', 14, 'винт М16'],
  ['H17', 17, 'винт М20'],
  ['H19', 19, 'винт М24'],
]

// Источник: ISO 272 (размеры под ключ) и прежние размеры DIN 933/934 для М10 (17), М12 (19), М14 (22), М22 (32).
const ISO_272_HEX_EXTERNAL: Array<[number, string]> = [
  [5.5, 'М3'],
  [7, 'М4'],
  [8, 'М5'],
  [10, 'М6'],
  [13, 'М8'],
  [16, 'М10 (ISO)'],
  [17, 'М10 (DIN / ГОСТ)'],
  [18, 'М12 (ISO)'],
  [19, 'М12 (DIN / ГОСТ)'],
  [21, 'М14 (ISO)'],
  [22, 'М14 (DIN / ГОСТ)'],
  [24, 'М16'],
  [27, 'М18'],
  [30, 'М20'],
  [32, 'М22 (DIN / ГОСТ)'],
  [34, 'М22 (ISO)'],
  [36, 'М24'],
]

// Источник: ISO 272 / DIN 3124 — 12-гранные торцевые головки под метрический ключ s.
const HEX_12_SIZES: number[] = [8, 10, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 24, 27, 30, 32, 36]

// Источник: ISO 1174-1 — присоединительные квадраты для ручных головок.
// Номинал в стандарте округлён (6,3 / 10 / 12,5 / 20 / 25 мм), фактическая сторона наружного квадрата s1 — дюймовая.
const ISO_1174_SQUARES: Array<{ code: string, nominal: string, min: number, max: number, note: string }> = [
  { code: '1/4"', nominal: '6,3', min: 6.26, max: 6.35, note: 'мелкий крепёж, головки 4–14 мм' },
  { code: '3/8"', nominal: '10', min: 9.44, max: 9.53, note: 'авто и тесные места, головки 6–24 мм' },
  { code: '1/2"', nominal: '12,5', min: 12.59, max: 12.70, note: 'основной ходовой, головки 8–32 мм' },
  { code: '3/4"', nominal: '20', min: 18.92, max: 19.05, note: 'грузовой и промышленный, 19–60 мм' },
  { code: '1"', nominal: '25', min: 25.27, max: 25.40, note: 'тяжёлая техника, от 36 мм' },
]

// Источник: ISO 4757 (тип H — Phillips, ширина крыла b на контрольном сечении, мм).
const ISO_4757_PHILLIPS: Array<[string, string, string]> = [
  ['PH0', 'b = 0,64 мм', 'мелкие винты до М2'],
  ['PH1', 'b = 0,81 мм', 'винты М2–М3'],
  ['PH2', 'b = 1,27 мм', 'винты М3,5–М5, самый ходовой'],
  ['PH3', 'b = 2,29 мм', 'винты М6–М8'],
  ['PH4', 'b = 3,81 мм', 'винты от М10'],
]

// Источник: ISO 4757 (тип Z — Pozidriv, сопоставление с диаметром резьбы винтов).
const ISO_4757_POZIDRIV: Array<[string, string]> = [
  ['PZ0', 'винты до М2'],
  ['PZ1', 'винты М2–М3'],
  ['PZ2', 'винты М3,5–М5, саморезы по дереву'],
  ['PZ3', 'винты М6–М8'],
  ['PZ4', 'винты от М10'],
]

// Ходовой ряд RIBE; открытой таблицы мм в ISO/DIN нет, поэтому контур 1:1 не показываем.
const RIBE_SIZES = ['M4', 'M5', 'M6', 'M7', 'M8', 'M9', 'M10', 'M12', 'M13', 'M14']

const fmtMm = (value: number) => Number(value.toFixed(2)).toLocaleString('ru-RU')

export const DRIVE_PROFILES: DriveProfile[] = [
  {
    id: 'torx',
    group: 'internal',
    name: 'Torx (6 лучей)',
    shortName: 'Torx',
    code: 'T',
    subtitle: '6-лучевая звезда со скруглёнными вершинами',
    summary: 'Внутренняя шестилучевая звезда с плавными дугами между лучами. Хорошо держит высокий момент без выталкивания биты.',
    standard: 'ISO 10664',
    measureLabel: 'Диаметр по вершинам лучей A',
    differences: [
      { other: 'Ribe (R)', difference: 'У Torx вершины лучей скруглённые, у Ribe — 6 прямых зубьев с плоскими срезами на концах.' },
      { other: 'XZN / Spline (M)', difference: 'У Torx 6 лучей, у XZN — 12 острых зубьев с углом 90°.' },
      { other: 'Torx TR (с отверстием)', difference: 'У обычного Torx дно ровное; у TR в центре торчит защитный штифт.' },
    ],
    tip: 'В глухой Torx бита TR с отверстием обычно встаёт, но стенки у неё тоньше — при большом моменте лучше брать сплошную биту T.',
    sizes: ISO_10664_SIZES.map(([code, a, b, note]) => ({
      code,
      mm: a,
      innerMm: b,
      dimLabel: `A = ${fmtMm(a)} мм (впадины B = ${fmtMm(b)} мм)`,
      note,
    })),
    defaultSize: 'T25',
    searchQuery: 'бита torx',
    searchLabel: 'биты Torx',
  },
  {
    id: 'torx-tr',
    group: 'internal',
    name: 'Torx со штифтом',
    shortName: 'Torx TR / TS',
    code: 'TR / TS',
    subtitle: 'Звезда с защитным штифтом в центре',
    summary: 'Антивандальный вариант Torx: в центре шлица стоит штифт, поэтому обычная сплошная бита не садится до дна — нужна бита с отверстием (TR / T..H).',
    standard: 'ISO 10664 (внешний контур A/B для 6-лучевого TR)',
    measureLabel: 'Диаметр по вершинам лучей A (6 лучей, TR)',
    differences: [
      { other: 'Обычный Torx (T)', difference: 'Есть центральный штифт. Маркировка бит: TR20, T20H или «Torx с отверстием».' },
      { other: '5-лучевой TS (Torx Plus Security)', difference: 'Обязательно посчитайте лучи: у TR их 6, у TS (IPR) — 5. Шестилучевая бита в 5-лучевой шлиц не войдёт.' },
    ],
    tip: 'Диаметр штифта у разных производителей немного отличается, а наружный контур A/B у 6-лучевого TR совпадает с ISO 10664.',
    sizes: ISO_10664_SIZES.filter(([code]) => ['T10', 'T15', 'T20', 'T25', 'T27', 'T30', 'T40', 'T45', 'T50'].includes(code)).map(([code, a, b, note]) => ({
      code: `${code}H`,
      mm: a,
      innerMm: b,
      dimLabel: `A = ${fmtMm(a)} мм (B = ${fmtMm(b)} мм)`,
      note,
    })),
    defaultSize: 'T25H',
    searchQuery: 'torx с отверстием',
    searchLabel: 'биты Torx с отверстием',
  },
  {
    id: 'xzn',
    group: 'internal',
    name: 'XZN / Spline «12 лучей»',
    shortName: 'XZN / Spline',
    code: 'M',
    subtitle: '12 острых зубьев (тройной квадрат)',
    summary: 'Двенадцатилучевой внутренний шлиц с острыми зубьями под углом 90°. Часто стоит на болтах ГБЦ, ШРУСов, суппортов и замков дверей европейских авто.',
    standard: 'DIN 34824',
    measureLabel: 'Наружный диаметр по вершинам d1',
    differences: [
      { other: 'Torx (T)', difference: 'У XZN ровно 12 острых зубьев (угол 90°), у Torx — 6 плавных скруглённых лучей. Попытка крутить XZN битой Torx быстро срывает грани.' },
      { other: 'Ribe (R)', difference: 'У XZN 12 острых зубьев, у Ribe — 6 плоских зубьев с прямыми стенками.' },
    ],
    tip: 'В каталогах XZN почти всегда называют «Spline 12-гранный» и маркируют как M4–M18 — не путайте номер шлица с диаметром резьбы (хотя они часто близки).',
    sizes: DIN_34824_SIZES.map(([code, [d1Min, d1Max], [d3Min, d3Max]]) => {
      const d1Mid = (d1Min + d1Max) / 2
      const d3Mid = (d3Min + d3Max) / 2
      return {
        code,
        mm: Number(d1Mid.toFixed(2)),
        innerMm: Number(d3Mid.toFixed(2)),
        dimLabel: `d1 = ${fmtMm(d1Min)}–${fmtMm(d1Max)} мм (впадины d3 = ${fmtMm(d3Min)}–${fmtMm(d3Max)} мм)`,
        note: `шлиц N${code.slice(1)}`,
      }
    }),
    defaultSize: 'M10',
    searchQuery: 'бита spline',
    searchLabel: 'биты Spline (XZN)',
  },
  {
    id: 'ribe',
    group: 'internal',
    name: 'Ribe',
    shortName: 'Ribe',
    code: 'R / RM',
    subtitle: '6 прямых зубьев с плоскими вершинами',
    summary: 'Шестилучевой шлиц с параллельными стенками зубьев и плоским срезом на вершине каждого луча. Встречается на болтах ГБЦ и трансмиссии итальянских и немецких машин.',
    standard: 'Фирменный профиль RIBE',
    measureLabel: 'Номинал шлица',
    noScaleReason: 'Ribe — фирменный профиль без единой открытой таблицы диаметров в ISO/DIN, поэтому точный контур 1:1 на экране не строим. Определите размер по маркировке, пробной битой или уточните у менеджера.',
    differences: [
      { other: 'Torx (T)', difference: 'Тоже 6 лучей, но у Ribe зубья прямые и срезаны плоско на концах, а у Torx — закруглённые лепестки.' },
      { other: 'XZN / Spline (M)', difference: 'У Ribe 6 плоских зубьев, у XZN — 12 острых зубьев.' },
      { other: 'Шестигранник (H)', difference: 'У шестигранника 6 ровных плоских граней без выступающих зубьев.' },
    ],
    tip: 'Не путайте маркировку R/RM с резьбой M: бита RIBE M10 может идти на болт с другой резьбой в зависимости от узла.',
    sizes: RIBE_SIZES.map(code => ({
      code,
      dimLabel: 'размер в мм уточнить по каталогу или у менеджера',
      note: 'обозначение биты R / RM',
    })),
    defaultSize: 'M8',
    searchQuery: 'бита ribe',
    searchLabel: 'биты Ribe',
  },
  {
    id: 'hex-internal',
    group: 'internal',
    name: 'Шестигранник внутренний',
    shortName: 'Hex (H)',
    code: 'H / SW',
    subtitle: 'Внутренний 6-гранник под имбусовый ключ',
    summary: 'Правильный шестиугольник с шестью плоскими гранями. Измеряется строго между двумя противоположными параллельными гранями, а не по углам.',
    standard: 'ISO 2936 (ключи) / ISO 4762 (винты)',
    measureLabel: 'Размер под ключ s (между гранями)',
    differences: [
      { other: 'Torx (T)', difference: 'У шестигранника 6 прямых граней под углом 120°, у Torx — 6 закруглённых лучей.' },
      { other: 'Дюймовый Hex', difference: 'Если 4 мм болтается, а 5 мм не лезет — возможно, это дюймовый 3/16" (4,76 мм). Проверьте штангенциркулем.' },
    ],
    tip: 'Замеряйте внутренний шестигранник между параллельными гранями. Слишком мелкий зазор у биты с шариком на конце допустим только для лёгкой затяжки.',
    sizes: ISO_2936_HEX_INTERNAL.map(([code, mm, note]) => ({
      code,
      mm,
      dimLabel: `ключ s = ${fmtMm(mm)} мм`,
      note,
    })),
    defaultSize: 'H6',
    searchQuery: 'бита hex',
    searchLabel: 'биты Hex (H)',
  },
  {
    id: 'phillips',
    group: 'internal',
    name: 'Phillips (крест)',
    shortName: 'Phillips',
    code: 'PH',
    subtitle: 'Классический крест без доп. насечек',
    summary: 'Четырёхлучевой конический крест со слегка скошенными стенками. При предельном моменте бита специально выскальзывает вверх, чтобы не сорвать головку винта.',
    standard: 'ISO 4757 (тип H)',
    measureLabel: 'Ширина лезвия b (ISO 4757)',
    noScaleReason: 'Крестовой шлиц PH — конический: видимый диаметр креста на головке зависит от типа винта (потайной, полукруглый) и глубины штамповки, поэтому плоский контур 1:1 на экране даст ошибку. Подбирайте номер по резьбе винта и посадке биты без люфта.',
    differences: [
      { other: 'Pozidriv (PZ)', difference: 'У Phillips чистый крест из 4 лучей; у Pozidriv между основными лучами видны 4 тонкие диагональные насечки под 45°.' },
    ],
    tip: 'Бита PH в шлице PZ быстро проворачивается и съедает грани. Всегда смотрите, есть ли между лучами тонкие насечки под 45°.',
    sizes: ISO_4757_PHILLIPS.map(([code, dimLabel, note]) => ({ code, dimLabel, note })),
    defaultSize: 'PH2',
    searchQuery: 'бита ph',
    searchLabel: 'биты Phillips (PH)',
  },
  {
    id: 'pozidriv',
    group: 'internal',
    name: 'Pozidriv (крест с насечками)',
    shortName: 'Pozidriv',
    code: 'PZ',
    subtitle: 'Крест с 4 диагональными насечками 45°',
    summary: 'Усиленный крестовой шлиц с параллельными стенками и четырьмя дополнительными рёбрами под 45°. Не выталкивает биту вверх — стандарт для саморезов по дереву и мебельного крепежа.',
    standard: 'ISO 4757 (тип Z)',
    measureLabel: 'Номер шлица (ISO 4757)',
    noScaleReason: 'Шлиц PZ — конический: видимый размер на головке меняется от формы головки и глубины посадки, поэтому плоский контур 1:1 на экране не применяют. Ориентируйтесь на номер по резьбе винта (для большинства саморезов 3,5–5 мм нужен PZ2).',
    differences: [
      { other: 'Phillips (PH)', difference: 'Между четырьмя основными лучами есть 4 тонкие диагональные риски под 45°, а стенки основных лучей параллельные.' },
    ],
    tip: 'Бита PZ не садится глубоко в шлиц PH из-за дополнительных рёбер. Держите оба типа бит отдельно, хотя на глаз PH2 и PZ2 легко перепутать.',
    sizes: ISO_4757_POZIDRIV.map(([code, note]) => ({
      code,
      dimLabel: 'конический профиль ISO 4757 тип Z',
      note,
    })),
    defaultSize: 'PZ2',
    searchQuery: 'бита pz',
    searchLabel: 'биты Pozidriv (PZ)',
  },
  {
    id: 'e-torx',
    group: 'external',
    name: 'E-Torx (внешний Torx)',
    shortName: 'E-Torx',
    code: 'E',
    subtitle: 'Наружная 6-лучевая звезда',
    summary: 'Наружная головка болта в форме шестилучевой звезды со скруглёнными вершинами. Для откручивания нужна торцевая головка E-профиля (E4–E24).',
    standard: 'DIN 34800 / внешний профиль E-Torx',
    measureLabel: 'Диаметр по вершинам лучей',
    differences: [
      { other: '6-гранная головка', difference: 'У E-Torx выпуклые закруглённые лучи и вогнутые впадины, у шестигранника — 6 прямых граней.' },
      { other: '12-гранная головка', difference: 'У E-Torx 6 крупных лучей, у 12-гранного болта — 12 мелких острых углов. Обычная 12-гранная головка может «слизать» лучи E-Torx при закисшем болте.' },
    ],
    tip: 'Номер E не равен размеру в миллиметрах: например, E10 имеет наружный размер ≈ 9,37 мм, а E12 ≈ 11,12 мм.',
    sizes: ETORX_SIZES.map(([code, mm, note]) => ({
      code,
      mm,
      dimLabel: `по вершинам ≈ ${fmtMm(mm)} мм`,
      note,
    })),
    defaultSize: 'E10',
    searchQuery: 'внешний torx',
    searchLabel: 'головки E-Torx',
  },
  {
    id: 'hex-6',
    group: 'external',
    name: '6-гранная головка',
    shortName: '6-гранная',
    code: '6-гр.',
    subtitle: 'Обычный шестигранный болт или гайка',
    summary: 'Классическая наружная шестигранная головка болта или гайки. 6-гранная торцевая головка захватывает грани всей плоскостью и меньше всего срывает ржавый крепёж.',
    standard: 'ISO 272 / DIN 933',
    measureLabel: 'Размер под ключ s (между гранями)',
    differences: [
      { other: '12-гранная головка', difference: '6-гранная садится на болт с шагом 60°, но держит максимальный момент на прикипевших болтах.' },
      { other: 'ISO против DIN/ГОСТ', difference: 'Для М10, М12, М14 и М22 встречаются пары ключей: 16/17, 18/19, 21/22 и 34/32 мм.' },
    ],
    tip: 'Измеряйте расстояние между двумя параллельными гранями, а не между противоположными углами (по углам размер больше в 1,15 раза).',
    sizes: ISO_272_HEX_EXTERNAL.map(([mm, note]) => ({
      code: `${fmtMm(mm)} мм`,
      mm,
      dimLabel: `ключ s = ${fmtMm(mm)} мм`,
      note,
    })),
    defaultSize: '13 мм',
    searchQuery: 'головка торцевая 6-гранная',
    searchLabel: '6-гранные головки',
  },
  {
    id: 'hex-12',
    group: 'external',
    name: '12-гранная головка',
    shortName: '12-гранная',
    code: '12-гр.',
    subtitle: 'Двойной шестигранник (12 углов)',
    summary: 'Болт с 12-гранной головкой (два сдвинутых на 30° шестигранника) или 12-гранная торцевая головка, которая подходит и на обычный 6-гранный крепёж.',
    standard: 'ISO 272 / DIN 3124',
    measureLabel: 'Размер под ключ s (как у 6-гранной)',
    differences: [
      { other: '6-гранная головка', difference: '12-гранная головка надевается на болт каждые 30° — удобно в тесном месте, но на прикипевшем 6-гранном болте легче срывает углы.' },
      { other: 'E-Torx (E)', difference: 'У 12-гранной головки 12 острых углов, у E-Torx — 6 плавных волнистых лучей.' },
    ],
    tip: 'На 12-гранный болт (часто встречается на карданах, маховиках и головках блока) нужна именно 12-гранная головка — 6-гранная на него не налезет.',
    sizes: HEX_12_SIZES.map(mm => ({
      code: `${mm} мм`,
      mm,
      dimLabel: `ключ s = ${mm} мм`,
      note: 'двойной шестигранник',
    })),
    defaultSize: '14 мм',
    searchQuery: 'головка торцевая 12-гранная',
    searchLabel: '12-гранные головки',
  },
  {
    id: 'square',
    group: 'external',
    name: 'Квадрат (посадочный)',
    shortName: 'Квадрат',
    code: '1/4"–1"',
    subtitle: 'Посадочный квадрат головок и трещоток',
    summary: 'Пять стандартных дюймовых присоединительных квадратов для торцевых головок, удлинителей и воротков. Под этот же размер иногда делают сливные пробки.',
    standard: 'ISO 1174-1 (DIN 3120)',
    measureLabel: 'Сторона квадрата s1',
    differences: [
      { other: 'Номинал ISO против реальной стороны', difference: 'По ISO 1174-1 квадрат 3/8" называют «10 мм», но его фактическая сторона 9,44–9,53 мм; 3/4" называют «20 мм», фактическая сторона 18,92–19,05 мм.' },
      { other: 'Метрические пробки (8, 10 мм)', difference: 'На сливных пробках коробок и поддонов часто стоит ровно метрический квадрат 8 или 10 мм — квадрат 3/8" (9,53 мм) туда заходит с люфтом.' },
    ],
    tip: 'Контур 1:1 построен по фактической максимальной стороне наружного квадрата (ISO 1174-1), чтобы деталь совпала при прикладывании к экрану.',
    sizes: ISO_1174_SQUARES.map(row => ({
      code: row.code,
      mm: row.max,
      dimLabel: `${fmtMm(row.min)}–${fmtMm(row.max)} мм (номинал ISO ${row.nominal} мм)`,
      note: row.note,
    })),
    defaultSize: '1/2"',
    searchQuery: 'переходник квадрат',
    searchLabel: 'переходники и квадраты',
  },
]

export function getDriveProfile(id: DriveProfileId): DriveProfile {
  return DRIVE_PROFILES.find(item => item.id === id) ?? DRIVE_PROFILES[0]!
}

const r2 = (n: number) => Math.round(n * 100) / 100

function polygonPath(points: ProfilePoint[]): string {
  return `${points.map((p, i) => `${i === 0 ? 'M' : 'L'}${r2(p.x)} ${r2(p.y)}`).join(' ')} Z`
}

function measureVertices(points: ProfilePoint[]) {
  const xs = points.map(p => p.x)
  const ys = points.map(p => p.y)
  const outerRadius = Math.max(...points.map(p => Math.hypot(p.x, p.y)))
  return {
    width: Math.max(...xs) - Math.min(...xs),
    height: Math.max(...ys) - Math.min(...ys),
    outerRadius,
  }
}

/**
 * Гладкая 6-лучевая звезда Torx (ISO 10664): 12 экстремумов (6 вершин на радиусе R,
 * 6 впадин на радиусе r), соединённых касательными кубическими кривыми Безье.
 * Касательная в каждом экстремуме перпендикулярна радиусу, поэтому габарит по вершинам строго 2R.
 */
function hexalobularGeometry(outerSpanPx: number, innerRatio: number, withPin: boolean): ProfileGeometry {
  const R = outerSpanPx / 2
  const r = R * innerRatio
  const count = 12
  const step = Math.PI / 6
  const vertices: ProfilePoint[] = Array.from({ length: count }, (_, i) => {
    const angle = -Math.PI / 2 + i * step
    const rad = i % 2 === 0 ? R : r
    return { x: rad * Math.cos(angle), y: rad * Math.sin(angle) }
  })

  // Коэффициент 0.20 < tan(15°) не даёт кривой выходить за радиус R на вершинах.
  const k = 0.20
  const commands: string[] = [`M${r2(vertices[0]!.x)} ${r2(vertices[0]!.y)}`]
  for (let i = 0; i < count; i++) {
    const next = (i + 1) % count
    const a1 = -Math.PI / 2 + i * step
    const a2 = -Math.PI / 2 + next * step
    const rad1 = i % 2 === 0 ? R : r
    const rad2 = next % 2 === 0 ? R : r
    const p1 = vertices[i]!
    const p2 = vertices[next]!
    // Направление по часовой стрелке: (-sin a, cos a).
    const c1x = p1.x - Math.sin(a1) * rad1 * k
    const c1y = p1.y + Math.cos(a1) * rad1 * k
    const c2x = p2.x + Math.sin(a2) * rad2 * k
    const c2y = p2.y - Math.cos(a2) * rad2 * k
    commands.push(`C${r2(c1x)} ${r2(c1y)} ${r2(c2x)} ${r2(c2y)} ${r2(p2.x)} ${r2(p2.y)}`)
  }
  commands.push('Z')

  const bounds = measureVertices(vertices)
  return {
    path: commands.join(' '),
    vertices,
    ...bounds,
    ...(withPin ? { pinRadius: r * 0.36 } : {}),
  }
}

function starPolygonGeometry(lobes: number, outerRadius: number, innerRadius: number): ProfileGeometry {
  const count = lobes * 2
  const step = Math.PI / lobes
  const vertices: ProfilePoint[] = Array.from({ length: count }, (_, i) => {
    const angle = -Math.PI / 2 + i * step
    const rad = i % 2 === 0 ? outerRadius : innerRadius
    return { x: rad * Math.cos(angle), y: rad * Math.sin(angle) }
  })
  return {
    path: polygonPath(vertices),
    vertices,
    ...measureVertices(vertices),
  }
}

/** 6 прямых зубьев Ribe с параллельными стенками и плоскими вершинами на расстоянии outerSpanPx. */
function ribeGeometry(outerSpanPx: number): ProfileGeometry {
  const R = outerSpanPx / 2
  const r = R * 0.72
  const hw = R * 0.17
  const yInner = -Math.sqrt(r * r - hw * hw)
  const template: ProfilePoint[] = [
    { x: -hw, y: yInner },
    { x: -hw, y: -R },
    { x: hw, y: -R },
    { x: hw, y: yInner },
  ]
  const vertices: ProfilePoint[] = []
  for (let k = 0; k < 6; k++) {
    const angle = (k * Math.PI) / 3
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    for (const pt of template) {
      vertices.push({ x: pt.x * cos - pt.y * sin, y: pt.x * sin + pt.y * cos })
    }
  }
  return {
    path: polygonPath(vertices),
    vertices,
    ...measureVertices(vertices),
  }
}

/** Правильный шестигранник по расстоянию между параллельными гранями s (width = s). */
function hexGeometry(acrossFlatsPx: number): ProfileGeometry {
  const half = acrossFlatsPx / 2
  const radius = (2 * half) / Math.sqrt(3)
  const vertices: ProfilePoint[] = [
    { x: 0, y: -radius },
    { x: half, y: -radius / 2 },
    { x: half, y: radius / 2 },
    { x: 0, y: radius },
    { x: -half, y: radius / 2 },
    { x: -half, y: -radius / 2 },
  ]
  return {
    path: polygonPath(vertices),
    vertices,
    ...measureVertices(vertices),
  }
}

function squareGeometry(sidePx: number): ProfileGeometry {
  const half = sidePx / 2
  const vertices: ProfilePoint[] = [
    { x: -half, y: -half },
    { x: half, y: -half },
    { x: half, y: half },
    { x: -half, y: half },
  ]
  return {
    path: polygonPath(vertices),
    vertices,
    ...measureVertices(vertices),
  }
}

function crossGeometry(spanPx: number, pozidriv: boolean): ProfileGeometry {
  const R = spanPx / 2
  const tip = R * (pozidriv ? 0.16 : 0.14)
  const inner = R * (pozidriv ? 0.16 : 0.25)
  const vertices: ProfilePoint[] = [
    { x: -tip, y: -R }, { x: tip, y: -R }, { x: inner, y: -inner },
    { x: R, y: -tip }, { x: R, y: tip }, { x: inner, y: inner },
    { x: tip, y: R }, { x: -tip, y: R }, { x: -inner, y: inner },
    { x: -R, y: tip }, { x: -R, y: -tip }, { x: -inner, y: -inner },
  ]
  const ticks: ProfileSegment[] | undefined = pozidriv
    ? [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4].map((angle) => {
        const r1 = inner * Math.SQRT2 + R * 0.04
        const r2 = R * 0.72
        return {
          x1: r1 * Math.cos(angle),
          y1: r1 * Math.sin(angle),
          x2: r2 * Math.cos(angle),
          y2: r2 * Math.sin(angle),
        }
      })
    : undefined

  return {
    path: polygonPath(vertices),
    vertices,
    ...measureVertices(vertices),
    ...(ticks ? { ticks } : {}),
  }
}

/**
 * Строит SVG-контур выбранного профиля по базовому размеру в пикселях.
 * Для 1:1 передаём `size.mm * scale` (и при наличии `size.innerMm / size.mm`).
 */
export function buildProfileGeometry(
  id: DriveProfileId,
  sizePx: number,
  innerRatio?: number,
): ProfileGeometry {
  switch (id) {
    case 'torx':
      return hexalobularGeometry(sizePx, innerRatio ?? 0.72, false)
    case 'torx-tr':
      return hexalobularGeometry(sizePx, innerRatio ?? 0.72, true)
    case 'e-torx':
      return hexalobularGeometry(sizePx, innerRatio ?? 0.73, false)
    case 'xzn':
      return starPolygonGeometry(12, sizePx / 2, (sizePx / 2) * (innerRatio ?? 0.845))
    case 'ribe':
      return ribeGeometry(sizePx)
    case 'hex-internal':
    case 'hex-6':
      return hexGeometry(sizePx)
    case 'hex-12': {
      // Двойной шестигранник: описанный радиус R = s / √3, впадины на пересечении граней под 15°.
      const outer = sizePx / Math.sqrt(3)
      const inner = (sizePx / 2) / Math.cos(Math.PI / 12)
      return starPolygonGeometry(12, outer, inner)
    }
    case 'square':
      return squareGeometry(sizePx)
    case 'phillips':
      return crossGeometry(sizePx, false)
    case 'pozidriv':
      return crossGeometry(sizePx, true)
  }
}

// Правила фильтрации выдачи поиска каталога по названию: отсекаем чужие профили из FTS.
const PRODUCT_FILTERS: Record<DriveProfileId, { include: RegExp, exclude?: RegExp }> = {
  torx: {
    include: /torx|торкс/i,
    exclude: /отверсти|torx\s*tr|\btr\b|\bts\b|внешн/i,
  },
  'torx-tr': {
    include: /(?:torx|торкс).*(?:отверсти|\btr\b|\bts\b)|(?:отверсти|\btr\b|\bts\b).*(?:torx|торкс)/i,
  },
  xzn: {
    include: /spline|xzn/i,
  },
  ribe: {
    include: /\bribe\b/i,
  },
  'hex-internal': {
    include: /\bhex\b|шестигран/i,
    exclude: /torx|торкс|spline|ribe|12-?ти?\s*гран/i,
  },
  phillips: {
    include: /(?:^|[\s(/-])ph\.?\s*[0-4](?:$|[\s),./\-хx*])/i,
    exclude: /\bpz\b/i,
  },
  pozidriv: {
    include: /(?:^|[\s(/-])pz\.?\s*[0-4](?:$|[\s),./\-хx*])/i,
    exclude: /\bph\b/i,
  },
  'e-torx': {
    include: /внешн\w*\s+torx|e-?профил|е-?профил|e-?torx|(?:^|[\s,(])[eе]-?\d{1,2}(?:$|[\s,)])/i,
  },
  'hex-6': {
    include: /(?:^|[^\d])6(?:-ти)?\s*-?\s*гр/i,
    exclude: /12(?:-ти)?\s*-?\s*гр|бита|\bhex\b/i,
  },
  'hex-12': {
    include: /12(?:-ти)?\s*-?\s*гр/i,
    exclude: /spline|бита/i,
  },
  square: {
    include: /квадрат/i,
  },
}

/** Отбирает до `limit` разных товаров в наличии, название которых действительно относится к профилю. */
export function filterProfileProducts<T extends SearchableProduct>(
  profileId: DriveProfileId,
  products: T[],
  limit = 4,
): T[] {
  const rule = PRODUCT_FILTERS[profileId]
  const seenNames = new Set<string>()
  const picked: T[] = []

  for (const product of products) {
    if (product.stockStatus !== 'in_stock') continue
    if (!rule.include.test(product.name)) continue
    if (rule.exclude?.test(product.name)) continue
    const key = product.name.trim().toLowerCase()
    if (seenNames.has(key)) continue
    seenNames.add(key)
    picked.push(product)
    if (picked.length >= limit) break
  }

  return picked
}
