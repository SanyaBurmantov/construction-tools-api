// Matches the API's specs parameter (backend/src/products/spec-filter.ts).
// The ! prefix makes percent escapes inside values unambiguous in saved URLs.
const ESCAPED_VALUES_PREFIX = '!'

export function parseSpecFilters(raw: string): Record<string, string[]> {
  const escaped = raw.startsWith(ESCAPED_VALUES_PREFIX)
  const body = escaped ? raw.slice(ESCAPED_VALUES_PREFIX.length) : raw
  const result: Record<string, string[]> = {}

  for (const chunk of body.split(';')) {
    const separator = chunk.indexOf(':')
    if (separator <= 0) continue
    const id = chunk.slice(0, separator).trim()
    const values = chunk.slice(separator + 1).split(',')
      .map(value => value.trim())
      .filter(Boolean)
      .map(value => escaped ? value.replace(/%(?:25|2c|3b)/gi, decodeURIComponent) : value)
    if (id && values.length) result[id] = values
  }

  return result
}

export function serializeSpecFilters(filters: Record<string, string[]>): string {
  const body = Object.entries(filters)
    .filter(([, values]) => values.length)
    .map(([id, values]) => {
      const encoded = values.map(value => value.replace(/[%,;]/g, encodeURIComponent))
      return `${id}:${encoded.join(',')}`
    })
    .join(';')

  return body.includes('%') ? `${ESCAPED_VALUES_PREFIX}${body}` : body
}
