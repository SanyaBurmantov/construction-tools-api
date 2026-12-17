// node --experimental-strip-types --test server/utils/*.test.ts (npm test)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { shouldSkipPageCache } from './page-cache-skip.ts'

const u = (path: string) => new URL(path, 'https://gost.by')

test('skips search and arbitrary filter combinations on /catalog', () => {
  assert.equal(shouldSkipPageCache(u('/catalog?search=дрель')), true)
  assert.equal(shouldSkipPageCache(u('/catalog/elektroinstrument?priceMin=100')), true)
  assert.equal(shouldSkipPageCache(u('/catalog/elektroinstrument?priceMax=500')), true)
  assert.equal(shouldSkipPageCache(u('/catalog/elektroinstrument?specs=a:b')), true)
  assert.equal(shouldSkipPageCache(u('/catalog/elektroinstrument?inStock=1')), true)
  assert.equal(shouldSkipPageCache(u('/catalog/elektroinstrument?onSale=1')), true)
  assert.equal(shouldSkipPageCache(u('/catalog?source=th-tools')), true)
})

test('keeps clean catalogue listings, pagination and brand filters cached', () => {
  assert.equal(shouldSkipPageCache(u('/catalog')), false)
  assert.equal(shouldSkipPageCache(u('/catalog/elektroinstrument')), false)
  assert.equal(shouldSkipPageCache(u('/catalog/elektroinstrument?page=2')), false)
  assert.equal(shouldSkipPageCache(u('/catalog/elektroinstrument?brands=abc')), false)
})

test('skips /brand?search= and keeps plain brand pages cached', () => {
  assert.equal(shouldSkipPageCache(u('/brand?search=bosch')), true)
  assert.equal(shouldSkipPageCache(u('/brand')), false)
  assert.equal(shouldSkipPageCache(u('/brand/bosch')), false)
})
