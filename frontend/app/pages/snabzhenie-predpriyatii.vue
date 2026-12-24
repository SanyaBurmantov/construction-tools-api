<script setup lang="ts">
import { company } from '~/data/company'

/**
 * «Снабжение предприятий»: каталог, собранный по участкам цеха и сервиса, а не
 * по нашему дереву. Больше всего заявок дают заводы и СТО (владелец,
 * 24.12.2026), а их разделы лежат глубоко — отсюда на них ведут ссылки.
 */
type TreeNode = { slug: string, name: string, productCount: number, children?: TreeNode[] }

const groups: Array<{ title: string, text: string, slugs: string[] }> = [
  {
    title: 'Механический участок',
    text: 'Резьба, отверстия, снятие металла — инструмент по размерам и стандартам DIN.',
    slugs: ['metallorezhushchii-instrument', 'stanochnaya-osnastka-i-prisposobleniya', 'rezbonareznoi-instrument', 'sverla-spiralnye-po-metallu', 'metalloobrabotka-sverla-frezy-nabory', 'metalloobrabotka-razvertki', 'borfrezy', 'osnastka-dlya-uglovyh-shlifmashin'],
  },
  {
    title: 'ОТК и измерения',
    text: 'Приборы с поверкой и без: наличие поверки указано в названии.',
    slugs: ['instrument-dlya-lineino-uglovyh-izmerenii-shtangencirkuli', 'mikrometry', 'izmeritelnyi-instrument'],
  },
  {
    title: 'Сборка и крепёж',
    text: 'Метрический и нержавеющий крепёж, заклёпки, пневмоинструмент. Поиск понимает ГОСТ и DIN.',
    slugs: ['metricheskii-krepezh', 'nerzhaveyushchii-krepezh', 'zaklepki', 'pnevmozaklepochniki', 'pnevmaticheskie-udarnye-gaikoverty', 'pnevmoshlifmashiny'],
  },
  {
    title: 'Склад и подъём грузов',
    text: 'Чем поднять, перевезти и закрепить станок, двигатель или паллету.',
    slugs: ['tali', 'stropy', 'takelazh', 'rym-bolt', 'gidravlicheskie-telezhki', 'domkraty'],
  },
  {
    title: 'Сварка и воздух',
    text: 'Электроды и оснастка для сварочного поста, компрессоры и подготовка воздуха.',
    slugs: ['elektrody', 'svarochnoe-oborudovanie-i-materialy', 'porshnevye-kompressory', 'vintovye-kompressory', 'sistemy-podgotovki-vozduha', 'shlangi-vozdushnye'],
  },
  {
    title: 'Охрана труда',
    text: 'Защита рук, глаз и дыхания, спецодежда.',
    slugs: ['sredstva-individualnoi-zashchity-i-specodezhda-perchatki', 'sredstva-zashchity-organov-dyhaniya', 'sredstva-zashchity-golovy-zreniya-sluha', 'specodezhda'],
  },
  {
    title: 'Автосервис и автопарк',
    text: 'Подъёмники, диагностика, шиномонтаж — новое оборудование и б/у.',
    slugs: ['podemnoe-oborudovanie', 'b-u-oborudovanie-dlya-avtoservisa', 'avtomobilnye-avtoskanery', 'testery-avtomobilnyh-akkumulyatorov', 'diagnosticheskoe-testery-akb', 'shinomontazhnoe-oborudovanie', 'gidravlicheskie-pressy', 'oborudovanie-dlya-zameny-masla-i-tehnicheskih-zhidkostei'],
  },
]

usePageSeo({
  title: 'Снабжение предприятий инструментом, крепежом и оборудованием',
  description: 'Снабжение предприятий, заводов и СТО в Беларуси: режущий и мерительный инструмент, крепёж по DIN и ГОСТ, такелаж, сварка. Счёт, безнал, договор поставки.',
  path: '/snabzhenie-predpriyatii',
})

const { apiBase } = useSite()

