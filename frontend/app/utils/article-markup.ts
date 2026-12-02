/**
 * The markup of articles (`/spravochnik`, `/stati`): a small, strict subset
 * of Markdown parsed into blocks that `ArticleBody.vue` renders as Vue nodes —
 * never through `v-html`, so a typo or a pasted `<script>` is shown as text,
 * not run. Anything the parser does not know is a paragraph.
 *
 *   ## Заголовок раздела        → h2 (with an anchor id, listed in the contents)
 *   ### Подзаголовок            → h3
 *   - пункт / 1. пункт          → lists
 *   | a | b |  + |---|---|       → a table (the first row is the header)
 *   > текст                     → a note
 *   ::products search="DIN 933" category=slug limit=8 title="…"
 *                               → a block of products in stock
 *   **жирный**, [текст](/catalog/…) or [текст](https://…) inside any text.
 *
 * Links: a site path (`/…`, not `//…`) or `https://`; anything else stays
 * plain text. Pure and tested (`server/utils/article-markup.test.ts`).
 */
import { slugify } from './slugify.ts'

export type Inline =
  | { t: 'text', v: string }
  | { t: 'b', v: string }
  | { t: 'link', v: string, href: string, external: boolean }

export type ProductsBlock = {
  type: 'products'
  search?: string
  category?: string
  limit: number
  title?: string
}

export type Block =
  | { type: 'h2', text: string, id: string }
  | { type: 'h3', text: string }
  | { type: 'p', inline: Inline[] }
  | { type: 'note', inline: Inline[] }
  | { type: 'ul' | 'ol', items: Inline[][] }
  | { type: 'table', head: Inline[][], rows: Inline[][][] }
  | ProductsBlock

/** Products per block: one or two rows of the catalogue grid. */
export const PRODUCTS_LIMIT_DEFAULT = 8
export const PRODUCTS_LIMIT_MAX = 12

const INLINE_RE = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g

export function parseInline(text: string): Inline[] {
  const out: Inline[] = []
  const push = (v: string) => {
    if (!v) return
    const last = out[out.length - 1]
    if (last?.t === 'text') last.v += v
    else out.push({ t: 'text', v })
  }
  let at = 0
  for (const match of text.matchAll(INLINE_RE)) {
    push(text.slice(at, match.index))
    at = match.index! + match[0].length
    if (match[1] !== undefined) {
      out.push({ t: 'b', v: match[1] })
      continue
    }
    const label = match[2]!
    const href = match[3]!
    const internal = href.startsWith('/') && !href.startsWith('//')
    const external = /^https:\/\/[^\s/]+/.test(href)
    if (internal || external) out.push({ t: 'link', v: label, href, external })
    else push(label)
  }
  push(text.slice(at))
  return out
}

/** `key=value` and `key="value with spaces"` pairs of a `::products` line. */
function parseAttributes(source: string): Record<string, string> {
  const attrs: Record<string, string> = {}
  for (const match of source.matchAll(/([a-z]+)=(?:"([^"]*)"|(\S+))/g)) {
    attrs[match[1]!] = (match[2] ?? match[3] ?? '').trim()
  }
  return attrs
}

function parseProducts(source: string): ProductsBlock | null {
  const attrs = parseAttributes(source)
  const search = attrs.search || undefined
  const category = attrs.category && /^[a-z0-9-]+$/.test(attrs.category) ? attrs.category : undefined
  if (!search && !category) return null
  const limit = Number.parseInt(attrs.limit ?? '', 10)
  return {
    type: 'products',
    search,
    category,
    limit: limit > 0 ? Math.min(limit, PRODUCTS_LIMIT_MAX) : PRODUCTS_LIMIT_DEFAULT,
    title: attrs.title || undefined,
  }
}

const tableCells = (line: string) =>
  line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim())

const isTableRule = (line: string) => /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?$/.test(line.trim())

/** Anchor ids of the h2s: transliterated, unique within the article. */
function uniqueId(text: string, used: Set<string>) {
  const base = slugify(text, 60) || 'razdel'
  let id = base
  for (let n = 2; used.has(id); n++) id = `${base}-${n}`
  used.add(id)
  return id
}

