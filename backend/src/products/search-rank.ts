import { synonymOptions } from './search-fts';

/**
 * Orders search results the way a buyer reads them. The SQL finds the
 * candidates and scores the wording; here the name is read as a product:
 * is it the thing itself («Сверло 8 мм», not «бур (сверло)») and is it the
 * size that was asked («домкрат 3 т» is not a 30-tonne one). Pure.
 */
export type SearchRow = { id: string; name: string; score: number };

/** An article, a barcode or a model typed exactly: always first. */
const CODE_SCORE = 85;
/** From here on every word was found; below it the name merely looks alike. */
export const ALL_WORDS_SCORE = 50;
/** With this many good answers the poor ones are noise, not a fallback. */
const ENOUGH = 3;

type Quantity = { value: number; unit: string; first: boolean; glued: boolean };
type Size =
  | { kind: 'number'; value: number; unit: string }
  | { kind: 'code'; pattern: RegExp };
type Intent = {
  head: ((word: string) => boolean) | null;
  /** Beginnings of the other words: «внутренним» → «внутр», as names shorten. */
  details: string[][];
  sizes: Size[];
};

const LOOKALIKES: Record<string, string> = Object.fromEntries(
  [...'авекмнорстух'].map((letter, i) => [letter, 'abekmhopctyx'[i]]),
);

/** Suppliers mix alphabets («М12х60», «M12x60», «Р120»): one spelling for all. */
function fold(text: string): string {
  return text
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[авекмнорстух]/g, (letter) => LOOKALIKES[letter])
    .replace(/(\d)\s*[×*x]\s*(?=\d)/g, '$1x')
    .replace(/(\d),(?=\d)/g, '$1.');
}

// После fold(): мм → mm, т → t, В → b, кг → kг.
const UNITS: Array<[string, RegExp]> = [
  ['mm', /^mm$/],
  ['cm', /^cm$/],
  ['m', /^m(etp.*)?$/],
  ['t', /^t(h|ohh.*)?$/],
  ['л', /^л(itp.*)?$/],
  ['v', /^[bv](oльt.*)?$/],
  ['kw', /^(kbt|kw)$/],
  ['w', /^(bt|w)$/],
  ['kg', /^(kг|kg)$/],
  ['g', /^гp?$/],
  ['nm', /^(hm|nm)$/],
  ['bar', /^(бap|bar)$/],
];
const unitOf = (word: string | undefined) =>
  UNITS.find(([, pattern]) => pattern.test(word ?? ''))?.[0] ?? '';

const NUMBER =
  /(?<![a-zа-я\d.])(m)?(\d+(?:\.\d+)?)(?!\d|\.\d|\/\d)(?:\s*([a-zа-я]+))?/g;

/** Every number of a name; long ones are articles and say nothing of size. */
function quantities(folded: string): Quantity[] {
  const found: Quantity[] = [];
  // «6х60х100» — три числа: разделитель размеров не должен их склеить.
  const text = folded.replace(/(\d)x(?=\d)/g, '$1 ; ');
  for (const match of text.matchAll(NUMBER)) {
    if (match[2].length > 5) continue;
    found.push({
      value: Number(match[2]),
      unit: match[1] ? '' : unitOf(match[3]),
      first: !found.some((q) => !q.glued),
      glued: /[-/]/.test(text[match.index - 1] ?? ''),
    });
  }
  return found;
}

const escapeRegExp = (text: string) =>
  text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

/** «4х50» is also written «4.0х50». */
const sizePattern = (word: string) =>
  escapeRegExp(word).replace(/(?<![\d.])(\d+)(?=x|$)/g, '$1(?:\\.0)?');

function parseSizes(term: string): Size[] {
  const words = fold(term)
    .split(/[\s,;()]+/)
    .filter(Boolean);
  const sizes: Size[] = [];
  words.forEach((word, i) => {
    const plain = /^(\d+(?:\.\d+)?)([a-zа-я]*)$/.exec(word);
    if (plain && (!plain[2] || unitOf(plain[2]))) {
      sizes.push({
        kind: 'number',
        value: Number(plain[1]),
        unit: unitOf(plain[2] || words[i + 1]),
      });
    } else if (/\d/.test(word)) {
      sizes.push({
        kind: 'code',
        // «10х100» — и внутри «М8х10х100», но «м12» — не «м120».
        pattern: new RegExp(
          `(?<![a-zа-я\\d.]|\\d/)(?:m?\\d+(?:\\.\\d+)?x)*${sizePattern(word)}(?!\\d|\\.\\d|/\\d)`,
        ),
      });
    }
  });
  return sizes;
}

const ADJECTIVE = /(ый|ий|ой|ая|яя|ое|ее|ые|[^н]ие|ых|их)$/;
const NOT_THE_PRODUCT = /^(для|под|от|без|при|или|мм|шт)$/;

