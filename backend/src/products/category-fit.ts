/**
 * Does the category a supplier's breadcrumb points at match the product's own
 * name — and if not, which of its neighbours does?
 *
 * The suppliers' breadcrumbs are wrong often enough to be visible in the shop
 * (checked on prod, 2026-12-04): tools.by returns «Садовая техника … /
 * Подметальные машины» for a WORTEX lawnmower and «… / Опрыскиватели
 * аккумуляторные» for a MAKITA cordless hedge trimmer; 100 «уцененный» cards
 * are spread over 36 categories, 18 of them unrelated to the item. We import
 * every supplier category, so there is nothing to filter — the fix is to stop
 * trusting a breadcrumb that **contradicts the product's own title**.
 *
 * The rule is deliberately one-sided: it never moves a product on the
 * strength of a mismatch alone, only when a neighbouring category names
 * exactly what the title says the thing is. A product with nowhere better to
 * go stays where the supplier put it (and is reported), because an outlier in
 * the right section beats a confident move into the wrong one.
 *
 * Pure, so the same rule runs at parse time (`ProductIdentityService`, which
 * is what keeps a re-parse from putting the product back) and in the nightly
 * repair of rows whose supplier may never re-parse them
 * (`ProductCategoryFitService`).
 */
import { headNoun, namesDifferentKinds } from '../offers/item-kind';

/**
 * Bump when a rule in this file changes which products are moved: the repair
 * pass over the stored catalogue (`ProductCategoryRepairService`) carries the
 * number in its cursor, so it walks every product once under the new rule.
 *
 * v2 (2026-12-09): the accessory routes (`accessory-routes.ts`) run first.
 * v3 (2026-12-14): plain drills leave «Шуруповерты» (`machine-routes.ts`).
 * v4 (2026-12-14): metal drills gathered in «Оснастка» (`metalDrillRouteFor`),
 * stepped drills to their own section.
 */
export const CATEGORY_FIT_RULE_VERSION = 4;

/**
 * Category names that say where a thing is used, not what it is: a title
 * never repeats them, so they carry no judgement. «Оснастка к
 * электроинструменту» holds discs, bits and drills; «Запчасти для домкратов»
 * holds pumps, seals and handles — and that is correct.
 */
const GENERIC_KIND = [
  'оснастк',
  'материал',
  'товар',
  'принадлеж',
  'аксессуар',
  'прочее',
  'прочие',
  'инструмент',
  'оборудован',
  'запчаст',
  'комплект',
  'набор',
  'издели',
  'продукц',
  'техник',
  'систем',
  'средств',
  'расходник',
  'разное',
  'распродаж',
  'уценк',
  'новинк',
  'хит',
  'бренд',
  'подарок',
  'подарк',
  'коллекц',
  'сери',
  'модел',
  'электроинструмент',
  'пневмоинструмент',
  'спецодежд',
  'сопутств',
  'опци',
];

/**
 * Words that say how a thing is powered or built, not what it is. A title
 * repeating one of these does **not** corroborate the breadcrumb — the
 * MAKITA hedge trimmer tools.by filed under «Опрыскиватели аккумуляторные»
 * is cordless, and so is half that section.
 */
const ATTRIBUTE_WORD = [
  'аккум',
  'электр',
  'бензин',
  'пневмат',
  'гидравл',
  'ручн',
  'механ',
  'универсал',
  'профессион',
  'бытов',
  'промышлен',
  'автоматич',
  'цифров',
  'беспровод',
  'сетев',
  'компактн',
  'садов',
];

/**
 * A category that lists several kinds: «Секаторы, кусторезы, ножницы, ножи»,
 * «Воздуходувки и опрыскиватели бензиновые». Written out rather than with
 * `\b`, which in JavaScript knows only Latin letters — `\bи\b` never matches
 * a Russian «и».
 */
const KIND_SEPARATOR = /\s*[,/;]\s*|\s+(?:и|или)\s+/;

const normalize = (text: string) => text.toLowerCase().replace(/ё/g, 'е');
const stem = (word: string) => normalize(word).slice(0, 4);

export type FitCandidate = {
  id: string;
  name: string;
  pathKey: string;
  /** Products in its subtree — only a tie-breaker between equal matches. */
  products?: number;
};

export type CategoryFit = {
  /** The title and the category name agree, or the name carries no kind. */
  fits: boolean;
  /** Where the title says the product belongs, when a candidate names it. */
  moveTo?: FitCandidate;
};

/**
 * The kinds of item a category name claims, as words: «Мотоножницы,
 * электроножницы, кусторезы, высоторезы» names four, «Подметальные машины»
 * one, «Оснастка к электроинструменту» none we can judge by.
 */
