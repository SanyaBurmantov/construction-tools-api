import { receiverPage, voltagePage } from './compressor-pages';
import { crownPage } from './crown-pages';
import { FASTENER_READERS } from './fastener-pages';
import { POWER_TOOL_READERS } from './power-tool-pages';
import { tapDrill, toolPairs } from './relations/tool-pairs';
import {
  COARSE,
  comma,
  type Facts,
  list,
  numbers,
  positions,
  type SizeItem,
  type SizeReader,
} from './size-page-parts';

/**
 * Страницы «по размеру»: /podbor/plastiny-cnmg-1204, /podbor/metchiki-m10,
 * /podbor/borfrezy-forma-f, /podbor/cangi-er32, /podbor/osnastka-bt40. Их так и ищут, а в дереве такого
 * раздела нет: метчики М10 лежат в пятнадцати ветках, 45 пластин CNMG 1204 —
 * среди 809.
 *
 * Собираются из названий товара в наличии: меньше MIN_ITEMS позиций — страницы
 * нет. Крепёж по резьбе (болты М10, гайки М8) — в fastener-pages.ts. Поэтому списка размеров в коде нет, и мёртвая страница не появится.
 */
export type SizeFamily =
  | 'inserts'
  | 'taps'
  | 'dies'
  | 'burrs'
  | 'collets'
  | 'cones'
  | 'bolts'
  | 'nuts'
  | 'washers'
  | 'screws'
  | 'studs'
  | 'rivetNuts'
  | 'crowns'
  | 'compressors'
  | 'miterSaws'
  | 'grinders'
  | 'drivers'
  | 'wrenches'
  | 'hammers'
  | 'circularSaws'
  | 'trolleyJacks'
  | 'twoPostLifts';
export type SizePage = Facts & { slug: string; ids: string[] };

/** Семейства: название и разделы каталога, где стоят ссылки на страницы. */
export const SIZE_FAMILIES: Record<
  SizeFamily,
  { title: string; categories: string[] }
