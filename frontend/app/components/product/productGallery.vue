<script setup lang="ts">
  type GalleryImage = { id?: string; url: string; alt?: string | null }

  const props = defineProps<{
    images: GalleryImage[]
    name: string
    /** Фото — одно на весь тип инструмента: размеры показывает схема, второй картинкой. */
    withScheme?: boolean
  }>()

  const SCHEME = 'scheme'

  const activeIndex = ref(0)
  const zoomOpen = ref(false)
  const thumbnails = ref<HTMLElement | null>(null)
  const failedImages = ref(new Set<string>())
  const hasScheme = computed(() => Boolean(productScheme(props.name)))
  const slides = computed<GalleryImage[]>(() =>
    props.withScheme && hasScheme.value && props.images.length
      ? [...props.images, { id: SCHEME, url: SCHEME }]
      : props.images
  )
  const selectedImage = computed(() => slides.value[activeIndex.value])
  const isScheme = computed(() => selectedImage.value?.url === SCHEME)
  const hasImage = computed(
    () => selectedImage.value && !isScheme.value && !failedImages.value.has(selectedImage.value.url)
  )
  const multiple = computed(() => slides.value.length > 1)
  const counter = computed(() => `${activeIndex.value + 1} / ${slides.value.length}`)

  /** Prev/next, drawn on the stage and again in the zoom modal. */
  const ARROWS = [
    { step: -1, class: 'is-prev', label: 'Предыдущее фото', icon: 'chevron-left' },
    { step: 1, class: 'is-next', label: 'Следующее фото', icon: 'chevron-right' },
  ] as const
  const prefersReducedMotion = ref(false)

  watch(
    () => props.images,
    () => {
      activeIndex.value = 0
      zoomOpen.value = false
      failedImages.value = new Set()
    }
  )

  onMounted(() => {
    prefersReducedMotion.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    document.addEventListener('keydown', onZoomKeydown)
  })

  onBeforeUnmount(() => document.removeEventListener('keydown', onZoomKeydown))

  // The zoom modal is teleported out of this section, so its arrow keys reach
  // only the document.
  function onZoomKeydown(event: KeyboardEvent) {
    if (zoomOpen.value && !event.defaultPrevented) onKeydown(event)
  }

  function selectImage(index: number) {
    if (!slides.value.length) return
    activeIndex.value = (index + slides.value.length) % slides.value.length
    nextTick(() => {
      const strip = thumbnails.value
      const thumbnail = strip?.children[activeIndex.value] as HTMLElement | undefined
      if (!strip || !thumbnail) return
      strip.scrollTo({
        left: thumbnail.offsetLeft - (strip.clientWidth - thumbnail.clientWidth) / 2,
        behavior: prefersReducedMotion.value ? 'instant' : 'smooth'
      })
    })
  }

  function onKeydown(event: KeyboardEvent) {
    if (!multiple.value) return
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      selectImage(activeIndex.value + (event.key === 'ArrowLeft' ? -1 : 1))
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      selectImage(event.key === 'Home' ? 0 : slides.value.length - 1)
    }
  }

  let touchStart: { x: number; y: number } | undefined
  let suppressClick = false

  function onTouchStart(event: TouchEvent) {
    suppressClick = false
    const touch = event.touches[0]
    touchStart =
      event.touches.length === 1 && touch ? { x: touch.clientX, y: touch.clientY } : undefined
  }

  function onTouchEnd(event: TouchEvent) {
    const touch = event.changedTouches[0]
    if (!touchStart || !touch) return
    const dx = touch.clientX - touchStart.x
    const dy = touch.clientY - touchStart.y
    touchStart = undefined
    if (multiple.value && Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      suppressClick = true
      selectImage(activeIndex.value + (dx < 0 ? 1 : -1))
    }
  }

  function openZoom() {
    if (!suppressClick && (hasImage.value || isScheme.value)) zoomOpen.value = true
    suppressClick = false
  }
</script>

