// node --experimental-strip-types --test server/utils/*.test.ts (npm test)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { snippetSpecs } from '../../app/utils/snippet-specs.ts'

// Characteristics as the API returns them, from 300 random cards (14.12).

test('takes what a buyer chooses by, skips identity and shipping', () => {
  const specs = [
    { name: 'Штрихкод', value: '4811450164817' },
    { name: 'Вес с упаковкой, кг', value: '0.166' },
    { name: 'Страна производителя', value: 'Китай' },
    { name: 'Бренд', value: 'GEPARD' },
    { name: 'Толщина реза, мм', value: '2.5' },
    { name: 'Количество зубьев', value: '36' },
    { name: 'Толщина тела диска мм', value: '1.8' },
  ]
  assert.deepEqual(snippetSpecs(specs, 'Диск пильный 200х32/30 мм по дереву GEPARD'), [
    { name: 'Толщина реза, мм', value: '2.5' },
    { name: 'Количество зубьев', value: '36' },
  ])
})

test('skips what the name already says, flags and prose', () => {
  const specs = [
    { name: 'Размер', value: '25 мм' },
    { name: 'Подсветка', value: 'Да' },
    { name: 'С микроударом', value: 'Нет.' },
    { name: 'Наличие экрана', value: 'С экраном' },
    { name: 'Назначение', value: 'Для автосервиса' },
    { name: 'Материал', value: 'Хром-ванадиевая сталь с зеркальной полировкой' },
    { name: 'Тип ключей', value: 'Комбинированные' },
  ]
  assert.deepEqual(snippetSpecs(specs, 'Ключ комбинированный 25 мм'), [{ name: 'Тип ключей', value: 'Комбинированные' }])
})

test('«Размеры ключей» is noise and a bare «Тип» says nothing; «Тип головок» does', () => {
  const specs = [
    { name: 'Размеры ключей, мм', value: '110' },
    { name: 'Тип', value: 'Ручной' },
    { name: 'Тип головок', value: '12-гранные' },
  ]
  assert.deepEqual(snippetSpecs(specs, 'Головка торцевая 1" KING TONY 833072S'), [{ name: 'Тип головок', value: '12-гранные' }])
})

test('nothing to say is an empty list', () => {
  assert.deepEqual(snippetSpecs(undefined, 'Клипса'), [])
  assert.deepEqual(snippetSpecs([{ name: 'Артикул', value: 'C0555' }], 'Клипса'), [])
})
