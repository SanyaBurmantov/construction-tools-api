import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BOLT_CLASSES, STAINLESS_CLASSES, decodeMarking, normalizeMarking } from '../../app/utils/part-marking.ts'

test('нормализация убирает разницу регистра, пробелов, запятых и похожих кириллических букв', () => {
  assert.equal(normalizeMarking('  а2–70  '), 'A2-70')
  assert.equal(normalizeMarking('м10×1,25'), 'M10X1.25')
  assert.equal(normalizeMarking('вТ 40'), 'BT 40')
  assert.equal(normalizeMarking('СnМg 120408'), 'CNMG 120408')
})

test('классы прочности болтов 4.6–12.9 считаются по формулам ISO 898-1', () => {
  for (const row of BOLT_CLASSES) {
    const res = decodeMarking(row.code.replace('.', ','))
    assert.ok(res, row.code)
    assert.equal(res.kind, 'bolt-class')
    assert.equal(res.normalized, row.code)
    assert.ok(res.parts[0]!.value.includes(`${row.first * 100} МПа`))
    assert.ok(res.parts[1]!.value.includes(`${row.first * row.second * 10} МПа`))
    assert.ok(res.parts[2]!.value.includes(`не ниже ${row.first}`))
  }
  assert.equal(decodeMarking(' 8 . 8 ')?.normalized, '8.8')
  assert.equal(decodeMarking('9.9'), null)
  assert.equal(decodeMarking('10.8'), null)
})

test('нержавеющий крепёж A2 и A4 расшифровывает сталь и прочность', () => {
  for (const row of STAINLESS_CLASSES) {
    const res = decodeMarking(row.code.toLowerCase().replace('a', 'а'))
    assert.ok(res, row.code)
    assert.equal(res.kind, 'stainless')
    assert.equal(res.normalized, row.code)
    assert.ok(res.parts[1]!.value.includes(`${row.grade * 10} МПа`))
  }
  assert.equal(decodeMarking('a4 70')?.normalized, 'A4-70')
  assert.equal(decodeMarking('A280')?.normalized, 'A2-80')
  assert.equal(decodeMarking('A2-90'), null)
})

test('пластина ISO 1832 расшифровывается по 7 позициям, незнакомые буквы не угадываются', () => {
  const cnmg = decodeMarking('cnmg120408')
  assert.ok(cnmg)
  assert.equal(cnmg.kind, 'iso-insert')
  assert.equal(cnmg.normalized, 'CNMG 120408')
  assert.equal(cnmg.parts.length, 7)
  assert.equal(cnmg.parts[0]!.value, 'ромб 80°')
  assert.equal(cnmg.parts[1]!.value, '0° (негативная)')
  assert.ok(cnmg.parts[2]!.value.includes('класс M'))
  assert.ok(cnmg.parts[3]!.value.includes('двусторонний стружколом'))
  assert.equal(cnmg.parts[4]!.value, '≈ 12 мм')
  assert.equal(cnmg.parts[5]!.value, '4,76 мм')
  assert.equal(cnmg.parts[6]!.value, '0,8 мм')
  assert.ok(cnmg.parts.every(p => !p.unknown))

  const dcmt = decodeMarking('DCMT 11T304-PM')
  assert.ok(dcmt)
  assert.equal(dcmt.parts[5]!.value, '3,97 мм')
  assert.equal(dcmt.parts[6]!.value, '0,4 мм')
  assert.equal(dcmt.parts[7]!.token, 'PM')

  // Незнакомая буква в 4-й позиции — честно «не расшифровано».
  const partial = decodeMarking('CNMX 120408')
  assert.ok(partial)
  assert.equal(partial.parts[3]!.value, 'не расшифровано')
  assert.equal(partial.parts[3]!.unknown, true)

  // Случайный набор букв не должен считаться пластиной.
  assert.equal(decodeMarking('ZZZZ 120408'), null)
})

