import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  GAUGE_KEYS, GAUGE_THREADS, METRIC_PITCHES, UNC_TPI,
  gaugeCard, gaugeDiameter, gaugeHexagon, gaugeTicks, nearestThread, rulerMarks, savedGaugeScale,
} from '../../app/utils/screen-gauge.ts'

test('ID-1 поворачивается без изменения масштаба, слишком узкий экран не сжимает карту', () => {
  const horizontal = gaugeCard(5, 428)
  assert.equal(horizontal.portrait, false)
  assert.equal(horizontal.width, 428)
  assert.ok(Math.abs(horizontal.height - 269.9) < 1e-10)
  const vertical = gaugeCard(5, 360)
  assert.deepEqual(vertical, { width: horizontal.height, height: 428, portrait: true, fits: true })
  assert.equal(gaugeCard(5, 260).fits, false)
})

test('масштаб восстанавливается только при том же devicePixelRatio', () => {
  const saved = { scale: 5.37, dpr: 2 }
  assert.equal(savedGaugeScale(saved, 2), 5.37)
  assert.equal(savedGaugeScale(saved, 2.5), null)
  for (const scale of [null, '5', NaN, 0, -1, 100]) {
    assert.equal(savedGaugeScale({ scale, dpr: 2 }, 2), null)
  }
  assert.equal(savedGaugeScale(null, 2), null)
})

test('перетаскивание относительно исходной точки, с округлением до десятых и ограничением хода', () => {
  assert.equal(gaugeDiameter(10, -1.5, 5), 9.7)
  assert.equal(gaugeDiameter(9.7, 1.6, 5), 10)
  assert.equal(gaugeDiameter(10, -1000, 4), 0.1)
  assert.equal(gaugeDiameter(10, 1000, 4), 25)
})

test('учитывается фактический наружный диаметр болта, в том числе между соседними номиналами', () => {
  for (const row of GAUGE_THREADS) {
    assert.equal(nearestThread(row.d), row)
    assert.equal(nearestThread(row.min), row)
    assert.ok(METRIC_PITCHES.includes(row.pitch))
    assert.ok(GAUGE_KEYS.includes(row.iso) && GAUGE_KEYS.includes(row.din))
    assert.ok(Math.abs(row.d - row.pitch - row.drill) < 0.051)
  }
  for (const mm of [9.7, 9.8, 9.9, 10]) assert.equal(nearestThread(mm)?.d, 10)
  assert.equal(nearestThread(3.2)?.d, 3.5)
  assert.equal(nearestThread(1), null)
  assert.equal(nearestThread(11), null)
  assert.equal(nearestThread(25), null)
})

test('четыре отличия ISO от DIN, свёрла под режущий метчик', () => {
  assert.deepEqual(GAUGE_THREADS.filter(r => r.iso !== r.din).map(r => [r.d, r.iso, r.din]), [
    [10, 16, 17], [12, 18, 19], [14, 21, 22], [22, 34, 32],
  ])
  assert.equal(nearestThread(8)?.drill, 6.8)
  assert.equal(nearestThread(10)?.drill, 8.5)
  assert.equal(nearestThread(12)?.drill, 10.2)
})

test('десять рисок дают девять шагов без накопления ошибки округления', () => {
  assert.deepEqual(gaugeTicks(0.5, false, 5), [0, 2.5, 5, 7.5, 10, 12.5, 15, 17.5, 20, 22.5])
  for (const tpi of UNC_TPI) {
    const ticks = gaugeTicks(tpi, true, 5.37)
    assert.equal(ticks.length, 10)
    assert.ok(Math.abs(ticks[9]! * tpi / 5.37 - 9 * 25.4) < 1e-10)
  }
})

test('ключ измеряется по параллельным граням правильного шестигранника', () => {
  for (const size of [5.5, 17, 36]) {
    const points = gaugeHexagon(size, 5)
    assert.equal(points.length, 6)
    const xs = points.map(([x]) => x)
    assert.equal(Math.max(...xs) - Math.min(...xs), size * 5)
    for (const [x, y] of points) {
      assert.ok(Math.abs(Math.hypot(x, y) - size * 5 / Math.sqrt(3)) < 1e-10)
    }
  }
})

test('линейка: только целые миллиметры, которые помещаются, сантиметры длиннее', () => {
  const marks = rulerMarks(100, 6)
  assert.equal(marks.length, 17)
  assert.deepEqual(marks[10], { mm: 10, at: 60, size: 34 })
  assert.ok(marks[5]!.size > marks[4]!.size && marks[5]!.size < marks[10]!.size)
  assert.equal(rulerMarks(-24, 6).length, 1)
})
