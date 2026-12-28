import {
  type Facts,
  list,
  numbers,
  plural,
  positions,
  type SizeItem,
  type SizeReader,
  type SizeSpecs,
} from './size-page-parts';

/**
 * Поршневые компрессоры по объёму ресивера и на 220 В: /podbor/kompressory-100-litrov,
 * /podbor/kompressory-220v. Так их ищут, а в дереве они разложены по приводу и
 * поставщику. Винтовые и спиральные сюда не входят: их выбирают по подаче.
 */
export const COMPRESSOR_SPECS = [
  'Объём ресивера',
  'Ресивер',
  'Напряжение питания',
  'Напряжение',
];

/** Объёмы, которые ищут и которых в наличии больше десятка. */
const USES: Record<number, string> = {
  24: 'Ресивер 24 л берут, когда компрессор носят с собой: подкачка шин, продувка, пневмостеплер, небольшая покраска.',
  50: 'Ресивер 50 л — обычный выбор для гаража и небольшой мастерской: подкачка, продувка, покраска, гайковёрт с паузами.',
  100: 'Ресивер 100 л берут для мастерской и поста шиномонтажа: гайковёрт работает дольше, а мотор включается реже.',
  200: 'Ресивер 200 л ставят на участок, где воздух нужен весь день, но с перерывами: автосервис, покраска, сборка.',
  270: 'Ресивер 270 л ставят на несколько постов: автосервис, цех, столярное производство.',
  500: 'Ресивер 500 л ставят в цех и на общую линию, где несколько потребителей включаются одновременно.',
};

const COMPRESSOR =
  /^(?:NORDBERG |Мобильный |Поршневой (?:масляный )?)?компрессор\s(?!.*(?:винтов|спиральн|автомоб))/i;

/** Объём в названии; «СБ4/С-100.LB30» и «TAC100L» — тоже он. */
const RECEIVER = [
  /ресив[а-я]*\.?[\s-]*(\d+)\s*л/i,
  /объ[её]м (\d+) л/i,
  /(\d+) л\/бак/i,
  /[СC]Б4(?:\/[СCФ])?-(\d+)\./,
  /\sR?F-[A-Z]+\d+\/(\d+)/,
  /TAC(\d+)L/,
  /^Компрессор (\d+)\s?л\s/,
];

/** Название важнее характеристики: у NCE200/520 поставщик пишет «100 литров». */
function receiverOf(name: string, specs: SizeSpecs = {}) {
  for (const pattern of RECEIVER) {
    const match = pattern.exec(name);
    if (match) return Number(match[1]);
  }
  const spec = specs['Объём ресивера'] ?? specs['Ресивер'] ?? '';
  return Number(/\d+/.exec(spec)?.[0] ?? 0);
}

function voltageOf(name: string, specs: SizeSpecs = {}) {
  const spec = specs['Напряжение питания'] ?? specs['Напряжение'] ?? '';
  const volts =
    /(?<!\d)(220|230|380|400)\s?[ВV]/i.exec(name)?.[1] ??
    /220|230|380|400/.exec(spec)?.[0];
  if (!volts) return null;
  return Number(volts) < 300 ? 220 : 380;
}

const flowOf = (name: string) =>
  Number(/(?<!\d)(\d{2,4})\s*л\/м/i.exec(name)?.[1] ?? 0);

/** Подача из названий: «180–420 л/мин»; не указана — прочерк. */
function flowRange(items: SizeItem[]) {
  const flows = numbers(items.map((item) => flowOf(item.name)).filter(Boolean));
  if (!flows.length) return '—';
  const ends = flows.length > 1 ? `${flows[0]}–${flows.at(-1)}` : flows[0];
  return `${ends} л/мин`;
}

const FLOW_NOTE =
  'Подачу сравнивайте с расходом инструмента: в названии обычно стоит подача на входе, на выходе у поршневого компрессора она примерно на треть меньше.';