> = {
  inserts: {
    title: 'Токарные пластины по размеру',
    categories: ['plastiny-tverdosplavnye', 'tokarnye-derzhavki'],
  },
  taps: {
    title: 'Метчики по размеру резьбы',
    categories: ['metchiki', 'plashki'],
  },
  dies: {
    title: 'Плашки по размеру резьбы',
    categories: ['plashki', 'metchiki'],
  },
  burrs: {
    title: 'Борфрезы по форме',
    categories: ['frezy-borfrezy'],
  },
  collets: {
    title: 'Цанги ER',
    categories: ['cangi', 'patrony-cangovye'],
  },
  cones: {
    title: 'Оснастка по конусу шпинделя',
    categories: ['stanochnaya-osnastka-i-prisposobleniya', 'patrony-cangovye'],
  },
  crowns: {
    title: 'Коронки по диаметру',
    categories: [
      'osnastka-k-elektroinstrumentu-koronki',
      'koronki-bimetallicheskie',
      'koronki-almaznye-dlya-tverdoi-keramiki',
      'koronki-burovye-dlya-perforatorov-sds-plus',
    ],
  },
  compressors: {
    title: 'Компрессоры по объёму и питанию',
    categories: [
      'kompressory',
      'porshnevye-kompressory',
      'kompressory-porshnevye-pryamoi-privod',
      'pryamoi-koaksialnyi-privod-maslyanye',
      'remennoi-privod-maslyanye',
    ],
  },
  bolts: {
    title: 'Болты по резьбе',
    categories: [
      'metricheskii-krepezh',
      'bolt-shestigrannyi-din-933-prochnost-5-8',
      'bolt-shestigrannyi-din-933-prochnost-8-8',
      'bolt-shestigrannyi-gost-7798-70-prochnost-10-9',
    ],
  },
  nuts: {
    title: 'Гайки по резьбе',
    categories: [
      'metricheskii-krepezh',
      'gaika-shestigrannaya-din-934-prochnost-6',
      'gaika-shestigrannaya-din-934-prochnost-8',
      'gaika-so-stopornym-kolcom-din-985',
    ],
  },
  washers: {
    title: 'Шайбы по резьбе',
    categories: [
      'metricheskii-krepezh',
      'shaiba-ploskaya-din-125',
      'shaiba-uvelichennaya-din-9021',
      'shaiba-grover-din-127',
    ],
  },
  screws: {
    title: 'Винты по резьбе',
    categories: [
      'metricheskii-krepezh',
      'vint-s-vnutrennim-shestigrannikom-din-912',
      'vint-s-potainoi-golovkoi-din-965',
      'vint-s-polusfericheskoi-golovkoi-din-7985',
    ],
  },
  studs: {
    title: 'Резьбовые шпильки по резьбе',
    categories: ['metricheskii-krepezh', 'shpilka-rezbovaya-din-975'],
  },
  rivetNuts: {
    title: 'Резьбовые заклёпки по резьбе',
    categories: ['zaklepki', 'zaklepka-rezbovaya-cilindricheskii-bortik'],
  },
  miterSaws: {
    title: 'Торцовочные пилы по диску и типу',
    categories: [
      'elektroinstrumenty-bull-makita-wortex-fiolent-pilenie-torcovochnye-pily',
    ],
  },
  grinders: {
    title: 'Болгарки по диаметру и типу',
    categories: [
      'uglovye-shlifmashiny-bolgarki',
      'elektroinstrumenty-bull-makita-wortex-fiolent-obshchestroitelnyi-instrument-ugloshlifmashiny',
      'akkumulyatornaya-tehnika-akkumulyatornye-ugloshlifmashiny',
      'akkumulyatornye-ushm',
    ],
  },
  drivers: {
    title: 'Шуруповёрты по напряжению и типу',
    categories: [
      'elektroinstrument-shurupoverty',
      'akkumulyatornaya-tehnika-akkumulyatornye-dreli-shurupoverty',
      'akkumulyatornaya-tehnika-akkumulyatornye-shurupoverty',
      'akkumulyatornaya-tehnika-akkumulyatornye-udarnye-dreli-shurupoverty',
    ],
  },
  wrenches: {
    title: 'Гайковёрты по квадрату и питанию',
    categories: [
      'elektroinstrument-gaikoverty',
      'gaikoverty-akkumulyatornye-udarnye',
      'akkumulyatornaya-tehnika-akkumulyatornye-gaikoverty',
    ],
  },
  hammers: {
    title: 'Аккумуляторные перфораторы по типу',
    categories: [
      'elektroinstrument-perforatory',
      'akkumulyatornye-perforatory',
    ],
  },
  circularSaws: {
    title: 'Циркулярные пилы по диску',
    categories: [
      'cirkulyarnye-ruchnye-pily',
      'akkumulyatornye-cirkulyarnye-pily',
      'elektropily',
    ],
  },
  trolleyJacks: {
    title: 'Подкатные домкраты по грузоподъёмности',
    categories: ['podkatnye-gidravlicheskie-domkraty'],
  },
  twoPostLifts: {
    title: 'Двухстоечные подъёмники по грузоподъёмности',
    categories: ['dvuhstoechnye-podemniki'],
  },
};

export const MIN_ITEMS = 5;
/** Начала названий, которые вообще стоит читать из базы. */
export const SIZE_PREFIXES = [
  'Пластина твердосплавная',
  'Метчик',
  'Плашка',
  'Коронка',
  'Алмазная коронка',
  'Борфреза',
  'Цанга',
  'Патрон',
  'Оправка',
  'Втулка переходная',
  'Болт ',
  'Гайка ',
  'Шайба ',
  'Винт ',
  'Шпилька резьбовая',
  'Заклепка резьбовая',
];

/* ---- Пластины -------------------------------------------------------- */

const INSERT =
  /^Пластина твердосплавная ([CDVSTW])([NCPB])([A-Z]{2})\s?(\d{2})([\dT]\d)(\d{2})(?=\D|$)/;
