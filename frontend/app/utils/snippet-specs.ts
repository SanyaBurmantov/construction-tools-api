/**
 * The characteristics worth a place in a product's search snippet: what a
 * buyer chooses by («Мощность: 800 Вт», «Посадка: 1/2"»), not what identifies
 * or ships the item (brand, barcode, article, weight, country) — the API
 * already drops the supplier's paperwork (`publicSpecs`), not those.
 *
 * A characteristic the name already states adds nothing to the snippet, and a
 * long value is a paragraph, not a fact. Pure and import-free so `npm test`
 * can run it under plain Node.
 */
export type SnippetSpec = { name: string, value: string }

/**
 * Lower-cased name prefixes that never go into a snippet. Classified on 300
 * random cards (14.12, 339 distinct names): identity and shipping, then the
 * names that only restate the kind or the use («Назначение», «Тип»), the
 * part's colour or housing, and «Размеры ключей, мм» — 110 on 17 of 20 cards,
 * whatever the key.
 */
const NOT_FOR_SNIPPET = [
  'бренд', 'производитель', 'торговая марка', 'модель', 'артикул', 'код', 'штрих', 'ean',
  'страна', 'вес', 'масса', 'габарит', 'размеры', 'упаков', 'гарант', 'срок',
  'комплектац', 'в наборе', 'кейс', 'описание', 'особенност', 'примечание', 'способ',
  'условия', 'температура хранения', 'расчетный', 'схожий', 'тип упаковки', 'примерное количество',
  'назначение', 'предназначение', 'применение', 'область применения', 'совместимость',
  'цвет', 'материал корпуса', 'материал рукоят', 'материал колпачка', 'вид', 'форма',
  'конструкция', 'уход', 'рукоятки', 'наличие',
]

/** Names that are only rejected whole: «Тип головок» and «Тип ключей» stay. */
const NOT_FOR_SNIPPET_EXACT = new Set(['тип', 'пол'])

/** A feature flag says nothing on its own: «Подсветка: да». */
const FLAG_VALUE = /^(да|нет|есть|отсутствует|-)$/

const MAX_VALUE_LENGTH = 25

const normalize = (text: string) => text.toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim()

export function snippetSpecs(specs: SnippetSpec[] | null | undefined, productName: string, limit = 2): SnippetSpec[] {
  const name = normalize(productName)
  const picked: SnippetSpec[] = []
  for (const spec of specs ?? []) {
    const specName = normalize(spec.name ?? '')
    const value = (spec.value ?? '').trim()
    if (!specName || !value || value.length > MAX_VALUE_LENGTH) continue
    if (NOT_FOR_SNIPPET_EXACT.has(specName) || NOT_FOR_SNIPPET.some(prefix => specName.startsWith(prefix))) continue
    if (FLAG_VALUE.test(normalize(value).replace(/[.!]+$/, ''))) continue
    if (name.includes(normalize(value))) continue
    picked.push({ name: spec.name.trim(), value })
    if (picked.length >= limit) break
  }
  return picked
}
