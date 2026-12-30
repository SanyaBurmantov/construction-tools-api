import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkRequest, differences } from '../../app/utils/request-check.ts'

const show = (request: string, name: string) =>
  checkRequest(request, name).map(check => `${{ ok: '+', differs: '-', unknown: '?' }[check.state]}${check.label}`).join(' ')
const BOLT = 'Болт М12х60 мм шестигр., цинк, кл.пр. 8.8, DIN 933 (20 кг) STARFIX'

test('совпавшее и отличия болта', () => {
  assert.equal(show('болт М12х60 8.8', BOLT), '+М12 +60 мм +класс 8.8')
  assert.equal(show('болт m12x60 8,8 din 933', BOLT), '+М12 +60 мм +класс 8.8 +DIN 933')
  assert.equal(show('болт М12*60 8.8', 'Болт М12х60 мм шестигр., цинк, кл.пр. 10.9 ГОСТ 7798-70 (25 кг)'), '+М12 +60 мм -класс 10.9')
  assert.equal(show('болт М12х60 8.8', 'Болт М12х65 мм шестигр., цинк, кл.пр. 8.8, DIN 933 (2 шт в зип-локе) STARFIX'), '+М12 -65 мм +класс 8.8')
  assert.equal(differences('болт М12х60 8.8 DIN 933', 'Болт М12х65 мм, кл.пр. 5.8, ГОСТ 7798-70'), '65 мм, класс 5.8, ГОСТ 7798')
})

test('чего нет в названии — «не указан», а не совпало', () => {
  assert.equal(show('болт М12х60 8.8', 'Болт М12х60 шестигр., нерж.сталь (А2), DIN 933 (50 шт в уп.)'), '+М12 +60 мм ?класс не указан')
  assert.equal(show('болт М12х60 A2', BOLT), '+М12 +60 мм -не нержавейка')
})

test('шаг — не длина', () => {
  assert.equal(show('гайка М10х1,25 DIN 934', 'Гайка М10х1.25 шестигр., кл.пр. 8, DIN 934'), '+М10 +шаг 1,25 +DIN 934')
  assert.equal(show('болт М12х1,5х60', BOLT), '+М12 ?шаг не указан +60 мм')
})

test('сверять нечего', () => {
  assert.equal(show('болт М12', BOLT), '')
  assert.equal(show('метчик М12х1,25', 'Метчик М12х1,25'), '')
  assert.equal(show('болт М12х60', 'Ключ для болтов 19 мм'), '')
})
