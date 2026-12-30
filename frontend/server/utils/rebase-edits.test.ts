import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseEntries, rebaseEdits } from '../../app/utils/rebase-edits.ts'

const rebase = (base: string, local: string, server: string) =>
  [...rebaseEdits(parseEntries(base), parseEntries(local), parseEntries(server))].map(entry => entry.join(':')).join(',')

test('уменьшение и удаление не отменяются копией аккаунта', () => {
  assert.equal(rebase('a:5,b:1', 'a:2', 'a:5,b:1'), 'a:2')
})

test('без правок здесь — всё как в аккаунте: заказанное с другого устройства не возвращается', () => {
  assert.equal(rebase('a:5,b:1', 'a:5,b:1', 'c:3'), 'c:3')
  assert.equal(rebase('a:5', 'a:5,b:1', ''), 'b:1')
})

test('списки без количества', () => {
  assert.equal(rebase('x,y', 'y,z', 'x,y,w'), 'y:1,w:1,z:1')
})
