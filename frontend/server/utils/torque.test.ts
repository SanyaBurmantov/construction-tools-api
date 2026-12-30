import { test } from 'node:test'
import assert from 'node:assert/strict'
import { convertTorque, fitsRange, wrenchRange, wrenchSetting } from '../../app/utils/torque.ts'

test('насадка вперёд — выставить меньше, под 90° — столько же, назад — больше', () => {
  assert.equal(wrenchSetting(120, 400, 50, 0)!.toFixed(1), '106.7')
  assert.equal(wrenchSetting(120, 400, 50, 90)!.toFixed(1), '120.0')
  assert.equal(wrenchSetting(120, 400, 50, 180)!.toFixed(1), '137.1')
  assert.equal(wrenchSetting(120, 400, 0, 0), 120)
})

test('пустые поля и невозможная насадка — не ответ', () => {
  assert.equal(wrenchSetting(0, 400, 50, 0), null)
  assert.equal(wrenchSetting(120, 0, 50, 0), null)
  assert.equal(wrenchSetting(120, 100, 100, 180), null)
})

test('единицы', () => {
  assert.equal(convertTorque(10, 'kgfm', 'nm').toFixed(1), '98.1')
  assert.equal(convertTorque(100, 'nm', 'lbft').toFixed(1), '73.8')
  assert.equal(convertTorque(12, 'lbin', 'lbft').toFixed(2), '1.00')
})

test('пределы шкалы из названий каталога', () => {
  assert.deepEqual(wrenchRange('64761030 3/4" Ключ динамометрический 140-700NМ "FORCE" ,'), [140, 700])
  assert.deepEqual(wrenchRange('GARWIN INDUSTRIAL 501513-40-200-12 Динамометрический ключ 40-200 Нм, двухстороннего'), [40, 200])
  assert.deepEqual(wrenchRange('Отвертка динамометрическая 1/4" 1-5Нм'), [1, 5])
  assert.equal(wrenchRange('GARWIN INDUSTRIAL 501513-65-335-12'), null)
  assert.equal(fitsRange(107, [40, 200]), true)
  assert.equal(fitsRange(107, [140, 700]), false)
  assert.equal(fitsRange(107, [100, 600]), false)
})