/** «головок», «головки», «головка» → one stem. */
function stem(word: string): string {
  return word
    .replace(/(ами|ями|ов|ев|ам|ям|а|я|ы|и|у|ю|о|е|ь)$/, '')
    .replace(/([^аеиоуыэюя])[ое]([^аеиоуыэюя])$/, '$1$2');
}

function nouns(text: string): string[] {
  const found: string[] = [];
  for (const word of text
    .toLowerCase()
    .replace(/ё/g, 'е')
    .split(/[\s\-,.()/]+/)) {
    // «Патрон для дрели» — патрон: after a preposition comes something else.
    if (/^(для|под|от|к|с|на|из|в|по|без|при)$/.test(word)) {
      if (found.length) break;
      continue;
    }
    if (!/^[а-я]{3,}$/.test(word)) continue;
    if (NOT_THE_PRODUCT.test(word) || ADJECTIVE.test(word)) continue;
    found.push(word);
  }
  return found;
}

function parseIntent(term: string, synonyms: string[][]): Intent {
  const [head] = nouns(term);
  const details = term
    .toLowerCase()
    .replace(/ё/g, 'е')
    .split(/[^а-я]+/)
    .filter((word) => word.length > 3 && word !== head)
    .map((word) =>
      synonymOptions(word, synonyms).map((option) => option.slice(0, 5)),
    );
  if (!head) return { head: null, details, sizes: parseSizes(term) };
  const headStem = stem(head);
  const options = synonymOptions(head, synonyms).filter((o) => o !== head);
  return {
    head: (word) =>
      stem(word) === headStem || options.some((o) => word.startsWith(o)),
    details,
    sizes: parseSizes(term),
  };
}

function headFit(intent: Intent, name: string): number {
  if (!intent.head) return 0;
  const at = nouns(name).slice(0, 4).findIndex(intent.head);
  if (at < 0) return 0;
  return at === 0 ? 1 : 0.6;
}

function sizeFit(size: Size, folded: string, numbers: Quantity[]): number {
  if (size.kind === 'code') return size.pattern.test(folded) ? 1 : 0;
  let best = 0;
  for (const q of numbers) {
    if (q.value !== size.value) continue;
    let fit = q.first ? 1 : 0.7;
    if (q.glued) fit = 0.3;
    else if (size.unit && q.unit !== size.unit) {
      // «8 мм» и «8х100»: у размера единицу часто не пишут. «3 т» и «3 м» — нет.
      fit = size.unit === 'mm' && !q.unit ? fit - 0.1 : 0.2;
    }
    best = Math.max(best, fit);
  }
  return best;
}

/**
 * The product and its size alone — what to look for when nothing has every
 * word: «саморез 5х80 нержавеющий» → «саморез 5х80». Null when the term has no
 * more than that to begin with.
 */
export function withoutDetails(term: string): string | null {
  const [head] = nouns(term);
  const sizes = term.split(/\s+/).filter((word) => /\d/.test(word));
  if (!head || !sizes.length) return null;
  const short = [head, ...sizes].join(' ');
  return short.length < term.trim().toLowerCase().length ? short : null;
}

/**
 * Candidates in the order a buyer expects. Poor matches (another size, only a
 * similar word) stay while there is little else to show, and go once there are
 * enough good ones.
 */
export function rankByFit(
  term: string,
  rows: SearchRow[],
  synonyms: string[][] = [],
): string[] {
  const intent = parseIntent(term, synonyms);
  const scored = rows.map((row, index) => {
    const folded = fold(row.name);
    const numbers = intent.sizes.length ? quantities(folded) : [];
    const sizes = intent.sizes.map((size) => sizeFit(size, folded, numbers));
    const isCode = row.score >= CODE_SCORE;
    const allWords = row.score >= ALL_WORDS_SCORE;
    const head = headFit(intent, row.name);
    const lower = row.name.toLowerCase();
    const details = intent.details.filter((options) =>
      options.some((option) => lower.includes(option)),
    ).length;
    // «Станок 350 Вт» is no answer to «диск пильный 350»: a look-alike's size
    // counts only when it is the product that was asked for.
    const sized = sizes.length && (allWords || head > 0 || !intent.head);
    return {
      id: row.id,
      index,
      tier: isCode ? 2 : allWords ? 1 : 0,
      good: isCode || (allWords && sizes.every((fit) => fit > 0)),
      fit:
        head +
        (details ? (details / intent.details.length) * 0.5 : 0) +
        (sized ? (sizes.reduce((a, b) => a + b, 0) / sizes.length) * 1.5 : 0),
    };
  });
  const good = scored.filter((row) => row.good);
  const strong = scored.filter((row) => row.tier > 0);
  const kept =
    good.length >= ENOUGH ? good : strong.length >= ENOUGH ? strong : scored;
  return kept
    .sort((a, b) => b.tier - a.tier || b.fit - a.fit || a.index - b.index)
    .map((row) => row.id);
}
