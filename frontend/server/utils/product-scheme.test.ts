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
    const path = productScheme(name)
    assert.equal(path, scheme && `/schemes/${scheme}.svg`, name)
    if (path) assert.ok(existsSync(new URL(`../../public${path}`, import.meta.url)), path)
  }
  assert.equal(productScheme(null), null)
})