const SHAPES: Record<string, string> = {
  C: 'ромб 80°',
  D: 'ромб 55°',
  V: 'ромб 35°',
  S: 'квадрат',
  T: 'треугольник',
  W: 'тригон 80°',
};
const SHAPE_USE: Record<string, string> = {
  C: 'Ромб 80° — самая универсальная форма: одной державкой точат цилиндр и подрезают торец.',
  D: 'Ромб 55° берут для контурного точения, где пластине 80° не хватает места.',
  V: 'Ромб 35° проходит в узкие канавки и сложный профиль; вершина слабее, поэтому режимы легче.',
  S: 'Квадрат — самая прочная из многогранных пластин: черновая обточка и снятие фасок, но уступ 90° ей не сделать.',
  T: 'Треугольник подходит и для точения, и для уступов 90°; кромка слабее, чем у ромба 80°.',
  W: 'Тригон заменяет ромб 80° и даёт в полтора раза больше кромок: шесть вместо четырёх у двусторонней пластины.',
};
const RELIEF: Record<string, string> = {
  N: 'Задний угол 0°: негативная пластина, для наружного точения и жёсткого крепления.',
  C: 'Задний угол 7°: позитивная пластина, сила резания меньше — для расточки и нежёстких деталей.',
  P: 'Задний угол 11°: позитивная пластина с самой малой силой резания.',
  B: 'Задний угол 5°: позитивная пластина для расточки и чистовых проходов.',
};
const THICKNESS: Record<string, number> = {
  '02': 2.38,
  '03': 3.18,
  T3: 3.97,
  '04': 4.76,
  '05': 5.56,
  '06': 6.35,
};
const MATERIALS: Array<[RegExp, string]> = [
  [/по стали/i, 'стали'],
  [/чугун/i, 'чугуну'],
  [/нерж/i, 'нержавеющей стали'],
  [/жаропроч/i, 'жаропрочной стали'],
  [/алюм/i, 'алюминию'],
];

function insertPage(name: string) {
  const match = INSERT.exec(name);
  if (!match) return null;
  const [, shape, relief, rest, size, thickness] = match;
  const code = `${shape}${relief}${rest} ${size}${thickness}`;
  return {
    slug: `plastiny-${code.toLowerCase().replace(' ', '-')}`,
    facts: (items: SizeItem[]): Facts => {
      const byRadius = new Map<number, number>();
      for (const item of items) {
        const radius = Number(INSERT.exec(item.name)![6]) / 10;
        byRadius.set(radius, (byRadius.get(radius) ?? 0) + 1);
      }
      const radii = numbers([...byRadius.keys()]).filter(Boolean);
      const materials = MATERIALS.filter(([pattern]) =>
        items.some((item) => pattern.test(item.name)),
      ).map(([, title]) => title);
      const depth = THICKNESS[thickness];
      return {
        h1: `Пластины ${code}`,
        family: 'inserts',
        text: [
          `${code} — токарная твердосплавная пластина: ${SHAPES[shape]}${depth ? `, толщина ${comma(depth)} мм` : ''}. ${RELIEF[relief]}`,
          SHAPE_USE[shape],
          `В наличии ${positions(items.length)}, радиус при вершине ${list(radii.map(comma))} мм.${materials.length ? ` Есть сплавы по ${list(materials)}.` : ''}`,
          `Державка должна совпасть по форме (${shape}), заднему углу (${relief}) и размеру (${size}): в обозначении наружной державки это вторая, четвёртая буква и последние цифры, у расточной — те же буквы после дефиса.`,
        ],
        table: radii.length
          ? {
              head: ['Радиус при вершине', 'Подача не больше', 'В наличии'],
              // Правило цеха: подача — до половины радиуса, иначе остаётся гребёнка.
              rows: radii.map((radius) => [
                `${comma(radius)} мм`,
                `${comma(Math.round(radius * 50) / 100)} мм/об`,
                positions(byRadius.get(radius)!),
              ]),
            }
          : null,
        seoTitle: `Пластины ${code} твердосплавные — купить в Беларуси`,
        seoDescription: `Токарные пластины ${code}: ${SHAPES[shape]}, радиус ${list(radii.map(comma))} мм. ${positions(items.length)} в наличии, подбор державки, счёт для организаций.`,
        pair:
          toolPairs(items[0].name).find((row) => row.key === 'pair:holders') ??
          null,
      };
    },
  };
}

