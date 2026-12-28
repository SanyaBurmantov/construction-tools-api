// node --experimental-strip-types --test server/utils/*.test.ts (npm test)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { enrichCategoryMetaDescription, enrichProductMetaDescription, representativeMinPrice } from '../../app/utils/product-snippet.ts'

test('adds price and stock to custom seoDescription while staying within 160 chars', () => {
  const src =
    'Бензиновый снегоуборщик ASILAK SBG-756 с ковшом 560 × 520 мм и выбросом снега до 10 м. Доставка по Беларуси, оплата по безналу для организаций.'
  const out = enrichProductMetaDescription(src, {
    price: 2185,
    currency: 'BYN',
    stockStatus: 'in_stock',
  })
  assert.ok(out.length <= 160, `length ${out.length}: ${out}`)
  assert.ok(out.includes('Цена 2 185 BYN.'))
  assert.ok(out.includes('В наличии.'))
  assert.ok(out.includes('безнал'))
})

test('handles long body with standard payment tail cleanly', () => {
  const src =
    'Трёхтумбовый верстак Верстакофф FBK 205.357-2F шириной 2000 мм со столешницей 40 мм, сталью 5 мм, экраном и светом. Оплата по безналу для организаций.'
  const out = enrichProductMetaDescription(src, {
    price: 10395.82,
    currency: 'BYN',
    stockStatus: 'in_stock',
  })
  assert.ok(out.length <= 160, `length ${out.length}: ${out}`)
  assert.ok(out.includes('Цена 10 395,82 BYN. В наличии.'))
})

test('keeps original text when no price and not in stock', () => {
  const src = 'Запасной болт Forsage F-949T1-10P к набору 949T1. Оплата по безналу для организаций.'
  assert.equal(enrichProductMetaDescription(src, { price: null, stockStatus: 'out_of_stock' }), src)
})

test('does not duplicate price or stock if already present', () => {
  const src = 'Шуруповёрт Milwaukee M18. Цена 540 BYN. В наличии. Оплата по безналу для организаций.'
  assert.equal(
    enrichProductMetaDescription(src, { price: 540, currency: 'BYN', stockStatus: 'in_stock' }),
    src,
  )
})

test('category description gets the price from and stays within 160 chars', () => {
  const src =
    'Стеллажи для инструмента: перфопанели 580 × 880 мм с крючками, настенные органайзеры, полки GUTTA. Доставка по Беларуси, оплата по безналу для организаций.'
  const out = enrichCategoryMetaDescription(src, 15.5)
  assert.ok(out.length <= 160, `length ${out.length}: ${out}`)
  assert.ok(out.includes('Цены от 15,50 BYN.'))
  assert.ok(out.includes('полки GUTTA.'))
})

test('category description is left alone without a price or when it names one', () => {
  const src = 'Автосканеры Launch и Autel. Доставка по Беларуси.'
  assert.equal(enrichCategoryMetaDescription(src, null), src)
  assert.equal(enrichCategoryMetaDescription(src, 0), src)
  const priced = 'Автосканеры от 300 BYN. Доставка по Беларуси.'
  assert.equal(enrichCategoryMetaDescription(priced, 15), priced)
})

test('a spare part does not become the price of the category', () => {
  assert.equal(representativeMinPrice(1, [300, 450, null, 900]), null)
  assert.equal(representativeMinPrice(21, [60, 141, 295]), 21)
  assert.equal(representativeMinPrice(15, []), 15)
  assert.equal(representativeMinPrice(undefined, [10]), null)
})

test('a long text is cut at a sentence, not mid-phrase', () => {
  const src = 'Б/у четырёхстоечные подъёмники для СТО и гаража, в том числе под сход-развал. Рядом — новые двух- и четырёхстоечные. По счёту для организаций и ИП.'
  const out = enrichCategoryMetaDescription(src, 7500)
  assert.ok(out.length <= 160 && !out.includes('…'), out)
  assert.ok(out.endsWith('четырёхстоечные. Цены от 7 500 BYN.'), out)
})

test('without an honest price the category names its product count', () => {
  const out = enrichCategoryMetaDescription('Автосканеры Launch и Autel. Доставка по Беларуси.', null, '50 товаров')
  assert.equal(out, 'Автосканеры Launch и Autel. Доставка по Беларуси. В каталоге 50 товаров.')
})
