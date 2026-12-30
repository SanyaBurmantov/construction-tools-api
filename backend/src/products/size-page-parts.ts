import { type ToolPair } from './relations/tool-pairs';
import { type SizeFamily } from './size-pages';

/** Общее для страниц «по размеру»: станочный инструмент и крепёж. */
/** Характеристики по имени; есть только у семейств, где названия мало. */
export type SizeSpecs = Record<string, string>;
export type SizeItem = {
  id: string;
  name: string;
  stockQuantity: number;
  specs?: SizeSpecs;
  /** Есть у электроинструмента: таблица страницы — по маркам. */
  brand?: string;
};

export type Table = { head: string[]; rows: string[][] };
export type Facts = {
  h1: string;
  family: SizeFamily;
  text: string[];
  table: Table | null;
  seoTitle: string;
  seoDescription: string;
  /** Что берут вместе: державки к пластинам, патроны к цангам. */
  pair: ToolPair | null;
};
export type SizeReader = (
  name: string,
  specs?: SizeSpecs,
) => { slug: string; facts: (items: SizeItem[]) => Facts } | null;

export const comma = (value: number | string) =>
  String(value).replace('.', ',');
/** «0,4; 0,8 и 1,2»: между дробями запятая путает. */
export const list = (values: string[]) =>
  values.length < 2
    ? values.join('')
    : `${values.slice(0, -1).join(values.some((v) => v.includes(',')) ? '; ' : ', ')} и ${values.at(-1)}`;
export const numbers = (values: number[]) =>
  [...new Set(values)].sort((a, b) => a - b);
export function plural(count: number, one: string, few: string, many: string) {
  const tens = count % 100;
  const ones = count % 10;
  if (tens > 10 && tens < 20) return `${count} ${many}`;
  if (ones === 1) return `${count} ${one}`;
  return `${count} ${ones > 1 && ones < 5 ? few : many}`;
}
export const positions = (count: number) =>
  plural(count, 'позиция', 'позиции', 'позиций');

/** Основной шаг метрической резьбы. */
export const COARSE: Record<number, number> = {
  2: 0.4,
  2.5: 0.45,
  3: 0.5,
  4: 0.7,
  5: 0.8,
  6: 1,
  7: 1,
  8: 1.25,
  10: 1.5,
  12: 1.75,
  14: 2,
  16: 2,
  18: 2.5,
  20: 2.5,
  22: 2.5,
  24: 3,
  27: 3,
  30: 3.5,
  33: 3.5,
  36: 4,
  39: 4,
  42: 4.5,
  48: 5,
};
