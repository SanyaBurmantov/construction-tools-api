// node --experimental-strip-types --test server/utils/*.test.ts (npm test)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildFeedCategories, renderMerchantXml, renderYml, xmlText, ymlOfferId, type FeedSnapshot } from './feeds.ts'

const PHOTO = 'https://storage-1339.s3hoster.by/gost-by-media/v/7d/7d31936cca4ce9b13180ec2a4a72bd73d4f03576/640.webp'

const sampleSnapshot: FeedSnapshot = {
  fetchedAt: Date.parse('2026-12-17T20:00:00.000Z'),
  categories: [
    {
      id: 'cat-root',
      name: 'Электроинструмент',
      slug: 'elektroinstrument',
      children: [
        { id: 'cat-perf', name: 'Перфораторы', slug: 'perforatory', parentId: 'cat-root' },
        { id: 'cat-empty', name: 'Пустой раздел', slug: 'pustoi', parentId: 'cat-root' },
      ],
    },
  ],
  products: [
    {
      id: '0c22ab36-62f9-4bdc-80e1-42a209998dd1',
      slug: 'perforator-makita-hr2470',
      name: 'Перфоратор Makita HR2470 & кейс',
      sku: 'HR2470',
      brand: 'Makita',
      categoryId: 'cat-perf',
      price: 499.5,
      oldPrice: 549,
      image: PHOTO,
      description: 'Сетевой перфоратор SDS-plus\x07 780 Вт.',
    },
    {
      id: 'bad-price',
      slug: 'zero-price',
      name: 'Без цены',
      sku: null,
      brand: null,
      categoryId: 'cat-perf',
      price: 0,
      oldPrice: null,
      image: PHOTO,
      description: 'Не должен попасть',
    },
    {
      id: 'no-photo',
      slug: 'no-photo',
      name: 'Без фото',
      sku: null,
      brand: null,
      categoryId: 'cat-perf',
      price: 100,
      oldPrice: null,
      image: '/local.png',
      description: 'Не https',
    },
  ],
}

test('ymlOfferId produces alphanumeric ids of at most 20 characters', () => {
  const id = ymlOfferId('0c22ab36-62f9-4bdc-80e1-42a209998dd1')
  assert.equal(id, '0c22ab3662f94bdc80e1')
  assert.equal(id.length, 20)
})

test('xmlText strips control characters, escapes entities and cuts by word', () => {
  assert.equal(xmlText('A\x00 & <B>\n\t C'), 'A &amp; &lt;B&gt; C')
  assert.equal(xmlText('один два три четыре', 10), 'один два')
})

test('buildFeedCategories keeps only used categories and ancestors with integer ids', () => {
  const { ymlList, idToNum, pathById } = buildFeedCategories(sampleSnapshot.categories, new Set(['cat-perf']))
  assert.equal(ymlList.length, 2)
  assert.ok(!idToNum.has('cat-empty'))
  const rootNum = idToNum.get('cat-root')!
  const perfNum = idToNum.get('cat-perf')!
  assert.equal(ymlList.find(c => c.numId === perfNum)?.parentNumId, rootNum)
  assert.equal(pathById.get('cat-perf'), 'Электроинструмент > Перфораторы')
})

test('renderYml outputs valid Yandex YML with integer categoryId, oldprice and filtered offers', () => {
  const xml = renderYml('https://gost.by/', sampleSnapshot)
  assert.ok(xml.includes('<yml_catalog date="2026-12-17T20:00:00.000Z">'))
  assert.ok(xml.includes('<currency id="BYN" rate="1"/>'))
  assert.ok(xml.includes('<offer id="0c22ab3662f94bdc80e1" available="true">'))
  assert.ok(xml.includes('<url>https://gost.by/product/perforator-makita-hr2470</url>'))
  assert.ok(xml.includes('<price>499.50</price>'))
  assert.ok(xml.includes('<oldprice>549.00</oldprice>'))
  assert.ok(xml.includes('<name>Перфоратор Makita HR2470 &amp; кейс</name>'))
  assert.ok(xml.includes('<vendor>Makita</vendor>'))
  assert.ok(xml.includes('<vendorCode>HR2470</vendorCode>'))
  assert.ok(xml.includes('<description>Сетевой перфоратор SDS-plus 780 Вт.</description>'))
  assert.ok(!xml.includes('zero-price'))
  assert.ok(!xml.includes('no-photo'))
  assert.ok(!xml.includes('Пустой раздел'))
})

test('renderMerchantXml outputs Google Merchant RSS with sale_price and product_type', () => {
  const xml = renderMerchantXml('https://gost.by', sampleSnapshot)
  assert.ok(xml.includes('<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">'))
  assert.ok(xml.includes('<g:id>0c22ab36-62f9-4bdc-80e1-42a209998dd1</g:id>'))
  assert.ok(xml.includes('<g:price>549.00 BYN</g:price>'))
  assert.ok(xml.includes('<g:sale_price>499.50 BYN</g:sale_price>'))
  assert.ok(xml.includes('<g:brand>Makita</g:brand>'))
  assert.ok(xml.includes('<g:mpn>HR2470</g:mpn>'))
  assert.ok(xml.includes('<g:product_type>Электроинструмент &gt; Перфораторы</g:product_type>'))
  assert.ok(!xml.includes('zero-price'))
})
