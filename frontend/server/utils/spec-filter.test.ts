import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseQuery, stringifyQuery } from 'vue-router'
import { parseSpecFilters, serializeSpecFilters } from '../../app/utils/spec-filter.ts'

test('a material with a comma stays selected after navigation and reload', () => {
  const filters = {
    'obrabatyvaemyj-material': ['Керамика, Стекло.', 'Сталь'],
    'tip-hvostovika': ['SDS-plus'],
  }
  const specs = serializeSpecFilters(filters)
  assert.equal(specs, '!obrabatyvaemyj-material:Керамика%2C Стекло.,Сталь;tip-hvostovika:SDS-plus')

  const query = stringifyQuery({ specs })
  assert.equal(parseQuery(query).specs, specs)
  assert.deepEqual(parseSpecFilters(parseQuery(query).specs as string), filters)
})

test('keeps old filters readable and preserves literal percent escapes', () => {
  const legacy = 'moshchnost~vt:750,900;material:A%2C,100%'
  const filters = { 'moshchnost~vt': ['750', '900'], material: ['A%2C', '100%'] }
  assert.deepEqual(parseSpecFilters(legacy), filters)
  assert.deepEqual(parseSpecFilters(serializeSpecFilters(filters)), filters)
  assert.equal(serializeSpecFilters({ 'moshchnost~vt': ['750', '900'] }), 'moshchnost~vt:750,900')
})

test('escapes a semicolon in a value and omits cleared filters', () => {
  const specs = serializeSpecFilters({ material: ['Сталь; режим: 1'], color: [] })
  assert.equal(specs, '!material:Сталь%3B режим: 1')
  assert.deepEqual(parseSpecFilters(specs), { material: ['Сталь; режим: 1'] })
  assert.equal(serializeSpecFilters({ material: [] }), '')
})
