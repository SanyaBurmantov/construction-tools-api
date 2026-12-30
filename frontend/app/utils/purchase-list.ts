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
/** «— 1,5 м»: дробное — количество только после тире или двоеточия, «Лента 1,5 м» — размер. */
const FRACTION = `\\d{1,4}[.,]\\d{1,3}\\s*${UNIT}?\\.?`
const TAIL_FRACTION = new RegExp(`(?:\\s+[–—-]\\s*|\\s*[;:]\\s*)(${FRACTION})$`, 'iu')
const ENDS_WITH_FRACTION = new RegExp(`\\s${FRACTION}$`, 'iu')
const TAIL_AFTER_DASH = /(?:\s+[–—-]\s*|\s*[;:]\s*)(\d{1,5})$/u
const CODE_AND_QUANTITY = /^(\S*\d\S*)\s+(\d{1,4})$/u

const clean = (value: string | undefined) => (value ?? '').replace(/\s+/g, ' ').trim()

function toQuantity(value: string | undefined): number | null {
  const match = /^(\d{1,5})(?:[.,]0+)?$/.exec(clean(value).replace(new RegExp(`\\s*${UNIT}\\.?$`, 'iu'), ''))
  const number = match ? Number(match[1]) : 0
  return number > 0 ? Math.min(number, MAX_QUANTITY) : null
}

/** Колонка «Кол-во»: «1 000» — тысяча, дробное — вверх до целого, 0 — не нужно (строка пропускается). */
function columnQuantity(value: string | undefined): number {
  const text = clean(value).replace(new RegExp(`\\s*${UNIT}\\.?$`, 'iu'), '').replace(/ (?=\d{3}(?:\D|$))/g, '')
  if (!/^\d+(?:[.,]\d+)?$/.test(text)) return 1
  return Math.min(Math.ceil(Number(text.replace(',', '.'))), MAX_QUANTITY)
}

function parseTextLine(raw: string): RequestLine | null {
  // «1.», «2)» в начале — нумерация, «1.5 мм» — нет.
  const line = clean(raw).replace(/^(?:\d{1,3}[.)]\s+|[–—•*-]\s+)/, '')
  if (!line) return null
  const fraction = TAIL_FRACTION.exec(line)
  if (fraction?.index) return { name: clean(line.slice(0, fraction.index)), quantity: columnQuantity(fraction[1]) || 1 }
  if (ENDS_WITH_FRACTION.test(line)) return { name: line, quantity: 1 }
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
export function headerColumns(row: string[]): Columns | null {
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
    const quantity = columnQuantity(row[columns.quantity])
    if (name && quantity) lines.push({ code, name, quantity })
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

/** Строки .csv, где ячейки разделены «;»: в кавычках могут быть и «;», и перенос. */
export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [[]]
  const cell = /(?:"((?:[^"]|"")*)"|([^;\r\n]*))(;|\r?\n|$)/g
  for (const [all, quoted, plain, end] of text.replace(/^\uFEFF/, '').matchAll(cell)) {
    if (!all) break
    // «'=» — защита от формул из нашей же выгрузки (`requestCsv`).
    rows.at(-1)!.push((quoted?.replaceAll('""', '"') ?? plain ?? '').replace(/^'(?=[=+@-])/, ''))
    if (end && end !== ';') rows.push([])
  }
  return rows
}

/** Ячейки, скопированные из Excel, приходят через табуляцию. */
export function parsePurchaseText(text: string): RequestLine[] {
  const lines = text.split(/\r?\n/).filter(line => line.trim())
  if (lines.some(line => line.includes('\t'))) return parsePurchaseRows(lines.map(line => line.split('\t')))
  return finish(lines.map(parseTextLine).filter(line => line !== null))
}
