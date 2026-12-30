import * as XLSX from 'xlsx';

/**
 * Прайсы, которые понимает загрузка; какой именно файл — видно по шапке.
 * `tools` — металлорежущий инструмент и оснастка, цена по запросу;
 * `cutters` — резцы и ножи завода, цена на сайте с наценкой;
 * `own` — свой импорт по нашему шаблону (`price-list-template.ts`).
 */
export type PriceListKind = 'tools' | 'cutters' | 'own';

/** Строка прайса как в файле — с брендом и ценами поставщика. */
export type PriceListRow = {
  /** У резцов артикула нет — пустая строка. */
  sku: string;
  name: string;
  /** Разделы от корня. */
  path: string[];
  quantity: number;
  dealerPrice: number | null;
  retailPrice: number | null;
};

export type PriceList = {
  kind: PriceListKind;
  date: Date | null;
  rows: PriceListRow[];
};

/** Ошибка в самом файле — текст показывается в админке как есть. */
export class PriceListFormatError extends Error {}

const TOOL_COLUMNS = {
  sku: 'артикул',
  name: 'полное наименование',
  quantity: 'свободный остаток',
  dealerPrice: 'дилерская цена',
  retailPrice: 'розничная цена',
};
const CUTTER_COLUMNS = {
  name: 'наименование',
  price: 'цена бел.руб',
  quantity: 'количество',
};

export const OWN_COLUMNS = {
  sku: 'артикул',
  name: 'наименование',
  section: 'раздел',
  price: 'цена с ндс',
  quantity: 'количество',
};

/** Разделитель разделов в шаблоне. */
export const PATH_SEPARATOR = ' > ';

/** Шапка — в первых строках листа. */
const HEADER_ROWS = 20;

type SheetRow = { level: number; cells: unknown[] };

const textOf = (value: unknown) =>
  typeof value === 'string' || typeof value === 'number'
    ? String(value).trim()
    : '';

function numberOf(value: unknown): number | null {
  const text = textOf(value).replace(/\s/g, '').replace(',', '.');
  const number = text ? Number(text) : NaN;
  return Number.isFinite(number) ? number : null;
}

/** Номера колонок по названиям; шапка объединяет ячейки — берётся первая. */
function findColumns<K extends string>(
  titles: Record<K, string>,
  cells: unknown[],
): Record<K, number> | null {
  const header = Array.from(cells, (cell) => textOf(cell).toLowerCase());
  const entries = Object.entries<string>(titles).map(
    ([key, title]) => [key, header.indexOf(title)] as const,
  );
  return entries.every(([, index]) => index >= 0)
    ? (Object.fromEntries(entries) as Record<K, number>)
    : null;
}

function findDate(rows: SheetRow[]): Date | null {
  for (const { cells } of rows)
    for (const cell of cells) {
      const match = /от\s+(\d{2})\.(\d{2})\.(\d{4})/i.exec(textOf(cell));
      if (match) return new Date(Date.UTC(+match[3], +match[2] - 1, +match[1]));
    }
  return null;
}

function readSheet(file: Buffer): SheetRow[] {
  // SheetJS читает как таблицу любой текст, поэтому вид файла — по сигнатуре:
  // «PK» у .xlsx, D0CF у старого .xls.
  const signature = file.subarray(0, 2).toString('hex');
  if (signature !== '504b' && signature !== 'd0cf')
    throw new PriceListFormatError('Это не файл Excel (.xlsx или .xls)');
  let sheet: XLSX.WorkSheet;
  try {
    // cellStyles — вместе со стилями читаются уровни группировки строк.
    const book = XLSX.read(file, { cellStyles: true, sheets: 0 });
    sheet = book.Sheets[book.SheetNames[0]];
  } catch {
    throw new PriceListFormatError(
      'Файл Excel не открывается: он повреждён или защищён паролем',
    );
  }
  const first = sheet['!ref'] ? XLSX.utils.decode_range(sheet['!ref']).s.r : 0;
  return XLSX.utils
    .sheet_to_json<unknown[]>(sheet, { header: 1, blankrows: true })
    .map((cells, index) => ({
      cells,
      level: sheet['!rows']?.[first + index]?.level ?? 0,
    }));
}

/**
 * Раздел — строка, где заполнена только колонка артикула; вложенность —
 * уровень группировки строки.
 */
