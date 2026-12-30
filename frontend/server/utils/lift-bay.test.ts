import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  BAY_CARS, bayMillimetres, checkLift, liftDimension, liftDrawing, liftSpecs, matchLifts,
} from '../../app/utils/lift-bay.ts'

test('размеры бокса вводятся в метрах с точностью до миллиметра', () => {
  assert.equal(bayMillimetres(' 3,45 '), 3450)
  assert.equal(bayMillimetres('1.435'), 1435)
  for (const raw of ['', ' ', '-2', '0', '3.0001', '3м', '4e3', '3,5.6', 'Infinity']) {
    assert.equal(bayMillimetres(raw), null)
  }
})

// Форматы из productSpecs обеих категорий /api/products.
test('миллиметры без единиц, сантиметры, диапазоны, проставки и варианты монтажа', () => {
  for (const [raw, min, max] of [
    ['2860 мм', 2860, 2860], ['2576', 2576, 2576], ['1 945 мм', 1945, 1945],
    ['289 см', 2890, 2890], ['110–1920 мм', 110, 1920],
    ['1800-1920 мм (проставки + винтовая опора)', 1800, 1920],
    ['1800 мм (с подхватами - 2025)', 1800, 2025], ['1800 мм (с адаптерами 1910 мм)', 1800, 1910],
    ['5200/6275/6505 мм', 5200, 6505], ['2200 или 2500 мм', 2200, 2500],
  ] as const) {
    assert.deepEqual(liftDimension(raw), { min, max }, raw)
  }
  for (const raw of ['', 'нет данных', '0 мм', '4 тонны', '4830 x 950 x 680 мм']) {
    assert.equal(liftDimension(raw), null)
  }
})

function fixture(values: Record<string, string>, name = '') {
  return {
    id: name, name, slug: name, stockStatus: 'in_stock',
    productSpecs: Object.entries(values).map(([name, value]) => ({ name, value })),
  }
}

test('питание по спецификации или названию, номер модели не задаёт напряжение', () => {
  for (const raw of ['220/380В', '220В/380В', '220 В / 380 В', '220/380B', '220/380V']) {
    assert.deepEqual(liftSpecs(fixture({}, raw)).power, ['220', '380'])
  }
  assert.deepEqual(liftSpecs(fixture({}, 'N4121A-4T-380V')).power, ['380'])
  assert.deepEqual(liftSpecs(fixture({}, 'N633-3_220')).power, [])
  assert.deepEqual(liftSpecs(fixture({ 'Напряжение питания': '220 В' }, '380V')).power, ['220'])
  assert.equal(liftSpecs(fixture({}, 'верхняя синхронизация, H=3,6 м')).height?.max, 3600)
})

const car = BAY_CARS.car
// Граничный бокс по данным 9APF и длине автомобиля, без зазоров.
const drawing = liftDrawing('posts')
const bay = { height: car.height + drawing.rise, length: car.length, width: drawing.width }

test('стойки и крыша проверяются отдельно, проезд и расстояние между стойками не задают общую ширину', () => {
  const specs = liftSpecs(fixture({
    'Высота подъемника': '2860 мм', 'Высота подъёма': '1800-1920 мм (проставки)',
    'Ширина проезда': '2576', 'Расстояние между колонами подъемника': '2806',
  }))
  const checks = checkLift(specs, 'posts', bay, car, '380')
  const status = (label: string) => checks.find(c => c.label === label)?.status
  assert.equal(status('Высота подъёмника'), 'pass')
  assert.equal(checks.find(c => c.label.startsWith('Поднимет не до конца'))?.status, 'unknown')
  assert.equal(status('Общая ширина'), 'unknown')
  assert.equal(status('Проезд'), 'pass')
  assert.equal(status('Между стойками'), 'pass')
  assert.equal(status('Питание'), 'unknown')
})

test('два трапа с промежутком и длина с заездом, для части вариантов требуется уточнение', () => {
  const specs = liftSpecs(fixture({
    'Ширина трапов': '550', 'Расстояние между трапами': '800-900 мм', 'Длина с трапами': '6527',
  }))
  const width = 2 * 550 + 800
  const checks = checkLift(specs, 'scissors', { ...bay, width }, car, 'unknown')
  assert.equal(checks.find(c => c.label === 'Трапы с промежутком')?.status, 'unknown')
  assert.equal(checks.find(c => c.label === 'Длина с заездом')?.status, 'fail')
  assert.equal(liftDrawing('scissors', specs).width, 2 * 550 + 900)
  assert.equal(liftDrawing('scissors', specs).length, 6527)
})

test('сначала полные данные, затем уточнение, отказ считается один раз при нескольких причинах', () => {
  const full = fixture({
    'Высота подъёма': String(drawing.rise), 'Высота подъёмника': String(drawing.height),
    'Габаритная ширина': String(drawing.width), 'Габаритная длина': String(drawing.length),
    'Ширина проезда': '2311', 'Напряжение питания': '220/380В',
  })
  const partial = fixture({}, '220 В')
  const fail = fixture({ 'Высота подъемника': '4300 мм' }, '380 В')
  const result = matchLifts([partial, fail, full, { ...full, stockStatus: 'out_of_stock' }], 'posts', bay, car, '220')
  assert.equal(result.excluded, 1)
  assert.deepEqual(result.reasons, { 'Высота подъёмника': 1, 'Питание': 1 })
  assert.equal(result.rows.length, 2)
  assert.equal(result.rows[0]!.unknown, 0)
  assert.ok(result.rows[1]!.unknown > 0)
  assert.equal(matchLifts([full], 'posts', bay, car, 'unknown').rows[0]!.unknown, 1)
})

test('размер по умолчанию не исключает товар, но длина самой машины исключает', () => {
  const unknown = fixture({})
  const low = { ...bay, height: bay.height - 1 }
  assert.equal(matchLifts([unknown], 'posts', low, car, 'unknown').rows.length, 1)
  const short = { ...bay, length: car.length - 1 }
  assert.deepEqual(matchLifts([unknown], 'posts', short, car, 'unknown').reasons, { 'Длина машины': 1 })
})