<template>
  <section class="product-gallery" aria-label="Фотографии товара" @keydown="onKeydown">
    <div
      class="gallery-stage"
      @touchstart.passive="onTouchStart"
      @touchend.passive="onTouchEnd"
      @touchcancel="touchStart = undefined"
    >
      <div v-if="$slots.default" class="gallery-flags"><slot /></div>
      <button
        v-if="hasImage && selectedImage"
        type="button"
        class="gallery-image"
        aria-label="Увеличить фотографию товара"
        @click="openZoom"
      >
        <!-- Resized (480 / 960 for retina) instead of the supplier's 1200px
             original; the zoom below takes our largest stored size. -->
        <ProductThumb
          :key="selectedImage.url"
          :src="selectedImage.url"
          :alt="selectedImage.alt || name"
          :width="480"
          priority
          draggable="false"
        />
        <span class="zoom-hint" aria-hidden="true">
          <UiIcon name="expand" :size="18" :stroke-width="1.8" />
        </span>
      </button>
      <button
        v-else-if="isScheme"
        type="button"
        class="gallery-image is-scheme"
        aria-label="Увеличить схему с размерами"
        @click="openZoom"
      >
        <ProductScheme :name="name" width="480" height="460" />
        <span class="zoom-hint" aria-hidden="true">
          <UiIcon name="expand" :size="18" :stroke-width="1.8" />
        </span>
      </button>
      <figure v-else-if="hasScheme" class="gallery-empty is-scheme">
        <ProductScheme :name="name" width="480" height="460" />
        <figcaption>Схема инструмента, фото пока нет</figcaption>
      </figure>
      <div v-else class="gallery-empty" role="img" :aria-label="`Нет фотографии: ${name}`">
        <UiIcon name="box" :size="72" :stroke-width="1.8" />
        <span>Фото пока нет</span>
      </div>
      <template v-if="multiple">
        <button
          v-for="arrow in ARROWS"
          :key="arrow.step"
          type="button"
          class="gallery-arrow"
          :class="arrow.class"
          :aria-label="arrow.label"
          @click="selectImage(activeIndex + arrow.step)"
        >
          <UiIcon :name="arrow.icon" :size="20" :stroke-width="1.8" />
        </button>
        <span class="gallery-count" aria-live="polite" aria-atomic="true">{{ counter }}</span>
      </template>
    </div>

    <div v-if="multiple" ref="thumbnails" class="gallery-thumbnails" aria-label="Выбор фотографии">
      <button
        v-for="(image, index) in slides"
        :key="image.id || `${image.url}-${index}`"
        type="button"
        class="gallery-thumbnail"
        :class="{ 'is-active': index === activeIndex }"
        :aria-label="image.url === SCHEME ? 'Показать схему с размерами' : `Показать фото ${index + 1}`"
        :aria-current="index === activeIndex ? 'true' : undefined"
        @click="selectImage(index)"
      >
        <ProductScheme v-if="image.url === SCHEME" :name="name" width="60" height="60" />
        <ProductThumb v-else :src="image.url" :alt="image.alt || name" :width="60" draggable="false" />
      </button>
    </div>

    <UiModal v-model:open="zoomOpen" size="xl" :title="name">
      <div
        class="gallery-stage is-zoom"
        @touchstart.passive="onTouchStart"
        @touchend.passive="onTouchEnd"
        @touchcancel="touchStart = undefined"
      >
        <img
          v-if="hasImage && selectedImage"
          :src="mediaLargest(selectedImage.url)"
          :alt="selectedImage.alt || name"
          width="960"
          height="960"
          class="zoom-image"
          draggable="false"
          @error="failedImages.add(selectedImage.url)"
        >
        <div v-else-if="isScheme" class="gallery-empty is-scheme">
          <ProductScheme :name="name" width="960" height="920" />
        </div>
        <div v-else class="gallery-empty">Фото пока нет</div>
        <template v-if="multiple">
          <button
            v-for="arrow in ARROWS"
            :key="arrow.step"
            type="button"
            class="gallery-arrow"
            :class="arrow.class"
            :aria-label="arrow.label"
            @click="selectImage(activeIndex + arrow.step)"
          >
            <UiIcon :name="arrow.icon" :size="20" :stroke-width="1.8" />
          </button>
          <span class="gallery-count" aria-live="polite" aria-atomic="true">{{ counter }}</span>
        </template>
      </div>
    </UiModal>
  </section>
</template>