export const receiverPage: SizeReader = (name, specs) => {
  if (!COMPRESSOR.test(name)) return null;
  const size = receiverOf(name, specs);
  if (!USES[size]) return null;
  const liters = plural(size, 'литр', 'литра', 'литров');
  return {
    slug: `kompressory-${size}-${liters.endsWith('а') ? 'litra' : 'litrov'}`,
    facts: (items): Facts => {
      const groups = [220, 380, null]
        .map((volts) => ({
          title: volts ? `${volts} В` : 'Уточните в карточке',
          volts,
          items: items.filter(
            (item) => voltageOf(item.name, item.specs) === volts,
          ),
        }))
        .filter((group) => group.items.length);
      const volts = groups.flatMap((group) =>
        group.volts ? [`${group.volts} В`] : [],
      );
      const power = volts.length ? ` на ${list(volts)}` : '';
      const oilFree = items.some((item) => /безмасл/i.test(item.name));
      return {
        h1: `Компрессоры ${liters}`,
        family: 'compressors',
        text: [
          USES[size],
          `Запас воздуха считают просто: объём умножают на перепад давления. Пока давление падает с 8 до 6 бар, ресивер ${size} л отдаёт около ${size * 2} л воздуха. Дальше всё решает подача самого компрессора.`,
          FLOW_NOTE,
          `В наличии ${positions(items.length)}.${power ? ` Есть модели${power}.` : ''}${oilFree ? ' Есть безмасляные: в воздухе от них нет масла, но и ресурс обычно меньше.' : ''}`,
        ],
        table: {
          head: ['Питание', 'Подача по названию', 'В наличии'],
          rows: groups.map((group) => [
            group.title,
            flowRange(group.items),
            positions(group.items.length),
          ]),
        },
        seoTitle: `Компрессор ${liters} — купить в Беларуси, цены`,
        seoDescription: `Воздушные поршневые компрессоры с ресивером ${size} л${power}: ${positions(items.length)} в наличии в Беларуси, цены. Как выбрать по подаче. Счёт для организаций.`,
        pair: null,
      };
    },
  };
};

export const voltagePage: SizeReader = (name, specs) => {
  if (!COMPRESSOR.test(name) || voltageOf(name, specs) !== 220) return null;
  return {
    slug: 'kompressory-220v',
    facts: (items): Facts => {
      const sizes = numbers(
        items.map((item) => receiverOf(item.name, item.specs)).filter(Boolean),
      );
      const range = sizes.length
        ? ` с ресивером от ${sizes[0]} до ${sizes.at(-1)} л`
        : '';
      return {
        h1: 'Компрессоры 220 В',
        family: 'compressors',
        text: [
          'Компрессор на 220 В включают в обычную однофазную сеть: гараж, мастерская, пост шиномонтажа, выездные работы.',
          'Мотор при пуске берёт ток в несколько раз больше рабочего. Проверьте автомат и сечение кабеля, а длинный тонкий удлинитель не используйте: напряжение просядет, и мотор может не запуститься. Лучше удлинить воздушный шланг.',
          FLOW_NOTE,
          `В наличии ${positions(items.length)}${range}. Если воздух нужен непрерывно или сразу на несколько постов, смотрите модели на 380 В.`,
        ],
        table: {
          head: ['Ресивер', 'Подача по названию', 'В наличии'],
          rows: sizes.map((size) => {
            const same = items.filter(
              (item) => receiverOf(item.name, item.specs) === size,
            );
            return [`${size} л`, flowRange(same), positions(same.length)];
          }),
        },
        seoTitle: 'Компрессор воздушный 220 В — купить в Беларуси, цены',
        seoDescription: `Воздушные поршневые компрессоры на 220 В${range}: ${positions(items.length)} в наличии в Беларуси, цены. Для гаража и мастерской. Счёт для организаций.`,
        pair: null,
      };
    },
  };
};