test('метрическая резьба берёт шаг, ключ и сверло из screen-gauge.ts', () => {
  const m10 = decodeMarking('М10')
  assert.ok(m10)
  assert.equal(m10.kind, 'thread')
  assert.equal(m10.normalized, 'M10')
  assert.ok(m10.parts.some(p => p.label === 'Шаг резьбы' && p.value.includes('1,5 мм')))
  assert.ok(m10.parts.some(p => p.label === 'Сверло под режущий метчик' && p.value === '8,5 мм'))
  assert.ok(m10.parts.some(p => p.label === 'Размер под ключ' && p.value.includes('16 мм (ISO) / 17 мм (DIN)')))

  const m10Fine = decodeMarking('M10x1,25')
  assert.ok(m10Fine)
  assert.equal(m10Fine.normalized, 'M10x1,25')
  assert.ok(m10Fine.parts.some(p => p.value.includes('1,25 мм') && p.value.includes('мелкий')))
  assert.ok(m10Fine.parts.some(p => p.label === 'Сверло под режущий метчик' && p.value.includes('8,75 мм')))

  const m10Bolt = decodeMarking('М10×40')
  assert.ok(m10Bolt)
  assert.ok(m10Bolt.parts.some(p => p.label === 'Длина стержня' && p.value === '40 мм'))
  assert.ok(m10Bolt.parts.some(p => p.label === 'Шаг резьбы' && p.value.includes('1,5 мм')))
})

test('абразивы, конусы BT/SK/ISO/HSK и цанги ER расшифровываются корректно', () => {
  const a24r = decodeMarking('А24R')
  assert.ok(a24r)
  assert.equal(a24r.kind, 'abrasive')
  assert.ok(a24r.parts[0]!.value.includes('нормальный электрокорунд'))
  assert.ok(a24r.parts[1]!.value.includes('F24'))
  assert.ok(a24r.parts[2]!.value.includes('твёрдая'))

  const wa60k = decodeMarking('wa 60 k 5 v')
  assert.ok(wa60k)
  assert.ok(wa60k.parts[0]!.value.includes('белый электрокорунд'))
  assert.ok(wa60k.parts[2]!.value.includes('мягкая'))
  assert.ok(wa60k.parts.some(p => p.token === 'V' && p.value.includes('керамическая')))

  assert.equal(decodeMarking('ВТ40')?.parts[1]!.value, 'большой диаметр конуса 44,45 мм')
  assert.equal(decodeMarking('SK 40')?.normalized, 'SK40')
  assert.equal(decodeMarking('ISO 40')?.normalized, 'ISO 40')
  assert.equal(decodeMarking('BT30')?.parts[1]!.value, 'большой диаметр конуса 31,75 мм')
  assert.equal(decodeMarking('BT50')?.parts[1]!.value, 'большой диаметр конуса 69,85 мм')

  const hsk = decodeMarking('HSK63A')
  assert.ok(hsk)
  assert.equal(hsk.normalized, 'HSK63A')
  assert.equal(hsk.parts[1]!.value, '63 мм')
  assert.equal(decodeMarking('HSK-A 63')?.normalized, 'HSK63A')

  for (const size of ['16', '20', '25', '32', '40']) {
    const er = decodeMarking(`ER${size}`)
    assert.ok(er, `ER${size}`)
    assert.equal(er.normalized, `ER${size}`)
  }
  assert.equal(decodeMarking('ER32-10')?.parts[2]!.value, '10 мм')
})

test('пустая строка и неизвестные надписи возвращают null', () => {
  assert.equal(decodeMarking(''), null)
  assert.equal(decodeMarking('   '), null)
  assert.equal(decodeMarking('непонятный код 123'), null)
})

test('шаг и длина вместе', () => {
  const bolt = decodeMarking('М10х1,25х30')
  assert.equal(bolt?.normalized, 'M10x1,25x30')
  assert.ok(bolt?.parts.some(p => p.label === 'Шаг резьбы' && p.value.startsWith('1,25 мм')))
  assert.ok(bolt?.parts.some(p => p.label === 'Длина стержня' && p.value === '30 мм'))
})

test('в каталоге ищем деталь, а не цифры', () => {
  const search = (text: string) => decodeMarking(text)?.search
  assert.equal(search('8.8'), 'болт 8.8')
  assert.equal(search('A2-70'), 'болт А2')
  assert.equal(search('A4-80'), undefined)
  assert.equal(search('M10x40'), 'болт М10х40')
  assert.equal(search('M10x1,25'), 'М10х1,25')
  assert.equal(search('CNMG 120408-GM'), 'CNMG120408')
  assert.equal(search('WA60K'), undefined)
})