export function parseArticle(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, '\n').split('\n')
  const blocks: Block[] = []
  const ids = new Set<string>()
  let i = 0
  while (i < lines.length) {
    const line = lines[i]!.trim()
    if (!line) {
      i++
      continue
    }
    if (line.startsWith('### ')) {
      blocks.push({ type: 'h3', text: line.slice(4).trim() })
      i++
      continue
    }
    if (line.startsWith('## ')) {
      const text = line.slice(3).trim()
      blocks.push({ type: 'h2', text, id: uniqueId(text, ids) })
      i++
      continue
    }
    if (line.startsWith('::products')) {
      const block = parseProducts(line.slice('::products'.length))
      if (block) blocks.push(block)
      i++
      continue
    }
    if (line.startsWith('|')) {
      const rows: string[][] = []
      while (i < lines.length && lines[i]!.trim().startsWith('|')) {
        if (!isTableRule(lines[i]!)) rows.push(tableCells(lines[i]!))
        i++
      }
      const [head = [], ...body] = rows
      const width = head.length
      blocks.push({
        type: 'table',
        head: head.map(parseInline),
        rows: body.map(row => Array.from({ length: width }, (_, c) => parseInline(row[c] ?? ''))),
      })
      continue
    }
    const listKind = /^[-*] /.test(line) ? 'ul' : /^\d+[.)] /.test(line) ? 'ol' : null
    if (listKind) {
      const marker = listKind === 'ul' ? /^[-*] / : /^\d+[.)] /
      const items: Inline[][] = []
      while (i < lines.length && marker.test(lines[i]!.trim())) {
        items.push(parseInline(lines[i]!.trim().replace(marker, '')))
        i++
      }
      blocks.push({ type: listKind, items })
      continue
    }
    if (line.startsWith('>')) {
      const parts: string[] = []
      while (i < lines.length && lines[i]!.trim().startsWith('>')) {
        parts.push(lines[i]!.trim().replace(/^>\s?/, ''))
        i++
      }
      blocks.push({ type: 'note', inline: parseInline(parts.join(' ')) })
      continue
    }
    // A paragraph runs until an empty line or the start of another block.
    const parts: string[] = []
    while (i < lines.length) {
      const next = lines[i]!.trim()
      if (!next || /^(#{2,3} |::products|\||[-*] |\d+[.)] |>)/.test(next)) break
      parts.push(next)
      i++
    }
    blocks.push({ type: 'p', inline: parseInline(parts.join(' ')) })
  }
  return blocks
}

/**
 * One card per item in a products block: the catalogue lists every pack of a
 * bolt as its own product («… DIN 933 (20 шт в карт. уп.)», «… (5 кг)»), and
 * four packs of one size made a useless row. The item is the name before its
 * first bracket.
 */
export function productFamily(name: string) {
  return (name.split('(')[0] ?? name).replace(/\s+/g, ' ').trim().toLowerCase()
}

export function distinctProducts<T extends { name: string }>(items: T[], limit: number): T[] {
  const seen = new Set<string>()
  const out: T[] = []
  for (const item of items) {
    const family = productFamily(item.name)
    if (seen.has(family)) continue
    seen.add(family)
    out.push(item)
    if (out.length >= limit) break
  }
  return out
}

/** How many to ask for so that `distinctProducts` can still fill the row. */
export const productsFetchLimit = (limit: number) => Math.min(limit * 4, 48)

/** The contents list: every h2 with its anchor. */
export function articleContents(blocks: Block[]) {
  return blocks.flatMap(block => (block.type === 'h2' ? [{ id: block.id, text: block.text }] : []))
}

/** Plain text of the body (word count, reading time). */
export function articlePlainText(blocks: Block[]): string {
  const inline = (parts: Inline[]) => parts.map(part => part.v).join('')
  return blocks
    .map((block) => {
      switch (block.type) {
        case 'h2':
        case 'h3':
          return block.text
        case 'p':
        case 'note':
          return inline(block.inline)
        case 'ul':
        case 'ol':
          return block.items.map(inline).join(' ')
        case 'table':
          return [block.head, ...block.rows].map(row => row.map(inline).join(' ')).join(' ')
        default:
          return ''
      }
    })
    .join(' ')
}

/** Minutes to read at ~180 words a minute (reference text is read slowly). */
export function readingMinutes(blocks: Block[]) {
  const words = articlePlainText(blocks).split(/\s+/).filter(Boolean).length
  return Math.max(1, Math.round(words / 180))
}
