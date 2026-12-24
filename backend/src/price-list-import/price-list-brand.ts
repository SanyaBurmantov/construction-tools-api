/**
 * Убирает производителя из строк прайса: бренд нельзя показывать на сайте
 * (владелец, 2026-12-24: «в названии нельзя показывать бренд! Это важно»).
 *
 * Прайс пишет бренд как попало: в кавычках разных видов, в незакрытых, без
 * кавычек, с кириллической «М» в «ZITOМ», внутри скобок вместе с пояснением
 * («(копия SANDVIK серии 880)») — и в названиях разделов тоже.
 */

/** Бренды прайса от 21.12.2026. Новые дописывают в админке, без выкатки. */
export const PRICE_LIST_BRANDS = [
  'WOLFSTAR',
  'SDW TOOLS',
  'ACCKee',
  'JINGLU',
  'ZITOM',
  'Mgl-Acc',
  'PANDA CNC',
  'PANDA',
  'KEMAWA',
  'YTUM UNIVERSAL',
  'YTUM',
  'JSD',
  'AHNO',
  'ZENION',
  'BRIGHT-TOOLS',
  'ТОЧИНТЕХ',
  'LATUMA',
  'SANDVIK COROMANT',
  'SANDVIK',
  'COROMANT',
  'SANOU',
  'GUILIN MEASURING',
  'GUILIN',
  'SHAN',
];

/** Буквы, которые в латинице и кириллице выглядят одинаково. */
const LOOKALIKES = [
  'AА',
  'BВ',
  'CС',
  'EЕ',
  'HН',
  'KК',
  'MМ',
  'OО',
  'PР',
  'TТ',
  'XХ',
  'YУ',
];

const QUOTES = '"“”«»„‟';

function brandPattern(brand: string): string {
  return [...brand.trim()]
    .map((char) => {
      if (/[\s-]/.test(char)) return '[\\s-]*';
      const pair = LOOKALIKES.find((item) => item.includes(char.toUpperCase()));
      return pair ? `[${pair}]` : char.replace(/[^\p{L}\p{N}]/gu, '\\$&');
    })
    .join('');
}

/** Название без бренда. `brands` — дополнительные, из настроек. */
export function brandRemover(extraBrands: string[] = []) {
  // Длинные раньше: «PANDA CNC» целиком, а не «PANDA» с хвостом «CNC».
  const alternatives = [...PRICE_LIST_BRANDS, ...extraBrands]
    .filter((brand) => brand.trim())
    .sort((a, b) => b.length - a.length)
    .map(brandPattern)
    .join('|');
  const word = `(?<![\\p{L}\\p{N}])(?:${alternatives})(?![\\p{L}\\p{N}])`;
  const inBrackets = new RegExp(`\\([^()]*${word}[^()]*\\)`, 'giu');
  const quoted = new RegExp(`[${QUOTES}]*\\s*${word}\\s*[${QUOTES}]*`, 'giu');

  return (text: string): string =>
    text
      .replace(inBrackets, ' ')
      .replace(quoted, ' ')
      // Кавычка после цифры — дюймы (`1/2"`), остальные остались от бренда.
      .replace(new RegExp(`(?<!\\d\\s?)[${QUOTES}]`, 'gu'), ' ')
      .replace(/\(\s*\)/g, ' ')
      .replace(/\s+([,.;)])/g, '$1')
      .replace(/\s+/g, ' ')
      .replace(/^[\s,;.-]+|[\s,;-]+$/g, '')
      // Марку стали пишут то латиницей, то кириллицей; ищут кириллицей.
      .replace(
        /(?<![\p{L}\p{N}])[PР]6[MМ]5(?:[KК]5)?(?![\p{L}\p{N}])/gu,
        (steel) => (steel.length > 4 ? 'Р6М5К5' : 'Р6М5'),
      );
}

/** Слова, которые похожи на бренд, но им не являются (прайс 21.12.2026). */
const TECHNICAL_WORDS = new Set(
  `гост класс сож vhm упаковка ticn black oxide госреестр weldon brgm ylmd brhm
  tin bral unf hss-e sds-plus unc hss тст unс шцц tcap sbha шц-i hss-g alsitin iso
  altin удг шр шцр шцц-i расточной кобальт rdh din шцт-ii cdh alcrn чпу tsl шрц
  латинский русский тип hss-ex xomt псс шц-iii шцц-ii шгц поверкой шцт-i hsse ttfl
  sdc шц-ii шцк шцт-iii wce шрк шццт-iii crv спец hssco tdxu tap bap emrw twin turn
  gost пср усил ичц мкц ст-м ms-v nh-hp wcz шм-iii шм-ii-н улп шрк-i шцц-iii гмк гм
  ушс усп твердый sds bsp npt bspt bt-bt sk-sk км-км hsk шцт шццт`.split(/\s+/),
);

const normalizeWord = (word: string) =>
  word.toLowerCase().replace(/^-+|-+$/g, '');

function brandLikeWords(text: string): string[] {
  const words =
    text.match(
      /(?<![\p{L}\p{N}\-/.,°])\p{L}[\p{L}-]{2,}(?![\p{L}\p{N}°/])/gu,
    ) ?? [];
  return words.filter(
    (word, index) =>
      /[A-Za-z]/.test(word) || (index > 0 && /^\p{Lu}/u.test(word)),
  );
}

/**
 * Слова, похожие на незнакомый бренд: латиница или заглавная буква в середине
 * названия, которых нет ни среди технических, ни в уже опубликованных
 * названиях этого прайса. Их показывает предпросмотр: новый бренд должен
 * увидеть человек до публикации, а не покупатель после.
 */
export function unknownWords(
  names: string[],
  publishedNames: string[],
): Array<{ word: string; count: number; example: string }> {
  const known = new Set(TECHNICAL_WORDS);
  for (const name of publishedNames)
    for (const word of brandLikeWords(name)) known.add(normalizeWord(word));

  const found = new Map<
    string,
    { word: string; count: number; example: string }
  >();
  for (const name of names) {
    for (const word of brandLikeWords(name)) {
      const key = normalizeWord(word);
      if (known.has(key)) continue;
      const row = found.get(key) ?? { word, count: 0, example: name };
      row.count++;
      found.set(key, row);
    }
  }
  return [...found.values()].sort((a, b) => b.count - a.count);
}
