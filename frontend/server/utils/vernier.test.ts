import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  CALIPER_FRAME_OFFSET_MM,
  checkAnswer,
  clampSteps,
  EXAM_QUESTION_COUNT,
  formatMm,
  generateExamSet,
  INSTRUMENTS,
  normalizeSetCode,
  parseInstrumentParam,
  parseMeasurementInput,
  readCaliper,
  readMicrometer,
  stepsToMm,
  vernierTickMm,
  VERNIER_GEOMETRY,
} from '../../app/utils/vernier.ts'

test('геометрия нониуса 0,1 мм: 10 делений на 19 мм, совпавшая риска попадает точно в целый миллиметр', () => {
  const geo = VERNIER_GEOMETRY['0.1']
  assert.equal(geo.divisions, 10)
  assert.equal(geo.lengthMm, 19)
  assert.equal(geo.divisionStepMm, 1.9)

  // Для каждой десятой доли проверяем точное совпадение ровно одной риски (а при 0 — 0-й и 10-й).
  for (let frac = 0; frac < 10; frac += 1) {
    const whole = 23
    const valueSteps = whole * 10 + frac
    const matched = vernierTickMm(valueSteps, '0.1', frac)
    assert.equal(matched, whole + 2 * frac)
    assert.ok(Number.isInteger(matched))

    // Все остальные промежуточные риски (1..9 кроме frac) не должны совпадать с целым миллиметром.
    for (let i = 0; i <= 10; i += 1) {
      const pos = vernierTickMm(valueSteps, '0.1', i)
      const isMatch = i === frac || (frac === 0 && i === 10)
      assert.equal(Number.isInteger(pos), isMatch, `frac=${frac}, i=${i}, pos=${pos}`)
    }
  }
})

test('геометрия нониуса 0,05 мм: 20 делений на 39 мм, совпавшая риска попадает точно в целый миллиметр', () => {
  const geo = VERNIER_GEOMETRY['0.05']
  assert.equal(geo.divisions, 20)
  assert.equal(geo.lengthMm, 39)
  assert.equal(geo.divisionStepMm, 1.95)

  for (let frac = 0; frac < 20; frac += 1) {
    const whole = 14
    const valueSteps = whole * 20 + frac
    const matched = vernierTickMm(valueSteps, '0.05', frac)
    assert.equal(matched, whole + 2 * frac)
    assert.ok(Number.isInteger(matched))

    for (let i = 0; i <= 20; i += 1) {
      const pos = vernierTickMm(valueSteps, '0.05', i)
      const isMatch = i === frac || (frac === 0 && i === 20)
      assert.equal(Number.isInteger(pos), isMatch, `frac=${frac}, i=${i}, pos=${pos}`)
    }
  }
})

test('пошаговое чтение штангенциркуля 0,1 и 0,05 мм', () => {
  const r1 = readCaliper(23.7, '0.1')
  assert.equal(r1.wholeMm, 23)
  assert.equal(r1.vernierIndex, 7)
  assert.equal(r1.fractionMm, 0.7)
  assert.equal(r1.mainMatchMm, 37)
  assert.equal(r1.totalMm, 23.7)

  const r2 = readCaliper(18.35, '0.05')
  assert.equal(r2.wholeMm, 18)
  assert.equal(r2.vernierIndex, 7)
  assert.equal(r2.fractionMm, 0.35)
  assert.equal(r2.mainMatchMm, 32)
  assert.equal(r2.totalMm, 18.35)

  const rZero = readCaliper(15, '0.05')
  assert.equal(rZero.wholeMm, 15)
  assert.equal(rZero.vernierIndex, 0)
  assert.equal(rZero.mainMatchMm, 15)
})

test('пошаговое чтение микрометра МК25, включая пограничные 0,49 / 0,50 / 0,99 / 1,00', () => {
  const a = readMicrometer(12.49)
  assert.equal(a.wholeMm, 12)
  assert.equal(a.hasHalfMm, false)
  assert.equal(a.drumDivision, 49)
  assert.equal(a.stemMm, 12)

  const b = readMicrometer(12.5)
  assert.equal(b.wholeMm, 12)
  assert.equal(b.hasHalfMm, true)
  assert.equal(b.drumDivision, 0)
  assert.equal(b.stemMm, 12.5)

  const c = readMicrometer(12.84)
  assert.equal(c.wholeMm, 12)
  assert.equal(c.hasHalfMm, true)
  assert.equal(c.drumDivision, 34)
  assert.equal(c.drumMm, 0.34)

  const d = readMicrometer(12.99)
  assert.equal(d.wholeMm, 12)
  assert.equal(d.hasHalfMm, true)
  assert.equal(d.drumDivision, 49)

  const e = readMicrometer(13)
  assert.equal(e.wholeMm, 13)
  assert.equal(e.hasHalfMm, false)
  assert.equal(e.drumDivision, 0)
})

