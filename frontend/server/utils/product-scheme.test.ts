// node --experimental-strip-types --test server/utils/*.test.ts (npm test)
import { existsSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { productScheme } from '../../app/utils/product-scheme.ts'

// Названия — как в каталоге.
const CASES: Array<[string, string | null]> = [
  ['Резец отрезной 2130-0001 ВК8 16х10х100 ГОСТ 18884', 'rezec-otreznoi'],
  ['Резец проходной упорный прямой 2101-0007 ВК8 16х16х80 ГОСТ 18879', 'rezec-prohodnoi-upornyi'],
  ['Резец проходной отогнутый 2102-0005 ВК8 25х16х140 ГОСТ 18877', 'rezec-prohodnoi-otognutyi'],
  ['Державка токарная S20R-SDQCR11', 'derzhavka-rastochnaya'],
  ['Державка токарная MCLNR2525M12', 'derzhavka'],
  ['Пластина твердосплавная CNMG120408-GT WF8125', 'plastina-c'],
  ['Пластина твердосплавная 16ER1.00ISO, DM215', 'plastina-rezbovaya'],
  ['Сверло 5.0мм кх Р6М5', 'sverlo-konus'],
  ['Сверло 6.8мм цх вышлифованное Класс А1 HSS-Co8/М42', 'sverlo'],
  ['Патрон токарный 400мм 4-х кулачковый (K72-400/С11)', 'patron-tokarnyi-4'],
  ['Втулка переходная 25-06 (погрешность 0.02）', 'vtulka-cilindr'],
  ['Тиски', 'tiski'],
  ['Борфреза A061606, цилиндрическая, двойная насечка ВК8', 'borfreza-a'],
  ['Борфреза J060406-SC с одинарной насечкой ВК8', 'borfreza-j-sc'],
  ['Борфрезы', 'borfreza-a'],
  // Не инструмент, а то, что к нему прилагается, или другой его вид.
  ['Винты к корпусному сверлу M1.8x4', null],
  ['Сверло 4.0мм цх двухстороннее Класс А1 Р6М5', null],
  ['Пластина твердосплавная 16IR140-010 DHQ8030AH', null],
  ['Набор метчиков М3-М10 Р6М5 комбинированных', null],
  ['Микрометр для внутренних измерений 5-30мм', null],
  ['Болт DIN 933 М10х40', null],
]

test('схема выбирается по виду инструмента, и файл её есть', () => {
  for (const [name, scheme] of CASES) {
    const path = productScheme(name)?.src
    assert.equal(path, scheme ? `/schemes/${scheme}.svg` : undefined, name)
    if (path) assert.ok(existsSync(new URL(`../../public${path}`, import.meta.url)), path)
  }
  assert.equal(productScheme(null), null)
})

test('на схеме стоят размеры товара, а не буквы', () => {
  const sizes: Array<[string, Record<string, string>]> = [
    ['Резец отрезной 2130-0001 ВК8 16х10х100 ГОСТ 18884', { H: '16', B: '10', L: '100' }],
    ['Державка токарная MCLNR3225P12', { H: '32', B: '25', L: '170' }],
    ['Державка токарная S20R-SDQCR11', { d: 'Ø20', L: '200' }],
    ['Пластина твердосплавная CNMG120408-GT WF8125', { plate: 'кромка 12, толщина 4,76', R: 'R0,8' }],
    ['Сверло 6.80мм цх вышлифованное Класс А1 Р6М5', { D: 'Ø6,8' }],
    ['Сверло корпусное 14.0мм C25-3D14-45SP05', { D: 'Ø14', d: 'Ø25', l: '3D', plate: 'SP05' }],
    ['Метчик трубный м/р G1 1/8" Р6М5 для скв.отверстий ГОСТ 3266-81', { thread: 'G1 1/8' }],
    ['Плашка трубная G 1 9ХС Гост 9740', { thread: 'G 1' }],
    ['Фреза концевая 6*6*15*50 5F HRC50 AlCrN ц/х, К40 цельная', { D: 'Ø6', d: 'Ø6', l: '15', L: '50' }],
    ['Фреза дисковая 3-х сторонняя 63х22х10 Z16 Р6М5 с прямым зубом', { D: 'Ø63', d: 'Ø22', width: 'ширина 10' }],
    ['Патрон цанговый BT40-ER32-160 0.003 G2.5 20CrMnTi', { cone: 'BT40', seat: 'ER32', L: '160' }],
    ['Тиски', {}],
  ]
  for (const [name, expected] of sizes) {
    const marks = productScheme(name)!.marks
    assert.deepEqual(Object.fromEntries(marks.map((mark) => [mark.key, mark.text])), expected, name)
  }
})
