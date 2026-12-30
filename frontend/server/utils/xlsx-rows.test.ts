import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deflateRawSync } from 'node:zlib'
import { readXlsxRows } from '../../app/utils/xlsx-rows.ts'

/** Минимальный zip: столько полей, сколько читает наш разбор. */
function zip(files: Record<string, string>): ArrayBuffer {
  const parts: Buffer[] = []
  const directory: Buffer[] = []
  let offset = 0
  for (const [name, text] of Object.entries(files)) {
    const data = deflateRawSync(Buffer.from(text))
    const title = Buffer.from(name)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(title.length, 26)
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(8, 10)
    central.writeUInt32LE(data.length, 20)
    central.writeUInt16LE(title.length, 28)
    central.writeUInt32LE(offset, 42)
    parts.push(local, title, data)
    directory.push(central, title)
    offset += 30 + title.length + data.length
  }
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(Object.keys(files).length, 10)
  end.writeUInt32LE(offset, 16)
  return new Uint8Array(Buffer.concat([...parts, ...directory, end])).buffer
}

test('общие строки, числа, пропущенные ячейки и штрихкод', async () => {
  const rows = await readXlsxRows(zip({
    'xl/sharedStrings.xml': '<sst><si><t>Наименование</t></si><si><r><t>Бита </t></r><r><t xml:space="preserve">H7 &amp; H8</t></r></si></sst>',
    'xl/worksheets/sheet1.xml': '<worksheet><sheetData>'
      + '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" s="2"/><c r="C1" t="inlineStr"><is><t>Кол-во</t></is></c></row>'
      + '<row r="2"><c r="A2" t="s"><v>1</v></c><c r="C2"><v>10</v></c><c r="D2"><v>4.816087902030E+12</v></c></row>'
      + '</sheetData></worksheet>',
  }))
  assert.deepEqual(rows, [['Наименование', '', 'Кол-во'], ['Бита H7 & H8', '', '10', '4816087902030']])
})

test('не xlsx — ошибка, а не пустой список', async () => {
  await assert.rejects(readXlsxRows(new TextEncoder().encode('просто текст, а не архив zip').buffer))
})

test('первый лист — по порядку вкладок, скрытый пропускается', async () => {
  const sheet = (text: string) => `<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>${text}</t></is></c></row></sheetData></worksheet>`
  const rows = await readXlsxRows(zip({
    'xl/workbook.xml': '<workbook><sheets><sheet name="х" sheetId="3" state="hidden" r:id="rId3"/>'
      + '<sheet name="б" sheetId="2" r:id="rId2"/><sheet name="а" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/>'
      + '<Relationship Id="rId2" Target="/xl/worksheets/sheet2.xml"/><Relationship Id="rId3" Target="worksheets/sheet3.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml': sheet('первый файл'),
    'xl/worksheets/sheet2.xml': sheet('первая вкладка'),
    'xl/worksheets/sheet3.xml': sheet('скрытый'),
  }))
  assert.deepEqual(rows, [['первая вкладка']])
})
