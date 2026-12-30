import * as XLSX from 'xlsx';
import { toItems } from './price-list-plan';
import {
  buildTemplate,
  sectionPaths,
  unknownSections,
} from './price-list-template';
import { PriceListFormatError, readPriceList } from './price-list-workbook';

const SECTIONS = sectionPaths([
  { id: '1', name: 'Крепеж', parentId: null },
  { id: '2', name: 'Металлорежущий инструмент', parentId: null },
  { id: '3', name: 'Фрезы', parentId: '2' },
]);

/** Шаблон, каким его отдаёт админка, с дописанными строками. */
function filled(rows: unknown[][]) {
  const book = XLSX.read(buildTemplate(SECTIONS));
  XLSX.utils.sheet_add_aoa(book.Sheets['Товары'], rows, { origin: 1 });
  return XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

describe('свой импорт', () => {
  it('заполненный шаблон читается, пустая цена — по запросу', () => {
    const { kind, rows } = readPriceList(
      filled([
        [
          'F-10',
          'Фреза 10 мм Z4',
          'Металлорежущий инструмент > Фрезы',
          25.5,
          40,
        ],
        ['F-12', 'Фреза 12 мм Z4', 'Металлорежущий инструмент > Фрезы', '', 7],
        ['F-16', 'Фреза 16 мм Z4', 'Металлорежущий инструмент > Фрезы', 60, 0],
      ]),
    );
    expect(kind).toBe('own');
    const items = toItems(kind, rows, []);
    expect(items.map((item) => [item.sku, item.cost, item.quantity])).toEqual([
      ['F-10', 25.5, 40],
      ['F-12', null, 7],
    ]);
    expect(unknownSections(items, SECTIONS)).toEqual([]);
  });

  it('опечатка в разделе, повтор артикула и цена словами — ошибки', () => {
    const typo = readPriceList(filled([['F-1', 'Фреза', 'Фрезы', 1, 1]]));
    expect(unknownSections(toItems('own', typo.rows, []), SECTIONS)).toEqual([
      'Фрезы',
    ]);
    const row = ['F-1', 'Фреза', 'Крепеж', 1, 1];
    expect(() => readPriceList(filled([row, row]))).toThrow(/повторяется/);
    expect(() =>
      readPriceList(filled([['F-1', 'Фреза', 'Крепеж', 'дорого', 1]])),
    ).toThrow(PriceListFormatError);
  });

  it('количество словами — ошибка, а не снятие с продажи', () => {
    expect(() =>
      readPriceList(filled([['F-1', 'Фреза', 'Крепеж', 1, '10 шт']])),
    ).toThrow(/Количество товара «Фреза»/);
  });

  it('разделы металлообработки — первыми', () => {
    expect(SECTIONS[0]).toBe('Металлорежущий инструмент');
    expect(SECTIONS.at(-1)).toBe('Крепеж');
  });
});
