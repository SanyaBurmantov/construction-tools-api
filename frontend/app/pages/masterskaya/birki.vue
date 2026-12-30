<script setup lang="ts">
import { encode } from 'uqr'
import { useRequestListStore } from '~/stores/request-list'
import { tagHash, type Tag } from '~/utils/request-link'

usePageSeo({
  title: 'QR-бирки на ящики с расходниками — напечатать',
  description: 'Бирка с QR-кодом на ящик с пластинами, свёрлами, крепежом. Кончаются — наведите камеру телефона: товар и количество сразу в заявке. Без приложения.',
  path: '/masterskaya/birki',
})

const { absoluteUrl } = useSite()
const list = useRequestListStore()

/** Своя копия: норма на бирке не должна менять количество в текущей заявке. */
const tags = ref<(Tag & { name: string })[]>([])
/** Без артикула скан открывал бы не товар, а поиск. */
const withoutCode = ref(0)
onMounted(() => {
  list.load()
  tags.value = list.items.flatMap(({ code, ...line }) => (code ? [{ code, ...line }] : []))
  withoutCode.value = list.items.length - tags.value.length
})

/** Клетки кода одной линией: SVG печатается чётко на любом принтере. */
function qr(tag: Tag) {
  // Q — читается, даже если четверть наклейки в масле или стёрта.
  const { data, size } = encode(absoluteUrl(`/zayavka${tagHash(tag)}`), { ecc: 'Q', border: 1 })
  const path = data.flatMap((row, y) => row.flatMap((dark, x) => (dark ? [`M${x} ${y}h1v1h-1z`] : []))).join('')
  return { path, size }
}
const print = () => window.print()
</script>

<template>
  <div class="tags">
    <UiBreadcrumbs :items="[{ label: 'Главная', to: '/' }, { label: 'Мастерская', to: '/masterskaya' }, { label: 'QR-бирки' }]" />
    <header>
      <h1>QR-бирки на ящики с расходниками</h1>
      <p>Кончаются пластины или свёрла — мастер наводит камеру телефона на бирку, и товар с нужным количеством уже в заявке. Приложение и регистрация не нужны.</p>
    </header>

    <ol class="steps">
      <li>Соберите в <NuxtLink to="/zayavka">заявку</NuxtLink> то, что покупаете постоянно.</li>
      <li>Проверьте здесь, сколько брать за раз, и распечатайте лист А4.</li>
      <li>Наклейте бирки на ящики. Отсканировали несколько — отправьте одну заявку нам или своему снабженцу.</li>
    </ol>

    <ClientOnly>
      <UiEmpty
        v-if="!tags.length"
        icon="grid"
        title="Печатать пока нечего"
        description="Добавьте в заявку товары: по артикулам, из Excel или кнопкой «В заявку» в каталоге. Где артикула нет, выберите товар из списка."
      >
        <UiButton to="/zayavka">Собрать заявку</UiButton>
      </UiEmpty>
      <template v-else>
        <div class="actions">
          <UiButton size="lg" @click="print">Напечатать</UiButton>
          <span>Бирок: {{ tags.length }}. Цена на бирке не печатается: сайт покажет сегодняшнюю.<template v-if="withoutCode"> Без артикула: {{ withoutCode }} — выберите для них товар в заявке.</template></span>
        </div>
        <ul class="tag-sheet">
          <li v-for="(tag, index) in tags" :key="tag.code">
            <svg :viewBox="`0 0 ${qr(tag).size} ${qr(tag).size}`" role="img" :aria-label="`QR-код: ${tag.name}`" shape-rendering="crispEdges">
              <path :d="qr(tag).path" fill="#000" />
            </svg>
            <div class="about">
              <strong>{{ tag.name }}</strong>
              <span>Арт. {{ tag.code }}</span>
              <span>Заказать: {{ tag.quantity }} {{ tag.unit }}</span>
              <span class="site">gost.by</span>
            </div>
            <div class="edit">
              <UiQuantity v-model="tag.quantity" size="sm" />
              <UiButton size="sm" variant="ghost" @click="tags.splice(index, 1)">Не печатать</UiButton>
            </div>
          </li>
        </ul>
      </template>
    </ClientOnly>
  </div>
</template>

<style scoped lang="scss">
.tags {
  display: grid;
  gap: var(--space-5);
  grid-template-columns: minmax(0, 1fr);
}

header p {
  max-width: 720px;
  margin: var(--space-2) 0 0;
  color: var(--text-muted);
}

.steps {
  max-width: 720px;
  padding-left: var(--space-5);
  margin: 0;
  list-style: decimal;
}

.steps a {
  color: var(--text-link);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  color: var(--text-muted);
  font-size: var(--text-sm);
  gap: var(--space-3);
}

.tag-sheet {
  display: grid;
  padding: 0;
  margin: 0;
  gap: var(--space-3);
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr));
  list-style: none;

  li {
    display: grid;
    align-items: start;
    padding: var(--space-3);
    border: 1px dashed var(--border-default);
    border-radius: var(--radius-sm);
    /* Чёрное на белом и в тёмной теме: иначе камера код не прочитает. */
    background: #fff;
    color: #000;
    gap: var(--space-3);
    grid-template-columns: 110px minmax(0, 1fr);
  }

  svg {
    width: 100%;
  }
}

.about {
  display: grid;
  font-size: var(--text-xs);
  gap: var(--space-1);

  strong {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    font-size: var(--text-sm);
    -webkit-line-clamp: 4;
    overflow-wrap: anywhere;
  }
}

.edit {
  display: flex;
  align-items: center;
  justify-content: space-between;
  grid-column: 1 / -1;
}

@media print {
  .tags > :not(.tag-sheet),
  .edit {
    display: none;
  }

  .tag-sheet {
    gap: 3mm;
    grid-template-columns: repeat(2, 1fr);

    li {
      break-inside: avoid;
      grid-template-columns: 32mm minmax(0, 1fr);
    }
  }
}
</style>

<!-- Шапка и подвал живут в общем layout: на листе с бирками их быть не должно. -->
<style>
@media print {
  body:has(.tag-sheet) .app-layout > :not(main) {
    display: none !important;
  }
}
</style>
