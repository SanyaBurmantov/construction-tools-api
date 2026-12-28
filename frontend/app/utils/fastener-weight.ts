/**
 * Вес крепежа для страницы /podbor/ves-krepezha. Болт считается как «головка +
 * стержень»: так получается любая длина, а с таблицами веса DIN 933 и DIN 931
 * (Aspen Fasteners) расхождение не больше 4 % — это проверяет тест. Готовые
 * таблицы целиком не переписаны: в них опечатки (M36, M4×45, M18×140).
 * Без импортов — тесты на голом Node.
 */
export const SIZES = [4, 5, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24] as const
export type Size = (typeof SIZES)[number]

/** Граммы (гайки и шайбы — как в статье о весе крепежа): головка болта, метр резьбового стержня (DIN 975), гайка DIN 934, шайба DIN 125 A. */
const MASS: Record<Size, { head: number, rod: number, nut: number, washer: number }> = {
  4: { head: 0.87, rod: 78, nut: 0.81, washer: 0.3 },
  5: { head: 1.39, rod: 124, nut: 1.23, washer: 0.44 },
  6: { head: 2.3, rod: 177, nut: 2.5, washer: 1.02 },
  8: { head: 5.9, rod: 319, nut: 5.2, washer: 1.83 },
  10: { head: 13.2, rod: 500, nut: 11.6, washer: 3.57 },
  12: { head: 18.4, rod: 725, nut: 17.3, washer: 6.27 },
  14: { head: 29, rod: 970, nut: 25, washer: 8.6 },
  16: { head: 37, rod: 1330, nut: 33.3, washer: 11.3 },
  18: { head: 54.5, rod: 1650, nut: 49.4, washer: 14.7 },
  20: { head: 74, rod: 2080, nut: 64.4, washer: 17.2 },
  22: { head: 92, rod: 2540, nut: 79, washer: 18.4 },
  24: { head: 123, rod: 3000, nut: 110, washer: 32.3 },
}

export const KINDS = {
  full: 'Болт DIN 933, резьба по всей длине',
  partial: 'Болт DIN 931 / ГОСТ 7798-70, неполная резьба',
  nut: 'Гайка DIN 934',
  washer: 'Шайба плоская DIN 125',
  rod: 'Шпилька резьбовая DIN 975',
} as const
export type KindKey = keyof typeof KINDS

export const hasLength = (kind: KindKey) => kind === 'full' || kind === 'partial' || kind === 'rod'

const STEEL = 0.00785 // г/мм³

/** Длина резьбы болта с неполной резьбой, мм: 2d+6, у длинных болтов больше. */
const threadLength = (size: number, length: number) => 2 * size + (length <= 125 ? 6 : length <= 200 ? 12 : 25)

/** Вес одной штуки в граммах; null — длина не указана. */
export function pieceWeight(kind: KindKey, size: Size, length = 0): number | null {
  const mass = MASS[size]
  if (kind === 'nut') return mass.nut
  if (kind === 'washer') return mass.washer
  if (!(length > 0)) return null
  if (kind === 'rod') return (mass.rod * length) / 1000
  const thread = kind === 'full' ? length : Math.min(length, threadLength(size, length))
  const smooth = (Math.PI / 4) * size ** 2 * STEEL * (length - thread)
  return mass.head + (mass.rod * thread) / 1000 + smooth
}

/** Три значащие цифры: точнее справочный вес всё равно не бывает. */
export const weightText = (value: number) => Number(value.toPrecision(3)).toLocaleString('ru-RU')
