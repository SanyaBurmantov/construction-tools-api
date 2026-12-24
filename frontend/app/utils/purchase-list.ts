/**
 * Разбор заявки снабженца: вставленный текст, ячейки из Excel или строки
 * файла → «что» и «сколько». Без импортов — тесты гоняются на голом Node.
 */
export type RequestLine = { code?: string, name: string, quantity: number }

export const MAX_REQUEST_LINES = 300
const MAX_QUANTITY = 9999
const UNIT = '(?:шт|штук[аи]?|уп|упак|компл|комплект(?:а|ов)?|пар[аы]?|наб|рул|кг|м)'
/** «— 10 шт», «10 шт.», « - 10», «; 10». «М12х60» и «L 75» — размеры, не количество. */
const TAIL_WITH_UNIT = new RegExp(`[\\s,;:–—-]+(\\d{1,5})\\s*${UNIT}\\.?$`, 'iu')
const TAIL_AFTER_DASH = /(?:\s+[–—-]\s*|\s*[;:]\s*)(\d{1,5})$/u
const CODE_AND_QUANTITY = /^(\S*\d\S*)\s+(\d{1,4})$/u

const clean = (value: string | undefined) => (value ?? '').replace(/\s+/g, ' ').trim()

function toQuantity(value: string | undefined): number | null {
  const match = /^(\d{1,5})(?:[.,]0+)?$/.exec(clean(value).replace(new RegExp(`\\s*${UNIT}\\.?$`, 'iu'), ''))
  const number = match ? Number(match[1]) : 0
  return number > 0 ? Math.min(number, MAX_QUANTITY) : null
}

function parseTextLine(raw: string): RequestLine | null {
  // «1.», «2)» в начале — нумерация, «1.5 мм» — нет.
  const line = clean(raw).replace(/^(?:\d{1,3}[.)]\s+|[–—•*-]\s+)/, '')
  if (!line) return null
  for (const tail of [TAIL_WITH_UNIT, TAIL_AFTER_DASH, null]) {
    const match = tail ? tail.exec(line) : CODE_AND_QUANTITY.exec(line)
    const quantity = toQuantity(match?.[tail ? 1 : 2])
    if (!match || !quantity) continue
    const name = tail ? clean(line.slice(0, match.index)) : match[1]!
    if (name) return { name, quantity }
  }
  return { name: line, quantity: 1 }
}

type Columns = { code: number, name: number, quantity: number }

/** Строка заголовков таблицы: «Артикул | Наименование | Кол-во». */
function headerColumns(row: string[]): Columns | null {
  const find = (re: RegExp) => row.findIndex(cell => re.test(cell))
  const columns = {
    code: find(/артикул|^арт\.?$|^код|sku/i),
    name: find(/наимен|назван|товар|номенклатур|описание/i),
    quantity: find(/кол-?\s?во|количеств|^к-во/i),
  }
  const known = Object.values(columns).filter(index => index >= 0).length
  return known >= 2 || (known === 1 && row.filter(Boolean).length === 1) ? columns : null
}

/** Таблица без заголовков: название — самая длинная ячейка, количество — последнее целое. */
function guessRow(row: string[]): RequestLine | null {
  const cells = row.filter(Boolean)
  if (cells.length === 1) return parseTextLine(cells[0]!)
  // Первая ячейка-число — порядковый номер, если дальше есть что читать.
  const body = cells.length > 2 && /^\d{1,3}\.?$/.test(cells[0]!) ? cells.slice(1) : cells
  const name = body.reduce((longest, cell) => (cell.length > longest.length ? cell : longest))
  const rest = body.filter(cell => cell !== name)
  const quantity = rest.map(toQuantity).filter(value => value !== null).at(-1) ?? 1
  const code = rest.find(cell => /\d/.test(cell) && toQuantity(cell) === null && !/[.,]\d{2}$/.test(cell) && /^\S{4,40}$/.test(cell))
  return { code, name, quantity }
}

function parseRows(rows: string[][]): RequestLine[] {
  const table = rows.map(row => row.map(clean))
  const headerAt = table.slice(0, 30).findIndex(row => headerColumns(row))
  const columns = headerAt >= 0 ? headerColumns(table[headerAt]!) : null
  const lines: RequestLine[] = []
  for (const row of table.slice(headerAt + 1)) {
    if (!row.some(Boolean) || /^(?:итого|всего|в том числе)/i.test(row.find(Boolean) ?? '')) continue
    if (!columns) {
      const line = guessRow(row)
      if (line) lines.push(line)
      continue
    }
    const code = row[columns.code] || undefined
    const name = row[columns.name] || code
    if (name) lines.push({ code, name, quantity: toQuantity(row[columns.quantity]) ?? 1 })
  }
  return lines
}

/** Одинаковые строки складываются, длинное обрезается под лимиты API. */
function finish(lines: RequestLine[]): RequestLine[] {
  const merged = new Map<string, RequestLine>()
  for (const line of lines) {
    const item = { ...line, code: line.code?.slice(0, 100), name: line.name.slice(0, 200) }
    const key = `${item.code ?? ''}|${item.name}`.toLowerCase()
    const same = merged.get(key)
    if (same) same.quantity = Math.min(same.quantity + item.quantity, MAX_QUANTITY)
    else merged.set(key, item)
  }
  return [...merged.values()].slice(0, MAX_REQUEST_LINES)
}

export function parsePurchaseRows(rows: string[][]): RequestLine[] {
  return finish(parseRows(rows))
}

/** Ячейки, скопированные из Excel, приходят через табуляцию. */
export function parsePurchaseText(text: string): RequestLine[] {
  const lines = text.split(/\r?\n/).filter(line => line.trim())
  if (lines.some(line => line.includes('\t'))) return parsePurchaseRows(lines.map(line => line.split('\t')))
  return finish(lines.map(parseTextLine).filter(line => line !== null))
}
