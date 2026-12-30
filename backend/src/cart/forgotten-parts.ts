import { toolPairs } from '../products/relations/tool-pairs';

/** Что берут вместе с товаром и без чего он бесполезен. */
export type ForgottenPart = {
  title: string;
  /** Начало названия и шаблон для Postgres `~` и JS. */
  prefix: string;
  pattern: string;
};

/** Плашка к метчику — другая работа, а не забытая деталь. */
const NEEDED = new Set([
  'pair:inserts',
  'pair:collets',
  'pair:drills',
  'pair:heads',
  'pair:arbors',
]);

/** «Болт М10х100»; «М10х1,25х30» — мелкий шаг, обычная гайка не подойдёт. */
const BOLT = /^Болт [МM](\d{1,2})[хx]\d+(?![\d.,]*[хx]\d)/;
const STAINLESS = /\((?:А|A)([24])\)/;
const BOLT_CLASS = /кл\.\s?пр\.\s?(\d+)[.,]\d/;

/** Гайки держат класс болта: к 8.8 — 8 и выше, к 10.9 — 10 и выше. */
const NUT_CLASSES = [4, 5, 6, 8, 10, 12];

function boltParts(name: string): ForgottenPart[] {
  const size = BOLT.exec(name)?.[1];
  if (!size || !/шестигр/i.test(name)) return [];
  const steel = STAINLESS.exec(name)?.[1];
  const grade = Number(BOLT_CLASS.exec(name)?.[1] ?? 0);
  // Нержавейку с оцинковкой не смешиваем: пара ржавеет быстрее каждой.
  const material = steel
    ? `.*\\([АA]${steel}\\)`
    : '(?!.*(нерж|латун|полиамид|\\([АA][24]\\)))';
  const strength =
    !steel && grade >= 8
      ? `(?=.*кл\\.\\s?пр\\.\\s?(${NUT_CLASSES.filter((value) => value >= grade).join('|')})([^0-9]|$))`
      : '';
  const mark = steel ? ` А${steel}` : '';
  const start = (kind: string) => `^${kind} [МM]${size} `;
  return [
    {
      title: `Гайки М${size}${mark}`,
      prefix: 'Гайка',
      pattern: `${start('Гайка')}${strength}${steel ? '' : material}шестигр${steel ? material : ''}`,
    },
    {
      title: `Шайбы М${size}${mark}`,
      prefix: 'Шайба',
      pattern: `${start('Шайба')}${steel ? '' : material}плоск${steel ? material : ''}`,
    },
  ];
}

export function forgottenParts(name: string): ForgottenPart[] {
  const pairs = toolPairs(name).filter(
    (pair) => pair.role === 'PART' && NEEDED.has(pair.key),
  );
  return pairs.length ? pairs : boltParts(name);
}

/** Чего в списке не хватает: одна подсказка на деталь, а не на каждый товар. */
export function missingParts(names: string[]) {
  const missing = new Map<string, ForgottenPart & { for: string }>();
  for (const name of names)
    for (const part of forgottenParts(name)) {
      const listed = names.some(
        (other) =>
          other.startsWith(part.prefix) && new RegExp(part.pattern).test(other),
      );
      const key = `${part.prefix}|${part.pattern}`;
      if (!listed && !missing.has(key))
        missing.set(key, { ...part, for: name });
    }
  return [...missing.values()];
}
