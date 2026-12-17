/**
 * The product's **name** as the storefront should show it.
 *
 * Two shapes came from a supplier's own markup and both were on prod (2026-12-04):
 *
 * 1. **A trade-offer label glued in front of the name** —
 *    `(к-т 10шт.)Головка 10мм (6гр.), 3/8''`, `(К-Т 6)Съемник внутрених
 *    стопорных колец…`. dukon renders the offer's label in the page title
 *    next to the name, and `$('h1').text()` concatenates descendants without
 *    a separator. ~44 of 600 cards in «Головки торцовые» started like this.
 * 2. **A name that is nothing but the label** — `(1/2", 24 мм, L=38 мм)`:
 *    the item itself is missing, and the page, its `<title>` and the card in
 *    the listing all read as a line of specs. The supplier's own URL spells
 *    the product («golovka_tortsevaya_1_2_24mm_12_ti_grannaya_l_38mm_jtc»),
 *    so nothing but our parse is to blame for showing it like that.
 *
 * 3. **Latin look-alikes inside Cyrillic words** — `Cоединитель труб с
 *    кольцом` with a Latin `C`, `Бoек к пневмостеплеру` with a Latin `o`
 *    (two of the twenty cards people had clicked on, 2026-12-05). The name
 *    reads right to a human and matches nothing in search: Postgres
 *    tokenises `Cоединитель` as its own word, so «соединитель» never finds
 *    the card.
 *
 * The fix is in two parts. `pickProductName` lets a parser skip a candidate
 * that is only a label (the h1) and take the next one (JSON-LD, og:title) —
 * that is the cause. `normalizeProductName` repairs what is left: it moves a
 * leading label behind the name, and when there is no name at all it builds
 * one from what the card does know, its category and brand. Both are pure and
 * leave an ordinary name byte-for-byte alone.
 */

import { fixHomoglyphs } from '../ai/ai-validate';

/**
 * Supplier homoglyphs repaired word by word — and only in words **without a
 * digit**: a size or an article mixes scripts on purpose («М8x80», «1/2"»),
 * and its spelling is what ties a card to the other sizes of its line
 * (`SUPPLIER_PARSER_DEVELOPMENT_GUIDE.md`). The table lives once, in
 * `ai/ai-validate.ts`, where the AI pipeline already folds homoglyphs to
 * compare an answer with the card's data.
 */
export function repairHomoglyphs(text: string): string {
  return text.replace(/\S+/g, (word) =>
    /\d/.test(word) ? word : fixHomoglyphs(word),
  );
}

/** «2 скорости», «5 режимов»: the noun after a count, by Russian rules. */
function countForm(count: string, forms: [string, string, string]): string {
  const n = Number(count) % 100;
  if (n >= 11 && n <= 14) return forms[2];
  if (n % 10 === 1) return forms[0];
  if (n % 10 >= 2 && n % 10 <= 4) return forms[1];
  return forms[2];
}

const counted =
  (forms: [string, string, string]) => (_match: string, count: string) =>
    `${count} ${countForm(count, forms)}`;

/** Not a letter on either side: the abbreviation is a word of its own. */
const standalone = (body: string) =>
  new RegExp(`(?<!\\p{L})${body}(?!\\p{L})`, 'giu');

/**
 * Supplier price-list abbreviations spelled out (2026-12-15, owner: «"в чем."
 * это норм?»). One supplier names its BULL / WORTEX lines like a price list —
 * «Аккум. дрель-шуруповерт BULL SR 1203 в чем. БЕСЩЕТ., 12 В» — and that is
 * the card's h1, its breadcrumb and the title Google shows: «в чем.» reads as
 * «в чём?», and nobody searches «аккум.». Counted on 3 710 names of the
 * catalogue: «в кор.» 1 176, «в чем.» 346, «БЕСЩЕТ.» ~350, the rest tens.
 * Only abbreviations that stand for one thing are here, each with its
 * period, so a size, an article or a common short form («шт.», «мм»,
 * «макс.», «з/у», «акб», «БЗП») is never touched.
 */
