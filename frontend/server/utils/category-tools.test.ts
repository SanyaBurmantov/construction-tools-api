import { test } from 'node:test'
import assert from 'node:assert/strict'
import { toolsForProduct, toolsForSections } from '../../app/utils/category-tools.ts'

const to = (links: Array<{ to: string }>) => links.map(link => link.to)

test('ветка передаёт инструмент подразделам', () => {
  assert.deepEqual(to(toolsForSections(['metchiki-ruchnye'], ['metallorezhushchii-instrument', 'metchiki'])), ['/podbor/rezhimy-rezaniya'])
  assert.deepEqual(to(toolsForSections(['dvuhstoechnye-podemniki'], ['podemnoe-oborudovanie'])), ['/masterskaya/boks-podemnik'])
})

test('калькулятор веса не показывается у винтов и саморезов', () => {
  assert.deepEqual(to(toolsForSections(['krepezh'])), ['/podbor/ves-krepezha'])
  assert.deepEqual(toolsForSections(['samorezy-i-shurupy'], ['krepezh']), [])
})

test('на карточке — только если расчёт решает покупку', () => {
  assert.deepEqual(to(toolsForProduct(['podemnoe-oborudovanie', 'nozhnichnye-podemniki'])), ['/masterskaya/boks-podemnik'])
  assert.deepEqual(toolsForProduct(['ruchnoi-instrument', 'dinamometricheskie-klyuchi']), [])
  assert.deepEqual(toolsForProduct(['domkraty']), [])
})
