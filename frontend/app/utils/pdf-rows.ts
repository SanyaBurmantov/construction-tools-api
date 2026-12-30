import { headerColumns } from './purchase-list.ts'

/**
 * Куски текста со страницы PDF → строки таблицы, как из Excel. В PDF нет ни
 * ячеек, ни строк — только текст и координаты: колонки и переносы внутри
 * ячейки восстанавливаются по расстояниям.
 */
export type PdfText = { text: string, x: number, y: number, width: number, height: number }

type Cell = { text: string, from: number, to: number }
type Line = { y: number, height: number, cells: Cell[] }
type Column = { from: number, to: number }

/** Просвет шире этой доли кегля — уже другая ячейка, а не пробел. */
const CELL_GAP = 0.6
/** Строки ближе этой доли кегля — перенос внутри одной ячейки. */
const WRAP_GAP = 1.45
const FOOTER = /^(?:итого|всего|в том числе|сумма)/i

function toLines(items: PdfText[]): Line[] {
  const lines: Array<{ y: number, height: number, items: PdfText[] }> = []
  // y в PDF растёт вверх.
  for (const item of items.filter(({ text }) => text.trim()).sort((a, b) => b.y - a.y)) {
    const line = lines.at(-1)
    if (line && line.y - item.y < Math.min(line.height, item.height) * 0.5) line.items.push(item)
    else lines.push({ y: item.y, height: item.height, items: [item] })
  }
  return lines.map(({ y, height, items: parts }) => {
    const cells: Cell[] = []
    for (const { text, x, width } of parts.sort((a, b) => a.x - b.x)) {
      const last = cells.at(-1)
      if (last && x - last.to < height * CELL_GAP) {
        last.text += (x - last.to > height * 0.1 ? ' ' : '') + text
        last.to = x + width
      } else cells.push({ text, from: x, to: x + width })
    }
    return { y, height, cells }
  })
}

const overlaps = (cell: Cell, { from, to }: Column) => cell.from < to && cell.to > from

/**
 * Колонка — общий просвет всех строк. Заголовок стоит по центру, а короткие
 * названия с краю: такие половинки не пересекаются, но и рядом в одной строке
 * не встречаются — по этому признаку они и склеиваются.
 */
function toColumns(header: Line, body: Line[]): Column[] {
  const full = body.filter(line => line.cells.length >= Math.min(3, header.cells.length))
  const columns: Column[] = []
  for (const { from, to } of [header, ...full].flatMap(line => line.cells).sort((a, b) => a.from - b.from)) {
    const last = columns.at(-1)
    if (last && from < last.to) last.to = Math.max(last.to, to)
    else columns.push({ from, to })
  }
  const titled = (column: Column) => header.cells.some(cell => overlaps(cell, column))
  for (const orphan of columns.filter(column => !titled(column))) {
    const clashes = (column: Column) => full.filter(line =>
      line.cells.some(cell => overlaps(cell, orphan)) && line.cells.some(cell => overlaps(cell, column))).length
    const at = columns.indexOf(orphan)
    const [home] = [columns[at - 1], columns[at + 1]]
      .filter(column => column !== undefined)
      .sort((a, b) => clashes(a) - clashes(b))
    if (!home) continue
    home.from = Math.min(home.from, orphan.from)
    home.to = Math.max(home.to, orphan.to)
    columns.splice(at, 1)
  }
  return columns
}

function columnOf(cell: Cell, columns: Column[]): number {
  const distance = ({ from, to }: Column) => Math.max(from - cell.to, cell.from - to)
  return columns.reduce((best, column, index) =>
    (distance(column) < distance(columns[best]!) ? index : best), 0)
}

function toRow(lines: Line[], columns: Column[]): string[] {
  const row = columns.map(() => '')
  for (const cell of lines.flatMap(line => line.cells)) {
    const at = columnOf(cell, columns)
    row[at] = `${row[at]} ${cell.text}`.trim()
  }
  return row
}

/** Название в три строки, а количество одно, посередине: строки тянутся к ближайшему. */
function joinWrapped(lines: Line[], columns: Column[], quantity: number): Line[][] {
  const blocks: Line[][] = []
  for (const line of lines) {
    const last = blocks.at(-1)?.at(-1)
    if (last && last.y - line.y < line.height * WRAP_GAP) blocks.at(-1)!.push(line)
    else blocks.push([line])
  }
  return blocks.flatMap((block) => {
    const anchors = block.filter(line => line.cells.some(cell => columnOf(cell, columns) === quantity))
    if (anchors.length < 2) return [block]
    const rows = anchors.map((): Line[] => [])
    for (const line of block) {
      const near = anchors.reduce((best, anchor, index) =>
        (Math.abs(anchor.y - line.y) < Math.abs(anchors[best]!.y - line.y) ? index : best), 0)
      rows[near]!.push(line)
    }
    return rows
  })
}

/** Строка «1 2 3 4 5» под шапкой — номера колонок. */
const isNumbering = (row: string[]) => row.every((cell, index) => cell === String(index + 1))

/** Шапка в несколько строк («Ед. / изм.»): соседние строки без цифр — её же. */
function wholeHeader(lines: Line[], at: number): { header: Line, last: number } {
  const belongs = (index: number, near: Line) => {
    const line = lines[index]
    return line !== undefined && line.cells.length < 3 && line.cells.every(cell => !/\d/.test(cell.text))
      && Math.abs(line.y - near.y) < near.height * WRAP_GAP
  }
  let first = at
  let last = at
  while (belongs(first - 1, lines[first]!)) first--
  while (belongs(last + 1, lines[last]!)) last++
  const cells: Cell[] = []
  for (const cell of lines.slice(first, last + 1).flatMap(line => line.cells)) {
    const same = cells.find(other => overlaps(cell, other))
    if (!same) {
      cells.push({ ...cell })
      continue
    }
    same.text += ` ${cell.text}`
    same.from = Math.min(same.from, cell.from)
    same.to = Math.max(same.to, cell.to)
  }
  return { header: { ...lines[at]!, cells }, last }
}

export function pdfRows(pages: PdfText[][]): string[][] {
  const rows: string[][] = []
  let known: { columns: Column[], quantity: number } | null = null
  for (const page of pages) {
    const lines = toLines(page)
    const at = lines.findIndex(line => headerColumns(line.cells.map(cell => cell.text.trim())))
    if (at < 0 && !known) {
      rows.push(...lines.map(line => line.cells.map(cell => cell.text)))
      continue
    }
    const end = lines.findIndex((line, index) => index > at && FOOTER.test(line.cells[0]!.text.trim()))
    const top = at < 0 ? null : wholeHeader(lines, at)
    const body = lines.slice(top ? top.last + 1 : 0, end < 0 ? undefined : end)
    if (top) {
      const { header } = top
      const columns = toColumns(header, body)
      const titles = toRow([header], columns)
      // Письмо перед таблицей — не заявка.
      if (!known) rows.length = 0
      rows.push(...(known ? [] : [titles]))
      known = { columns, quantity: headerColumns(titles)?.quantity ?? -1 }
    }
    const { columns, quantity } = known!
    rows.push(...joinWrapped(body, columns, quantity)
      .map(block => toRow(block, columns))
      .filter(row => !isNumbering(row)))
  }
  return rows
}