export function categoryKinds(categoryName: string): string[] {
  const kinds = new Set<string>();
  // «X для Y» names X; Y is what it is used with. «Аксессуары для триммеров»
  // and «Запчасти для домкратов» hold anything but a trimmer and a jack, so
  // the tail must not become a kind of its own.
  const [claim] = normalize(categoryName).split(/\s+для\s+/);
  for (const part of claim.split(KIND_SEPARATOR)) {
    const kind = headNoun(part);
    if (!kind) continue;
    if (GENERIC_KIND.some((generic) => kind.startsWith(generic))) continue;
    kinds.add(kind);
  }
  return [...kinds];
}

/**
 * Whether the product's title and the category agree. True whenever we cannot
 * tell — a title with no Russian head noun («WORTEX LM 3813-1»), a category
 * that names no kind — so silence always means "leave it alone".
 */
export function productFitsCategory(
  productName: string,
  categoryName: string,
): boolean {
  const kinds = categoryKinds(categoryName);
  if (!kinds.length) return true;
  if (!headNoun(productName)) return true;
  // One part of the name naming the same kind as the title is enough:
  // «Лопаты, грабли, вилы, косы, черенки» is the right home for a rake.
  if (kinds.some((kind) => !namesDifferentKinds(productName, kind))) {
    return true;
  }
  // The title repeats what the category says about the thing — «Пассатижи
  // переставные» in «Клещи переставные», «Мойка высокого давления» in
  // «Аппараты высокого давления», an adapter «для разборки стоек подвески» in
  // «Стенды проверки подвески». The supplier said the same word we did: that
  // is corroboration, not a mistake, even when the head nouns differ.
  return corroboratingWords(categoryName, productName) > 0;
}

/** Distinctive words of the category name that the title repeats. */
function corroboratingWords(categoryName: string, productName: string): number {
  const kinds = categoryKinds(categoryName);
  const title = normalize(productName);
  return normalize(categoryName)
    .split(/[^a-zа-я]+/)
    .filter((word) => word.length >= 5)
    .filter((word) => !kinds.some((kind) => stem(kind) === stem(word)))
    .filter((word) => !ATTRIBUTE_WORD.some((attr) => word.startsWith(attr)))
    .filter((word) => !GENERIC_KIND.some((generic) => word.startsWith(generic)))
    .filter((word) => title.includes(stem(word))).length;
}

/**
 * The candidate whose name says what the **title itself** says the thing is,
 * or null when none does. The match has to be the product's own head noun
 * against a kind in the category name — a title that merely mentions the word
 * is not enough to move anything: «Ремкомплект для домкрата» mentions a jack
 * and is not one. Between two equal matches the one whose other words the
 * title repeats wins («Газонокосилка бензиновая» → «Газонокосилки
 * бензиновые», not «Газонокосилки»), then the bigger category.
 */
export function pickCategoryForProduct(
  productName: string,
  candidates: FitCandidate[],
): FitCandidate | null {
  const head = headNoun(productName);
  if (!head) return null;
  const title = normalize(productName);

  const scored = candidates
    .map((candidate) => {
      const kinds = categoryKinds(candidate.name);
      // The same word, not a synonym of it: a synonym is enough to leave a
      // product where it is, never to move it. «Захват» ≈ «Зажим» and
      // «Съемник» ≈ «Клещи» by `item-kind.ts`, and both moves were wrong on
      // the real catalogue.
      if (!kinds.some((kind) => stem(kind) === stem(head))) return null;
      // Words of the name beyond its kinds that the title repeats:
      // «бензиновые», «аккумуляторные», «садовые».
      const extras = normalize(candidate.name)
        .split(/[^a-zа-я]+/)
        .filter((word) => word.length >= 5 && !kinds.includes(word))
        .filter((word) => title.includes(stem(word))).length;
      return { candidate, score: 1 + Math.min(extras, 3) / 10 };
    })
    .filter((row): row is { candidate: FitCandidate; score: number } =>
      Boolean(row),
    )
    .sort(
      (a, b) =>
        b.score - a.score ||
        (b.candidate.products ?? 0) - (a.candidate.products ?? 0) ||
        a.candidate.pathKey.localeCompare(b.candidate.pathKey),
    );

  return scored.length ? scored[0].candidate : null;
}

/**
 * The verdict for one product: does its category fit, and where would it go.
 * `candidates` are the categories it may move to — its own siblings, where a
 * supplier's misfiling happens; the current category is ignored if it is
 * among them.
 */
export function categoryFitFor(
  productName: string,
  categoryName: string,
  candidates: FitCandidate[] = [],
): CategoryFit {
  if (productFitsCategory(productName, categoryName)) return { fits: true };
  const kinds = categoryKinds(categoryName);
  const moveTo = pickCategoryForProduct(
    productName,
    candidates.filter(
      (candidate) =>
        normalize(candidate.name) !== normalize(categoryName) &&
        // A neighbour that names the same kind as the category the title
        // contradicts is no better than it.
        !categoryKinds(candidate.name).every((kind) => kinds.includes(kind)),
    ),
  );
  return moveTo ? { fits: false, moveTo } : { fits: false };
}
