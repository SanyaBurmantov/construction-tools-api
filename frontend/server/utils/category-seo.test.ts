// node --experimental-strip-types --test server/utils/*.test.ts (npm test)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { categoryTitleName, writtenCategorySeo, SEO_TITLE_MIN, SEO_DESCRIPTION_MIN } from '../../app/utils/category-seo.ts'

test('the parsers\' placeholder is not a written text', () => {
  // upsertLevel seeds both fields with the name.
  assert.equal(writtenCategorySeo('Замки велосипедные', 'Замки велосипедные', SEO_TITLE_MIN), null)
  assert.equal(writtenCategorySeo('  замки велосипедные  ', 'Замки велосипедные', SEO_TITLE_MIN), null)
})

test('a written title wins', () => {
  assert.equal(
    writtenCategorySeo('Буры SDS-plus: по бетону и камню', 'Буры', SEO_TITLE_MIN),
    'Буры SDS-plus: по бетону и камню'
  )
})

test('empty and too short count as nothing', () => {
  assert.equal(writtenCategorySeo('', 'Буры', SEO_TITLE_MIN), null)
  assert.equal(writtenCategorySeo(null, 'Буры', SEO_TITLE_MIN), null)
  assert.equal(writtenCategorySeo(undefined, 'Буры', SEO_TITLE_MIN), null)
  assert.equal(writtenCategorySeo('Буры по бетону', 'Буры', SEO_TITLE_MIN), null) // 14 chars
  assert.equal(writtenCategorySeo('Буры по бетону.', 'Буры', SEO_TITLE_MIN), 'Буры по бетону.') // 15
})

test('the description keeps its own minimum', () => {
  const short = 'Буры по бетону и камню в каталоге.' // 33
  assert.equal(writtenCategorySeo(short, 'Буры', SEO_DESCRIPTION_MIN), null)
  const written = 'Буры SDS-plus по бетону и камню: длины и диаметры под перфораторы.'
  assert.equal(writtenCategorySeo(written, 'Буры', SEO_DESCRIPTION_MIN), written)
})

test('a shared name gets its parent, a unique one stays', () => {
  assert.equal(categoryTitleName('Дрели', 'Электроинструмент', true), 'Дрели (Электроинструмент)')
  assert.equal(categoryTitleName('Подъёмники для СТО б/у', 'Б/У оборудование для автосервиса', false), 'Подъёмники для СТО б/у')
  // A root has no parent to tell it apart by.
  assert.equal(categoryTitleName('Металлообработка', undefined, true), 'Металлообработка')
})
