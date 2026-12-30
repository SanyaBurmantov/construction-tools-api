/**
 * Момент на шкале динамометрического ключа, когда на квадрате рожковая или
 * накидная насадка вбок («воронья лапка»): она меняет плечо. Без импортов —
 * тесты гоняются на голом Node.
 */

/**
 * M × L / (L + E × cos α). L — от середины рукоятки до центра квадрата, E — от
 * центра квадрата до центра гайки, α — между насадкой и продолжением ключа:
 * 0° удлиняет плечо, 90° почти не меняет, 180° укорачивает.
 * null — плеча не осталось, считать нечего.
 */
export function wrenchSetting(torque: number, length: number, extension: number, angle: number): number | null {
  if (!(torque > 0) || !(length > 0) || !(extension >= 0)) return null
  const arm = length + extension * Math.cos(angle * Math.PI / 180)
  // Насадка длиной почти с ключ, развёрнутая назад, — ошибка ввода.
  return arm > length / 10 ? torque * length / arm : null
}

/** Ньютон-метров в единице: кгс = 9,80665 Н, фунт-сила = 4,4482216 Н, фут = 0,3048 м — точные определения. */
export const TORQUE_UNITS = {
  nm: { label: 'Н·м', factor: 1 },
  kgfm: { label: 'кгс·м', factor: 9.80665 },
  lbft: { label: 'фунт-фут (lb-ft)', factor: 1.3558179 },
  lbin: { label: 'фунт-дюйм (lb-in)', factor: 0.1129848 },
} as const
export type TorqueUnit = keyof typeof TORQUE_UNITS

export const convertTorque = (value: number, from: TorqueUnit, to: TorqueUnit) =>
  value * TORQUE_UNITS[from].factor / TORQUE_UNITS[to].factor

/** «40-200 Нм», «5–25 Н·м», «140-700NМ» — пределы шкалы из названия. */
export function wrenchRange(name: string): [min: number, max: number] | null {
  const match = /(\d+(?:[.,]\d+)?)\s*[-–—]\s*(\d+(?:[.,]\d+)?)\s*[нnh][·*.]?\s?[мm]/iu.exec(name)
  if (!match) return null
  const [min, max] = match.slice(1).map(value => Number(value.replace(',', '.'))) as [number, number]
  return max > min ? [min, max] : null
}

/** Ключ точен не по всей шкале: в нижней пятой части им не затягивают (ISO 6789 — от 20 % предела). */
export function fitsRange(setting: number, [min, max]: [number, number]): boolean {
  return setting >= Math.max(min, max * 0.2) && setting <= max
}
