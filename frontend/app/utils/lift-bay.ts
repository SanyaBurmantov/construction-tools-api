import type { CatalogProduct } from '~/composables/useProductActions'

// Габариты в мм без зеркал, Toyota UK, раздел Dimensions соответствующей брошюры.
export const BAY_CARS = {
  // Corolla, октябрь 2021, с. 32, Saloon.
  car: { label: 'Легковая', width: 1780, length: 4630, height: 1435 },
  // RAV4, март 2024, с. 21.
  suv: { label: 'Кроссовер', width: 1855, length: 4600, height: 1685 },
  // Proace Verso, март 2022, с. 14, Shuttle Medium.
  van: { label: 'Микроавтобус', width: 1920, length: 4959, height: 1910 },
}

export const BAY_LIFTS = {
  posts: { label: 'Двухстоечный', slug: 'dvuhstoechnye-podemniki' },
  scissors: { label: 'Ножничный', slug: 'nozhnichnye-podemniki' },
}
export type LiftKind = keyof typeof BAY_LIFTS
export type BaySize = { width: number, length: number, height: number }
export type BayPower = '220' | '380' | 'unknown'

export function bayMillimetres(input: string) {
  const value = input.trim().replace(',', '.')
  if (!/^(?:\d+|\d*\.\d{1,3})$/.test(value)) return null
  const mm = Math.round(Number(value) * 1000)
  return Number.isSafeInteger(mm) && mm > 0 ? mm : null
}

export const bayMetres = (mm: number) => (mm / 1000).toLocaleString('ru-RU', { useGrouping: false })

type Dimension = { min: number, max: number }

// В productSpecs встречаются как интервалы подъёма, так и разные варианты монтажа.
export function liftDimension(raw = ''): Dimension | null {
  const value = raw.toLowerCase().replace(/(\d)\s+(?=\d{3}\b)/g, '$1').replace(/,/g, '.').trim()
  const match = value.match(/^(\d+(?:\.\d+)?(?:\s*(?:[-–—/]|или)\s*\d+(?:\.\d+)?)*)\s*(мм|см|м)?\s*(?:\((.*)\))?$/)
  if (!match) return null
  const factor = match[2] === 'см' ? 10 : match[2] === 'м' ? 1000 : 1
  const sizes = match[1]!.split(/[-–—/]|или/).map(n => Math.round(Number(n) * factor))
  const extra = match[3]?.match(/(?:подхватами|адаптером|адаптерами)\s*-?\s*(\d+)/)
  if (extra) sizes.push(Number(extra[1]))
  if (!sizes.every(n => Number.isSafeInteger(n) && n > 0)) return null
  return { min: Math.min(...sizes), max: Math.max(...sizes) }
}

function supply(name: string, spec?: string) {
  const text = spec?.trim() || name
  if (spec && /^(220|380)(\s*\/\s*(220|380))?$/.test(text)) return text.split(/\s*\/\s*/)
  // У артикула тоже бывает суффикс «-220». В названии требуем единицу измерения.
  const match = text.match(/(?<!\d)(220|380)\s*(?:[вvb]?\s*\/\s*(220|380)\s*)?[вvb](?![а-яa-z])/i)
  return match ? match.slice(1).filter(Boolean) : []
}

export function liftSpecs(product: Pick<CatalogProduct, 'name' | 'productSpecs'>) {
  const specs = Object.fromEntries((product.productSpecs ?? []).map(({ name, value }) =>
    [name.toLowerCase().replaceAll('ё', 'е').trim(), value]))
  const size = (name: string) => liftDimension(specs[name])
  const titleHeight = product.name.match(/(?:^|[^а-яa-z])[hн]\s*=\s*(\d+(?:[.,]\d+)?\s*мм?)/i)?.[1]
  return {
    power: supply(product.name, specs['напряжение питания']),
    capacity: specs['грузоподъемность'],
    rise: size('высота подъема')?.max,
    height: size('высота подъемника') ?? liftDimension(titleHeight),
    width: size('ширина подъемника') ?? size('габаритная ширина'),
    length: size('длина подъемника') ?? size('габаритная длина'),
    passage: size('ширина проезда'),
    gap: size('расстояние между колонами подъемника') ?? size('расстояние между колоннами подъемника'),
    track: size('ширина трапов') ?? size('ширина платформ'),
    between: size('расстояние между трапами'),
    ramps: size('длина с трапами'),
    platform: size('длина трапов'),
  }
}

export type LiftSpecs = ReturnType<typeof liftSpecs>

function dimensionText(size: Dimension) {
  return (size.min === size.max ? size.max : `${size.min}–${size.max}`) + ' мм'
}

function trackWidth({ track, between }: LiftSpecs) {
  if (!track || !between) return null
  return { min: 2 * track.min + between.min, max: 2 * track.max + between.max }
}

