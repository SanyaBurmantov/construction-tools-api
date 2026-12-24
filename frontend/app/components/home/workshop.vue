<script setup lang="ts">
/**
 * «Для цеха и СТО» на главной: заводы и сервисы дают больше всего заявок
 * (владелец, 24.12.2026), а их разделы лежат в глубине каталога.
 */
type TreeNode = { slug: string, name: string, image: string | null, productCount: number, children?: TreeNode[] }

const SLUGS = [
  'plastiny-tverdosplavnye',
  'tokarnye-derzhavki',
  'rezcy-tokarnye',
  'metallorezhushchii-instrument-sverla',
  'metchiki',
  'frezy',
  'nerzhaveyushchii-krepezh',
  'podemnoe-oborudovanie',
]

const { apiBase } = useSite()

/** В страницу уходят только эти разделы. Не ответило — блока просто нет. */
const { data: categories } = await useAsyncData('home-workshop', async () => {
  const found = new Map<string, TreeNode>()
  const walk = (nodes: TreeNode[]) => nodes.forEach((node) => {
    if (SLUGS.includes(node.slug) && node.productCount > 0) found.set(node.slug, node)
    walk(node.children ?? [])
  })
  walk(await $fetch<TreeNode[]>(`${apiBase}/categories/tree`))
  return SLUGS.flatMap((slug) => {
    const node = found.get(slug)
    return node ? [{ slug, name: node.name, image: node.image, count: node.productCount }] : []
  })
})
</script>

<template>
  <section v-if="categories?.length" class="workshop">
    <header>
      <h2>Для цеха и СТО</h2>
      <UiButton variant="link" to="/snabzhenie-predpriyatii">Все разделы для предприятий →</UiButton>
    </header>
    <div class="grid">
      <UiCategoryCard
        v-for="category in categories"
        :key="category.slug"
        :name="category.name"
        :to="`/catalog/${category.slug}`"
        :count="category.count"
        :image="category.image"
        variant="compact"
      />
    </div>
  </section>
</template>

<style scoped>
.workshop {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

header {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-2) var(--space-4);
}

h2 {
  margin: 0;
  font-size: var(--text-xl);
}

.grid {
  display: grid;
  gap: var(--space-3);
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
}
</style>
