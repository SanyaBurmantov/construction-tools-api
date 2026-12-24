const LATIN = "qwertyuiop[]asdfghjkl;'zxcvbnm,.`";
const RUSSIAN = 'йцукенгшщзхъфывапролджэячсмитьбюё';

/**
 * «jndthnrf» → «отвертка»: русское слово, набранное в латинской раскладке.
 * null, если это не похоже на забытую раскладку: есть русские буквы или в
 * запросе нет латинского слова хотя бы из четырёх букв (артикулы не трогаем).
 */
export function fromLatinLayout(term: string): string | null {
  if (/[а-яё]/i.test(term) || !/[a-z]{4}/i.test(term)) return null;
  return [...term.toLowerCase()]
    .map((char) => RUSSIAN[LATIN.indexOf(char)] ?? char)
    .join('');
}
