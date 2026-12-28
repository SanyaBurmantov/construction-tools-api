import { type ToolPair, tapDrill } from './relations/tool-pairs';
import {
  COARSE,
  comma,
  type Facts,
  numbers,
  positions,
  type SizeItem,
  type SizeReader,
} from './size-page-parts';

/**
 * Крепёж по резьбе: /podbor/bolty-m10, /podbor/gaiki-m8. В дереве он разложен
 * по стандарту и упаковке, а ищут «болт м10» — 761 раз в месяц по Беларуси
 * (Вордстат, 28.12.2026).
 *
 * Размеры — те же, что в статьях справочника (razmery-pod-klyuch…,
 * din-125-din-9021…, tablica-sverl…, zaklepki-…): менять вместе.
 */

/** Под ключ: DIN 933/934 и ISO 4017/4032. */
const WRENCH: Record<number, [din: number, iso: number]> = {
  3: [5.5, 5.5],
  4: [7, 7],
  5: [8, 8],
  6: [10, 10],
  8: [13, 13],
  10: [17, 16],
  12: [19, 18],
  14: [22, 21],
  16: [24, 24],
  18: [27, 27],
  20: [30, 30],
  22: [32, 34],
  24: [36, 36],
  27: [41, 41],
  30: [46, 46],
  36: [55, 55],
};
/** Отверстие под болт, средний ряд ISO 273. */
const CLEARANCE: Record<number, number> = {
  3: 3.4,
  4: 4.5,
  5: 5.5,
  6: 6.6,
  8: 9,
  10: 11,
  12: 13.5,
  16: 17.5,
  20: 22,
  24: 26,
  30: 33,
};
type WasherSize = [inner: number, outer: number, thickness: number];
const DIN_125: Record<number, WasherSize> = {
  3: [3.2, 7, 0.5],
  4: [4.3, 9, 0.8],
  5: [5.3, 10, 1],
  6: [6.4, 12, 1.6],
  8: [8.4, 16, 1.6],
  10: [10.5, 20, 2],
  12: [13, 24, 2.5],
  14: [15, 28, 2.5],
  16: [17, 30, 3],
  20: [21, 37, 3],
  24: [25, 44, 4],
  30: [31, 56, 4],
};
const DIN_9021: Record<number, WasherSize> = {
  4: [4.3, 12, 1],
  5: [5.3, 15, 1.2],
  6: [6.4, 18, 1.6],
  8: [8.4, 24, 2],
  10: [10.5, 30, 2.5],
  12: [13, 37, 3],
  16: [17, 50, 3],
  20: [22, 60, 4],
};
/** Ключ-шестигранник винта DIN 912. */
const HEX_KEY: Record<number, number> = {
  3: 2.5,
  4: 3,
  5: 4,
  6: 5,
  8: 6,
  10: 8,
  12: 10,
  14: 12,
  16: 14,
  20: 17,
  24: 19,
  30: 22,
};
/** Отверстие под резьбовую заклёпку. */
const RIVET_HOLE: Record<number, number> = {
  3: 5,
  4: 6,
  5: 7,
  6: 9,
  8: 11,
  10: 13,
};

type Kind = [pattern: RegExp, title: string];

const isStainless = (name: string) => /нерж/i.test(name);
const lengthOf = (name: string) =>
  Number(/[МM]\d+\s?[хxХX]\s?(\d+)/.exec(name)?.[1]) || 0;

/** «DIN 933, класс 5.8» — стандарт и прочность, как их пишут в заявке. */
function standardOf(name: string) {
  const standard = /(DIN|ГОСТ)\s?(\d+)/.exec(name);
  const grade = /кл\.пр\.\s?(\d+(?:\.\d)?)|класс прочности (\d+(?:\.\d)?)/.exec(
    name,
  );
  const steel = /\(?([АA][24])\)?/.exec(name)?.[1].replace('A', 'А');
  return [
    standard && `${standard[1]} ${standard[2]}`,
    isStainless(name)
      ? `нержавейка${steel ? ` ${steel}` : ''}`
      : grade && `класс ${(grade[1] ?? grade[2]).replace(/\.0$/, '')}`,
  ]
    .filter(Boolean)
    .join(', ');
}

