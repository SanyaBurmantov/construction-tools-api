// node --experimental-strip-types --test server/utils/*.test.ts (npm test)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { articleContents, distinctProducts, parseArticle, parseInline, productsFetchLimit, readingMinutes } from '../../app/utils/article-markup.ts'

test('inline: bold, site and https links; anything else is text', () => {
  assert.deepEqual(parseInline('Болт **DIN 933** в [каталоге](/catalog/krepezh).'), [
    { t: 'text', v: 'Болт ' },
    { t: 'b', v: 'DIN 933' },
    { t: 'text', v: ' в ' },
    { t: 'link', v: 'каталоге', href: '/catalog/krepezh', external: false },
    { t: 'text', v: '.' },
  ])
  assert.deepEqual(parseInline('[ГОСТ](https://example.by/gost)'), [
    { t: 'link', v: 'ГОСТ', href: 'https://example.by/gost', external: true },
  ])
  // javascript:, protocol-relative and http are not links — just their label.
  for (const href of ['javascript:void0', '//evil.example/x', 'http://example.by']) {
    assert.deepEqual(parseInline(`см. [тут](${href})`), [{ t: 'text', v: 'см. тут' }])
  }
  // HTML is text: the renderer prints it, never parses it.
  assert.deepEqual(parseInline('<script>x</script>'), [{ t: 'text', v: '<script>x</script>' }])
})

test('headings get unique anchors and make the contents', () => {
  const blocks = parseArticle('## Размеры\n\nтекст\n\n## Размеры\n### Мелкая резьба')
  assert.deepEqual(blocks[0], { type: 'h2', text: 'Размеры', id: 'razmery' })
  assert.deepEqual(blocks[2], { type: 'h2', text: 'Размеры', id: 'razmery-2' })
  assert.deepEqual(blocks[3], { type: 'h3', text: 'Мелкая резьба' })
  assert.deepEqual(articleContents(blocks), [
    { id: 'razmery', text: 'Размеры' },
    { id: 'razmery-2', text: 'Размеры' },
  ])
})

test('paragraph lines join; lists, notes and tables end it', () => {
  const blocks = parseArticle('Первая строка\nвторая строка\n- раз\n- два\n1. один\n2) два\n> важно\n> очень')
  assert.deepEqual(blocks, [
    { type: 'p', inline: [{ t: 'text', v: 'Первая строка вторая строка' }] },
    { type: 'ul', items: [[{ t: 'text', v: 'раз' }], [{ t: 'text', v: 'два' }]] },
    { type: 'ol', items: [[{ t: 'text', v: 'один' }], [{ t: 'text', v: 'два' }]] },
    { type: 'note', inline: [{ t: 'text', v: 'важно очень' }] },
  ])
})

test('tables: header, rule skipped, rows padded or cut to its width', () => {
  const [table] = parseArticle('| Резьба | Сверло |\n|---|:---:|\n| M6 | 5,0 |\n| M8 |\n| M10 | 8,5 | лишнее |')
  assert.equal(table!.type, 'table')
  if (table!.type !== 'table') return
  assert.deepEqual(table.head, [[{ t: 'text', v: 'Резьба' }], [{ t: 'text', v: 'Сверло' }]])
  assert.deepEqual(table.rows, [
    [[{ t: 'text', v: 'M6' }], [{ t: 'text', v: '5,0' }]],
    [[{ t: 'text', v: 'M8' }], []],
    [[{ t: 'text', v: 'M10' }], [{ t: 'text', v: '8,5' }]],
  ])
})

test('products block: quoted values, limit capped, a bad one dropped', () => {
  assert.deepEqual(parseArticle('::products search="DIN 933" category=metricheskii-krepezh limit=50 title="Болты в наличии"'), [
    { type: 'products', search: 'DIN 933', category: 'metricheskii-krepezh', limit: 12, title: 'Болты в наличии' },
  ])
  assert.deepEqual(parseArticle('::products search="DIN 125"'), [
    { type: 'products', search: 'DIN 125', category: undefined, limit: 8, title: undefined },
  ])
  // A category that is not a slug is ignored; with nothing to look for the block is dropped.
  assert.deepEqual(parseArticle('::products category="../admin"'), [])
})

test('reading time is at least a minute', () => {
  assert.equal(readingMinutes(parseArticle('коротко')), 1)
  assert.equal(readingMinutes(parseArticle(Array.from({ length: 900 }, () => 'слово').join(' '))), 5)
})

test('products block shows one card per item, not one per pack', () => {
  const rows = [
    { name: 'Болт М10х100 мм шестигр., цинк, кл.пр. 5.8, DIN 933 (20 шт в карт. уп.) STARFIX' },
    { name: 'Болт М10х100 мм шестигр., цинк, кл.пр. 5.8, DIN 933 (5 кг) STARFIX' },
    { name: 'Болт М10х100 мм шестигр., цинк, кл.пр. 8.8, DIN 933 (2 шт в зип-локе) STARFIX' },
    { name: 'Болт  М10х20 мм шестигр., цинк, кл.пр. 8.8, DIN 933 (5 кг) STARFIX' },
    { name: 'Болт М10х20 мм шестигр., цинк, кл.пр. 8.8, DIN 933 (50 шт)' },
    { name: 'Динамометрический ключ Force 6472300W' },
  ]
  assert.deepEqual(distinctProducts(rows, 3).map(row => row.name), [rows[0]!.name, rows[2]!.name, rows[3]!.name])
  assert.equal(distinctProducts(rows, 10).length, 4)
  assert.equal(productsFetchLimit(8), 32)
  assert.equal(productsFetchLimit(12), 48)
})
