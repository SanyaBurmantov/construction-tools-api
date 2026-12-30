// ISO/IEC 7810, формат ID-1. Все размеры до отрисовки — в миллиметрах.
const LONG_SIDE = 85.6
const SHORT_SIDE = 53.98

export function gaugeCard(scale: number, availableWidth: number) {
  const portrait = LONG_SIDE * scale > availableWidth
  const width = (portrait ? SHORT_SIDE : LONG_SIDE) * scale
  const height = (portrait ? LONG_SIDE : SHORT_SIDE) * scale
  return { width, height, portrait, fits: width <= availableWidth }
}

export const GAUGE_SCALE = { min: 1, max: 12, step: 0.01 }

export function savedGaugeScale(saved: unknown, dpr: number) {
  if (!saved || typeof saved !== 'object' || !('scale' in saved) || !('dpr' in saved)) return null
  const { scale } = saved
  if (typeof scale !== 'number' || !(scale >= GAUGE_SCALE.min && scale <= GAUGE_SCALE.max)) return null
  return saved.dpr === dpr ? scale : null
}

// min — нижняя граница наружного диаметра 6g (ISO 965-2).
// Ключи по ISO 4017/4032 и DIN 933/934. Сверло — под режущий метчик.
function thread(d: number, min: number, pitch: number, drill: number, iso: number, din = iso) {
  return { d, min, pitch, drill, iso, din }
}

export const GAUGE_THREADS = [
  thread(3, 2.874, 0.5, 2.5, 5.5),
  thread(3.5, 3.354, 0.6, 2.9, 6),
  thread(4, 3.838, 0.7, 3.3, 7),
  thread(5, 4.826, 0.8, 4.2, 8),
  thread(6, 5.794, 1, 5, 10),
  thread(7, 6.794, 1, 6, 11),
  thread(8, 7.76, 1.25, 6.8, 13),
  thread(10, 9.732, 1.5, 8.5, 16, 17),
  thread(12, 11.701, 1.75, 10.2, 18, 19),
  thread(14, 13.682, 2, 12, 21, 22),
  thread(16, 15.682, 2, 14, 24),
  thread(18, 17.623, 2.5, 15.5, 27),
  thread(20, 19.623, 2.5, 17.5, 30),
  thread(22, 21.623, 2.5, 19.5, 34, 32),
  thread(24, 23.577, 3, 21, 36),
]

export function nearestThread(mm: number) {
  // Сравниваем с диапазоном до номинала, учитывая погрешность экрана в обе стороны.
  let nearest = null
  let distance = Infinity
  for (const row of GAUGE_THREADS) {
    const gap = Math.max(row.min - mm, mm - row.d, 0)
    if (gap < distance) {
      nearest = row
      distance = gap
    }
  }
  return distance <= 0.5 ? nearest : null
}

export const GAUGE_DIAMETER = { min: 0.1, max: 25, step: 0.1 }

export function gaugeDiameter(start: number, deltaPx: number, scale: number) {
  const mm = Math.round((start + deltaPx / scale) * 10) / 10
  return Math.min(GAUGE_DIAMETER.max, Math.max(GAUGE_DIAMETER.min, mm))
}

export const METRIC_PITCHES = [0.5, 0.6, 0.7, 0.75, 0.8, 1, 1.25, 1.5, 1.75, 2, 2.5, 3]
// ASME B1.1, UNC от № 1 до 1 дюйма. Одинаковые шаги достаточно показать один раз.
export const UNC_TPI = [64, 56, 48, 40, 32, 24, 20, 18, 16, 14, 13, 12, 11, 10, 9, 8]
export const GAUGE_KEYS = [5.5, ...Array.from({ length: 31 }, (_, i) => i + 6)]

export function gaugeTicks(value: number, unc: boolean, scale: number) {
  const pitch = unc ? 25.4 / value : value
  return Array.from({ length: 10 }, (_, i) => i * pitch * scale)
}

// Расстояние между гранями равно двум апофемам, а не диаметру по углам.
export function gaugeHexagon(key: number, scale: number): Array<[number, number]> {
  const half = key * scale / 2
  const radius = 2 * half / Math.sqrt(3)
  return [
    [0, -radius], [half, -radius / 2], [half, radius / 2],
    [0, radius], [-half, radius / 2], [-half, -radius / 2],
  ]
}

/** Штрихи линейки, сколько целых миллиметров помещается на отрезке экрана. */
export function rulerMarks(lengthPx: number, scale: number) {
  return Array.from({ length: Math.max(0, Math.floor(lengthPx / scale)) + 1 }, (_, mm) => ({
    mm,
    at: mm * scale,
    size: mm % 10 === 0 ? 34 : mm % 5 === 0 ? 24 : 15,
  }))
}
