import { test } from 'node:test'
import assert from 'node:assert/strict'
import { listMessage, messengerLinks, productMessage, searchMessage } from '../../app/utils/manager-message.ts'

const VIBER = 'viber://chat?number=%2B375290000000'
const TELEGRAM = 'https://t.me/+375290000000'

test('товар: название, артикул, количество и ссылка', () => {
  assert.equal(
    productMessage({ name: 'Перфоратор', sku: 'HR2470', quantity: 2, url: 'https://gost.by/product/x' }),
    'Здравствуйте! Интересует товар:\nПерфоратор, арт. HR2470 — 2 шт.\nhttps://gost.by/product/x',
  )
})

test('артикул не повторяется, если он уже в названии', () => {
  assert.ok(!productMessage({ name: 'Перфоратор HR2470', sku: 'hr2470' }).includes('арт.'))
})

test('товар в упаковке считается упаковками', () => {
  const text = listMessage([{ name: 'Шайба М12, DIN 125 (5 шт в зип-локе)', sku: 'S1', quantity: 40 }])
  assert.ok(text.endsWith('арт. S1 — 40 уп.'))
  assert.ok(listMessage([{ name: 'Болт М10 (уп. 5 шт)', quantity: 2 }]).endsWith('— 2 уп.'))
})

test('список: ссылка только у товара без артикула, ненайденное отдельно', () => {
  const text = listMessage([
    { name: 'Бита', sku: '571207', quantity: 10, url: 'https://gost.by/product/a' },
    { name: 'Диск', quantity: 1, url: 'https://gost.by/product/b' },
  ], ['Резец Т15К6 — 5 шт.'])
  assert.ok(text.includes('1. Бита, арт. 571207 — 10 шт.'))
  assert.ok(!text.includes('product/a'))
  assert.ok(text.includes('product/b'))
  assert.ok(text.endsWith('— Резец Т15К6 — 5 шт.'))
})

test('черновик кодируется целиком: & и + не рвут ссылку', () => {
  const { viber, telegram, fits } = messengerLinks('Шайба & гайка +1\nстрока', VIBER, TELEGRAM)
  assert.ok(fits)
  assert.equal(new URL(telegram).searchParams.get('text'), 'Шайба & гайка +1\nстрока')
  assert.ok(viber.startsWith(`${VIBER}&draft=`))
  assert.equal(viber.split('&').length, 2)
})

test('длинный список в адрес не кладём', () => {
  const { telegram, fits } = messengerLinks('я'.repeat(5000), VIBER, TELEGRAM)
  assert.equal(fits, false)
  assert.ok(telegram.length < 400)
})

test('пустой поиск — общая просьба', () => {
  assert.ok(searchMessage('резец т15к6').includes('«резец т15к6»'))
  assert.ok(!searchMessage('').includes('«'))
})
