// node --experimental-strip-types --test server/utils/*.test.ts (npm test)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { categoryUrls, latestLastmod, latestProductLastmod, productChunkCount, productUrls, renderSitemapIndex, renderUrlset, resolveOptional, staticUrls, type SitemapSnapshot } from './sitemap.ts'

const PHOTO = 'https://storage-1339.s3hoster.by/gost-by-media/v/7d/7d31936cca4ce9b13180ec2a4a72bd73d4f03576/640.webp'

const snapshot: SitemapSnapshot = {
  top: [],
  metalworking: [],
  products: [
    { slug: 'a-tovar', lastmod: '2026-11-28T10:00:00.000Z', image: PHOTO },
    { slug: 'b-tovar', lastmod: '2026-11-01T00:00:00.000Z' },
  ],
  categories: [],
  landings: [],
  articles: [],
  brands: [],
  sizePages: [],
  hasSales: true,
  fetchedAt: 0,
}

test('a product with a photo lists it as <image:image>, one without does not', () => {
  const xml = renderUrlset(productUrls('https://gost.by', snapshot, 'products', 1))
  assert.match(xml, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9" xmlns:image="http:\/\/www\.google\.com\/schemas\/sitemap-image\/1\.1">/)
  assert.ok(xml.includes(`<loc>https://gost.by/product/a-tovar</loc>
    <lastmod>2026-11-28T10:00:00.000Z</lastmod>
    <image:image>
      <image:loc>${PHOTO}</image:loc>
    </image:image>`))
  const second = xml.slice(xml.indexOf('b-tovar'))
  assert.ok(!second.slice(0, second.indexOf('</url>')).includes('image:'))
})

test('a file with no photo at all keeps the plain namespace', () => {
  const xml = renderUrlset([{ loc: 'https://gost.by/catalog/krepezh' }])
  assert.match(xml, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/)
  assert.ok(!xml.includes('image:'))
})

test('the sitemap index never carries an image', () => {
  const xml = renderSitemapIndex([{ loc: 'https://gost.by/sitemap-products-1.xml', image: PHOTO }])
  assert.ok(!xml.includes('image:'))
})

test('an image URL is escaped like any other', () => {
  const xml = renderUrlset([{ loc: 'https://gost.by/product/x', image: 'https://cdn.example/a.webp?x=1&y=2' }])
  assert.ok(xml.includes('<image:loc>https://cdn.example/a.webp?x=1&amp;y=2</image:loc>'))
})

test('brand pages go to the static sitemap', () => {
  const urls = staticUrls('https://gost.by', { ...snapshot, brands: ['makita', 'starfix'] }).map(url => url.loc)
  assert.ok(urls.includes('https://gost.by/brand/makita'))
  assert.ok(urls.includes('https://gost.by/brand/starfix'))
  assert.ok(urls.includes('https://gost.by/brand'))
})

test('size pages are listed with their index, or not at all', () => {
  const urls = staticUrls('https://gost.by', { ...snapshot, sizePages: ['metchiki-m10'] }).map(url => url.loc)
  assert.ok(urls.includes('https://gost.by/podbor'))
  assert.ok(urls.includes('https://gost.by/podbor/metchiki-m10'))
  const bare = staticUrls('https://gost.by', snapshot).map(url => url.loc)
  assert.ok(!bare.includes('https://gost.by/podbor') && !bare.some(url => url.includes('/podbor/metchiki')))
  // Калькуляторы от остатков не зависят.
  assert.ok(bare.includes('https://gost.by/podbor/rezhimy-rezaniya') && bare.includes('https://gost.by/podbor/ves-krepezha'))
})

test('/sales leaves the static sitemap while nothing is on sale', () => {
  assert.ok(staticUrls('https://gost.by', snapshot).some(url => url.loc === 'https://gost.by/sales'))
  assert.ok(!staticUrls('https://gost.by', { ...snapshot, hasSales: false }).some(url => url.loc === 'https://gost.by/sales'))
})

test('complete cards get files of their own; the rest keep sitemap-products', () => {
  const split: SitemapSnapshot = { ...snapshot, top: [{ slug: 'c-tovar' }], metalworking: [{ slug: 'd-sverlo' }] }
  assert.deepEqual(productUrls('https://gost.by', split, 'metalworking', 1).map(url => url.loc), ['https://gost.by/product/d-sverlo'])
  assert.equal(productChunkCount(snapshot, 'metalworking'), 0)
  assert.equal(productChunkCount(split, 'top'), 1)
  assert.equal(productChunkCount(split, 'products'), 1)
  assert.deepEqual(productUrls('https://gost.by', split, 'top', 1).map(url => url.loc), ['https://gost.by/product/c-tovar'])
  // No top file while there is nothing in it; the products file is always there.
  assert.equal(productChunkCount(snapshot, 'top'), 0)
  assert.equal(productChunkCount({ ...snapshot, products: [] }, 'products'), 1)
})

const withCategories = (categories: SitemapSnapshot['categories']): SitemapSnapshot => ({ ...snapshot, categories })

test('a category URL carries the date its own text changed', () => {
  // Until 2026-12-16 category URLs had no lastmod at all, so 600 rewritten
  // section texts gave Google no reason to re-read the page.
  const urls = categoryUrls('https://gost.by', withCategories([
    { slug: 'dalnomery', lastmod: '2026-12-16T20:00:00.000Z' },
  ]))
  assert.deepEqual(urls, [
    { loc: 'https://gost.by/catalog/dalnomery', lastmod: '2026-12-16T20:00:00.000Z' },
  ])
})

test('a section nobody has written is listed without a date', () => {
  const urls = categoryUrls('https://gost.by', withCategories([{ slug: 'bokaly' }]))
  assert.equal(urls.length, 1)
  assert.equal(urls[0]!.loc, 'https://gost.by/catalog/bokaly')
  assert.equal(urls[0]!.lastmod, undefined)
  // The index reports nothing for a file whose URLs have no date.
  assert.equal(latestLastmod(urls), undefined)
})

test('the index reports the newest date of the file', () => {
  const urls = categoryUrls('https://gost.by', withCategories([
    { slug: 'a', lastmod: '2026-12-01T00:00:00.000Z' },
    { slug: 'b' },
    { slug: 'c', lastmod: '2026-12-16T00:00:00.000Z' },
  ]))
  assert.equal(latestLastmod(urls), '2026-12-16T00:00:00.000Z')
})

test('category sitemap appends published brand landings with their lastmod', () => {
  const urls = categoryUrls('https://gost.by', {
    ...snapshot,
    categories: [{ slug: 'perforatory' }],
    landings: [{ path: 'perforatory/makita', lastmod: '2026-12-17T19:00:00.000Z' }],
  })
  assert.deepEqual(urls, [
    { loc: 'https://gost.by/catalog/perforatory', lastmod: undefined },
    { loc: 'https://gost.by/catalog/perforatory/makita', lastmod: '2026-12-17T19:00:00.000Z' },
  ])
})

test('resolveOptional preserves previous cached entries on refresh failure', () => {
  const prev = [{ path: 'perforatory/makita', lastmod: '2026-12-17T19:00:00.000Z' }]
  assert.deepEqual(resolveOptional(undefined, prev, []), prev)
  assert.deepEqual(resolveOptional([], prev, []), [])
  assert.deepEqual(resolveOptional(undefined, undefined, []), [])
})

test('the index dates a product file without building its URLs', () => {
  // Та же дата, что и у прежнего пути через productUrls — но без объекта на
  // каждый товар каталога ради одного максимума.
  for (const group of ['top', 'products'] as const) {
    for (let page = 1; page <= 2; page += 1) {
      assert.equal(
        latestProductLastmod(snapshot, group, page),
        latestLastmod(productUrls('https://gost.by', snapshot, group, page)),
      )
    }
  }
  assert.equal(latestProductLastmod(snapshot, 'products', 1), '2026-11-28T10:00:00.000Z')
  // Страница за пределами списка — ни одной даты.
  assert.equal(latestProductLastmod(snapshot, 'products', 2), undefined)
  assert.equal(latestProductLastmod(snapshot, 'top', 1), undefined)
})
