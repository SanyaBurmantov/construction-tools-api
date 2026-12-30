import { readJson, removeStored, writeJson } from '~/utils/safe-storage'
import { savedGaugeScale } from '~/utils/screen-gauge'

const STORAGE_KEY = 'screen-gauge'

/** Сколько CSS-пикселей в миллиметре экрана: калибровка по карте, общая для калибра и линейки. */
export function useScreenScale() {
  const scale = ref(3.78) // Начальное приближение при 96 CSS-пикселях на дюйм.
  const calibrated = ref(false)
  const scaleChanged = ref(false)
  const zoomed = ref(false)
  let dpr = 1
  let stopListening: () => void

  onMounted(() => {
    dpr = window.devicePixelRatio
    const saved = readJson<unknown>(STORAGE_KEY)
    const restored = savedGaugeScale(saved, dpr)
    if (restored) {
      scale.value = restored
      calibrated.value = true
    } else {
      scaleChanged.value = Boolean(saved)
      // У телефонов около 6 пикселей на миллиметр: с масштаба монитора карта
      // перевернулась бы посреди настройки.
      if (window.matchMedia('(pointer: coarse)').matches) scale.value = 6
    }

    // При переносе окна между мониторами плотность может измениться без resize.
    let resolution = window.matchMedia(`(resolution: ${dpr}dppx)`)
    function checkScale() {
      zoomed.value = (window.visualViewport?.scale ?? 1) !== 1
      if (dpr === window.devicePixelRatio) return
      dpr = window.devicePixelRatio
      calibrated.value = false
      scaleChanged.value = true
      removeStored(STORAGE_KEY)
      resolution.removeEventListener('change', checkScale)
      resolution = window.matchMedia(`(resolution: ${dpr}dppx)`)
      resolution.addEventListener('change', checkScale)
    }
    checkScale()
    resolution.addEventListener('change', checkScale)
    window.addEventListener('resize', checkScale)
    window.visualViewport?.addEventListener('resize', checkScale)
    stopListening = () => {
      resolution.removeEventListener('change', checkScale)
      window.removeEventListener('resize', checkScale)
      window.visualViewport?.removeEventListener('resize', checkScale)
    }
  })
  onBeforeUnmount(() => stopListening?.())

  function calibrate() {
    writeJson(STORAGE_KEY, { scale: scale.value, dpr })
    calibrated.value = true
    scaleChanged.value = false
  }

  return { scale, calibrated, scaleChanged, zoomed, calibrate }
}
