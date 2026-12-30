/**
 * Строки первого листа .xlsx — прямо в браузере: файл заявки не уходит на
 * сервер, а библиотека чтения Excel (≈1 МБ) ради нескольких колонок не нужна.
 * .xlsx — это zip с XML; распаковывает его сам браузер (DecompressionStream).
 */
async function inflate(data: Uint8Array<ArrayBuffer>): Promise<string> {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Response(stream).text()
}

/** Имя файла в архиве → его текст, для нужных файлов. */
async function unzip(buffer: ArrayBuffer, wanted: (name: string) => boolean) {
  const view = new DataView(buffer)
  let end = buffer.byteLength - 22
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--
  if (end < 0) throw new Error('not a zip')
  const files = new Map<string, string>()
  let at = view.getUint32(end + 16, true)
  for (let left = view.getUint16(end + 10, true); left > 0; left--) {
    const method = view.getUint16(at + 10, true)
    const size = view.getUint32(at + 20, true)
    const nameLength = view.getUint16(at + 28, true)
    const name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLength))
    if (wanted(name)) {
      const local = view.getUint32(at + 42, true)
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true)
      const data = new Uint8Array(buffer, start, size)
      files.set(name, method === 0 ? new TextDecoder().decode(data) : await inflate(data))
    }
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true)
  }
  return files
}

const ENTITIES: Record<string, string> = { lt: '<', gt: '>', quot: '"', apos: '\'', amp: '&' }
const decode = (xml: string) => xml.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, dec, hex, name) =>
  dec ? String.fromCodePoint(Number(dec)) : hex ? String.fromCodePoint(parseInt(hex, 16)) : ENTITIES[name] ?? all)

/** Весь текст внутри `<t>`: ячейка с форматированием разбита на несколько. */
const textOf = (xml: string) =>
  decode([...xml.matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([^<]*)<\//g)].map(match => match[1]).join(''))

function columnIndex(reference: string): number {
  let index = 0
  for (const letter of reference.replace(/\d+/g, '')) index = index * 26 + letter.charCodeAt(0) - 64
  return index - 1
}

/**
 * Первый видимый лист — по порядку вкладок в книге: после их перестановки
 * первым может оказаться и `sheet2.xml`.
 */
function firstSheet(files: Map<string, string>): string | undefined {
  const attribute = (tag: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1]
  const targets = new Map(
    [...(files.get('xl/_rels/workbook.xml.rels') ?? '').matchAll(/<(?:\w+:)?Relationship\s[^>]*>/g)]
      .map(([tag]) => [attribute(tag, 'Id'), attribute(tag, 'Target')?.replace(/^\/?(?:xl\/)?/, 'xl/')]))
  return [...(files.get('xl/workbook.xml') ?? '').matchAll(/<(?:\w+:)?sheet\s[^>]*>/g)]
    .filter(([tag]) => !/hidden/i.test(attribute(tag, 'state') ?? ''))
    .map(([tag]) => targets.get(attribute(tag, '\\w+:id')))
    .find(path => path !== undefined && files.has(path))
}

const sheetNumber = (name: string) => Number(/sheet(\d+)\.xml$/.exec(name)?.[1] ?? Infinity)

export async function readXlsxRows(buffer: ArrayBuffer): Promise<string[][]> {
  const files = await unzip(buffer, name =>
    /^xl\/(?:workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(name))
  const sheet = firstSheet(files) ?? [...files.keys()].filter(name => name.includes('worksheets'))
    .sort((a, b) => sheetNumber(a) - sheetNumber(b))[0]
  if (!sheet) throw new Error('no worksheet')
  const shared = [...(files.get('xl/sharedStrings.xml') ?? '').matchAll(/<(?:\w+:)?si>([\s\S]*?)<\/(?:\w+:)?si>/g)]
    .map(match => textOf(match[1]!))

  const rows: string[][] = []
  for (const [, body] of files.get(sheet)!.matchAll(/<(?:\w+:)?row[^>]*>([\s\S]*?)<\/(?:\w+:)?row>/g)) {
    const row: string[] = []
    for (const [, attributes, content] of body!.matchAll(/<(?:\w+:)?c(\s(?:[^>/]|\/(?!>))*)>([\s\S]*?)<\/(?:\w+:)?c>/g)) {
      const reference = /\br="([A-Z]+\d+)"/.exec(attributes!)?.[1]
      const type = /\bt="(\w+)"/.exec(attributes!)?.[1]
      const value = decode(/<(?:\w+:)?v>([^<]*)</.exec(content!)?.[1] ?? '')
      const at = reference ? columnIndex(reference) : row.length
      if (type === 's') row[at] = shared[Number(value)] ?? ''
      else if (type === 'inlineStr') row[at] = textOf(content!)
      // Штрихкод Excel хранит как 4.8160879E+12.
      else row[at] = /e\+/i.test(value) ? String(Number(value)) : value
    }
    rows.push(Array.from(row, cell => cell ?? ''))
  }
  return rows
}
