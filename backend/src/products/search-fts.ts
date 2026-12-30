/**
 * Russian full-text search: «дрели» finds «Дрель», «ключи гаечные» finds
 * «Ключ гаечный», «перфораторы makita» finds «Перфоратор MAKITA HR 2641».
 *
 * The trigram search (`rankedMatchIds`) matches the term as one substring, so
 * a plural, another case or two words in another order found nothing:
 * measured on production 2026-11-04, «компрессоры» 0 → 678, «пилы
 * циркулярные» 0 → 73, «саморезы по дереву» 0 → 115, «ключи гаечные» 1 → 455.
 * This adds a branch where every word must match in some form (Snowball
 * stemming of the `russian` configuration; Latin words go through the English
 * stemmer), each as a prefix, so a half-typed last word already matches.
 *
 * The document is name + sku + model, with the name's first two words — the
 * kind of product, as a rule — weighted A: «Шуруповерт …» ranks above
 * «Переходник … шуруповерт-головка». It is an expression, not a column, so
 * there is no table rewrite; the GIN index in migration
 * 20261104120000_product_search_fts is on this exact expression and the
 * planner uses it only while the text stays identical (a test checks).
 */
export function ftsDocumentSql(alias?: string): string {
  const col = (name: string) => (alias ? `${alias}."${name}"` : `"${name}"`);
  return (
    `(setweight(to_tsvector('russian'::regconfig, COALESCE(substring(${col('name')} from '^\\S+(?:\\s+\\S+)?'), '')), 'A') || ` +
    `to_tsvector('russian'::regconfig, ${col('name')} || ' ' || COALESCE(${col('sku')}, '') || ' ' || COALESCE(${col('model')}, '')))`
  );
}

/** The indexed form: unqualified columns, exactly as in the migration. */
export const FTS_DOCUMENT_SQL = ftsDocumentSql();

/**
 * Words the catalogue spells differently from the buyer, and stems the
 * Russian stemmer splits (a fleeting vowel: «уровень» → уровен, «уровни» →
 * уровн). A query word starting with any prefix of a group matches every
 * prefix of it. Small on purpose: add a group when the search journal
 * (/admin/search, «ничего не найдено») shows people missing it.
 */
export const SEARCH_SYNONYMS: string[][] = [
  ['болгарк', 'ушм', 'углошлифовальн'],
  ['уровн', 'уровен'],
  ['ремн', 'ремен'],
  ['диск', 'круг'],
  ['циркулярк', 'циркулярн'],
  ['краскопульт', 'краскораспылител'],
  ['фен', 'термофен', 'термовоздуходувк'],
  ['наждак', 'точильн', 'заточн'],
  ['сварк', 'сварочн'],
  ['шлифмашин', 'шлифовальн'],
  // Кобальтовое сверло в названии — марка стали, слово есть у немногих.
  ['кобальт', 'р6м5к5'],
  ['лерк', 'плашк'],
  ['трещетк', 'трещотк'],
  // В названиях «нерж.сталь (А2)», спрашивают «нержавеющий болт».
  ['нержав', 'нерж'],
  // Марки, которые пишут по-русски, а в названии — латиницей.
  ['макит', 'makita'],
  ['бош', 'bosch'],
  ['милуоки', 'милвоки', 'milwaukee'],
  ['девольт', 'деволт', 'dewalt'],
  ['нордберг', 'nordberg'],
  ['топтул', 'toptul'],
  ['форсаж', 'forsage'],
  ['ликот', 'licota'],
  ['вортекс', 'wortex'],
  ['джонсвей', 'jonnesway'],
  ['фишер', 'fischer'],
];

/**
 * A buyer's word that means a phrase, one way only: «наждачка» is sanding
 * paper, but a search for «шлифовальная машина» must not bring the paper.
 */
