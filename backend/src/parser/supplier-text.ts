/**
 * Strips a supplier's own storefront boilerplate out of product text.
 *
 * dukon.by publishes, as the meta description of every product, «Купить <name>
 * в Минске с гарантией и доставкой. Лучшие цены от ведущих производителей ➢
 * Звоните, наши специалисты ответят на все интересующие вопросы ☎ +375 (29)
 * 668-00-11», and its <title> ends in «купить в Минске». Copied as-is that put
 * a competitor's phone number and the wrong city on our product pages, in
 * their meta description and in the JSON-LD.
 *
 * Deliberately conservative: text with none of the markers below is returned
 * untouched (whitespace and line breaks included), and what is removed is a
 * whole *marketing* sentence or a phone number — never a word out of a
 * technical sentence. «гарантирует высокую прочность» stays; «в Минске» on its
 * own stays; only «купить/заказать … в Минске», «с гарантией и доставкой»,
 * «Звоните…», «Лучшие цены…» and phone numbers go.
 *
 * Pure and dependency-free: used at import (ProductIdentityService) and by the
 * backfill of rows imported before a rule existed (ProductTextCleanupService,
 * once per `SUPPLIER_TEXT_RULE_VERSION`).
 */

import { normalizeProductName, type ProductNameContext } from './product-name';

/** A Belarusian phone: +375 (29) 668-00-11, 375 29 6680011, 8 (029) 668-00-11. */
const PHONE_SOURCE =
  '(?<![\\d+])(?:\\+\\s?375|375(?=[\\s(-]))[\\s\\-()]*\\d{2}[\\s\\-()]*\\d{3}[\\s-]?\\d{2}[\\s-]?\\d{2}(?!\\d)' +
  '|(?<!\\d)8\\s*\\(0\\d{2}\\)\\s*\\d{3}[\\s-]?\\d{2}[\\s-]?\\d{2}(?!\\d)';

/** The number together with a «тел.:» / «☎» in front of it. */
const PHONE = new RegExp(
  `(?:(?<!\\p{L})тел(?:ефон)?\\.?\\s*:?\\s*)?[☎📞]?\\s*(?:${PHONE_SOURCE})`,
  'giu',
);

const CTA_GLYPHS = /[☎➢📞►✔✅]/gu;

/** Cities a supplier advertises itself in. Our shop is elsewhere (Витебск). */
const SUPPLIER_CITY =
  /(?<!\p{L})в\s+(?:г\.\s*)?(?:Минске|Мниске|Беларуси)(?!\p{L})/iu;

const BUY =
  /(?<!\p{L})(?:купить|заказать|приобрести|покупайте|закажите)(?!\p{L})/iu;

/**
 * A link in the product text. GEPARD's vacuum-cleaner bags carry «Сайт для
 * подбора нужного мешка: https://podborka.online/…» — the supplier's own
 * helper site on our card (2 of 100 random cards, 2026-12-06). Nothing we
 * write has a link, and the storefront renders text as plain text, so the
 * address is noise at best and an invitation to leave at worst.
 */
const LINK_SOURCE = '(?:https?://|(?<!\\p{L})www\\.)\\S+';
const LINK = new RegExp(LINK_SOURCE, 'giu');
/** The same pattern for a test: a global regex would carry `lastIndex`. */
const HAS_LINK = new RegExp(LINK_SOURCE, 'iu');

/** Letters and digits left in a sentence once its links are gone. */
function contentLength(sentence: string): number {
  return (sentence.replace(LINK, '').match(/[\p{L}\d]/gu) ?? []).length;
}

const MARKETING_SENTENCE: RegExp[] = [
  /(?<!\p{L})(?:По)?звоните(?!\p{L})/iu,
  /(?<!\p{L})лучшие\s+цены(?!\p{L})/iu,
  /наши\s+(?:специалисты|менеджеры|консультанты)\s+ответят/iu,
  /(?<!\p{L})с\s+гарантией\s+и\s+доставкой(?!\p{L})/iu,
];

