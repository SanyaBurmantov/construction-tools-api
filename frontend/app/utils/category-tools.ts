/**
 * Инструменты «Мастерской» и калькуляторы, без которых товар раздела не
 * выбрать: войдёт ли подъёмник в бокс, какие нужны обороты. Не реклама
 * «Мастерской»: разделу без такого вопроса ссылка не нужна.
 *
 * `sections` — раздел вместе со всеми подразделами, `exact` — только он сам,
 * `cards` — ветки, где вопрос возникает и на карточке товара.
 */
interface CategoryTool {
  to: string
  label: string
  sections?: string[]
  exact?: string[]
  cards?: string[]
}

/** Больше двух ссылок над товарами — уже меню. */
const LIMIT = 2

const LIFTS = ['dvuhstoechnye-podemniki', 'nozhnichnye-podemniki']
const CUTTING = ['metallorezhushchii-instrument', 'sverla-po-metallu']

const CATEGORY_TOOLS: CategoryTool[] = [
  {
    to: '/masterskaya/boks-podemnik',
    label: 'Войдёт ли подъёмник в ваш бокс: проверить по размерам →',
    sections: LIFTS,
    cards: LIFTS,
  },
  {
    // Пересчёт нужен насадке вбок; самому ключу на карточке он ни к чему.
    to: '/masterskaya/moment',
    label: 'Момент затяжки с насадкой: сколько выставить на ключе →',
    sections: ['dinamometricheskie-klyuchi', 'dinamometricheskie-nasadki', 'dinamometricheskie-adaptery'],
    cards: ['dinamometricheskie-nasadki', 'dinamometricheskie-adaptery'],
  },
  {
    to: '/masterskaya/profili',
    label: 'Какая бита подойдёт: сверить профиль в натуральную величину →',
    sections: [
      'torcevye-nasadki-i-vstavki-bity', 'bity-dlya-shurupoverta', 'bity-nasadki-krestoobraznye', 'bity-nasadki-prochie',
      'nabory-bit', 'golovki-torcovye-e-profil', 'shestigrannye-klyuchi', 'klyuchi-torx',
    ],
  },
  {
    to: '/podbor/rezhimy-rezaniya',
    label: 'Калькулятор режимов резания: обороты и подача →',
    sections: CUTTING,
    exact: ['rezbonareznoi-instrument'],
    cards: CUTTING,
  },
  {
    // Крепёж продают и штуками, и на вес. Калькулятор знает болты, гайки,
    // шайбы и шпильки, поэтому винты и саморезы сюда не входят.
    to: '/podbor/ves-krepezha',
    label: 'Калькулятор веса крепежа: килограммы и штуки →',
    exact: [
      'krepezh', 'metricheskii-krepezh', 'nerzhaveyushchii-krepezh', 'bolty-vinty-shpilki', 'gaiki-shaiby',
      'bolt-shestigrannyi-din-933-prochnost-5-8', 'bolt-shestigrannyi-din-933-prochnost-8-8', 'bolt-shestigrannyi-din-933-a2',
      'bolt-shestigrannyi-5-8-vesovoi', 'bolt-shestigrannyi-8-8-vesovoi', 'bolt-shestigrannyi-gost-7798-70-prochnost-10-9',
      'gaika-shestigrannaya-din-934-prochnost-6', 'gaika-shestigrannaya-din-934-prochnost-8', 'gaika-shestigrannaya-din-934-a2',
      'gaika-shestigrannaya-6-vesovaya', 'gaika-shestigrannaya-8-vesovaya', 'shaiba-ploskaya-din-125', 'shaiba-ploskaya-din-125-a2',
      'shaiba-ploskaya-vesovaya', 'shpilka-rezbovaya-din-975', 'shpilka-rezbovaya-din-976-a2',
    ],
  },
]

const pick = (match: (tool: CategoryTool) => boolean) =>
  CATEGORY_TOOLS.filter(match).slice(0, LIMIT).map(({ to, label }) => ({ to, label }))

/** `ancestors` — предки разделов: инструмент ветки виден и в её подразделах. */
export function toolsForSections(slugs: string[], ancestors: string[] = []) {
  return pick(tool =>
    slugs.some(slug => tool.exact?.includes(slug))
    || [...slugs, ...ancestors].some(slug => tool.sections?.includes(slug)))
}

/** `path` — раздел товара и его предки. */
export function toolsForProduct(path: string[]) {
  return pick(tool => path.some(slug => tool.cards?.includes(slug)))
}
