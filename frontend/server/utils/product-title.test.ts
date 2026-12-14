// node --experimental-strip-types --test server/utils/*.test.ts (npm test)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { productTitleName } from '../../app/utils/product-title.ts'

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