/** Cheap gate: nothing here means the text is returned byte-for-byte. */
const ANY_MARKER =
  /[☎➢📞]|\+\s?375|(?<!\d)375[\s(-]\d|(?<!\d)8\s*\(0\d{2}\)|звоните|лучшие\s+цены|с\s+гарантией\s+и\s+доставкой|в\s+(?:г\.\s*)?(?:минске|мниске|беларуси)|https?:\/\/|(?<!\p{L})www\./iu;

/**
 * Splits before a capitalised word that follows sentence punctuation, and
 * before a CTA glyph. A period inside a size («d4.5 мм») or an abbreviation
 * followed by lower case («15 пр. ударных») is not a boundary.
 */
const BOUNDARY = /((?<=[.!?])\s+(?=[\p{Lu}\d«"])|\s*(?=[☎➢📞]))/u;

const HAS_CONTENT = /[\p{L}\d]/u;

/**
 * The supplier's tab labels scraped in front of the text: tools.by gives
 * «Файлы BULL Электроинструмент Описание: BULL DG 2240 — это…» (the «Файлы»
 * tab, the brand and category chips, the «Описание» tab), tools.by and dukon
 * start with «Описание:» / «Описание » / «ОписаниеРама…». Only a heading is
 * removed: «Описание товара …» (lower-case word after it) is a sentence.
 *
 * The chip row comes without the «Файлы» tab too — «GEPARD Оснастка к
 * электроинструменту Описание: …», «BYLECTRICA Электроустановочные изделия
 * Описание: …» (2026-12-06) — so any short prefix **without sentence
 * punctuation** in front of the heading goes with it; a real sentence
 * mentioning «Описание:» further on keeps its own full stop and stays.
 */
const TAB_HEADERS =
  /^\s*(?:[^.!?:;\n]{0,120}?\s)?Описание(?:\s*:\s*|\s+(?=[\p{Lu}\d«"])|(?=[\p{Lu}]))/u;

/** Only tab labels, no text at all: «Файлы STARTUL Ручной инструмент». */
const LABELS_ONLY = /^\s*Файлы\s[^.!?\n]{0,120}$/u;

/**
 * «Описаниевыпускаются по ГОСТ…» — the heading glued to the text. A glued
 * lower-case letter cannot start a word after «Описание», except the
 * instrumental «Описанием», which is left alone.
 */
const GLUED_HEADER = /^\s*Описание(?=[а-яё])(?!м)/u;

export function stripTabHeaders(text: string): string {
  if (LABELS_ONLY.test(text)) return '';
  // tools.by sometimes repeats the label: «… Описание Описание: Алмазный…».
  let current = text;
  for (let i = 0; i < 3; i++) {
    const next = current.replace(TAB_HEADERS, '').replace(GLUED_HEADER, '');
    if (next === current) break;
    current = next;
  }
  return current;
}

/**
 * dukon.by prints a PHP `var_dump` of its catalogue record into the product
 * page — «Подробная информация array(2) { [0]=> array(95) { ["ID"]=> int(…)
 * ["CODE"]=> string(35) "…" … } }» — up to 2.5 MB in front of the real text,
 * and ~1 500 of our cards showed it (found 2026-11-06). The dump is cut by
 * its own grammar: braces count depth, and a `string(N) "…"` is skipped by
 * its byte length, so braces or quotes inside a value cannot end it early.
 * An unbalanced dump is cut up to its last closing brace, or to the end
 * when it has none.
 */
const DUMP_START = /(?:Подробная информация\s*)?array\(\d+\)\s*\{/u;

function dumpEnd(bytes: Buffer, open: number): number | null {
  let depth = 0;
  let i = open;
  const STRING = Buffer.from('string(');
  while (i < bytes.length) {
    if (bytes[i] === 0x73 && bytes.subarray(i, i + 7).equals(STRING)) {
      let j = i + 7;
      let length = 0;
      while (j < bytes.length && bytes[j] >= 0x30 && bytes[j] <= 0x39) {
        length = length * 10 + (bytes[j] - 0x30);
        j++;
      }
      // `string(N) "` … N bytes … `"`
      if (bytes[j] === 0x29 && bytes[j + 1] === 0x20 && bytes[j + 2] === 0x22) {
        i = j + 3 + length + 1;
        continue;
      }
    }
    if (bytes[i] === 0x7b) depth++;
    else if (bytes[i] === 0x7d && --depth === 0) return i + 1;
    i++;
  }
  return null;
}

export function stripVarDump(text: string): string {
  if (!text.includes('=>')) return text;
  let current = text;
  for (let guard = 0; guard < 20; guard++) {
    const match = DUMP_START.exec(current);
    if (!match) break;
    const before = current.slice(0, match.index);
    const bytes = Buffer.from(current, 'utf8');
    const openChar = match.index + match[0].length - 1;
    const openByte = Buffer.byteLength(current.slice(0, openChar), 'utf8');
    const endByte = dumpEnd(bytes, openByte);
    // Unbalanced: a dump cut short (the short description is the start of
    // the full one) has nothing worth keeping after it.
    const lastBrace = current.lastIndexOf('}');
    const after =
      endByte !== null
        ? bytes.subarray(endByte).toString('utf8')
        : lastBrace > match.index
          ? current.slice(lastBrace + 1)
          : '';
    current = `${before.trimEnd()} ${after.trimStart()}`.trim();
  }
  return current;
}

/**
 * Bump when a rule in this file changes what `cleanProductTexts` returns:
 * `ProductTextCleanupService` then re-reads every product once under the new
 * rules (its cursor key carries this number), so cards saved before the rule
 * are fixed without a re-parse — the suppliers that ban us may never re-parse
 * them. 2 — `collapseRepeatedText` (2026-11-12); 3 — `normalizeProductName`
 * (2026-12-04); 4 — `repairHomoglyphs` (2026-12-05); 5 — a SEO field that only
 * repeats the card is cleared, two glued sentences get their space back, a
 * chip row in front of «Описание:» goes with it, a link in the text goes, and
 * a description that is only the name is cleared (2026-12-06). 6 — a name's
 * price-list abbreviations are spelled out, «в чем.» → «в чемодане»,
 * «Аккум.» → «Аккумуляторная» (`expandAbbreviations`, 2026-12-15).
 */
export const SUPPLIER_TEXT_RULE_VERSION = 7;

/**
 * Smallest repeated block that is collapsed, in non-space characters. A
 * shorter repeat is more likely meant («Да Да», «— —», two equal rows of a
 * spec table); the copies seen in production are 300–1 900 characters.
 */
export const MIN_REPEAT_BLOCK = 80;

const SPACE = /\s/u;

/** `text` up to and including its `count`-th non-space character. */
function cutAfterNonSpace(text: string, count: number): string {
  let seen = 0;
  for (let i = 0; i < text.length; i++) {
    if (SPACE.test(text[i])) continue;
    if (++seen === count) return text.slice(0, i + 1);
  }
  return text;
}

/** The whole text is one block repeated N ≥ 2 times → the first copy. */
function collapseWholeRepeat(text: string): string {
  const compact = text.replace(/\s+/gu, '');
  const length = compact.length;
  for (let block = MIN_REPEAT_BLOCK; block * 2 <= length; block++) {
    if (length % block !== 0) continue;
    if (!compact.startsWith(compact.slice(0, block), block)) continue;
    if (compact.slice(0, block).repeat(length / block) !== compact) continue;
    return cutAfterNonSpace(text, block);
  }
  return text;
}

/** A paragraph equal to the one right before it is dropped. */
function collapseRepeatedParagraphs(text: string): string {
  if (!text.includes('\n')) return text;
  // split() with a capture group alternates [paragraph, break, paragraph, …].
  const parts = text.split(/(\s*\n\s*)/u);
  const kept: string[] = [];
  let previous = '';
  for (let i = 0; i < parts.length; i += 2) {
    const key = parts[i].replace(/\s+/gu, '');
    if (key.length >= MIN_REPEAT_BLOCK && key === previous) continue;
    if (kept.length) kept.push(parts[i - 1]);
    kept.push(parts[i]);
    if (key) previous = key;
  }
  return kept.join('');
}

/**
 * Text the supplier repeats back to back. dukon.by renders the description
 * once per trade offer (1 л, 5 л, 20 кг — all but the first hidden), and the
 * parser read them all: «Бесконтактный автошампунь Complex Miracle» showed the
 * same 1 187 characters four times (2026-11-12). Two shapes are collapsed:
 * the whole text being one block × N (copies may differ in whitespace), and
 * a paragraph equal to the one before it. Blocks shorter than
 * `MIN_REPEAT_BLOCK` are left alone, and so is text that only *partly*
 * repeats — two offers with different texts are not a duplicate.
 */
export function collapseRepeatedText(text: string): string {
  return collapseRepeatedParagraphs(collapseWholeRepeat(text));
}

const LINK_SENTENCE_MAX_CONTENT = 40;

function isMarketing(sentence: string) {
  if (MARKETING_SENTENCE.some((re) => re.test(sentence))) return true;
  // A sentence that is mostly a link says nothing without it («Сайт для
  // подбора нужного мешка: https://…»); a long one keeps its facts and only
  // loses the address below.
  if (
    HAS_LINK.test(sentence) &&
    contentLength(sentence) < LINK_SENTENCE_MAX_CONTENT
  )
    return true;
  return BUY.test(sentence) && SUPPLIER_CITY.test(sentence);
}

/**
 * Removes supplier marketing sentences and phone numbers. Returns '' when
 * nothing of substance is left (the whole field was boilerplate).
 */
export function sanitizeSupplierText(text: string | null | undefined): string {
  if (!text) return '';
  text = stripVarDump(text);
  text = spaceAfterGluedSentence(collapseRepeatedText(stripTabHeaders(text)));
  if (!ANY_MARKER.test(text)) return text;

  const parts = text.split(BOUNDARY);
  const kept: string[] = [];
  // split() with a capture group alternates [piece, separator, piece, …].
  for (let i = 0; i < parts.length; i += 2) {
    const separator = i > 0 ? parts[i - 1] : '';
    let piece = parts[i];
    if (isMarketing(piece)) continue;

    piece = piece
      .replace(PHONE, '')
      .replace(LINK, '')
      .replace(CTA_GLYPHS, '')
      .replace(/[ \t]{2,}/g, ' ')
      .replace(/\s+([,.;:!?])/g, '$1')
      .replace(/[\s,;:–—-]+$/u, '');
    if (!HAS_CONTENT.test(piece)) continue;

    kept.push(kept.length ? separator || ' ' : '', piece);
  }

  // Copies that differed only by the boilerplate are equal now.
  return collapseRepeatedText(kept.join('').trim());
}

/**
 * Two sentences the supplier glued together get their space back:
 * «…именуют пистонами.Их задача…», «Производитель:RUPES». Seven of 100 random
 * published cards read like that on 2026-12-06, and the storefront shows the
 * text as it is stored.
 *
 * Conservative on purpose — two lowercase letters before the mark and a
 * capital letter right after it — so «т.д.», «рис.1», «4.0 TFSI», an initial
 * and a domain are left alone.
 */
const GLUED_SENTENCE = /(\p{Ll}{2})([.;:,])(\p{Lu})/gu;

export function spaceAfterGluedSentence(text: string): string {
  return text.replace(GLUED_SENTENCE, '$1$2 $3');
}

const TITLE_TAIL =
  /\s*[,–—|-]?\s*(?:купить|заказать)\s+(?:в\s+(?:г\.\s*)?(?:Минске|Мниске|Беларуси)|недорого)(?:\s+(?:с\s+гарантией|с\s+доставкой|недорого)[\p{L}\s]*)?\s*$/iu;

/**
 * A supplier SEO title: «<name> купить в Минске». Returns the title with the
 * tail removed, or '' if it was only the tail.
 */
export function sanitizeSupplierTitle(
  title: string | null | undefined,
): string {
  if (!title) return '';
  return title.replace(TITLE_TAIL, '').replace(PHONE, '').trim();
}

/** Cut at a word boundary so a description never ends «в трудно». */
export function truncateAtWord(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  const head = space > max * 0.6 ? cut.slice(0, space) : cut;
  return `${head.replace(/[\s,;:–—-]+$/u, '')}…`;
}

export type ProductTextFields = {
  name?: string | null;
  descriptionShort?: string | null;
  descriptionFull?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
};

const SHORT_MAX = 240;

/**
 * What `cleanProductTexts` returns. A text field may be cleared (`null`); the
 * name is only ever replaced by another name — a product without one is not a
 * card we can show.
 */
export type ProductTextPatch = Partial<
  Record<Exclude<keyof ProductTextFields, 'name'>, string | null>
> & { name?: string };

/**
 * Cleans a product's name and its four text fields and returns **only the
 * ones that changed**, so it can be spread into an update without touching
 * the rest.
 *
 * When a field was nothing but boilerplate it falls back the way the parsers
 * build it: short ← start of the full description. A SEO field has nowhere to
 * fall back to — a title or a description repeating the card is cleared (see
 * `repeatsCard` at the end). A field that was absent stays absent.
 */
export function cleanProductTexts(
  fields: ProductTextFields,
  /** What a label-only name can be rebuilt from — see `product-name.ts`. */
  context: ProductNameContext = {},
): ProductTextPatch {
  const patch: ProductTextPatch = {};
  const given = typeof fields.name === 'string' ? fields.name.trim() : '';
  // A supplier's trade-offer label is not the name of the product; the rule
  // leaves every ordinary name as it is.
  const name =
    given && !context.keepName ? normalizeProductName(given, context) : given;
  if (given && name && name !== fields.name) patch.name = name;

  const full =
    typeof fields.descriptionFull === 'string'
      ? sanitizeSupplierText(fields.descriptionFull)
      : undefined;
  if (full !== undefined && full !== fields.descriptionFull)
    patch.descriptionFull = full || null;

  // The parsers cut the short text from the full one; a full text that was
  // repeated (or otherwise cleaned) gives the short one a new start.
  const fullChanged = full !== undefined && full !== fields.descriptionFull;
  const cutFromFull = (value: string | null | undefined) =>
    fullChanged &&
    typeof value === 'string' &&
    value === truncateAtWord(fields.descriptionFull as string, SHORT_MAX);

  let short: string | undefined;
  if (typeof fields.descriptionShort === 'string') {
    short = cutFromFull(fields.descriptionShort)
      ? truncateAtWord(full ?? '', SHORT_MAX)
      : sanitizeSupplierText(fields.descriptionShort);
    if (short !== fields.descriptionShort) {
      if (!short && full) short = truncateAtWord(full, SHORT_MAX);
      patch.descriptionShort = short || null;
    }
  }

  if (typeof fields.seoDescription === 'string') {
    // dukon falls back to the short text for the SEO description.
    const seo =
      fields.seoDescription === fields.descriptionShort &&
      cutFromFull(fields.descriptionShort)
        ? (short ?? '')
        : sanitizeSupplierText(fields.seoDescription);
    // No fallback to the card's own texts: that chain is what filled the
    // column with a copy of the description on 78 of 100 random cards.
    if (seo !== fields.seoDescription) patch.seoDescription = seo || null;
  }

  if (typeof fields.seoTitle === 'string') {
    const title = sanitizeSupplierTitle(fields.seoTitle);
    // «Головку торцевую ударную X купить в Минске» is in the accusative for the
    // dropped verb — the product name reads better than what is left.
    if (title !== fields.seoTitle) patch.seoTitle = title || null;
    // A title that was the name before it was repaired — a card titled
    // `(1/2", 24 мм, L=38 мм)` kept that in the admin — says nothing about
    // the product either.
    else if (patch.name && fields.seoTitle === given) patch.seoTitle = null;
  }

  // **A SEO field that only repeats the card counts as empty — so it is
  // stored empty.** The storefront never renders such a value (a stored SEO
  // text reaches a public payload only when we wrote it, `OWN_SEO_FIELDS` in
  // `products.service.ts`), but the admin showed the field as filled and
  // every AI task's «пустое поле» filter — `missing: 'seoTitle'`, which is
  // `null | ''` — skipped the card, so the cards that need a title were the
  // ones no task could select. Measured on 100 random published cards in
  // stock (2026-12-06): 84 stored their own name as the `seoTitle`, 78 a copy
  // of the supplier description as the `seoDescription`.
  const settledText = (key: 'seoTitle' | 'seoDescription') =>
    key in patch ? patch[key] : fields[key];
  const finalName = patch.name ?? given;
  const finalShort =
    'descriptionShort' in patch
      ? patch.descriptionShort
      : fields.descriptionShort;
  const finalFull =
    'descriptionFull' in patch ? patch.descriptionFull : fields.descriptionFull;

  // A description that is the name again — «Ремкомплект для трещотки 2760 (32
  // зубца), до 2020г. KING TONY 2760DK» as the whole «Описание», or «Купить »
  // plus the name as the short text — is not a description. It also counted as
  // one: `ListingRankService` gives a card with a description a point, so such
  // cards stood in front of the ones with real text in the default order.
  for (const key of ['descriptionShort', 'descriptionFull'] as const) {
    const value = key in patch ? patch[key] : fields[key];
    if (saysOnlyTheName(value, finalName)) patch[key] = null;
  }

  const seoTitleNow = settledText('seoTitle');
  if (repeatsCard(seoTitleNow, [finalName])) patch.seoTitle = null;
  const seoDescriptionNow = settledText('seoDescription');
  if (repeatsCard(seoDescriptionNow, [finalName, finalShort, finalFull]))
    patch.seoDescription = null;

  return patch;
}

/**
 * Whether a description says nothing but the product's name — the name
 * itself, or the start of it: the supplier's page titles the card «Купить
 * Ремкомплект для трещотки 2760 (32 зубца), до 2020г.» while the name carries
 * the brand and the article after that. A real description may *begin* with
 * the name, which is the other way round and left alone.
 */
const NAME_ONLY_MIN = 8;

function saysOnlyTheName(
  value: string | null | undefined,
  name: string,
): boolean {
  if (typeof value !== 'string' || !name) return false;
  const text = foldText(value)
    .replace(/^(?:купить|заказать|приобрести)\s+/u, '')
    .replace(/[.!]$/u, '');
  if (text.length < NAME_ONLY_MIN) return false;
  return foldText(name).replace(/[.!]$/u, '').startsWith(text);
}

/** Case-, «ё»- and whitespace-insensitive comparison of two stored texts. */
function foldText(value: string): string {
  return value.replace(/\s+/gu, ' ').trim().toLowerCase().replace(/ё/gu, 'е');
}

/**
 * Whether a SEO text says nothing the card does not: it equals the name, the
 * short or the full description — or is one of them cut short, which is how
 * the parsers built it («…» tail included).
 */
function repeatsCard(
  value: string | null | undefined,
  cardTexts: (string | null | undefined)[],
): boolean {
  if (typeof value !== 'string') return false;
  const seo = foldText(value).replace(/…$/u, '').trim();
  if (!seo) return false;
  return cardTexts.some((text) => {
    if (typeof text !== 'string') return false;
    const own = foldText(text);
    return own.length > 0 && own.startsWith(seo);
  });
}