<style scoped>
  .product-gallery {
    position: sticky;
    top: calc(var(--header-height) + var(--space-4));
    min-width: 0;
  }

  .gallery-stage {
    position: relative;
    max-width: 100%;
    height: 480px;
    overflow: hidden;
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-lg);
    background: var(--surface-card);
    touch-action: pan-y pinch-zoom;
  }

  .gallery-flags {
    position: absolute;
    z-index: 1;
    top: var(--space-4);
    left: var(--space-4);
    pointer-events: none;
  }

  .gallery-image,
  .gallery-empty {
    display: flex;
    width: 100%;
    min-width: 0;
    height: 100%;
    align-items: center;
    justify-content: center;
    padding: 48px 56px;
  }

  .gallery-image {
    cursor: zoom-in;
  }

  /* min-width/max-width: the photo is a flex item, and Safari sizes a flex
     image's minimum from its aspect ratio — a wide supplier photo stretched
     its box, and with it the page, past the phone's screen. */
  .gallery-image :deep(img),
  .zoom-image {
    display: block;
    width: 100%;
    min-width: 0;
    max-width: 100%;
    height: 100%;
    object-fit: contain;
  }

  .gallery-empty {
    flex-direction: column;
    color: var(--text-subtle);
    gap: var(--space-3);
  }

  .gallery-empty.is-scheme {
    padding: var(--space-4);
    margin: 0;
    font-size: var(--text-sm);
  }

  .gallery-image.is-scheme {
    padding: var(--space-4) 56px 48px;
  }

  .is-scheme > svg {
    display: block;
    width: 100%;
    min-height: 0;
    flex: 1;
  }

  .zoom-hint {
    position: absolute;
    right: 16px;
    bottom: 16px;
    display: grid;
    width: 32px;
    height: 32px;
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-sm);
    background: var(--surface-card);
    color: var(--text-muted);
    place-items: center;
  }

  .gallery-arrow {
    position: absolute;
    z-index: 2;
    top: 50%;
    display: grid;
    width: 40px;
    height: 40px;
    border: 1px solid var(--border-subtle);
    border-radius: 50%;
    background: var(--surface-card);
    color: var(--text-strong);
    box-shadow: var(--shadow-sm);
    transform: translateY(-50%);
    transition:
      border-color var(--duration-fast),
      color var(--duration-fast);
    place-items: center;
  }

  .gallery-arrow:hover {
    border-color: var(--brand);
    color: var(--brand);
  }

  .is-prev {
    left: 12px;
  }
  .is-next {
    right: 12px;
  }

  .gallery-count {
    position: absolute;
    bottom: 16px;
    left: 50%;
    padding: 4px 12px;
    border-radius: var(--radius-full);
    background: var(--surface-active);
    color: var(--text-muted);
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;
    transform: translateX(-50%);
  }

  .gallery-thumbnails {
    position: relative;
    display: flex;
    max-width: 100%;
    overflow-x: auto;
    padding: 4px;
    margin-top: 12px;
    gap: 10px;
    overscroll-behavior-x: contain;
    scroll-snap-type: x proximity;
  }

  .gallery-thumbnail {
    width: 76px;
    height: 76px;
    flex: 0 0 76px;
    padding: 8px;
    border: 2px solid var(--border-subtle);
    border-radius: var(--radius-sm);
    background: var(--surface-card);
    scroll-snap-align: center;
    transition: border-color var(--duration-fast);
  }

  .gallery-thumbnail:hover {
    border-color: var(--border-strong);
  }
  .gallery-thumbnail.is-active {
    border-color: var(--brand);
  }

  .gallery-thumbnail svg,
  .gallery-thumbnail :deep(img) {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  .gallery-image:focus-visible {
    outline-offset: -4px;
  }

  .is-zoom {
    height: min(65dvh, 680px);
    border: 0;
  }

  .zoom-image {
    padding: 32px 56px;
  }

  /* A screen too short for the whole gallery under the header would pin a
     cut-off one and hide the thumbnails; it scrolls with the page instead. */
  @media (max-height: 700px) {
    .product-gallery {
      position: static;
    }
  }

  @media (max-width: 1024px) {
    .product-gallery {
      position: static;
    }
    .gallery-stage {
      height: 360px;
    }
    .is-zoom {
      height: 60dvh;
    }
  }

  @media (max-width: 640px) {
    .gallery-stage {
      height: 300px;
    }
    .gallery-image {
      padding: 40px 48px;
    }
    .gallery-arrow {
      width: 36px;
      height: 36px;
    }
    .is-prev {
      left: 8px;
    }
    .is-next {
      right: 8px;
    }
    .gallery-thumbnail {
      width: 64px;
      height: 64px;
      flex-basis: 64px;
    }
    .is-zoom {
      height: 55dvh;
    }
    .zoom-image {
      padding: 32px 44px;
    }
  }
</style>