const BUYER_WORDS: Array<{ prefixes: string[]; means: string[] }> = [
  {
    prefixes: ['наждачк', 'шкурк'],
    means: [
      'наждачн',
      'шлифлист',
      'шлифшкурк',
      'шкурк',
      'шлифовальн бумаг',
      'шлифовальн лист',
    ],
  },
  { prefixes: ['наждачн'], means: ['шлифовальн', 'шлифлист', 'шлифшкурк'] },
];

type SynonymPrefix = { prefix: string; group: string[] };

/** Longest first, so «углошлифовальн» wins over a shorter overlapping prefix. */
function synonymPrefixes(groups: string[][]): SynonymPrefix[] {
  return groups
    .flatMap((group) => group.map((prefix) => ({ prefix, group })))
    .sort((a, b) => b.prefix.length - a.prefix.length);
}

const SYNONYM_PREFIXES = synonymPrefixes(SEARCH_SYNONYMS);

/**
 * A synonym group as stored (`SiteSetting search.synonyms`, accepted from the
 * AI assistant's proposals): lower-case letters and digits, 3–30 each, two
 * or more. Anything else is dropped — this text ends up in `to_tsquery`.
 */
export function cleanSynonymGroups(raw: unknown): string[][] {
  if (!Array.isArray(raw)) return [];
  const groups: string[][] = [];
  for (const group of raw) {
    if (!Array.isArray(group)) continue;
    const words = [
      ...new Set(
        group
          .filter((word): word is string => typeof word === 'string')
          .map((word) => word.toLowerCase().replace(/ё/g, 'е').trim())
          .filter((word) => /^[\p{L}\p{N}]{3,30}$/u.test(word)),
      ),
    ];
    if (words.length >= 2) groups.push(words);
  }
  return groups;
}

/** Words beyond this are not worth a query term (a pasted description). */
const MAX_WORDS = 8;

function wordGroup(word: string, prefixes: SynonymPrefix[]): string[] {
  const buyer = BUYER_WORDS.find((entry) =>
    entry.prefixes.some((prefix) => word.startsWith(prefix)),
  );
  if (buyer) return [word, ...buyer.means];
  const hit = prefixes.find(({ prefix }) => word.startsWith(prefix));
  if (!hit) return [word];
  return [...new Set([word, ...hit.group])];
}

/** The code groups plus the accepted ones, memoised per list (it changes rarely). */
let extraCache: { groups: string[][]; prefixes: SynonymPrefix[] } | null = null;
function prefixesWith(extra: string[][]): SynonymPrefix[] {
  if (!extra.length) return SYNONYM_PREFIXES;
  if (extraCache?.groups !== extra) {
    extraCache = {
      groups: extra,
      prefixes: synonymPrefixes([...SEARCH_SYNONYMS, ...extra]),
    };
  }
  return extraCache.prefixes;
}

/** Single-word spellings of a word, itself included (search-rank.ts). */
export function synonymOptions(word: string, extra: string[][] = []): string[] {
  return wordGroup(word, prefixesWith(extra)).filter((o) => !o.includes(' '));
}

const UNIT =
  'мм|см|м|тонн[а-я]*|тн|т|л|литр[а-я]*|в|v|вт|квт|кг|г|гр|ач|ah|бар|нм';
const SIZE_WITH_UNIT = new RegExp(
  `(?<![\\p{L}\\p{N}])(\\d+(?:[.,]\\d+)?)\\s*(?:${UNIT})(?![\\p{L}\\p{N}])`,
  'giu',
);
const THREAD_AND_LENGTH =
  /(?<![\p{L}\p{N}])([мm]\d+)\s+(\d{2,4})(?![\p{L}\p{N}.,/])/giu;

/**
 * The term as product names spell it: «м12 60» is М12х60, and a unit is not a
 * word to look for — «8 мм» stands in names as «8.0мм», «8х160» or «8 мм».
 */
