import { test } from 'node:test'
import assert from 'node:assert/strict'
import { packRequest, requestCsv, unpackRequest } from '../../app/utils/request-link.ts'

test('список переживает ссылку, 300 строк помещаются в адрес', async () => {
  const text = Array.from({ length: 300 }, (_, i) => `Пластина твердосплавная CNMG1204${i} — ${i + 1} шт`).join('\n')
  const hash = await packRequest(text)
  assert.match(hash, /^#s=[\w-]+$/)
  assert.ok(hash.length < 8000, String(hash.length))
  assert.equal(await unpackRequest(hash), text)
})

test('обрезанная или чужая ссылка — не заявка', async () => {
  assert.equal(await unpackRequest('#s=%%%'), null)
  assert.equal(await unpackRequest('#otzyvy'), null)
  assert.equal(await unpackRequest((await packRequest('Сверло 8,5 — 10 шт')).slice(0, 12)), null)
})

test('таблица: формула не выполняется, цена с запятой', () => {
  const csv = requestCsv([
    { name: '=1+1 "x"', sku: null, quantity: 2, price: 1.5 },
    { name: 'Сверло', sku: 'A1', quantity: 1, price: null },
  ])
  assert.ok(csv.startsWith('\uFEFF"№";"Артикул"'))
  assert.ok(csv.includes(`"1";"";"'=1+1 ""x""";"2";"1,50";"3,00";""`))
  assert.ok(csv.includes('"по запросу"'))
})
