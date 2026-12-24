import { normalizeCode } from '../products/search-fts';

/** Размеры и номера стандартов похожи на артикул, но ими не являются. */
const NOT_A_CODE =
  /^(?:[мm]?\d+(?:[.,]\d+)?[xх×*]\d.*|\d{3,5}-\d{2,4}|\d+(?:[.,]\d+)?[\p{L}°%"']{1,4})$/iu;

/**
 * Возможные артикулы в строке заявки — «Бита Ombra 571207 H7» → 571207. Строка
 * из одного слова — артикул целиком, даже короткий; внутри названия короткое
 * число — скорее размер или мощность.
 */
export function listCodes(code: string | undefined, name: string): string[] {
  if (code?.trim()) return [normalizeCode(code.trim())];
  const words = name.trim().split(/\s+/);
  if (words.length === 1) return words[0] ? [normalizeCode(words[0])] : [];
  const found = words
    .map((word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter((word) => /\d/.test(word) && !NOT_A_CODE.test(word))
    .map(normalizeCode)
    .filter((word) => word.length >= (/^\d+$/.test(word) ? 6 : 5));
  return [...new Set(found)].slice(0, 5);
}
