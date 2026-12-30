import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  DRIVE_PROFILES,
  buildProfileGeometry,
  filterProfileProducts,
  getDriveProfile,
  type DriveProfileId,
} from '../../app/utils/drive-profiles.ts'

test('справочник содержит все 11 профилей в двух группах с корректными размерами по умолчанию', () => {
  assert.equal(DRIVE_PROFILES.length, 11)
  const internal = DRIVE_PROFILES.filter(p => p.group === 'internal').map(p => p.id)
  const external = DRIVE_PROFILES.filter(p => p.group === 'external').map(p => p.id)
  assert.deepEqual(internal, ['torx', 'torx-tr', 'xzn', 'ribe', 'hex-internal', 'phillips', 'pozidriv'])
  assert.deepEqual(external, ['e-torx', 'hex-6', 'hex-12', 'square'])

  for (const profile of DRIVE_PROFILES) {
    assert.ok(profile.sizes.some(s => s.code === profile.defaultSize), `${profile.id}: defaultSize`)
    assert.ok(profile.differences.length >= 1, `${profile.id}: differences`)
    assert.ok(profile.searchQuery.length > 0, `${profile.id}: searchQuery`)
  }
})

test('число вершин и дополнительные элементы каждого SVG-профиля соответствуют его геометрии', () => {
  const expectedVertices: Record<DriveProfileId, number> = {
    torx: 12,
    'torx-tr': 12,
    'e-torx': 12,
    xzn: 24,
    ribe: 24,
    'hex-internal': 6,
    'hex-6': 6,
    'hex-12': 24,
    square: 4,
    phillips: 12,
    pozidriv: 12,
  }

  for (const [id, count] of Object.entries(expectedVertices) as Array<[DriveProfileId, number]>) {
    const geom = buildProfileGeometry(id, 40)
    assert.equal(geom.vertices.length, count, `${id}: vertices`)
    assert.ok(geom.path.startsWith('M') && geom.path.endsWith('Z'), `${id}: closed path`)
  }

  assert.ok((buildProfileGeometry('torx-tr', 40).pinRadius ?? 0) > 0)
  assert.equal(buildProfileGeometry('torx', 40).pinRadius, undefined)
  assert.equal(buildProfileGeometry('pozidriv', 40).ticks?.length, 4)
  assert.equal(buildProfileGeometry('phillips', 40).ticks, undefined)
})

test('габарит SVG точно масштабируется по размеру в мм и масштабу экрана', () => {
  const scale = 5

  // Torx ISO 10664: T30 (A = 5.60 мм, B = 4.05 мм).
  const t30 = getDriveProfile('torx').sizes.find(s => s.code === 'T30')!
  assert.equal(t30.mm, 5.6)
  assert.equal(t30.innerMm, 4.05)
  const torxGeom = buildProfileGeometry('torx', t30.mm! * scale, t30.innerMm! / t30.mm!)
  assert.ok(Math.abs(torxGeom.height - 5.6 * scale) < 1e-9)
  assert.ok(Math.abs(torxGeom.outerRadius - (5.6 * scale) / 2) < 1e-9)

  // XZN DIN 34824: M10 (d1 = 9.69–9.84 мм → 9.77 мм).
  const xzn10 = getDriveProfile('xzn').sizes.find(s => s.code === 'M10')!
  assert.ok(xzn10.mm! >= 9.69 && xzn10.mm! <= 9.84)
  const xznGeom = buildProfileGeometry('xzn', xzn10.mm! * scale, xzn10.innerMm! / xzn10.mm!)
  assert.ok(Math.abs(xznGeom.width - xzn10.mm! * scale) < 1e-9)
  assert.ok(Math.abs(xznGeom.height - xzn10.mm! * scale) < 1e-9)

  // Шестигранник ISO 272 / ISO 2936: ширина по граням = s * scale, по углам = 2s / √3.
  for (const id of ['hex-internal', 'hex-6'] as const) {
    const hexGeom = buildProfileGeometry(id, 13 * scale)
    assert.ok(Math.abs(hexGeom.width - 13 * scale) < 1e-9)
    assert.ok(Math.abs(hexGeom.height - (2 * 13 * scale) / Math.sqrt(3)) < 1e-9)
  }

  // 12-гранная головка: описанный диаметр равен шестиграннику того же ключа s.
  const hex12Geom = buildProfileGeometry('hex-12', 14 * scale)
  assert.ok(Math.abs(hex12Geom.width - (2 * 14 * scale) / Math.sqrt(3)) < 1e-9)
  assert.ok(Math.abs(hex12Geom.height - hex12Geom.width) < 1e-9)

  // Квадрат ISO 1174-1: 1/2" → 12.70 мм, сторона = width = height.
  const sqHalf = getDriveProfile('square').sizes.find(s => s.code === '1/2"')!
  assert.equal(sqHalf.mm, 12.7)
  const sqGeom = buildProfileGeometry('square', sqHalf.mm! * scale)
  assert.ok(Math.abs(sqGeom.width - 12.7 * scale) < 1e-9)
  assert.ok(Math.abs(sqGeom.height - 12.7 * scale) < 1e-9)

  // Ribe: габарит по противоположным плоским вершинам зубьев = sizePx.
  const ribeGeom = buildProfileGeometry('ribe', 48)
  assert.ok(Math.abs(ribeGeom.height - 48) < 1e-9)

  // Phillips и Pozidriv: размах креста = sizePx.
  for (const id of ['phillips', 'pozidriv'] as const) {
    const cross = buildProfileGeometry(id, 44)
    assert.ok(Math.abs(cross.width - 44) < 1e-9)
    assert.ok(Math.abs(cross.height - 44) < 1e-9)
  }
})

