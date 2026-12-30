import type { RequestUnit } from './purchase-list'

/**
 * Заявка в самой ссылке: `/zayavka#s=…`. Снабженец сохраняет её в закладки или
 * пересылает коллеге и повторяет закупку без регистрации. Часть после «#» на
 * сервер не уходит, список сжат — 300 строк помещаются в адрес.
 */
const PARAM = '#s='

async function through(data: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream) {
  return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer())
}

export async function packRequest(text: string): Promise<string> {
  const packed = await through(new TextEncoder().encode(text), new CompressionStream('deflate-raw'))
  let binary = ''
  for (const byte of packed) binary += String.fromCharCode(byte)
  return PARAM + btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

/** Чужой или обрезанный при пересылке хвост — просто не заявка. */
export async function unpackRequest(hash: string): Promise<string | null> {
  if (!hash.startsWith(PARAM)) return null
  try {
    const binary = atob(hash.slice(PARAM.length).replaceAll('-', '+').replaceAll('_', '/'))
    const packed = Uint8Array.from(binary, char => char.charCodeAt(0))
    return new TextDecoder().decode(await through(packed, new DecompressionStream('deflate-raw')))
  } catch {
    return null
  }
}

/**
 * Бирка на ящик: `/zayavka#b=<артикул>*<сколько><единица>`. Короткая — чем меньше знаков,
 * тем крупнее клетки QR-кода и тем легче его прочитать с потёртой наклейки.
 */
const TAG = '#b='
/** Одна латинская буква вместо «%D0%BA%D0%B3». Не менять: бирки уже наклеены. */
const TAG_UNITS: Record<RequestUnit, string> = { шт: 's', кг: 'k', м: 'm', уп: 'u', компл: 'c', пар: 'p', наб: 'n', рул: 'r' }

export type Tag = { code: string, quantity: number, unit?: RequestUnit }

export const tagHash = ({ code, quantity, unit }: Tag) =>
  `${TAG}${encodeURIComponent(code)}*${quantity}${unit ? TAG_UNITS[unit] : ''}`

export function readTag(hash: string): Tag | null {
  const match = /^#b=(.{1,600})\*(\d{1,4})([a-z]?)$/.exec(hash)
  if (!match || !Number(match[2])) return null
  try {
    const unit = (Object.keys(TAG_UNITS) as RequestUnit[]).find(key => TAG_UNITS[key] === match[3])
    return { code: decodeURIComponent(match[1]!).slice(0, 100), quantity: Number(match[2]), ...(unit && { unit }) }
  } catch {
    return null
  }
}

export type TableRow = { name: string, sku: string | null, quantity: number, unit?: string, price: number | null, note?: string }

/** Таблица для Excel: «;» и BOM — так русский Excel открывает её сразу по столбцам. */
export function requestCsv(rows: TableRow[]): string {
  // Ячейку, начатую с «=», «+», «-», «@», Excel посчитал бы формулой.
  const cell = (value: string | number) =>
    `"${String(value).replace(/^(?=[=+@-])/, '\'').replaceAll('"', '""')}"`
  const money = (value: number) => value.toFixed(2).replace('.', ',')
  const header = ['№', 'Артикул', 'Наименование', 'Кол-во', 'Ед.', 'Цена, BYN', 'Сумма, BYN', 'Примечание']
  const lines = rows.map((row, i) => [
    i + 1,
    row.sku ?? '',
    row.name,
    row.quantity,
    row.unit ?? '',
    row.price ? money(row.price) : 'по запросу',
    row.price ? money(row.price * row.quantity) : '',
    row.note ?? '',
  ])
  return `\uFEFF${[header, ...lines].map(line => line.map(cell).join(';')).join('\r\n')}`
}