const ABBREVIATIONS: Array<
  [RegExp, string | ((match: string, ...groups: string[]) => string)]
> = [
  [standalone('в\\s+чем\\.'), 'в чемодане'],
  [standalone('в\\s+кор\\.'), 'в коробке'],
  [/(?<!\p{L})в\s+кор\.(?=\p{L})/giu, 'в коробке '],
  // «MAKITA XGT AS 001 GZ кор.»; «1" вн. кор.» of the PP fittings is not a box.
  [/(?<=[\p{Lu}\d]\s)кор\.$/u, 'в коробке'],
  [standalone('бесщ[её]т\\.?\\s*двиг\\.?'), 'бесщеточный двигатель'],
  [standalone('рег\\.\\s*об\\.?(?![/])'), 'регулировка оборотов'],
  [standalone('рег\\.\\s*скор\\.'), 'регулировка скорости'],
  [standalone('плав\\.\\s*пуск\\.?'), 'плавный пуск'],
  [standalone('конст\\.\\s*эл(?:ектр)?\\.'), 'константная электроника'],
  [
    standalone('(\\d+)\\s*скор\\.?'),
    counted(['скорость', 'скорости', 'скоростей']),
  ],
  [standalone('(\\d+)\\s*реж\\.'), counted(['режим', 'режима', 'режимов'])],
  [
    // «с 2 аккум.» needs the instrumental case — left as it is.
    standalone('(?<!(?<!\\p{L})с\\s+)(\\d+)\\s*акк(?:ум)?\\.'),
    counted(['аккумулятор', 'аккумулятора', 'аккумуляторов']),
  ],
  // «аккум. 500мАч» — the battery and its capacity.
  [/(?<!\p{L})аккум\.\s*(?=\d)/giu, 'аккумулятор '],
  [/(?<!\p{L})шир\.\s*скаш\.\s*/giu, 'ширина скашивания '],
  [/(?<!\p{L})шир\.\s*/giu, 'ширина '],
  [/(?<!\p{L})глуб\.\s*/giu, 'глубина '],
  [/(?<!\p{L})выс\.\s*/giu, 'высота '],
  [standalone('в\\s+дер\\.'), 'в дереве'],
  [/(?<!\p{L})дер\.\s*(?=\d)/giu, 'по дереву '],
  [standalone('сух\\.\\s*свер\\.'), 'сухое сверление'],
  [standalone('микроуд\\.'), 'микроудар'],
  [standalone('импульс\\.'), 'импульсный режим'],
  [standalone('удар\\.(?=\\s*,)'), 'ударный режим'],
  [/(?<!\p{L})конт\.\s*(?=\d)/giu, 'контейнер '],
  [/(?<!\p{L})полуавт\.\s*/giu, 'полуавтоматическая '],
  [/(?<!\p{L})авт\.\s*подача/giu, 'автоматическая подача'],
];

/**
 * «БЕСЩЕТ.» and «САМОХОД.» describe the item, so they take its gender:
 * «Аккумуляторная дрель-шуруповерт … бесщеточная», «Газонокосилка …
 * самоходная». «БЕСЩЁТ.ДВИГ.» is the motor and is in the table above.
 */
const BRUSHLESS = /(?<!\p{L})бесщ[её]т(?:\.|(?!\p{L}))/giu;
const SELF_PROPELLED = /(?<!\p{L})самоход\./giu;

/**
 * «Аккум.» agrees with the noun it describes: with the word after it —
 * «Аккумуляторная дрель-шуруповерт», «Аккумуляторный перфоратор»,
 * «Аккумуляторные ножницы», «+ аккумуляторная дрель» — or, with no Russian
 * word after it, with the first word of the name: «Пылесос аккумуляторный
 * XGT», «б/у Триммер аккумуляторный WORTEX». An abbreviation («УШМ») keeps
 * «Аккум.»: its gender is not in its ending. «акк.» is expanded only at the
 * start — inside a name it is «4A акк. и зар. уст-вом», the battery itself.
 */