/* ---- Метчики --------------------------------------------------------- */

const TAP = /^Метчик\D*?\s[МM](\d+(?:[.,]\d+)?)х(\d+(?:[.,]\d+)?)(?![\d.,])/;
const parse = (text: string) => Number(text.replace(',', '.'));

function tapPage(name: string) {
  const match = TAP.exec(name);
  if (!match) return null;
  const size = parse(match[1]);
  const thread = `М${comma(size)}`;
  return {
    slug: `metchiki-m${String(size).replace('.', '-')}`,
    facts: (items: SizeItem[]): Facts => {
      const byPitch = new Map<number, SizeItem[]>();
      for (const item of items) {
        const pitch = parse(TAP.exec(item.name)![2]);
        byPitch.set(pitch, [...(byPitch.get(pitch) ?? []), item]);
      }
      const pitches = numbers([...byPitch.keys()]);
      const coarse = COARSE[size];
      const has = (pattern: RegExp) =>
        items.some((item) => pattern.test(item.name));
      const kinds = [
        has(/м\/р/i) && 'машинно-ручные',
        has(/ручн\./i) && 'ручные комплекты',
        has(/гаечн/i) && 'гаечные',
        has(/бесструж/i) && 'бесстружечные',
        has(/\sLh/i) && 'для левой резьбы',
      ].filter((kind): kind is string => Boolean(kind));
      const main = byPitch.has(coarse) ? coarse : null;
      const drill = main && comma(tapDrill(size, main));
      return {
        h1: `Метчики ${thread}`,
        family: 'taps',
        text: [
          main
            ? `Основной шаг резьбы ${thread} — ${comma(main)} мм, сверло под неё — ${drill} мм. Если на чертеже шаг не указан, нужен именно он.`
            : `Для резьбы ${thread} в наличии метчики с шагом ${list(pitches.map(comma))} мм.`,
          `В наличии ${positions(items.length)}${kinds.length ? `: ${list(kinds)}` : ''}.`,
          'Винтовая канавка поднимает стружку вверх — для глухих отверстий. Спиральная подточка гонит её вперёд — для сквозных. По нержавеющей стали берите кобальт (Р6М5К5) или покрытие TiCN.',
          ...(main && has(/бесструж/i)
            ? [
                `Бесстружечный метчик выдавливает резьбу, отверстие под него больше: для ${thread}х${comma(main)} — около ${comma(tapDrill(size, main / 2))} мм.`,
              ]
            : []),
        ],
        table: {
          head: ['Резьба', 'Сверло', 'Метчиков в наличии'],
          rows: pitches.map((pitch) => [
            `${thread}х${comma(pitch)}${pitch === coarse ? ' — основной шаг' : ''}`,
            `${comma(tapDrill(size, pitch))} мм`,
            positions(byPitch.get(pitch)!.length),
          ]),
        },
        seoTitle: `Метчики ${thread}: шаг ${list(pitches.map(comma))} мм — купить`,
        seoDescription: `Метчики ${thread}${drill ? `, сверло под резьбу ${drill} мм` : ''}. ${positions(items.length)} в наличии в Беларуси: для глухих и сквозных отверстий. Счёт для организаций.`,
        pair: main
          ? (toolPairs(`Метчик м/р М${size}х${main}`).find(
              (row) => row.key === 'pair:drills',
            ) ?? null)
          : null,
      };
    },
  };
}

/* ---- Плашки ---------------------------------------------------------- */

const DIE =
  /^Плашка (?:метрическая|с кобальтом) [МM](\d+(?:[.,]\d+)?)х(\d+(?:[.,]\d+)?)/;
/** Наружный диаметр плашки по ГОСТ 9740: под него берут плашкодержатель. */
const DIE_OUTER: Array<[upTo: number, outer: number]> = [
  [6, 20],
  [9, 25],
  [11, 30],
  [15, 38],
  [20, 45],
  [25, 55],
  [36, 65],
];

