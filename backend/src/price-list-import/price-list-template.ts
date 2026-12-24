import * as XLSX from 'xlsx';
import type { PriceListItem } from './price-list-plan';
import { OWN_COLUMNS, PATH_SEPARATOR } from './price-list-workbook';

type CategoryRow = { id: string; name: string; parentId: string | null };

/** Отделы, куда идёт свой импорт, — в списке шаблона первыми. */
const FIRST = ['Металлорежущий инструмент', 'Станочная оснастка'];

/** Полные пути всех разделов: «Металлорежущий инструмент > Фрезы». */
export function sectionPaths(categories: CategoryRow[]): string[] {
  const byId = new Map(categories.map((row) => [row.id, row]));
  const pathOf = (row: CategoryRow): string => {
    const parent = row.parentId ? byId.get(row.parentId) : undefined;
    return parent ? `${pathOf(parent)}${PATH_SEPARATOR}${row.name}` : row.name;
  };
  const order = (path: string) => {
    const index = FIRST.findIndex((start) => path.startsWith(start));
    return index < 0 ? FIRST.length : index;
  };
  return categories
    .map(pathOf)
    .sort((a, b) => order(a) - order(b) || a.localeCompare(b, 'ru'));
}

/** Разделы файла, которых на сайте нет. */
export function unknownSections(
  items: Array<Pick<PriceListItem, 'branch'>>,
  sections: string[],
): string[] {
  const known = new Set(sections);
  return [
    ...new Set(items.map((item) => item.branch.join(PATH_SEPARATOR))),
  ].filter((path) => !known.has(path));
}

const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1);

export function buildTemplate(sections: string[]): Buffer {
  const titles = Object.values(OWN_COLUMNS).map((title) =>
    capitalize(title.replace('ндс', 'НДС')),
  );
  const goods = XLSX.utils.aoa_to_sheet([titles]);
  goods['!cols'] = [18, 60, 70, 14, 12].map((wch) => ({ wch }));
  const help = XLSX.utils.aoa_to_sheet([
    ['Как заполнять лист «Товары»'],
    [
      'Артикул — свой у каждого товара; по нему сайт узнаёт товар в новом файле.',
    ],
    ['Наименование — как увидит покупатель.'],
    ['Раздел — скопируйте строку с листа «Разделы».'],
    ['Цена с НДС — цена на сайте, руб. Пусто — «Цена по запросу».'],
    ['Количество — остаток. Ноль или пусто — товара на сайте не будет.'],
    ['В новом файле нужен весь список: чего в нём нет, снимается с сайта.'],
  ]);
  help['!cols'] = [{ wch: 90 }];
  const list = XLSX.utils.aoa_to_sheet(sections.map((path) => [path]));
  list['!cols'] = [{ wch: 90 }];
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, goods, 'Товары');
  XLSX.utils.book_append_sheet(book, list, 'Разделы');
  XLSX.utils.book_append_sheet(book, help, 'Как заполнять');
  return XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}
