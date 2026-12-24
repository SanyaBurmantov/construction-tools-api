import ExcelJS from 'exceljs';

/** Строка прайса как в файле — с брендом и ценами поставщика. */
export type PriceListRow = {
  sku: string;
  name: string;
  /** Разделы от корня; уровень — группировка строк Excel. */
  path: string[];
  quantity: number;
  dealerPrice: number | null;
  retailPrice: number | null;
};

export type PriceList = { date: Date | null; rows: PriceListRow[] };

/** Ошибка в самом файле — текст показывается в админке как есть. */
export class PriceListFormatError extends Error {}

const COLUMNS = {
  sku: 'артикул',
  name: 'полное наименование',
  quantity: 'свободный остаток',
  dealerPrice: 'дилерская цена',
  retailPrice: 'розничная цена',
};
type Columns = Record<keyof typeof COLUMNS, number>;

/** Шапка — в первых строках листа. */
const HEADER_ROWS = 20;

const textOf = (cell: ExcelJS.Cell) => cell.text.trim();

function numberOf(cell: ExcelJS.Cell): number | null {
  const text = textOf(cell)
    .replace(/[\s\u00a0]/g, '')
    .replace(',', '.');
  const value = text ? Number(text) : NaN;
  return Number.isFinite(value) ? value : null;
}

function findColumns(row: ExcelJS.Row): Columns | null {
  const found: Partial<Columns> = {};
  row.eachCell((cell, index) => {
    const title = textOf(cell).toLowerCase();
    for (const key of Object.keys(COLUMNS) as Array<keyof Columns>)
      // Шапка объединяет ячейки — нужна первая колонка каждой пары.
      if (title === COLUMNS[key]) found[key] ??= index;
  });
  return Object.keys(COLUMNS).every((key) => key in found)
    ? (found as Columns)
    : null;
}

function findDate(text: string): Date | null {
  const match = /от\s+(\d{2})\.(\d{2})\.(\d{4})/i.exec(text);
  return match ? new Date(Date.UTC(+match[3], +match[2] - 1, +match[1])) : null;
}

/**
 * Читает выгрузку «Прайс-лист от ДД.ММ.ГГГГ». Раздел — строка, где заполнена
 * только колонка артикула; вложенность — уровень группировки строки.
 */
export async function readPriceList(file: Buffer): Promise<PriceList> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(file as unknown as ExcelJS.Buffer);
  } catch {
    throw new PriceListFormatError(
      'Файл не открывается как Excel (.xlsx). Если это старый .xls — пересохраните его в .xlsx',
    );
  }
  const sheet = workbook.worksheets[0];
  if (!sheet) throw new PriceListFormatError('В файле нет листов');

  let date: Date | null = null;
  let columns: Columns | null = null;
  let headerRow = 0;
  for (let i = 1; i <= HEADER_ROWS && !columns; i++) {
    const row = sheet.getRow(i);
    row.eachCell((cell) => {
      date ??= findDate(textOf(cell));
    });
    columns = findColumns(row);
    headerRow = i;
  }
  if (!columns)
    throw new PriceListFormatError(
      `Не найдена шапка таблицы. Нужны колонки: ${Object.values(COLUMNS).join(', ')}`,
    );

  const rows: PriceListRow[] = [];
  const seen = new Set<string>();
  const path: string[] = [];
  for (let i = headerRow + 1; i <= sheet.rowCount; i++) {
    const row = sheet.getRow(i);
    const sku = textOf(row.getCell(columns.sku));
    if (!sku) continue;
    const name = textOf(row.getCell(columns.name));
    const level = row.outlineLevel ?? 0;
    if (!name) {
      path.length = level;
      path[level] = sku;
      continue;
    }
    if (seen.has(sku)) continue;
    seen.add(sku);
    rows.push({
      sku,
      name,
      path: path.slice(0, level).filter(Boolean),
      quantity: Math.floor(numberOf(row.getCell(columns.quantity)) ?? 0),
      dealerPrice: numberOf(row.getCell(columns.dealerPrice)),
      retailPrice: numberOf(row.getCell(columns.retailPrice)),
    });
  }
  if (!rows.length) throw new PriceListFormatError('В прайсе нет товаров');
  if (rows.some((row) => !row.path.length))
    throw new PriceListFormatError(
      'В файле пропали разделы: часть товаров стоит вне разделов. Выгрузите прайс заново, не меняя группировку строк',
    );
  return { date, rows };
}
