import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pdfRows, type PdfText } from '../../app/utils/pdf-rows.ts'
import { parsePurchaseRows } from '../../app/utils/purchase-list.ts'

const at = (text: string, x: number, y: number): PdfText => ({ text, x, y, width: text.length * 5, height: 10 })
const HEADER = [at('№', 20, 700), at('Наименование', 120, 700), at('Ед.', 330, 700), at('Кол-во', 380, 700)]

test('таблица с шапкой: перенос названия, количество посередине', () => {
  const rows = pdfRows([[
    at('Просим выставить счёт на следующие позиции', 20, 760),
    ...HEADER,
    at('Болт М10х100 оцинкованный', 45, 680), at('шестигранный, класс', 45, 668), at('прочности 8.8', 45, 656),
    at('1', 22, 668), at('шт', 332, 668), at('200', 390, 668),
    at('Шайба М10', 45, 630), at('2', 22, 630), at('шт', 332, 630), at('400', 390, 630),
    at('Итого', 45, 600), at('600', 390, 600),
  ]])
  assert.deepEqual(parsePurchaseRows(rows), [
    { code: undefined, name: 'Болт М10х100 оцинкованный шестигранный, класс прочности 8.8', quantity: 200, unit: 'шт' },
    { code: undefined, name: 'Шайба М10', quantity: 400, unit: 'шт' },
  ])
})

test('плотные строки без отступов не слипаются', () => {
  const rows = pdfRows([[...HEADER,
    at('Гайка М10', 45, 686), at('1', 22, 686), at('шт', 332, 686), at('5', 390, 686),
    at('Гайка М12', 45, 674), at('2', 22, 674), at('шт', 332, 674), at('7', 390, 674),
  ]])
  assert.deepEqual(parsePurchaseRows(rows).map(line => [line.name, line.quantity]), [['Гайка М10', 5], ['Гайка М12', 7]])
})

test('шапка в две строки не склеивает единицы с количеством', () => {
  const rows = pdfRows([[
    at('Ед.', 330, 707), at('№', 20, 700), at('Наименование', 120, 700), at('Кол-во', 440, 700), at('изм.', 328, 693),
    at('1', 22, 670), at('Гайка М10', 45, 670), at('шт', 332, 670), at('1 000', 520, 670),
    at('2', 22, 650), at('Гайка М12', 45, 650), at('шт', 332, 650), at('7', 540, 650),
  ]])
  assert.deepEqual(parsePurchaseRows(rows).map(line => [line.name, line.quantity]), [['Гайка М10', 1000], ['Гайка М12', 7]])
})

test('вторая страница без шапки читается по колонкам первой', () => {
  const rows = pdfRows([
    [...HEADER, at('Гайка М10', 45, 680), at('1', 22, 680), at('шт', 332, 680), at('5', 390, 680)],
    [at('Гайка М12', 45, 780), at('2', 22, 780), at('шт', 332, 780), at('7', 390, 780)],
  ])
  assert.deepEqual(parsePurchaseRows(rows).map(line => line.quantity), [5, 7])
})

test('список без таблицы и скан', () => {
  const rows = pdfRows([[at('Круг отрезной 125 мм — 50 шт', 20, 700), at('Перчатки — 20 пар', 20, 680)]])
  assert.deepEqual(parsePurchaseRows(rows).map(line => [line.name, line.quantity]), [['Круг отрезной 125 мм', 50], ['Перчатки', 20]])
  assert.deepEqual(parsePurchaseRows(pdfRows([[]])), [])
})
