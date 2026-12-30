import { test } from 'node:test'
import assert from 'node:assert/strict'
import { requestCsv } from '../../app/utils/request-link.ts'
import { MAX_REQUEST_LINES, parseCsvRows, parsePurchaseRows, parsePurchaseText } from '../../app/utils/purchase-list.ts'

const one = (text: string) => {
  const [line] = parsePurchaseText(text)
  return [line?.name, line?.quantity]
}

test('количество в конце строки', () => {
  assert.deepEqual(one('Бита Ombra 571207 — 10 шт.'), ['Бита Ombra 571207', 10])
  assert.deepEqual(one('Круг отрезной 125 мм 50шт'), ['Круг отрезной 125 мм', 50])
  assert.deepEqual(one('Перчатки х/б, 20 пар'), ['Перчатки х/б', 20])
  assert.deepEqual(one('571207 - 4'), ['571207', 4])
  assert.deepEqual(one('571207 4'), ['571207', 4])
  assert.deepEqual(one('HR2470; 2'), ['HR2470', 2])
})

test('размер — не количество', () => {
  assert.deepEqual(one('Болт М12х60'), ['Болт М12х60', 1])
  assert.deepEqual(one('Сверло к/х 28'), ['Сверло к/х 28', 1])
  assert.deepEqual(one('Шайба С.12.38.М3 ГОСТ 11371-78'), ['Шайба С.12.38.М3 ГОСТ 11371-78', 1])
  assert.deepEqual(one('SMZ1-44217-10'), ['SMZ1-44217-10', 1])
})

test('нумерация убирается, повторы складываются', () => {
  assert.deepEqual(
    parsePurchaseText('1. Шайба М12 - 5 шт\n2) Гайка М12 - 3 шт\n\n3. шайба М12 - 2 шт').map(l => [l.name, l.quantity]),
    [['Шайба М12', 7], ['Гайка М12', 3]],
  )
})

test('ячейки из Excel с заголовком', () => {
  assert.deepEqual(parsePurchaseText('№\tАртикул\tНаименование\tЕд.\tКол-во\n1\t571207\tБита H7\tшт\t10\nИтого\t\t\t\t10'), [
    { code: '571207', name: 'Бита H7', quantity: 10, unit: 'шт' },
  ])
})

test('таблица без заголовка: номер строки и цена не становятся количеством', () => {
  assert.deepEqual(parsePurchaseRows([['1', 'Резец проходной Т15К6', '25'], ['2', 'HR-2470', 'Перфоратор Makita', '2', '350,50']]), [
    { code: undefined, name: 'Резец проходной Т15К6', quantity: 25 },
    { code: 'HR-2470', name: 'Перфоратор Makita', quantity: 2 },
  ])
})

test('шапка письма над таблицей пропускается', () => {
  const rows = [['Заявка на инструмент'], [], ['Наименование', 'Количество'], ['Диск 125', '3 шт']]
  assert.deepEqual(parsePurchaseRows(rows), [{ code: undefined, name: 'Диск 125', quantity: 3, unit: 'шт' }])
})

test('не больше лимита строк', () => {
  const text = Array.from({ length: 400 }, (_, i) => `товар-${i}`).join('\n')
  assert.equal(parsePurchaseText(text).length, MAX_REQUEST_LINES)
})

test('дробное количество — вверх до целого, дробный размер — часть названия', () => {
  assert.deepEqual(one('HR2470 — 1,5 м'), ['HR2470', 2])
  assert.deepEqual(one('Лента упаковочная 1,5 м'), ['Лента упаковочная 1,5 м', 1])
  assert.deepEqual(one('Сверло 8,5 — 10 шт'), ['Сверло 8,5', 10])
})

test('колонка количества: ноль не заказывается, тысяча с пробелом читается', () => {
  const rows = [['Наименование', 'Кол-во'], ['Диск', '0'], ['Болт', '1 000 шт'], ['Трос', '2,5'], ['Бита', '']]
  assert.deepEqual(parsePurchaseRows(rows).map(l => [l.name, l.quantity]), [['Болт', 1000], ['Трос', 3], ['Бита', 1]])
})

test('своя выгрузка читается обратно', () => {
  const csv = requestCsv([
    { name: 'Ключ 1/2"; набор', sku: '571207', quantity: 10, price: 1.5 },
    { name: '-образный профиль', sku: null, quantity: 3, price: null, note: 'подобрать' },
  ])
  assert.deepEqual(parsePurchaseRows(parseCsvRows(csv)), [
    { code: '571207', name: 'Ключ 1/2"; набор', quantity: 10 },
    { code: undefined, name: '-образный профиль', quantity: 3 },
  ])
})

test('килограммы и штуки не складываются', () => {
  const kgAndPieces = [{ code: undefined, name: 'Болт М12х60 8.8', quantity: 5, unit: 'кг' }, { code: undefined, name: 'Болт М12х60 8.8', quantity: 20, unit: 'шт' }]
  assert.deepEqual(parsePurchaseText('Болт М12х60 8.8 5 кг\nБолт М12х60 8.8 — 20 шт'), kgAndPieces)
  assert.deepEqual(parsePurchaseText('Наименование\tЕд.\tКол-во\nБолт М12х60 8.8\tкг\t5\nБолт М12х60 8.8\tшт\t20'), kgAndPieces)
  assert.deepEqual(parsePurchaseText('Наименование\tКол-во\nБолт М12х60 8.8\t5 кг\nБолт М12х60 8.8\t20 шт'), kgAndPieces)
  assert.deepEqual(parsePurchaseText('Болт М12х60 8.8\t5\tкг\nБолт М12х60 8.8\t20\tшт.'), kgAndPieces)
})

test('единицы: упаковки и комплекты сохраняются, незнакомое — штуки', () => {
  assert.equal(parsePurchaseText('Перчатки х/б, 20 пар')[0]?.unit, 'пар')
  assert.equal(parsePurchaseText('Гвозди 3х70 — 2 упак.')[0]?.unit, 'уп')
  assert.equal(parsePurchaseText('Наименование\tЕд. изм.\tКол-во\nКраска\tведро\t2')[0]?.unit, undefined)
})
