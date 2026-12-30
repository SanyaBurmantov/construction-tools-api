/**
 * Сверка крепежа с запросом: искали «болт М12х60 8.8», а в выдаче следом идут
 * 10.9 и М12х65 — разница в одной цифре длинного названия. Без импортов —
 * тесты гоняются на голом Node.
 */
export type RequestCheck = { label: string, state: 'ok' | 'differs' | 'unknown' }

const FASTENER = /болт|винт|гайк|шайб|шпильк/
const THREAD = /(?<![а-я\d])м\s?(\d{1,2}(?:\.5)?)(?:\s?х\s?(\d+(?:\.\d+)?))?(?:\s?х\s?(\d+(?:\.\d+)?))?/
const CLASS = /кл\.?\s?пр\.?\s?(\d+(?:\.\d)?)|класс\S*\s(?:прочности\s)?(\d+(?:\.\d)?)|(?<![\d.х])((?:3|4|5)\.6|(?:4|5|6|8|9)\.8|(?:10|12)\.9)(?![\d.])/
const STANDARD = /(din|гост|iso)\s?(?:р\s)?(\d+)/g

/** Поставщик пишет «М12х60» кириллицей, снабженец — как получится. */
const fold = (text: string) => text.toLowerCase()
  .replaceAll('ё', 'е').replaceAll(',', '.').replaceAll('исо', 'iso')
  .replace(/[x×*]/g, 'х').replace(/m(?=\s?\d)/g, 'м').replace(/a(?=[24](?!\d))/g, 'а')

function read(text: string) {
  const [, diameter, second, third] = THREAD.exec(text) ?? []
  // «М12х1.25х60», «М10х1»: короче 4 мм болтов нет — это шаг.
  const isPitch = Boolean(second) && (Boolean(third) || Number(second) < 4)
  const strength = CLASS.exec(text)
  return {
    diameter,
    pitch: isPitch ? second : undefined,
    length: isPitch ? third : second,
    strength: strength?.slice(1).find(Boolean)?.replace(/\.0$/, ''),
    standards: [...text.matchAll(STANDARD)].map(([, kind, number]) => `${kind!.toUpperCase()} ${number}`),
    stainless: /нерж|(?<![а-я\d])а[24](?!\d)/.test(text),
  }
}

/** Пусто — сверять нечего: не крепёж, одно слово в запросе или размера нет в названии. */
export function checkRequest(request: string, name: string): RequestCheck[] {
  const query = fold(request)
  if (!FASTENER.test(query)) return []
  const asked = read(query)
  const found = read(fold(name))
  if (!asked.diameter || !found.diameter) return []

  const checks: RequestCheck[] = []
  function compare(wanted: string | undefined, actual: string | undefined, label: (value: string) => string, missing: string) {
    if (!wanted) return
    checks.push(actual
      ? { label: label(actual), state: Number(actual) === Number(wanted) ? 'ok' : 'differs' }
      : { label: missing, state: 'unknown' })
  }
  compare(asked.diameter, found.diameter, value => `М${value.replace('.', ',')}`, '')
  compare(asked.pitch, found.pitch, value => `шаг ${value.replace('.', ',')}`, 'шаг не указан')
  compare(asked.length, found.length, value => `${value.replace('.', ',')} мм`, 'длина не указана')
  compare(asked.strength, found.strength, value => `класс ${value}`, 'класс не указан')
  const [standard] = asked.standards
  if (standard) {
    const matches = found.standards.includes(standard)
    checks.push(found.standards.length
      ? { label: matches ? standard : found.standards[0]!, state: matches ? 'ok' : 'differs' }
      : { label: 'стандарт не указан', state: 'unknown' })
  }
  if (asked.stainless) {
    checks.push(found.stainless ? { label: 'нержавейка', state: 'ok' } : { label: 'не нержавейка', state: 'differs' })
  }
  return checks.length > 1 ? checks : []
}

/** «класс 10.9, 65 мм» — одной строкой в списке выбора. */
export const differences = (request: string, name: string) =>
  checkRequest(request, name).filter(check => check.state === 'differs').map(check => check.label).join(', ')
