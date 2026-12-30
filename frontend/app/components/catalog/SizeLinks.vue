<script setup lang="ts">
import type { SizeFamily } from '~/types/api'

/**
 * Ссылки на страницы «по размеру» в разделах и статьях, где размер и ищут.
 * `brand` — посадочная раздел × бренд: только размеры, которые есть у марки.
 */
const props = defineProps<{
  category?: string
  categories?: string[]
  ancestors?: string[]
  brand?: string
}>()

const categorySlugs = computed(() =>
  props.categories?.length
    ? props.categories
    : props.category
      ? [props.category]
      : [],
)

/** Как `SIZE_FAMILIES[…].categories` на бэкенде: остальным разделам запрос не нужен. */
const WITH_SIZES = [
  'plastiny-tverdosplavnye', 'tokarnye-derzhavki', 'metchiki', 'plashki', 'frezy-borfrezy',
  'cangi', 'patrony-cangovye', 'stanochnaya-osnastka-i-prisposobleniya',
  'osnastka-k-elektroinstrumentu-koronki', 'koronki-bimetallicheskie', 'koronki-almaznye-dlya-tverdoi-keramiki', 'koronki-burovye-dlya-perforatorov-sds-plus',
  'kompressory', 'porshnevye-kompressory', 'kompressory-porshnevye-pryamoi-privod', 'pryamoi-koaksialnyi-privod-maslyanye', 'remennoi-privod-maslyanye',
  'metricheskii-krepezh', 'zaklepki', 'zaklepka-rezbovaya-cilindricheskii-bortik', 'shpilka-rezbovaya-din-975',
  'bolt-shestigrannyi-din-933-prochnost-5-8', 'bolt-shestigrannyi-din-933-prochnost-8-8', 'bolt-shestigrannyi-gost-7798-70-prochnost-10-9',
  'gaika-shestigrannaya-din-934-prochnost-6', 'gaika-shestigrannaya-din-934-prochnost-8', 'gaika-so-stopornym-kolcom-din-985',
  'shaiba-ploskaya-din-125', 'shaiba-uvelichennaya-din-9021', 'shaiba-grover-din-127',
  'vint-s-vnutrennim-shestigrannikom-din-912', 'vint-s-potainoi-golovkoi-din-965', 'vint-s-polusfericheskoi-golovkoi-din-7985',
  'elektroinstrumenty-bull-makita-wortex-fiolent-pilenie-torcovochnye-pily',
  'uglovye-shlifmashiny-bolgarki', 'elektroinstrumenty-bull-makita-wortex-fiolent-obshchestroitelnyi-instrument-ugloshlifmashiny', 'akkumulyatornaya-tehnika-akkumulyatornye-ugloshlifmashiny', 'akkumulyatornye-ushm',
  'elektroinstrument-shurupoverty', 'akkumulyatornaya-tehnika-akkumulyatornye-dreli-shurupoverty', 'akkumulyatornaya-tehnika-akkumulyatornye-shurupoverty', 'akkumulyatornaya-tehnika-akkumulyatornye-udarnye-dreli-shurupoverty',
  'elektroinstrument-gaikoverty', 'gaikoverty-akkumulyatornye-udarnye', 'akkumulyatornaya-tehnika-akkumulyatornye-gaikoverty',
  'elektroinstrument-perforatory', 'akkumulyatornye-perforatory',
  'cirkulyarnye-ruchnye-pily', 'akkumulyatornye-cirkulyarnye-pily', 'elektropily',
  'podkatnye-gidravlicheskie-domkraty',
  'dvuhstoechnye-podemniki',
]

/** Корневой раздел крепежа: полный ряд — в «Метрическом», здесь ходовое: пять рядов уводили товары за экран телефона. */
const FASTENERS = 'krepezh'
const FASTENER_SIZES = /^(?:bolty|gaiki|shaiby)-m(?:6|8|10|12)$/

const matchedSizeCategories = computed(() =>
  props.category === FASTENERS ? ['metricheskii-krepezh'] : categorySlugs.value.filter(slug => WITH_SIZES.includes(slug)),
)
const tools = computed(() => toolsForSections(categorySlugs.value, props.ancestors))
const { apiBase } = useSite()
const { data: families } = await useAsyncData<SizeFamily[]>(
  () => `size-links:${props.category ?? ''}:${matchedSizeCategories.value.join(',')}:${props.brand ?? ''}`,
  async () => {
    if (!matchedSizeCategories.value.length) return []
    const groups = await Promise.all(
      matchedSizeCategories.value.map(slug =>
        $fetch<SizeFamily[]>(`${apiBase}/size-pages`, { params: { category: slug, brand: props.brand } }).catch(() => []),
      ),
    )
    const seen = new Set<string>()
    const unique = groups.flat().filter((group) => {
      if (seen.has(group.family)) return false
      seen.add(group.family)
      return true
    })
    if (props.category !== FASTENERS) return unique
    return unique
      .map(group => ({ ...group, pages: group.pages.filter(page => FASTENER_SIZES.test(page.slug)) }))
      .filter(group => group.pages.length)
  },
  { default: () => [] },
)
</script>

<template>
  <nav v-for="family in families" :key="family.family" class="sizes" :aria-label="family.title">
    <span class="label">{{ family.title }}{{ brand ? ' — все марки' : '' }}</span>
    <div class="chips u-scroll">
      <NuxtLink v-for="item in family.pages" :key="item.slug" :to="`/podbor/${item.slug}`" class="chip">
        {{ item.h1.replace(/: патроны и оправки$/, '') }} <span>{{ item.count }}</span>
      </NuxtLink>
    </div>
  </nav>
  <NuxtLink v-for="tool in tools" :key="tool.to" :to="tool.to" class="calculator">{{ tool.label }}</NuxtLink>
</template>

<style scoped>
.sizes {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.label {
  color: var(--text-muted);
  font-size: var(--text-xs);
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

/* Одна строка на семейство: у крепежа их пять, и товары уехали бы за экран. */
.chips {
  display: flex;
  overflow-x: auto;
  gap: var(--space-2);
}

.chip {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  padding: var(--space-1) var(--space-3);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-full);
  background: var(--surface-card);
  color: var(--text-strong);
  font-size: var(--text-sm);
  gap: var(--space-2);
}

.calculator {
  align-self: flex-start;
  color: var(--text-link);
  font-size: var(--text-sm);
  font-weight: 600;
}

.chip:hover {
  border-color: var(--brand);
}

.chip span {
  color: var(--text-muted);
  font-size: var(--text-xs);
}
</style>
