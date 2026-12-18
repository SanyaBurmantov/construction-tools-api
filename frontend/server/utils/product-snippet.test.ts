// node --experimental-strip-types --test server/utils/*.test.ts (npm test)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { enrichProductMetaDescription } from '../../app/utils/product-snippet.ts'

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
