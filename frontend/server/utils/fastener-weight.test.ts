import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pieceWeight, type KindKey, type Size } from '../../app/utils/fastener-weight.ts'

const close = (kind: KindKey, size: Size, length: number, expected: number) => {
  const actual = pieceWeight(kind, size, length)!
  assert.ok(Math.abs(actual / expected - 1) <= 0.04, `${kind} М${size}×${length}: ${actual.toFixed(2)} вместо ${expected}`)
}

test('вес болта DIN 933 сходится с таблицей производителя', () => {
  const table: Array<[Size, number, number]> = [
    [4, 8, 1.49], [4, 50, 4.73], [5, 20, 3.87], [5, 80, 11.3], [6, 20, 5.8], [6, 50, 11], [6, 90, 17.9],
    [8, 16, 11.1], [8, 30, 15.5], [8, 100, 37.7], [10, 20, 23.2], [10, 30, 28.2], [10, 50, 38.2], [10, 100, 63.3],
    [12, 30, 40.2], [12, 100, 90.5], [14, 40, 67.9], [14, 100, 127], [16, 30, 76.9], [16, 50, 103], [16, 150, 237],
    [18, 50, 137], [18, 100, 219], [20, 50, 178], [20, 150, 384], [22, 60, 244], [24, 60, 304], [24, 150, 572],
  ]
  for (const [size, length, weight] of table) close('full', size, length, weight)
})

test('вес болта с неполной резьбой сходится с таблицей DIN 931', () => {
  const table: Array<[Size, number, number]> = [
    [6, 60, 14.4], [8, 80, 35.7], [10, 60, 46.9], [12, 100, 100], [16, 100, 186], [16, 200, 342], [20, 100, 303], [20, 200, 545], [24, 100, 464],
  ]
  for (const [size, length, weight] of table) close('partial', size, length, weight)
})

test('гайка и шайба длины не требуют, шпилька считается по длине', () => {
  assert.equal(pieceWeight('nut', 10), 11.6)
  assert.equal(pieceWeight('washer', 12), 6.27)
  assert.equal(pieceWeight('rod', 10, 2000), 1000)
  assert.equal(pieceWeight('full', 10), null)
  // Короткий болт с «неполной» резьбой легче полного не бывает.
  assert.equal(pieceWeight('partial', 10, 20), pieceWeight('full', 10, 20))
})