/** В страницу уходят только нужные разделы, а не всё дерево каталога. */
const { data: categories, error } = await useAsyncData('supply-categories', async () => {
  const wanted = new Set(groups.flatMap(group => group.slugs))
  const found: Record<string, { name: string, count: number }> = {}
  const walk = (nodes: TreeNode[]) => nodes.forEach((node) => {
    if (wanted.has(node.slug) && node.productCount > 0) found[node.slug] = { name: node.name, count: node.productCount }
    walk(node.children ?? [])
  })
  walk(await $fetch<TreeNode[]>(`${apiBase}/categories/tree`))
  return found
})

// Страница без разделов попала бы в кеш на час: сбой — это 503, а не пустота.
if (error.value) throw createError({ statusCode: 503, statusMessage: 'Каталог временно недоступен', fatal: true })

const sections = computed(() =>
  groups
    .map(group => ({
      ...group,
      links: group.slugs.flatMap((slug) => {
        const category = categories.value?.[slug]
        return category ? [{ slug, ...category }] : []
      }),
    }))
    .filter(group => group.links.length)
)

const message = 'Здравствуйте! Нужны инструмент и материалы для предприятия. Список:'
</script>

<template>
  <div class="supply-page">
    <UiBreadcrumbs :items="[{ label: 'Главная', to: '/' }, { label: 'Снабжение предприятий' }]" />

    <header class="hero">
      <h1>Снабжение предприятий инструментом и расходниками</h1>
      <p>
        Заводам, ремонтным цехам, автопаркам и СТО. Пришлите заявку списком — менеджер подберёт
        позиции и посчитает. Работаем по безналу, выставляем счёт, заключаем договор поставки,
        доставляем по Беларуси. Телефон: <a :href="company.phoneHref">{{ company.phone }}</a>
      </p>
      <div class="hero-actions">
        <UiButton to="/zayavka" size="lg">Загрузить заявку или Excel</UiButton>
        <StorefrontWriteManager :text="message" />
      </div>
    </header>

    <div class="groups">
      <section v-for="group in sections" :key="group.title" class="group">
        <h2>{{ group.title }}</h2>
        <p>{{ group.text }}</p>
        <ul>
          <li v-for="link in group.links" :key="link.slug">
            <NuxtLink :to="`/catalog/${link.slug}`">{{ link.name }}</NuxtLink>
            <span>{{ link.count }}</span>
          </li>
        </ul>
      </section>
    </div>

    <section class="group">
      <h2>Нет нужной позиции на сайте?</h2>
      <p>
        Пришлите артикул, чертёж или фото. Менеджер ответит, можем ли привезти и в какой срок, или
        предложит аналог. Как подготовить заявку, чтобы её посчитали с первого раза, — в статье
        <NuxtLink to="/stati/kak-snabzhencu-sobrat-zayavku-na-instrument-i-krepezh">«Как снабженцу собрать заявку»</NuxtLink>,
        документы и условия — на странице <NuxtLink to="/organizaciyam">«Для организаций»</NuxtLink>.
      </p>
    </section>
  </div>
</template>

<style scoped>
.supply-page {
  display: flex;
  flex-direction: column;
  gap: var(--space-6);
}

.hero {
  display: flex;
  flex-direction: column;
  padding: var(--space-6);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-lg);
  background: linear-gradient(135deg, var(--brand-soft), var(--surface-card) 65%);
  gap: var(--space-4);
}

.hero p {
  max-width: 760px;
  margin: 0;
  color: var(--text-muted);
}

.hero-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-3);
}

.groups {
  display: grid;
  gap: var(--space-4);
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr));
}

.group {
  padding: var(--space-5);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background: var(--surface-card);
}

.group h2 {
  margin: 0 0 var(--space-1);
  font-size: var(--text-lg);
}

.group p {
  margin: 0;
  color: var(--text-muted);
  font-size: var(--text-sm);
}

.group ul {
  padding: 0;
  margin: var(--space-3) 0 0;
  list-style: none;
}

.group li {
  display: flex;
  justify-content: space-between;
  padding: var(--space-2) 0;
  border-top: 1px solid var(--border-subtle);
  gap: var(--space-3);
}

.group li span {
  color: var(--text-subtle);
  font-size: var(--text-sm);
}

.group p a,
.hero p a {
  color: var(--text-link);
}
</style>
