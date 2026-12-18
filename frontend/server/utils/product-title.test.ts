// node --experimental-strip-types --test server/utils/*.test.ts (npm test)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { productPageTitle, productTitleName, searchTitleName } from '../../app/utils/product-title.ts'

test('a shared name gets the brand and the SKU', () => {
  assert.equal(productTitleName('Головка 30мм (6гр.), 1/2\'\'', 'Forsage', 'F-54530', true), 'Головка 30мм (6гр.), 1/2\'\', Forsage F-54530')
})

test('only what the name does not say already', () => {
  // Same brand, different SKU: the Hyundai clips.
  assert.equal(
    productTitleName('Клипса для крепления обшивки а/м Hyundai (100шт/уп)', 'Hyundai', 'C3020', true),
    'Клипса для крепления обшивки а/м Hyundai (100шт/уп), C3020'
  )
  assert.equal(productTitleName('Ключ JTC-1234 JTC', 'JTC', 'JTC-1234', true), 'Ключ JTC-1234 JTC')
  assert.equal(productTitleName('Ключ', null, undefined, true), 'Ключ')
})

test('a unique name stays as it is', () => {
  assert.equal(productTitleName('Головка 30мм', 'Forsage', 'F-54530', false), 'Головка 30мм')
  assert.equal(productTitleName('Головка 30мм', 'Forsage', 'F-54530', undefined), 'Головка 30мм')
})

test('the search title cleans the supplier\'s typing, not the words', () => {
  assert.equal(searchTitleName("Головка-бита 6-гранная 5мм 1/2''(L-100мм)"), 'Головка-бита 6-гранная 5мм 1/2" (L-100мм)')
  assert.equal(searchTitleName('Шланг поливочный 3/4"  50м ВОЛАТ ЛЮКС.'), 'Шланг поливочный 3/4" 50м ВОЛАТ ЛЮКС')
  assert.equal(searchTitleName('Кнопка (RP7495)'), 'Кнопка (RP7495)')
})

test('the site name only where the title still fits', () => {
  assert.equal(productPageTitle('Наковальня 30 кг JBC'), 'Наковальня 30 кг JBC | Gost.by')
  const long = 'GARWIN INDUSTRIAL 541011-2-S41 Гайковёрт гидравлический кассетный; 41 мм'
  assert.equal(productPageTitle(long), long)
})

test('title appends buy trigger and live price when they fit', () => {
  assert.equal(
    productPageTitle('Наковальня 30 кг JBC', { price: 245, currency: 'BYN' }),
    'Наковальня 30 кг JBC — купить, 245 BYN | Gost.by'
  )
  assert.equal(
    productPageTitle('Снегоуборщик ASILAK SBG-756, 7 л. с., 56 см', { price: 2185, currency: 'BYN' }),
    'Снегоуборщик ASILAK SBG-756, 7 л. с., 56 см — купить, 2 185 BYN | Gost.by'
  )
  assert.equal(
    productPageTitle('Верстак слесарный Верстакофф FBK 205.357-2F 2000 мм сталь 5 мм', { price: 10395.82, currency: 'BYN' }),
    'Верстак слесарный Верстакофф FBK 205.357-2F 2000 мм сталь 5 мм — 10 395,82 BYN'
  )
  assert.equal(
    productPageTitle('Трещотка Ombra 281201', { price: 64.5, currency: 'BYN', priceFrom: true }),
    'Трещотка Ombra 281201 — купить, от 64,50 BYN | Gost.by'
  )
})