function diePage(name: string) {
  const match = DIE.exec(name);
  if (!match) return null;
  const size = parse(match[1]);
  const thread = `М${comma(size)}`;
  return {
    slug: `plashki-m${String(size).replace('.', '-')}`,
    facts: (items: SizeItem[]): Facts => {
      const byPitch = new Map<number, SizeItem[]>();
      for (const item of items) {
        const pitch = parse(DIE.exec(item.name)![2]);
        byPitch.set(pitch, [...(byPitch.get(pitch) ?? []), item]);
      }
      const pitches = numbers([...byPitch.keys()]);
      const main = byPitch.has(COARSE[size]) ? COARSE[size] : null;
      const outer = size >= 3 && DIE_OUTER.find(([upTo]) => size <= upTo)?.[1];
      const has = (pattern: RegExp) =>
        items.some((item) => pattern.test(item.name));
      const steels = [
        has(/9[ХX][СC]/) && '9ХС — для ручной нарезки по обычной стали',
        has(/Р6М5(?!К)/) && 'Р6М5 — для станка и частой работы',
        has(/К5/) && 'Р6М5К5 с кобальтом — для нержавейки и прочной стали',
      ].filter((steel): steel is string => Boolean(steel));
      return {
        h1: `Плашки ${thread}`,
        family: 'dies',
        text: [
          main
            ? `Основной шаг резьбы ${thread} — ${comma(main)} мм. Если на чертеже шаг не указан, нужен именно он.`
            : `Для резьбы ${thread} в наличии плашки с шагом ${list(pitches.map(comma))} мм.`,
          `В наличии ${positions(items.length)}${has(/\sLh/i) ? ', есть левые (Lh)' : ''}. ${steels.length ? `Материал: ${steels.join('; ')}.` : ''}`.trim(),
          ...(outer
            ? [
                `Наружный диаметр плашки ${thread} по ГОСТ 9740 — ${outer} мм: такой же нужен плашкодержатель.`,
              ]
            : []),
          'Стержень под резьбу делают чуть тоньше её диаметра, примерно на десятую часть шага: металл при нарезке выдавливается, и на полном размере резьба рвётся. На конце снимите фаску и работайте со смазкой.',
        ],
        table: {
          head: ['Резьба', 'Стержень, ориентировочно', 'Плашек в наличии'],
          rows: pitches.map((pitch) => [
            `${thread}х${comma(pitch)}${pitch === COARSE[size] ? ' — основной шаг' : ''}`,
            `${comma(Math.round((size - pitch / 10) * 100) / 100)} мм`,
            positions(byPitch.get(pitch)!.length),
          ]),
        },
        seoTitle: `Плашки ${thread}: шаг ${list(pitches.map(comma))} мм — купить`,
        seoDescription: `Плашки ${thread} для наружной резьбы: ${positions(items.length)} в наличии в Беларуси. Шаг, диаметр стержня и плашкодержателя. Счёт для организаций.`,
        pair: main
          ? {
              key: 'pair:taps',
              role: 'PART',
              title: `Метчики ${thread}х${comma(main)}`,
              prefix: 'Метчик',
              pattern: `\\sМ${comma(size)}х${comma(main)}([^0-9,]|$)`,
            }
          : null,
      };
    },
  };
}

/* ---- Борфрезы -------------------------------------------------------- */