function readTools(
  rows: SheetRow[],
  columns: Record<keyof typeof TOOL_COLUMNS, number>,
): PriceListRow[] {
  const result: PriceListRow[] = [];
  const seen = new Set<string>();
  const path: string[] = [];
  for (const { level, cells } of rows) {
    const sku = textOf(cells[columns.sku]);
    if (!sku) continue;
    const name = textOf(cells[columns.name]);
    if (!name) {
      path.length = level;
      path[level] = sku;
      continue;
    }
    // Адрес предложения — артикул в нижнем регистре (`toolFrom`).
    if (seen.has(sku.toLowerCase())) continue;
    seen.add(sku.toLowerCase());
    result.push({
      sku,
      name,
      path: path.slice(0, level).filter(Boolean),
      quantity: Math.floor(numberOf(cells[columns.quantity]) ?? 0),
      dealerPrice: numberOf(cells[columns.dealerPrice]),
      retailPrice: numberOf(cells[columns.retailPrice]),
    });
  }
  if (result.some((row) => !row.path.length))
    throw new PriceListFormatError(
      'В файле пропали разделы: часть товаров стоит вне разделов. Выгрузите прайс заново, не меняя группировку строк',
    );
  return result;
}

/**
 * Раздел — строка без цены и количества («Резец отрезной ГОСТ 18884»). Под
 * таблицей завод пишет о себе такими же строками — товаров под ними нет.
 */
function readCutters(
  rows: SheetRow[],
  columns: Record<keyof typeof CUTTER_COLUMNS, number>,
): PriceListRow[] {
  const result: PriceListRow[] = [];
  const seen = new Set<string>();
  let section = '';
  for (const { cells } of rows) {
    const name = textOf(cells[columns.name]);
    if (!name) continue;
    const price = numberOf(cells[columns.price]);
    if (price === null) {
      section = name;
      continue;
    }
    const key = `${section} ${name}`;
    if (!section || price <= 0 || seen.has(key)) continue;
    seen.add(key);
    result.push({
      sku: '',
      name,
      path: [section],
      quantity: Math.floor(numberOf(cells[columns.quantity]) ?? 0),
      dealerPrice: price,
      retailPrice: null,
    });
  }
  return result;
}

/** Наш шаблон: одна строка — один товар, раздел записан путём. */
function readOwn(
  rows: SheetRow[],
  columns: Record<keyof typeof OWN_COLUMNS, number>,
): PriceListRow[] {
  const result: PriceListRow[] = [];
  const seen = new Set<string>();
  for (const { cells } of rows) {
    const name = textOf(cells[columns.name]);
    if (!name) continue;
    const sku = textOf(cells[columns.sku]);
    const section = textOf(cells[columns.section]);
    if (!sku || !section)
      throw new PriceListFormatError(
        `У товара «${name}» не заполнен ${sku ? 'раздел' : 'артикул'}`,
      );
    if (seen.has(sku.toLowerCase()))
      throw new PriceListFormatError(`Артикул ${sku} повторяется`);
    seen.add(sku.toLowerCase());
    const priceText = textOf(cells[columns.price]);
    const price = numberOf(cells[columns.price]);
    if (priceText && !(price && price > 0))
      throw new PriceListFormatError(
        `Цена товара «${name}» не похожа на число: ${priceText}`,
      );
    // «10 шт» читалось как 0 и молча снимало товар с продажи.
    const quantityText = textOf(cells[columns.quantity]);
    const quantity = numberOf(cells[columns.quantity]);
    if (quantityText && quantity == null)
      throw new PriceListFormatError(
        `Количество товара «${name}» не похоже на число: ${quantityText}`,
      );
    result.push({
      sku,
      name,
      path: section.split('>').map((part) => part.trim()),
      quantity: Math.floor(quantity ?? 0),
      dealerPrice: null,
      retailPrice: price,
    });
  }
  return result;
}

export function readPriceList(file: Buffer): PriceList {
  const sheet = readSheet(file);
  for (let i = 0; i < Math.min(HEADER_ROWS, sheet.length); i++) {
    const tools = findColumns(TOOL_COLUMNS, sheet[i].cells);
    const cutters = findColumns(CUTTER_COLUMNS, sheet[i].cells);
    const own = findColumns(OWN_COLUMNS, sheet[i].cells);
    if (!tools && !cutters && !own) continue;
    const body = sheet.slice(i + 1);
    const rows = tools
      ? readTools(body, tools)
      : cutters
        ? readCutters(body, cutters)
        : readOwn(body, own!);
    if (!rows.length) throw new PriceListFormatError('В прайсе нет товаров');
    return {
      kind: tools ? 'tools' : cutters ? 'cutters' : 'own',
      date: findDate(sheet.slice(0, i)),
      rows,
    };
  }
  const titles = (columns: object) => Object.values(columns).join(', ');
  throw new PriceListFormatError(
    `Не найдена шапка таблицы. Нужны колонки: ${titles(TOOL_COLUMNS)} — или, для резцов: ${titles(CUTTER_COLUMNS)} — или наш шаблон: ${titles(OWN_COLUMNS)}`,
  );
}