test('профили без открытых 1:1 размеров в стандарте (Ribe, PH, PZ) не имеют mm и честно объясняют причину', () => {
  for (const id of ['ribe', 'phillips', 'pozidriv'] as const) {
    const profile = getDriveProfile(id)
    assert.ok(profile.noScaleReason, `${id}: noScaleReason`)
    assert.ok(profile.sizes.every(s => s.mm === undefined), `${id}: no mm for 1:1`)
  }
  for (const id of ['torx', 'torx-tr', 'e-torx', 'xzn', 'hex-internal', 'hex-6', 'hex-12', 'square'] as const) {
    const profile = getDriveProfile(id)
    let prev = 0
    for (const size of profile.sizes) {
      assert.ok(typeof size.mm === 'number' && size.mm > prev, `${id} ${size.code}: strictly increasing mm`)
      prev = size.mm!
    }
  }
})

test('фильтр каталога убирает чужие профили, товары не в наличии и дубли названий', () => {
  // Реальные названия из выдачи поиска "головка торцевая 6-гранная" — в начале часто стоят 12-гранные.
  const hex6Result = filterProfileProducts('hex-6', [
    { id: '1', name: 'Головка торцевая 12-ти гранная JTC-22606 (1/4", 6 мм)', stockStatus: 'in_stock' },
    { id: '2', name: 'Головка торцевая 6-гранная GARWIN PRO S0107 (1/4", 7 мм)', stockStatus: 'in_stock' },
    { id: '3', name: 'Головка торцевая 6-гранная GARWIN PRO S0107 (1/4", 7 мм)', stockStatus: 'in_stock' },
    { id: '4', name: 'Головка торцевая 6-гранная GARWIN PRO S0108 (1/4", 8 мм)', stockStatus: 'out_of_stock' },
    { id: '5', name: 'Головка-бита 6-гранная 1/4", 6 мм', stockStatus: 'in_stock' },
    { id: '6', name: 'Головка торцевая GARWIN PRO 610585-11, 3/8", 11 мм, 6-гранная', stockStatus: 'in_stock' },
  ])
  assert.deepEqual(hex6Result.map(p => p.id), ['2', '6'])

  // Обычный Torx не должен хватать биты с отверстием (TR).
  const torxResult = filterProfileProducts('torx', [
    { id: '1', name: '1/4" бита-торкс с отверстием 25ммL Т-9Н', stockStatus: 'in_stock' },
    { id: '2', name: '5/16" Бита торкс 30ммL, T25', stockStatus: 'in_stock' },
    { id: '3', name: 'Головка торцевая 1/4"DR, внешний TORX, Е8', stockStatus: 'in_stock' },
  ])
  assert.deepEqual(torxResult.map(p => p.id), ['2'])

  // Spline не должен пропускать PH.
  const xznResult = filterProfileProducts('xzn', [
    { id: '1', name: 'Бита крестовая PH2 25 мм', stockStatus: 'in_stock' },
    { id: '2', name: 'Бита SPLINE 12-гранная M10х30ммL', stockStatus: 'in_stock' },
  ])
  assert.deepEqual(xznResult.map(p => p.id), ['2'])

  // E-Torx пропускает «внешний TORX» и «Е-профиль», не пропускает внутренний T30.
  const etorxResult = filterProfileProducts('e-torx', [
    { id: '1', name: 'Головка Torx ударная 1/2" T30 Licota', stockStatus: 'in_stock' },
    { id: '2', name: 'S06H204 Головка торцевая 1/4"DR, внешний TORX®, Е4', stockStatus: 'in_stock' },
    { id: '3', name: 'Головка Е-профиль E10 1/2"', stockStatus: 'in_stock' },
  ])
  assert.deepEqual(etorxResult.map(p => p.id), ['2', '3'])
})