/** F102006-SC: форма, диаметр и длина головки, хвостовик; SC — одинарная насечка. */
const BURR = /^Борфреза ([A-HJ-N])(\d{2})(\d{2})(\d{2})(-SC)?(?!\d)/;
/** Форма и работа — те же, что в статье borfrezy-formy-a-n-oboroty. */
const BURR_SHAPES: Record<string, [title: string, use: string]> = {
  A: [
    'цилиндр с гладким торцом',
    'Берут для плоскостей, кромок и уступов: торец не режет и не оставляет следа на дне.',
  ],
  B: [
    'цилиндр с зубом на торце',
    'Берут для уступов и пазов, где нужно резать и боком, и торцом.',
  ],
  C: [
    'цилиндр со сферическим концом',
    'Самая универсальная форма: работает и боком, и концом — внутренние углы, каналы, швы.',
  ],
  D: ['шар', 'Берут для углублений и радиусов, им же начинают отверстие.'],
  E: ['овал', 'Берут для вогнутых поверхностей и радиусных переходов.'],
  F: [
    'парабола со скруглённым концом',
    'Берут для зачистки сварных швов и труднодоступных мест.',
  ],
  G: ['парабола с острым концом', 'Берут для узких углов и щелей.'],
  H: ['пламя', 'Берут для плавных переходов и каналов.'],
  J: ['конус 60°', 'Берут для фасок.'],
  K: ['конус 90°', 'Берут для фасок и зенкования.'],
  L: ['конус со скруглённым концом', 'Берут для углов и угловых швов.'],
  M: ['острый конус', 'Берут для узких мест и расширения отверстий.'],
  N: [
    'обратный конус',
    'Берут, чтобы снять кромку с обратной стороны или выбрать паз в глубине.',
  ],
};
/** Ориентировочные обороты по стали и чугуну для диаметра головки. */
const BURR_RPM: Record<number, string> = {
  6: '24 000–32 000',
  8: '18 000–24 000',
  10: '15 000–19 000',
  12: '12 000–16 000',
  16: '9 000–12 000',
};

function burrPage(name: string) {
  const shape = BURR.exec(name)?.[1];
  if (!shape) return null;
  const [title, use] = BURR_SHAPES[shape];
  return {
    slug: `borfrezy-forma-${shape.toLowerCase()}`,
    facts: (items: SizeItem[]): Facts => {
      const codes = items.map((item) => BURR.exec(item.name)!);
      const heads = numbers(codes.map((code) => Number(code[2])));
      const shanks = numbers(codes.map((code) => Number(code[4])));
      const single = codes.filter((code) => code[5]).length;
      return {
        h1: `Борфрезы формы ${shape}: ${title}`,
        family: 'burrs',
        text: [
          `Форма ${shape} — ${title}. ${use}`,
          `В наличии ${positions(items.length)}: головка ${list(heads.map(String))} мм, хвостовик ${list(shanks.map(String))} мм. Цифры после буквы — диаметр головки, её длина и диаметр хвостовика.`,
          ...(single
            ? [
                'Двойная насечка дробит стружку и меньше уводит инструмент — для стали, нержавейки и чугуна. Одинарная (в обозначении SC) даёт чище поверхность, но сильнее тянет в сторону.',
              ]
            : [
                'Насечка двойная: дробит стружку и меньше уводит инструмент. Подходит для стали, нержавейки и чугуна.',
              ]),
        ],
        table: {
          head: [
            'Диаметр головки',
            'Обороты по стали, ориентировочно',
            'В наличии',
          ],
          rows: heads.map((head) => [
            `${head} мм`,
            BURR_RPM[head] ? `${BURR_RPM[head]} об/мин` : '—',
            positions(codes.filter((code) => Number(code[2]) === head).length),
          ]),
        },
        seoTitle: `Борфрезы формы ${shape} (${title}) — купить`,
        seoDescription: `Твердосплавные борфрезы формы ${shape}: головка ${heads.length > 1 ? `${heads[0]}–${heads.at(-1)}` : heads[0]} мм, хвостовик ${list(shanks.map(String))} мм. ${positions(items.length)} в наличии в Беларуси, счёт для организаций.`,
        pair: null,
      };
    },
  };
}

/* ---- Цанги ER -------------------------------------------------------- */

const COLLET = /^Цанга.*?ER(\d\d)(?!\d)/;
/** Диапазон зажима серии, ISO 15488. */
const ER_RANGE: Record<string, string> = {
  '11': '0,5–7',
  '16': '0,5–10',
  '20': '1–13',
  '25': '1–16',
  '32': '2–20',
  '40': '3–26',
};

