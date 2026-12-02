import type { ArticleSection } from '~/types/api'

/**
 * The two article sections on the storefront. The paths are the backend's
 * `ARTICLE_SECTION_PATH` (`articles/article-rules.ts`) — change both.
 */
export const ARTICLE_SECTIONS: Record<ArticleSection, {
  path: string
  query: 'reference' | 'guide'
  label: string
  title: string
  description: string
}> = {
  REFERENCE: {
    path: '/spravochnik',
    query: 'reference',
    label: 'Справочник',
    title: 'Справочник по крепежу и инструменту: ГОСТ, DIN, ISO',
    description:
      'Стандарты крепежа ГОСТ, DIN и ISO: размеры, классы прочности, аналоги, таблицы свёрл под резьбу и размеров под ключ. С товарами в наличии.',
  },
  GUIDE: {
    path: '/stati',
    query: 'guide',
    label: 'Статьи',
    title: 'Статьи: оборудование для СТО и закупки для организаций',
    description:
      'Как выбрать подъёмник и оснастить СТО, что проверить в б/у оборудовании, как организации купить инструмент по безналу. Практические статьи Gost.by.',
  },
}

export const articleUrl = (section: ArticleSection, slug: string) => `${ARTICLE_SECTIONS[section].path}/${slug}`
