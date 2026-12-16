// node --experimental-strip-types --test server/utils/*.test.ts (npm test)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { categoryUrls, latestLastmod, type SitemapSnapshot } from './sitemap.ts'

const snapshot = (categories: SitemapSnapshot['categories']): SitemapSnapshot => ({
  products: [],
  categories,
  landings: [],
  articles: [],
  fetchedAt: 0,
})

test('a category URL carries the date its own text changed', () => {
  // Until 2026-12-16 category URLs had no lastmod at all, so 600 rewritten
  // section texts gave Google no reason to re-read the page.
  const urls = categoryUrls('https://gost.by', snapshot([
    { slug: 'dalnomery', lastmod: '2026-12-16T20:00:00.000Z' },
  ]))
  assert.deepEqual(urls, [
    { loc: 'https://gost.by/catalog/dalnomery', lastmod: '2026-12-16T20:00:00.000Z' },
  ])
})

test('a section nobody has written is listed without a date', () => {
  const urls = categoryUrls('https://gost.by', snapshot([{ slug: 'bokaly' }]))
  assert.equal(urls.length, 1)
  assert.equal(urls[0]!.loc, 'https://gost.by/catalog/bokaly')
  assert.equal(urls[0]!.lastmod, undefined)
  // The index reports nothing for a file whose URLs have no date.
  assert.equal(latestLastmod(urls), undefined)
})

test('the index reports the newest date of the file', () => {
  const urls = categoryUrls('https://gost.by', snapshot([
    { slug: 'a', lastmod: '2026-12-01T00:00:00.000Z' },
    { slug: 'b' },
    { slug: 'c', lastmod: '2026-12-16T00:00:00.000Z' },
  ]))
  assert.equal(latestLastmod(urls), '2026-12-16T00:00:00.000Z')
})
