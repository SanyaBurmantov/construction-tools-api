import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseContact } from '../../app/utils/contact.ts'

test('телефон или e-mail в одном поле', () => {
  assert.deepEqual(parseContact(' +375 (29) 111-22-33 '), { phone: '+375 (29) 111-22-33' })
  assert.deepEqual(parseContact('80291112233'), { phone: '80291112233' })
  assert.deepEqual(parseContact('snab@zavod.by'), { email: 'snab@zavod.by' })
})

test('непонятное — не контакт', () => {
  for (const value of ['', 'Пётр', '123', 'snab@zavod', 'звоните 80291112233']) assert.equal(parseContact(value), null, value)
})