/** Виды, которые есть в наличии: порядок таблицы — порядок списка. */
function rowsByKind(items: SizeItem[], kinds: Kind[]) {
  const groups = new Map<string, SizeItem[]>();
  for (const item of items) {
    const kind = kinds.find(([pattern]) => pattern.test(item.name));
    const title = [kind?.[1] ?? 'Другие', standardOf(item.name)]
      .filter(Boolean)
      .join(', ');
    groups.set(title, [...(groups.get(title) ?? []), item]);
  }
  return [...groups].sort(([, a], [, b]) => b.length - a.length);
}

/** «плоская, увеличенная, гровер» — только то, что есть. */
const kindNames = (items: SizeItem[], kinds: Kind[]) =>
  kinds
    .filter(([pattern]) => items.some((item) => pattern.test(item.name)))
    .map(([, title]) => title[0].toLowerCase() + title.slice(1))
    .slice(0, 3)
    .join(', ');

function lengths(items: SizeItem[]) {
  const all = numbers(
    items.map((item) => lengthOf(item.name)).filter((length) => length > 0),
  );
  if (!all.length) return '—';
  return all.length === 1 ? `${all[0]} мм` : `${all[0]}–${all.at(-1)} мм`;
}

/** Мелочью и на вес: у одного болта бывает и пакет, и короб. */
function packing(items: SizeItem[]) {
  const has = (pattern: RegExp) =>
    items.some((item) => pattern.test(item.name));
  const packs = [
    has(/зип-лок/) && 'в пакетах',
    has(/карт\. ?уп|пласт\. конт/) && 'в коробках и контейнерах',
    has(/\(\d+(?:[.,]\d+)? кг/) && 'на вес',
  ].filter((pack): pack is string => Boolean(pack));
  return packs.length ? ` Фасовка: ${packs.join(', ')}.` : '';
}

const stainless = (items: SizeItem[]) =>
  items.some((item) => isStainless(item.name));

const wrench = (size: number) => {
  const [din, iso] = WRENCH[size] ?? [];
  if (!din) return '';
  return din === iso
    ? `Ключ — ${comma(din)} мм.`
    : `Ключ — ${din} мм по DIN и ${iso} мм по ISO: перед заказом головок сверьтесь с крепежом.`;
};

const pairOf = (title: string, word: string, size: number): ToolPair => ({
  key: `pair:${word}`,
  role: 'PART',
  title,
  prefix: `${word} М${size}`,
  // Иначе к М1 прицепится М10; у врезной гайки М10/13 резьба та же.
  pattern: `^${word} М${size}([^0-9]|$)`,
});

/** Общее у всех семейств: резьба из названия, адрес, таблица по видам. */
function threadPage(
  pattern: RegExp,
  slug: string,
  build: (size: number, items: SizeItem[]) => Facts,
): SizeReader {
  return (name) => {
    const size = Number(pattern.exec(name)?.[1]);
    if (!size) return null;
    return {
      slug: `${slug}-m${size}`,
      facts: (items) => build(size, items),
    };
  };
}

const table = (
  items: SizeItem[],
  kinds: Kind[],
  withLength: boolean,
): Facts['table'] => ({
  head: ['Вид', ...(withLength ? ['Длина'] : []), 'В наличии'],
  rows: rowsByKind(items, kinds).map(([title, group]) => [
    title,
    ...(withLength ? [lengths(group)] : []),
    positions(group.length),
  ]),
});

/** Резьба до конца числа: М10, но не М100 и не М2,5. */
const THREAD = '[МM](\\d+)(?![\\d.,])';

const bolts = threadPage(
  new RegExp(`^Болт (?:мебельный )?${THREAD}`),
  'bolty',
  (size, items) => ({
    h1: `Болты М${size}`,
    family: 'bolts',
    text: [
      `В наличии ${positions(items.length)}, длина ${lengths(items)}.${packing(items)}`,
      [
        COARSE[size] &&
          `Основной шаг резьбы М${size} — ${comma(COARSE[size])} мм.`,
        wrench(size),
        CLEARANCE[size] &&
          `Отверстие под болт — ${comma(CLEARANCE[size])} мм, под резьбу в детали — ${comma(tapDrill(size, COARSE[size]))} мм.`,
      ]
        .filter(Boolean)
        .join(' '),
      'Класс 5.8 берут для обычного монтажа, 8.8 и 10.9 — для нагруженных соединений; гайку ставят не слабее болта.',
      ...(stainless(items)
        ? ['Для улицы и сырых помещений есть нержавеющие болты.']
        : []),
    ],
    table: table(
      items,
      [
        [/^Болт мебельный/, 'Мебельный'],
        [/с гайкой/, 'С гайкой и шайбами'],
        [/^Болт/, 'Шестигранный'],
      ],
      true,
    ),
    seoTitle: `Болты М${size} — купить в Беларуси, цена за упаковку`,
    seoDescription: `Болты М${size}, длина ${lengths(items)}: ${positions(items.length)} в наличии. Размер под ключ, отверстие, класс прочности. Счёт для организаций, доставка по Беларуси.`,
    pair: pairOf(`Гайки М${size}`, 'Гайка', size),
  }),
);

const NUTS: Kind[] = [
  [/стопорн/, 'Со стопорным кольцом'],
  [/барашк/, 'Барашковая'],
  [/фланц/, 'С фланцем'],
  [/колпачк/, 'Колпачковая'],
  [/удлин/, 'Удлиняющая'],
  [/врезн/, 'Врезная'],
  [/шестигр/, 'Шестигранная'],
];
const nuts = threadPage(
  new RegExp(`^Гайка ${THREAD}`),
  'gaiki',
  (size, items) => ({
    h1: `Гайки М${size}`,
    family: 'nuts',
    text: [
      `В наличии ${positions(items.length)}.${packing(items)}`,
      [
        COARSE[size] &&
          `Основной шаг резьбы М${size} — ${comma(COARSE[size])} мм.`,
        wrench(size) &&
          `У шестигранной гайки: ${wrench(size).replace('Ключ', 'ключ')}`,
      ]
        .filter(Boolean)
        .join(' '),
      'Где есть вибрация, берите гайку со стопорным кольцом: обычная без гровера откручивается. Класс гайки — не ниже класса болта: к болту 8.8 нужна гайка 8.',
    ],
    table: table(items, NUTS, false),
    seoTitle: `Гайки М${size} — купить в Беларуси, цена за упаковку`,
    seoDescription: `Гайки М${size}: ${positions(items.length)} в наличии. Виды, размер под ключ, шаг резьбы и класс прочности. Счёт для организаций, доставка по Беларуси.`,
    pair: pairOf(`Болты М${size}`, 'Болт', size),
  }),
);

const washerSize = ([inner, outer, thickness]: WasherSize) =>
  `${comma(inner)}×${comma(outer)}×${comma(thickness)} мм`;
const WASHERS: Kind[] = [
  [/гровер/, 'Гровер'],
  [/увелич/, 'Увеличенная'],
  [/косая/, 'Косая'],
  [/плоск/, 'Плоская'],
];
const washers = threadPage(
  new RegExp(`^Шайба ${THREAD}`),
  'shaiby',
  (size, items) => {
    const sizes = [
      DIN_125[size] && `плоская DIN 125 — ${washerSize(DIN_125[size])}`,
      DIN_9021[size] && `увеличенная DIN 9021 — ${washerSize(DIN_9021[size])}`,
    ].filter(Boolean);
    return {
      h1: `Шайбы М${size}`,
      family: 'washers',
      text: [
        `В наличии ${positions(items.length)}.${packing(items)}`,
        ...(sizes.length
          ? [
              `Размер под болт М${size} (отверстие × наружный диаметр × толщина): ${sizes.join(', ')}.`,
            ]
          : []),
        'Плоская распределяет усилие под головкой и гайкой, увеличенная нужна на дереве, тонком листе и больших отверстиях, гровер — против откручивания.',
      ],
      table: table(items, WASHERS, false),
      seoTitle: `Шайбы М${size} — купить в Беларуси, цена за упаковку`,
      seoDescription: `Шайбы М${size}: ${kindNames(items, WASHERS)}. ${positions(items.length)} в наличии, размеры по DIN. Счёт для организаций, доставка по Беларуси.`,
      pair: pairOf(`Болты М${size}`, 'Болт', size),
    };
  },
);

const SCREWS: Kind[] = [
  [/плоск\. голов/, 'Плоская головка, внутр. шестигранник'],
  [/потай/, 'Потайная головка'],
  [/внутр/, 'Внутренний шестигранник'],
  [/полусф/, 'Полусферическая головка'],
  [/мебельн/, 'Для мебельной фурнитуры'],
  [/барашк/, 'Барашковый'],
];
const screws = threadPage(
  new RegExp(`^Винт ${THREAD}`),
  'vinty',
  (size, items) => ({
    h1: `Винты М${size}`,
    family: 'screws',
    text: [
      `В наличии ${positions(items.length)}, длина ${lengths(items)}.${packing(items)}`,
      [
        COARSE[size] &&
          `Основной шаг резьбы М${size} — ${comma(COARSE[size])} мм, сверло под резьбу — ${comma(tapDrill(size, COARSE[size]))} мм.`,
        HEX_KEY[size] &&
          `Шестигранник для винта DIN 912 — ${comma(HEX_KEY[size])} мм.`,
      ]
        .filter(Boolean)
        .join(' '),
      'Внутренний шестигранник (DIN 912) — для станков и оснастки: держит большое усилие и утапливается в деталь. Потайная головка (DIN 965) встаёт вровень с поверхностью, полусферическая (DIN 7985) — для корпусов и панелей.',
    ],
    table: table(items, SCREWS, true),
    seoTitle: `Винты М${size} — купить в Беларуси, цена за упаковку`,
    seoDescription: `Винты М${size}, длина ${lengths(items)}: ${positions(items.length)} в наличии. ${kindNames(items, SCREWS).replace(/^./, (c) => c.toUpperCase())}. Счёт для организаций.`,
    pair: pairOf(`Гайки М${size}`, 'Гайка', size),
  }),
);

const studs = threadPage(
  new RegExp(`^Шпилька резьбовая ${THREAD}`),
  'shpilki',
  (size, items) => ({
    h1: `Шпильки резьбовые М${size}`,
    family: 'studs',
    text: [
      `В наличии ${positions(items.length)}, длина ${lengths(items)}.`,
      [
        COARSE[size] &&
          `Основной шаг резьбы М${size} — ${comma(COARSE[size])} мм.`,
        CLEARANCE[size] &&
          `Отверстие под шпильку насквозь — ${comma(CLEARANCE[size])} мм.`,
      ]
        .filter(Boolean)
        .join(' '),
      'Класс 4.8 берут для подвеса лотков и воздуховодов, 5.8 — для кронштейнов и каркасов, 8.8 — для нагруженных соединений.',
    ],
    table: table(items, [[/./, 'Шпилька']], true),
    seoTitle: `Шпильки резьбовые М${size} — купить в Беларуси`,
    seoDescription: `Резьбовые шпильки М${size}, длина ${lengths(items)}: ${positions(items.length)} в наличии. Класс прочности, шаг резьбы, отверстие. Счёт для организаций.`,
    pair: pairOf(`Гайки М${size}`, 'Гайка', size),
  }),
);

const rivetNuts = threadPage(
  new RegExp(`^Заклепка резьбовая (?:шестигранная )?${THREAD}`),
  'zaklepki-rezbovye',
  (size, items) => ({
    h1: `Резьбовые заклёпки М${size}`,
    family: 'rivetNuts',
    text: [
      `В наличии ${positions(items.length)}.${packing(items)} Ставят в тонкий лист и трубу, где гайку с обратной стороны не удержать.`,
      ...(RIVET_HOLE[size]
        ? [
            `Отверстие под заклёпку М${size} — обычно ${RIVET_HOLE[size]} мм: у разных изготовителей бывает иначе, сверьтесь с размером корпуса.`,
          ]
        : []),
      'Цилиндрический бортик даёт самую большую опору, уменьшенный почти не выступает, потайной ложится вровень с листом. Шестигранная заклёпка не проворачивается, но ей нужно шестигранное отверстие.',
    ],
    table: table(
      items,
      [
        [/шестигранная/, 'Шестигранная'],
        [/удл/, 'Удлинённая'],
        [/уменьш/, 'Уменьшенный бортик'],
        [/потай/, 'Потайной бортик'],
        [/цилиндр/, 'Цилиндрический бортик'],
      ],
      false,
    ),
    seoTitle: `Резьбовые заклёпки М${size} — купить в Беларуси`,
    seoDescription: `Резьбовые заклёпки М${size}: ${positions(items.length)} в наличии. Какое сверлить отверстие и какой бортик выбрать. Счёт для организаций, доставка по Беларуси.`,
    pair: pairOf(`Болты М${size}`, 'Болт', size),
  }),
);

export const FASTENER_READERS: SizeReader[] = [
  bolts,
  nuts,
  washers,
  screws,
  studs,
  rivetNuts,
];
