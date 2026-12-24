import ExcelJS from 'exceljs';
import { planImport, summarize, toItems } from './price-list-plan';
import { catalogBranch } from './price-list-sections';
import { PriceListFormatError, readPriceList } from './price-list-workbook';

type Line = [level: number, ...cells: Array<string | number>];

/** Лист в том же виде, что и выгрузка: раздел — строка без названия. */
async function workbook(lines: Line[], header = true) {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet('Лист_1');
  sheet.addRow([]);
  sheet.addRow([null, 'Прайс-лист от 21.12.2026']);
  if (header)
    sheet.addRow([
      null,
      'Артикул',
      'Полное наименование',
      'Свободный остаток',
      'Дилерская цена',
      'Дилерская цена',
      'Розничная цена',
      'Розничная цена',
    ]);
  for (const [level, ...cells] of lines) {
    const row = sheet.addRow([null, ...cells]);
    row.outlineLevel = level;
  }
  return Buffer.from(await book.xlsx.writeBuffer());
}

const LINES: Line[] = [
  [0, 'Металлорежущий инструмент'],
  [1, 'Фрезы'],
  [2, 'Фрезы концевые AHNO'],
  [3, 'a1', 'Фреза 6мм AHNO', 12, 8.5, 8.5, 13, 13],
  [3, 'a2', 'Фреза 8мм AHNO', 3, 9, 9, 14, 14],
  [1, 'Зенковки'],
  [2, 'b1', 'Зенковка 60° 10мм', 1, 5, 5],
];

describe('прайс Excel', () => {
  it('читает дату, разделы, остатки и цены', async () => {
    const { date, rows } = readPriceList(await workbook(LINES));
    expect(date?.toISOString().slice(0, 10)).toBe('2026-12-21');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toEqual({
      sku: 'a1',
      name: 'Фреза 6мм AHNO',
      path: ['Металлорежущий инструмент', 'Фрезы', 'Фрезы концевые AHNO'],
      quantity: 12,
      dealerPrice: 8.5,
      retailPrice: 13,
    });
    expect(rows[2].path).toEqual(['Металлорежущий инструмент', 'Зенковки']);
    expect(rows[2].retailPrice).toBeNull();
  });

  it('объясняет, что не так с файлом', async () => {
    const noHeader = await workbook(LINES, false);
    const noSections = await workbook([[0, 'a1', 'Фреза', 1, 1, 1]]);
    expect(() => readPriceList(Buffer.from('нет'))).toThrow(
      PriceListFormatError,
    );
    expect(() => readPriceList(noHeader)).toThrow(/шапка/);
    expect(() => readPriceList(noSections)).toThrow(/разделы/);
  });

  it('повторная загрузка пишет только разницу и снимает исчезнувшее', async () => {
    const { rows } = readPriceList(await workbook(LINES));
    const items = toItems('tools', rows, []);
    expect(items[0].name).toBe('Фреза 6мм');
    expect(items[0].branch.at(-1)).toBe('Фрезы концевые');

    const stored = items.map((item) => ({
      url: item.url,
      name: item.name,
      stock: true,
      hash: item.hash,
    }));
    expect(planImport(items, stored)).toMatchObject({
      create: [],
      update: [],
      withdraw: [],
      unchanged: 3,
    });

    const next = toItems('tools', [{ ...rows[0], quantity: 11 }, rows[1]], []);
    const plan = planImport(next, [
      stored[0],
      // Снятый раньше товар вернулся в прайс.
      { ...stored[1], stock: false },
      stored[2],
    ]);
    expect(plan.update.map((item) => item.sku)).toEqual(['a1', 'a2']);
    expect(plan.withdraw).toEqual([stored[2].url]);
  });

  it('товар с нулевым остатком на сайт не идёт', async () => {
    const { rows } = readPriceList(await workbook(LINES));
    expect(toItems('tools', [{ ...rows[0], quantity: 0 }], [])).toEqual([]);
  });

  it('ищет незнакомые бренды и в названиях разделов', async () => {
    const { rows } = readPriceList(await workbook(LINES));
    const items = toItems(
      'tools',
      [
        {
          ...rows[0],
          path: ['Металлорежущий инструмент', 'Пластины NEWTOOL'],
        },
      ],
      [],
    );
    const summary = summarize(items, planImport(items, []), []);
    expect(summary.suspicious.map((item) => item.word)).toEqual(['NEWTOOL']);
  });
});

describe('catalogBranch', () => {
  it('кладёт измерительный инструмент в существующие разделы', () => {
    expect(
      catalogBranch(['Измерительный инструмент', 'Штангенциркули ШЦ', 'ШЦ-I']),
    ).toEqual([
      'Измерительный инструмент',
      'Инструмент для линейно-угловых измерений',
      'Штангенциркули',
    ]);
  });

  it('не заводит разделы глубже третьего уровня', () => {
    expect(
      catalogBranch([
        'Металлорежущий инструмент',
        'Сверла',
        'Сверла центровочные',
        'тип А',
      ]),
    ).toEqual(['Металлорежущий инструмент', 'Сверла', 'Сверла центровочные']);
  });

  it('даёт разделу название, понятное без родителя', () => {
    expect(
      catalogBranch([
        'Металлорежущий инструмент',
        'Токарные державки',
        'Для наружного точения, по ISO',
      ]).at(-1),
    ).toBe('Державки для наружного точения');
    // «Пластины <бренд>» после очистки — тот же раздел, а не второй такой же.
    expect(
      catalogBranch([
        'Металлорежущий инструмент',
        'Пластины твердосплавные',
        'Пластины',
      ]),
    ).toEqual(['Металлорежущий инструмент', 'Пластины твердосплавные']);
  });
});