test('парсинг ввода принимает запятую, точку, пробелы и «мм», отклоняет мусор', () => {
  assert.equal(parseMeasurementInput('23,7'), 23.7)
  assert.equal(parseMeasurementInput('23.70'), 23.7)
  assert.equal(parseMeasurementInput('  12,84 мм '), 12.84)
  assert.equal(parseMeasurementInput('0,05mm'), 0.05)
  assert.equal(parseMeasurementInput('.5'), 0.5)
  assert.equal(parseMeasurementInput(''), null)
  assert.equal(parseMeasurementInput('-1,5'), null)
  assert.equal(parseMeasurementInput('12,3,4'), null)
  assert.equal(parseMeasurementInput('abc'), null)
})

test('разбор типичных ошибок для штангенциркуля', () => {
  assert.equal(checkAnswer('shc01', 23.7, 23.7).correct, true)
  assert.equal(checkAnswer('shc005', 14.4, 14.4).correct, true)

  // Считал от края рамки (-5 мм)
  const frameErr = checkAnswer('shc01', 23.7, 23.7 - CALIPER_FRAME_OFFSET_MM)
  assert.equal(frameErr.correct, false)
  assert.equal(frameErr.kind, 'frame_edge')

  // Ошибся на целый миллиметр (±1 мм)
  const wholePlus = checkAnswer('shc01', 23.9, 24.9)
  assert.equal(wholePlus.correct, false)
  assert.equal(wholePlus.kind, 'whole_mm_off')

  const wholeMinus = checkAnswer('shc005', 24.05, 23.05)
  assert.equal(wholeMinus.correct, false)
  assert.equal(wholeMinus.kind, 'whole_mm_off')

  // Целые верны, промах в нониусе
  const fracErr = checkAnswer('shc01', 23.7, 23.6)
  assert.equal(fracErr.correct, false)
  assert.equal(fracErr.kind, 'fraction_only')

  // Разряд на ШЦ 0,05 (0,5 вместо 0,05)
  const placeErr = checkAnswer('shc005', 18.05, 18.5)
  assert.equal(placeErr.correct, false)
  assert.equal(placeErr.kind, 'hundredths_place')
})

test('разбор типичных ошибок для микрометра МК25', () => {
  assert.equal(checkAnswer('mk25', 12.84, 12.84).correct, true)

  // Забыл полмиллиметра
  const missedHalf = checkAnswer('mk25', 12.84, 12.34)
  assert.equal(missedHalf.correct, false)
  assert.equal(missedHalf.kind, 'half_mm_missed')

  // Добавил лишние полмиллиметра
  const extraHalf = checkAnswer('mk25', 12.34, 12.84)
  assert.equal(extraHalf.correct, false)
  assert.equal(extraHalf.kind, 'half_mm_extra')

  // Ошибся на целый миллиметр около границы
  const wholeOff = checkAnswer('mk25', 12.97, 13.97)
  assert.equal(wholeOff.correct, false)
  assert.equal(wholeOff.kind, 'whole_mm_off')

  // Перепутал сотые с десятыми (12,4 вместо 12,04)
  const placeOff = checkAnswer('mk25', 12.04, 12.4)
  assert.equal(placeOff.correct, false)
  assert.equal(placeOff.kind, 'hundredths_place')

  // Стебель верен, промах на барабане
  const drumOff = checkAnswer('mk25', 12.84, 12.85)
  assert.equal(drumOff.correct, false)
  assert.equal(drumOff.kind, 'fraction_only')
})

test('набор экзамена детерминирован по ?nabor= и содержит 10 разных значений в диапазоне', () => {
  for (const id of ['shc01', 'shc005', 'mk25'] as const) {
    const first = generateExamSet(id, '1234')
    const second = generateExamSet(id, '1234')
    const other = generateExamSet(id, '5678')

    assert.equal(first.length, EXAM_QUESTION_COUNT)
    assert.deepEqual(first, second)
    assert.notDeepEqual(first, other)
    assert.equal(new Set(first).size, EXAM_QUESTION_COUNT)

    const spec = INSTRUMENTS[id]
    for (const mm of first) {
      assert.ok(mm >= spec.minMm && mm <= spec.maxMm, `${id}: ${mm} вне диапазона`)
      assert.equal(stepsToMm(id, clampSteps(id, mm)), mm, `${id}: ${mm} не кратно шагу`)
    }
  }

  // Для МК25 проверяем, что в наборе есть и с 0,5 мм, и без 0,5 мм.
  const mkSet = generateExamSet('mk25', '1234')
  const withHalf = mkSet.filter(mm => readMicrometer(mm).hasHalfMm).length
  assert.equal(withHalf, 5)
})

test('вспомогательные функции форматирования и параметров', () => {
  assert.equal(formatMm(23.7, 1), '23,7')
  assert.equal(formatMm(12.5, 2), '12,50')
  assert.equal(normalizeSetCode(' 1234!@# '), '1234')
  assert.equal(parseInstrumentParam('mk25'), 'mk25')
  assert.equal(parseInstrumentParam('unknown'), null)
})