const CORDLESS_BEFORE_WORD =
  /(?<!\p{L})(аккум\.|^(?:б\/у\s+)?акк\.)\s*(?=([а-яё][а-яё-]{2,}))/giu;
const CORDLESS_AFTER_FIRST_WORD =
  /^((?:б\/у\s+)?)([а-яё-]{3,})(\s+)аккум\.(?!\p{L})/iu;

/** Feminine nouns ending in «ь» that meet «Аккум.» in the catalogue. */
const FEMININE_SOFT = new Set(['дрель']);

/** The adjective ending that agrees with `noun`: «ый», «ая», «ое», «ые». */
function agreeingEnding(noun: string): string | null {
  if (noun === noun.toUpperCase()) return null;
  // «дрель-шуруповерт» agrees with «дрель», «мини-пила» with «пила».
  const word = noun
    .toLowerCase()
    .replace(/^мини-/, '')
    .split('-')[0];
  if (/(ый|ий|ой)$/.test(word)) return 'ый';
  if (/(ая|яя)$/.test(word)) return 'ая';
  if (/(ое|ее)$/.test(word)) return 'ое';
  if (/(ые|ие)$/.test(word)) return 'ые';
  if (/[ая]$/.test(word)) return 'ая';
  if (/[ыи]$/.test(word)) return 'ые';
  if (/[оеё]$/.test(word)) return 'ое';
  if (word.endsWith('ь')) return FEMININE_SOFT.has(word) ? 'ая' : 'ый';
  return 'ый';
}

/** The ending the item's own name takes, from its first Russian word. */
function headEnding(name: string): string {
  const first = /(?<!\p{L})[а-яё][а-яё-]{2,}/iu.exec(name);
  return (first && agreeingEnding(first[0])) ?? 'ый';
}

export function expandAbbreviations(name: string): string {
  let result = name
    .replace(CORDLESS_BEFORE_WORD, (match, abbr: string, noun: string) => {
      const ending = agreeingEnding(noun);
      if (!ending) return match;
      const prefix = /^б\/у\s+/i.exec(abbr)?.[0] ?? '';
      const capital = abbr[prefix.length] !== abbr[prefix.length].toLowerCase();
      return `${prefix}${capital ? 'А' : 'а'}ккумуляторн${ending} `;
    })
    .replace(
      CORDLESS_AFTER_FIRST_WORD,
      (match, prefix: string, noun: string, space: string) => {
        const ending = agreeingEnding(noun);
        return ending ? `${prefix}${noun}${space}аккумуляторн${ending}` : match;
      },
    );
  for (const [pattern, replacement] of ABBREVIATIONS)
    result =
      typeof replacement === 'string'
        ? result.replace(pattern, replacement)
        : result.replace(pattern, replacement);
  const ending = headEnding(result);
  return collapse(
    result
      .replace(BRUSHLESS, `бесщеточн${ending}`)
      .replace(SELF_PROPELLED, `самоходн${ending}`),
  );
}

export type ProductNameContext = {
  /** The category the product is in — «Торцевые головки». */
  categoryName?: string | null;
  /** The product's brand — «JTC». */
  brandName?: string | null;
  /**
   * The name is not ours to change: an admin or an AI task wrote it
   * (`lockedFields`, `aiLockedFields`). It is still read, because the title
   * falls back to it.
   */
  keepName?: boolean;
};

/** A leading `(…)` group: a pack count, a size, an offer label. */
const LEADING_LABEL = /^\(\s*([^()]{1,60}?)\s*\)\s*/;

/** Letters of any alphabet: what makes a name a name rather than a size. */
const HAS_WORD = /[\p{L}]{3}/u;

const collapse = (text: string) =>
  text
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Whether the name says what the thing is, or only how it is sized and
 * packed. `(1/2", 24 мм, L=38 мм)` and `(к-т 10шт.)` do not; «Головка 10мм»
 * does. Checked after the parentheticals are removed, so a name whose words
 * all live inside brackets counts as label-only — that is exactly the case
 * this exists for.
 */
