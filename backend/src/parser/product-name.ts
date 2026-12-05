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
 * The name as we show it:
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
  const name = repairHomoglyphs(collapse(raw ?? ''));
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
