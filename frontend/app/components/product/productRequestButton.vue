<script setup lang="ts">
import type { CatalogProduct } from '~/composables/useProductActions'
import { useRequestListStore } from '~/stores/request-list'

/** «В заявку» — вместо корзины у товара без цены; потом ведёт в саму заявку. */
const props = withDefaults(
  defineProps<{
    product: Pick<CatalogProduct, 'name' | 'sku'>
    quantity?: number
    size?: 'sm' | 'md' | 'lg'
    block?: boolean
  }>(),
  { quantity: 1, size: 'sm', block: false }
)

const list = useRequestListStore()
const toast = useAppToast()
const line = computed(() => ({
  code: props.product.sku ?? undefined,
  name: props.product.name,
  quantity: props.quantity,
}))
const added = computed(() => list.has(line.value))

// После гидратации: заявка лежит в браузере, а HTML общий для всех.
onMounted(() => list.load())

function add() {
  if (list.add(line.value)) toast.success(`«${props.product.name}» в заявке. Позиций: ${list.count}`)
  else toast.warning('Заявка полна — отправьте её менеджеру и начните новую')
}
</script>

<template>
  <UiButton v-if="added" variant="secondary" :size="size" :block="block" to="/zayavka" title="Открыть заявку">
    {{ size === 'sm' ? 'В заявке' : 'Открыть заявку' }}
  </UiButton>
  <UiButton
    v-else
    :size="size"
    :block="block"
    :aria-label="`Добавить «${product.name}» в заявку`"
    @click="add"
  >
    В заявку
  </UiButton>
</template>