export function isLabelOnlyName(name: string | null | undefined): boolean {
  const text = collapse(name ?? '');
  if (!text) return true;
  if (!text.startsWith('(')) return false;
  const outside = text.replace(/\([^()]*\)/g, ' ');
  // «мм», «шт», «к-т», «L=38» are not the item either.
  const words = collapse(outside).replace(
    /(?<![\p{L}])(?:мм|см|шт|кг|гр|мл|л|к\s*-?\s*т|dr|мин|max|min)(?![\p{L}])/giu,
    ' ',
  );
  return !HAS_WORD.test(words);
}

/**
 * The first candidate that names the product. Parsers read the name from
 * several places (h1, JSON-LD, og:title) and used to take the first
 * non-empty one — which on a trade-offer page is the offer's label.
 */
export function pickProductName(
  candidates: Array<string | null | undefined>,
): string {
  const usable = candidates
    .map((value) => collapse(value ?? ''))
    .filter(Boolean);
  return usable.find((value) => !isLabelOnlyName(value)) ?? usable[0] ?? '';
}

/**
 * Supplier SEO-title boilerplate leaked into product names — e.g.
 * «Торцевые головки купить в Минске, JTC …» found in sitemap-top-1 (17.12).
 */
const NAME_SALES_BOILERPLATE =
  /(?:[,–—|-]\s*)?(?<!\p{L})(?:купить|заказать|приобрести)\s+(?:в\s+(?:г\.\s*)?(?:Минске|Мниске|Беларуси)|недорого)(?:\s+(?:с\s+гарантией|с\s+доставкой|недорого))?(?!\p{L})/giu;

export function stripNameSalesBoilerplate(text: string): string {
  if (!NAME_SALES_BOILERPLATE.test(text)) return text;
  NAME_SALES_BOILERPLATE.lastIndex = 0;
  return collapse(
    text
      .replace(NAME_SALES_BOILERPLATE, '')
      .replace(/\s+([,.;:])/g, '$1')
      .replace(/^[,.;:\s–—-]+|[,;:\s–—-]+$/gu, ''),
  );
}

/**
 * The name as we show it:
 * - supplier sales boilerplate («купить в Минске») is removed;
 * - a label in front of the name moves behind it, with the space the
 *   supplier's markup did not have;
 * - a name that is only a label is rebuilt from the category and the brand —
 *   «Торцевые головки 1/2", 24 мм, L=38 мм JTC» instead of `(1/2", 24 мм,
 *   L=38 мм)`. Without a category there is nothing to build from, so the
 *   name is left as it is rather than guessed.
 *
 * Returns the name unchanged (apart from collapsed spaces) for everything
 * else — this runs over every parsed product and every stored row.
 */
export function normalizeProductName(
  raw: string | null | undefined,
  context: ProductNameContext = {},
): string {
  const name = stripNameSalesBoilerplate(
    expandAbbreviations(repairHomoglyphs(collapse(raw ?? ''))),
  );
  if (!name || !name.startsWith('(')) return name;

  if (!isLabelOnlyName(name)) {
    const match = LEADING_LABEL.exec(name);
    if (!match) return name;
    const rest = collapse(name.slice(match[0].length));
    // Only when what is left is a name; «(1/2", 24 мм)» stays for the
    // label-only branch below.
    if (!HAS_WORD.test(rest)) return name;
    return collapse(`${rest} (${match[1]})`);
  }

  const category = collapse(context.categoryName ?? '');
  if (!category) return name;
  const inner = collapse(name.replace(/^\(/, '').replace(/\)$/, ''));
  const brand = collapse(context.brandName ?? '');
  const withBrand =
    brand && !inner.toLowerCase().includes(brand.toLowerCase())
      ? `${inner} ${brand}`
      : inner;
  return collapse(`${category} ${withBrand}`);
}
