import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cuttingData, OPERATIONS } from '../../app/utils/cutting-data.ts'

test('обороты считаются по формуле n = 1000·V / (π·D)', () => {
  const drill = cuttingData({ operation: 'drill', material: 'steel', tool: 'hss', diameter: 10 })!
  assert.deepEqual(drill.rpm, [640, 950])
  assert.deepEqual(drill.feed, [0.13, 0.18])
  // Пример из статьи о пластинах: 100 и 200 м/мин на диаметре 50.
  assert.deepEqual(cuttingData({ operation: 'turn', material: 'stainless', tool: 'insert', diameter: 50 })!.rpm, [640, 1270])
})

test('подача фрезы — на все зубья, метчика — шаг резьбы', () => {
  const mill = cuttingData({ operation: 'mill', material: 'steel', tool: 'carbide', diameter: 10, teeth: 4 })!
  assert.equal(mill.feed![1], 0.05)
  assert.equal(mill.minuteFeed![1], Math.round(mill.rpm[1] * 0.05 * 4))
  const tap = cuttingData({ operation: 'tap', material: 'steel', tool: 'hss', diameter: 10 })!
  assert.deepEqual(tap.feed, [1.5, 1.5])
  assert.equal(tap.minuteFeed![0], tap.rpm[0] * 1.5)
  assert.equal(cuttingData({ operation: 'tap', material: 'steel', tool: 'hss', diameter: 11 })!.feed, null)
})

test('шпиндель ограничивает обороты, невозможная пара не считается', () => {
  const small = cuttingData({ operation: 'mill', material: 'aluminium', tool: 'carbide', diameter: 3, maxRpm: 8000 })!
  assert.deepEqual([small.rpm, small.limited], [[8000, 8000], true])
  assert.equal(cuttingData({ operation: 'drill', material: 'hardened', tool: 'hss', diameter: 5 }), null)
  assert.equal(cuttingData({ operation: 'drill', material: 'steel', tool: 'hss', diameter: 0 }), null)
})

test('диапазоны скорости записаны от меньшего к большему, твёрдый сплав быстрее быстрореза', () => {
  for (const { speeds } of Object.values(OPERATIONS)) {
    for (const ranges of Object.values(speeds)) {
      for (const [from, to] of Object.values(ranges)) assert.ok(from < to)
    }
    for (const key of Object.keys(speeds.carbide ?? {}) as Array<keyof NonNullable<typeof speeds.carbide>>) {
      const slow = speeds.hss?.[key]
      if (slow) assert.ok(speeds.carbide![key]![0] > slow[0])
    }
  }
})