export function normalizeSizes(term: string): string {
  return term
    .replace(SIZE_WITH_UNIT, '$1 ')
    .replace(THREAD_AND_LENGTH, '$1х$2')
    .trim();
}

const LOOKALIKE_CLASSES = [
  'aа',
  'bв',
  'eе',
  'kк',
  'mм',
  'hн',
  'oо',
  'pр',
  'cс',
  'tт',
  'yу',
  'xх×*',
];

/**
 * The words of a term and its sizes and designations apart, or null when it
 * has only one of the two. Full text sees «CNMG120408-BR» and «М8х10х100» as
 * one word each, so «пластина cnmg 120408» and «анкер 10х100» found nothing
 * by it; the sizes are looked for inside the name instead, as patterns that
 * read either alphabet («p120» — «Р120»).
 */
export function splitSizes(
  term: string,
): { words: string; patterns: string[] } | null {
  const tokens = term
    .toLowerCase()
    .split(/[\s;()]+/)
    .filter(Boolean);
  const isSize = (token: string) =>
    /\d/.test(token) && /^[\p{L}\p{N}.,×*/-]{3,}$/u.test(token);
  const sizes = tokens.filter(isSize);
  const words = tokens.filter((token) => !isSize(token)).join(' ');
  if (!sizes.length || !/\p{L}{3}/u.test(words)) return null;
  const patterns = sizes.map((size) =>
    [...size.replace(/^[.,]+|[.,]+$/g, '')]
      .map((char) => {
        if (char === '.' || char === ',') return '[.,]';
        const same = LOOKALIKE_CLASSES.find((set) => set.includes(char));
        return same ? `[${same}]` : char;
      })
      .join('')
      // «4х50» пишут и как «4.0х50».
      .replace(/^(\d+)(?=\[xх)/, '$1([.,]0)?'),
  );
  return { words, patterns };
}

/**
 * The `to_tsquery('russian', …)` text for a search term, or null when nothing
 * searchable is left. Only letters and digits reach the query — the operators
 * are ours — so a term can never be a tsquery syntax error.
 */
export function buildFtsQuery(
  term: string,
  /** Accepted groups beyond SEARCH_SYNONYMS (`cleanSynonymGroups`). */
  extra: string[][] = [],
): string | null {
  const prefixes = prefixesWith(extra);
  const words = term
    .toLowerCase()
    .replace(/ё/g, 'е')
    // Десятичный размер — одно слово: «8.5» по частям находил «8» и «5».
    .replace(/(?<![\p{L}\p{N}.,])(\d+)[.,](\d+)(?![\p{N}.,])/gu, ' $1.$2 ')
    .split(/[^\p{L}\p{N}.]+|\.(?!\d)|(?<!\d)\./u)
    // One letter is noise («м» of «м 10»); a lone digit is a size.
    .filter((word) => word.length >= 2 || /^\d$/.test(word))
    .slice(0, MAX_WORDS);
  if (!words.length) return null;
  return [...new Set(words)]
    .map((word) => {
      const options = wordGroup(word, prefixes).map((option) =>
        option.includes(' ')
          ? `(${option.replace(' ', ':* & ')}:*)`
          : `${option}:*`,
      );
      // «ER32-10» Postgres читает как «er32» и число −10; «8,5» — как два.
      if (/^\d+$/.test(word)) options.push(`'-${word}'`);
      const decimal = /^(\d+)\.(\d+)$/.exec(word);
      if (decimal) options.push(`(${decimal[1]} <-> ${decimal[2]}:*)`);
      return options.length > 1 ? `(${options.join(' | ')})` : options[0];
    })
    .join(' & ');
}

/** Артикул/модель: опечатки по имени здесь дают тысячи посторонних товаров. */
export function isCodeLikeTerm(term: string): boolean {
  return term.length >= 3 && !/\s/.test(term) && /\d/.test(term);
}

export function normalizeCode(term: string): string {
  return term.toLowerCase().replace(/[-\s/.]/g, '');
}
