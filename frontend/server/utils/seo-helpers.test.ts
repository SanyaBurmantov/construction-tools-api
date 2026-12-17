// node --experimental-strip-types --test server/utils/*.test.ts (npm test)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatPageTitle, MAX_CATALOG_PAGE, serializeJsonLd } from '../../app/utils/seo-helpers.ts'

test('serializeJsonLd escapes closing script tags and keeps valid JSON', () => {
  const out = serializeJsonLd({ name: 'Диск </script><script>alert(1)</script>' })
  assert.equal(out.includes('<'), false)
  assert.deepEqual(JSON.parse(out), { name: 'Диск </script><script>alert(1)</script>' })
})

test('formatPageTitle appends site name once and skips when already present', () => {
  assert.equal(formatPageTitle('Оплата и доставка'), 'Оплата и доставка | Gost.by')
  assert.equal(formatPageTitle('Купить по безналу на Gost.by'), 'Купить по безналу на Gost.by')
  assert.equal(formatPageTitle('Каталог | GOST.BY'), 'Каталог | GOST.BY')
  assert.equal(formatPageTitle('   '), 'Gost.by')
})

test('MAX_CATALOG_PAGE matches backend pagination cap', () => {
  assert.equal(MAX_CATALOG_PAGE, 10_000)
})