function colletPage(name: string) {
  const series = COLLET.exec(name)?.[1];
  if (!series) return null;
  return {
    slug: `cangi-er${series}`,
    facts: (items: SizeItem[]): Facts => {
      const sizes = numbers(
        items.flatMap((item) => {
          const size = /ER\d\d[\s-]+0?(\d+(?:\.\d+)?)(?:мм|\s|$)/.exec(
            item.name,
          )?.[1];
          return size ? [Number(size)] : [];
        }),
      );
      const taps = items.some((item) => /метчик/i.test(item.name));
      return {
        h1: `Цанги ER${series}`,
        family: 'collets',
        text: [
          `Цанги ER${series} ставят в цанговые патроны ER${series} для свёрл, фрез и метчиков.${ER_RANGE[series] ? ` Серия рассчитана на хвостовики ${ER_RANGE[series]} мм.` : ''}`,
          `В наличии ${positions(items.length)}, диаметр зажима: ${sizes.map(comma).join('; ')} мм.${taps ? ' Есть цанги с квадратом под метчики.' : ''}`,
          'Берите цангу точно под диаметр хвостовика: зажать меньший она может, но биение растёт, а фреза держится хуже. Цангу сначала защёлкивают в гайку и только потом ставят в патрон.',
        ],
        table: null,
        seoTitle: `Цанги ER${series} — диаметры в наличии, купить в Беларуси`,
        seoDescription: `Цанги ER${series} под хвостовик ${sizes.length ? `${comma(sizes[0])}–${comma(sizes.at(-1)!)} мм` : 'фрез и свёрл'}. ${positions(items.length)} в наличии, патроны ER${series} под BT, SK и конус Морзе.`,
        pair: toolPairs(`Цанга ER${series}`)[0] ?? null,
      };
    },
  };
}

/* ---- Конусы ---------------------------------------------------------- */

const CONE = /^(?:Патрон|Оправка|Втулка).*?\s(BT|SK|HSK)\s?(\d{2}A?)(?=[-\s])/;
const PULL_STUD: Record<string, string> = {
  '30': 'М12',
  '40': 'М16',
  '50': 'М24',
};
const CONE_ABOUT: Record<string, (size: string) => string> = {
  BT: (size) =>
    `BT${size} — конус 7:24 по японскому стандарту MAS 403 (JIS B 6339), его ставят на большинство азиатских обрабатывающих центров.`,
  SK: (size) =>
    `SK${size} — конус 7:24 по DIN 69871, обычный для европейских фрезерных станков с ЧПУ.`,
  HSK: (size) =>
    `HSK${size} — полый короткий конус 1:10 по DIN 69893. Прилегает и по конусу, и по торцу, поэтому держит точность на высоких оборотах.`,
};

const OTHER_CONE = 'Другая оснастка';

function conePage(name: string) {
  const match = CONE.exec(name);
  if (!match) return null;
  const [, kind, size] = match;
  const cone = kind + size;
  return {
    slug: `osnastka-${cone.toLowerCase()}`,
    facts: (items: SizeItem[]): Facts => {
      const kinds: Array<[RegExp, string]> = [
        [/^Патрон цанговый/, 'Цанговые патроны ER'],
        [/^Патрон с термозажимом/, 'Патроны с термозажимом'],
        [/^Патрон гидравлический/, 'Гидравлические патроны'],
        [/^Оправка Weldon/, 'Оправки Weldon'],
        [
          /^Оправка для (?:торц|насадн)/,
          'Оправки для торцевых и насадных фрез',
        ],
        [/^Оправка для расточных/, 'Оправки для расточных головок'],
        [/^Оправка для сверлильного/, 'Оправки для сверлильного патрона'],
        [/^Втулка/, 'Переходные втулки'],
        [/^Оправка для (?:сверл|концев)/, 'Оправки для сверл и концевых фрез'],
        [/./, OTHER_CONE],
      ];
      const counts = new Map<string, number>();
      for (const item of items) {
        const title = kinds.find(([start]) => start.test(item.name))![1];
        counts.set(title, (counts.get(title) ?? 0) + 1);
      }
      const rows = [...counts].sort(
        (a, b) =>
          Number(a[0] === OTHER_CONE) - Number(b[0] === OTHER_CONE) ||
          b[1] - a[1],
      );
      const stud = PULL_STUD[size];
      return {
        h1: `Оснастка ${cone}: патроны и оправки`,
        family: 'cones',
        text: [
          CONE_ABOUT[kind](size),
          kind === 'HSK'
            ? 'Тянущий болт (штревель) ему не нужен: зажим держит конус изнутри. Оснастка BT и SK в такой шпиндель не подходит.'
            : `BT и SK одного размера не взаимозаменяемы: конус одинаковый, но фланец под захват разный.${stud ? ` Резьба под штревель — ${stud}; сам штревель подбирают по станку.` : ''}`,
          `В наличии ${positions(items.length)}. Последнее число в обозначении — вылет в миллиметрах: чем он меньше, тем жёстче инструмент.`,
        ],
        table: {
          head: ['Вид оснастки', 'В наличии'],
          rows: rows.map(([title, count]) => [title, positions(count)]),
        },
        seoTitle: `Оснастка ${cone}: патроны и оправки — купить в Беларуси`,
        seoDescription: `Патроны и оправки ${cone} в наличии: ${rows
          .slice(0, 3)
          .map(([title]) => title[0].toLowerCase() + title.slice(1))
          .join(', ')}. ${positions(items.length)}, счёт для организаций.`,
        pair: null,
      };
    },
  };
}

