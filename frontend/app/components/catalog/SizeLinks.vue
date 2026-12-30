<script setup lang="ts">
import type { SizeFamily } from '~/types/api'

/** Ссылки на страницы «по размеру» в разделах и статьях, где размер и ищут. */
const props = defineProps<{ category?: string, categories?: string[] }>()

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

/** Разделы, где к инструменту сразу нужны обороты и подача. */
const WITH_CUTTING_DATA = [
  'metallorezhushchii-instrument', 'sverla-po-metallu', 'sverla-korpusnye', 'frezy', 'frezy-koncevye-tverdosplavnye',
  'frezy-otreznye', 'frezy-borfrezy', 'rezcy-tokarnye', 'metchiki', 'plashki', 'rezbonareznoi-instrument',
  'plastiny-tverdosplavnye', 'tokarnye-derzhavki',
]

/** Крепёж продают и штуками, и на вес: рядом нужен пересчёт. */
const WITH_WEIGHT = [
  'krepezh', 'metricheskii-krepezh', 'nerzhaveyushchii-krepezh', 'bolty-vinty-shpilki', 'gaiki-shaiby',
  'bolt-shestigrannyi-din-933-prochnost-5-8', 'bolt-shestigrannyi-din-933-prochnost-8-8', 'bolt-shestigrannyi-din-933-a2',
  'bolt-shestigrannyi-5-8-vesovoi', 'bolt-shestigrannyi-8-8-vesovoi', 'bolt-shestigrannyi-gost-7798-70-prochnost-10-9',
  'gaika-shestigrannaya-din-934-prochnost-6', 'gaika-shestigrannaya-din-934-prochnost-8', 'gaika-shestigrannaya-din-934-a2',
  'gaika-shestigrannaya-6-vesovaya', 'gaika-shestigrannaya-8-vesovaya', 'shaiba-ploskaya-din-125', 'shaiba-ploskaya-din-125-a2',
  'shaiba-ploskaya-vesovaya', 'shpilka-rezbovaya-din-975', 'shpilka-rezbovaya-din-976-a2',
]

const matchedSizeCategories = computed(() =>
  categorySlugs.value.filter(slug => WITH_SIZES.includes(slug)),
)
const hasCuttingData = computed(() =>
  categorySlugs.value.some(slug => WITH_CUTTING_DATA.includes(slug)),
)
const hasWeight = computed(() =>
  categorySlugs.value.some(slug => WITH_WEIGHT.includes(slug)),
)

const { apiBase } = useSite()
const { data: families } = await useAsyncData<SizeFamily[]>(
  () => `size-links:${matchedSizeCategories.value.join(',')}`,
  async () => {
    if (!matchedSizeCategories.value.length) return []
    const groups = await Promise.all(
      matchedSizeCategories.value.map(slug =>
        $fetch<SizeFamily[]>(`${apiBase}/size-pages`, { params: { category: slug } }).catch(() => []),
      ),
    )
    const seen = new Set<string>()
    return groups.flat().filter((group) => {
      if (seen.has(group.family)) return false
      seen.add(group.family)
      return true
    })
  },
  { default: () => [] },
)
</script>

<template>
  <nav v-for="family in families" :key="family.family" class="sizes" :aria-label="family.title">
    <span class="label">{{ family.title }}</span>
    <div class="chips u-scroll">
      <NuxtLink v-for="item in family.pages" :key="item.slug" :to="`/podbor/${item.slug}`" class="chip">
        {{ item.h1.replace(/: патроны и оправки$/, '') }} <span>{{ item.count }}</span>
      </NuxtLink>
    </div>
  </nav>
  <NuxtLink v-if="hasCuttingData" to="/podbor/rezhimy-rezaniya" class="calculator">
    Калькулятор режимов резания: обороты и подача →
  </NuxtLink>
  <NuxtLink v-if="hasWeight" to="/podbor/ves-krepezha" class="calculator">
    Калькулятор веса крепежа: килограммы и штуки →
  </NuxtLink>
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