type Check = { label: string, value?: string, status: 'pass' | 'fail' | 'unknown' }

export function checkLift(specs: LiftSpecs, kind: LiftKind, bay: BaySize, car: BaySize, power: BayPower) {
  const checks: Check[] = []
  function fits(label: string, size: Dimension | null, available: number) {
    if (!size) {
      checks.push({ label, status: 'unknown' })
      return
    }
    checks.push({
      label, value: dimensionText(size),
      status: size.min > available ? 'fail' : size.max <= available ? 'pass' : 'unknown',
    })
  }
  function clearance(label: string, size: Dimension | null) {
    if (!size) {
      checks.push({ label, status: 'unknown' })
      return
    }
    checks.push({
      label, value: dimensionText(size),
      status: size.max < car.width || size.min > bay.width ? 'fail'
        : size.min >= car.width && size.max <= bay.width ? 'pass' : 'unknown',
    })
  }

  const roof = specs.rise && car.height + specs.rise
  // Низкий потолок не запрещает подъёмник: им работают, поднимая машину не до конца.
  checks.push(!roof
    ? { label: 'Крыша на полном подъёме', status: 'unknown' }
    : roof <= bay.height
      ? { label: 'Крыша на полном подъёме', value: `${roof} мм`, status: 'pass' }
      : { label: `Поднимет не до конца: на ${bay.height - car.height} мм из ${specs.rise}`, status: 'unknown' })
  if (kind === 'posts' || specs.height) fits('Высота подъёмника', specs.height, bay.height)
  fits('Общая ширина', specs.width, bay.width)
  if (kind === 'posts') {
    if (specs.gap) clearance('Между стойками', specs.gap)
    clearance('Проезд', specs.passage)
    fits('Длина подъёмника', specs.length, bay.length)
  } else {
    // По трапам можно исключить узкий бокс, но за них могут выступать другие узлы.
    if (specs.track) fits('Ширина трапа', specs.track, bay.width / 2)
    if (specs.between) fits('Между трапами', specs.between, bay.width)
    fits('Трапы с промежутком', trackWidth(specs), bay.width)
    if (specs.platform) fits('Длина трапов', specs.platform, bay.length)
    fits('Длина с заездом', specs.ramps ?? specs.length, bay.length)
  }
  checks.push({
    label: 'Питание', value: specs.power.length ? specs.power.join('/') + ' В' : undefined,
    status: !specs.power.length || power === 'unknown' ? 'unknown' : specs.power.includes(power) ? 'pass' : 'fail',
  })
  return checks
}

export function matchLifts(products: CatalogProduct[], kind: LiftKind, bay: BaySize, car: BaySize, power: BayPower) {
  const reasons: Record<string, number> = {}
  let excluded = 0
  const rows = products.filter(p => p.stockStatus === 'in_stock').flatMap((product) => {
    const specs = liftSpecs(product)
    const checks = checkLift(specs, kind, bay, car, power)
    const failed = checks.filter(check => check.status === 'fail').map(check => check.label)
    if (car.length > bay.length) failed.push('Длина машины')
    if (car.width > bay.width) failed.push('Ширина машины')
    if (car.height > bay.height) failed.push('Высота машины')
    if (failed.length) {
      excluded++
      for (const reason of failed) reasons[reason] = (reasons[reason] ?? 0) + 1
      return []
    }
    const unknown = checks.filter(check => check.status === 'unknown').length
    return [{ product, specs, checks, unknown }]
  })
  rows.sort((a, b) => a.unknown - b.unknown)
  return { rows, excluded, reasons }
}

// Только для рисунка. BendPak 9APF, инструкция 5900388, 07/2025, с. 12 (узкая установка).
const POST = { width: 3453, gap: 2749, height: 3128, depth: 642, rise: 1867 }
// BendPak SP-7XE, инструкция 5900010, 09/2023, с. 12 (с заездами, минимальный промежуток).
const SCISSOR = { track: 550, between: 968, length: 4190, rise: 1790 }

export function liftDrawing(kind: LiftKind, specs?: LiftSpecs) {
  const posts = kind === 'posts'
  const rise = specs?.rise ?? (posts ? POST.rise : SCISSOR.rise)
  const gap = posts ? specs?.gap?.max ?? POST.gap : specs?.between?.max ?? SCISSOR.between
  const side = posts ? (POST.width - POST.gap) / 2 : specs?.track?.max ?? SCISSOR.track
  const width = specs?.width?.max ?? gap + 2 * side
  return {
    rise, width, gap: Math.min(gap, width),
    height: posts ? specs?.height?.max ?? POST.height : rise,
    length: posts ? specs?.length?.max ?? POST.depth : specs?.ramps?.max ?? specs?.length?.max ?? SCISSOR.length,
  }
}