const READERS: SizeReader[] = [
  insertPage,
  tapPage,
  diePage,
  burrPage,
  colletPage,
  conePage,
  crownPage,
  receiverPage,
  voltagePage,
  ...FASTENER_READERS,
  ...POWER_TOOL_READERS,
];

/** «m10» из bolty-m10: по нему связаны болты, гайки, шайбы и метчики. */
const threadOf = (slug: string) => /-(m\d+(?:-\d+)?)$/.exec(slug)?.[1];

/** Страницы той же резьбы: к болтам М10 — гайки, шайбы и метчики М10. */
export function sameThread(pages: SizePage[], slug: string) {
  const thread = threadOf(slug);
  if (!thread) return [];
  return pages
    .filter((page) => page.slug !== slug && threadOf(page.slug) === thread)
    .map((page) => ({ slug: page.slug, h1: page.h1 }));
}

/** Соседние размеры и формы внутри того же семейства (вокруг текущей страницы). */
export function familySiblings(pages: SizePage[], slug: string, limit = 10) {
  const current = pages.find((page) => page.slug === slug);
  if (!current) return [];
  const same = pages.filter((page) => page.family === current.family);
  const index = same.findIndex((page) => page.slug === slug);
  const windowSize = limit + 1;
  const start = Math.max(
    0,
    Math.min(index - Math.floor(limit / 2), same.length - windowSize),
  );
  return same
    .slice(start, start + windowSize)
    .filter((page) => page.slug !== slug)
    .map((page) => ({ slug: page.slug, h1: page.h1 }));
}

export function buildSizePages(items: SizeItem[]): SizePage[] {
  const groups = new Map<
    string,
    { items: SizeItem[]; facts: (items: SizeItem[]) => Facts }
  >();
  for (const item of items) {
    // Без break: компрессор 50 л на 220 В стоит на двух страницах.
    for (const read of READERS) {
      const page = read(item.name, item.specs);
      if (!page) continue;
      const group = groups.get(page.slug);
      if (group) group.items.push(item);
      else groups.set(page.slug, { items: [item], facts: page.facts });
    }
  }
  return [...groups]
    .filter(([, group]) => group.items.length >= MIN_ITEMS)
    .map(([slug, group]) => {
      const sorted = group.items.sort(
        // Остатка крепежа поставщик не даёт: там порядок — по длине из названия.
        (a, b) =>
          b.stockQuantity - a.stockQuantity ||
          a.name.localeCompare(b.name, 'ru', { numeric: true }) ||
          (a.id < b.id ? -1 : 1),
      );
      return {
        slug,
        ...group.facts(sorted),
        ids: sorted.map((item) => item.id),
      };
    })
    .sort((a, b) => a.h1.localeCompare(b.h1, 'ru', { numeric: true }));
}
