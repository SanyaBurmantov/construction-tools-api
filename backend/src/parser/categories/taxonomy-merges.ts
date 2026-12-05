/**
 * Sections that are the same shop department under two names, and which of
 * the two survives.
 *
 * `taxonomy.ts` unifies **roots** by synonym, and the nightly duplicates cron
 * folds **same-named siblings**. Neither can see what the owner saw on the
 * storefront: two suppliers describing one department in different words, in
 * different places in the tree — «Торцевые головки» (4 324 products) beside
 * «Головки торцовые» (3 307 in 20 subcategories), «Съёмники» in four places,
 * bottle jacks twice, multimeters twice. Two pages compete for one query,
 * each with half the range; a buyer landing on either sees half the shop.
 *
 * These are judgement calls, so they are written down one by one with what
 * was on prod when the call was made (2026-12-04) — not guessed by a rule.
 * Applying them is `CategoryNormalizerService`, through
 * `CategoryMergeService.merge()`: products, supplier mappings, pricing rules,
 * children and specifications move onto the survivor, the merged address
 * becomes a 301, and its `pathKey` becomes a `CategoryPathAlias` — which is
 * what makes the merge survive the next parse of the supplier's own
 * breadcrumb (`CategoryTreeService.upsertBranch` follows the alias). Without
 * that alias the branch would come back the next night.
 *
 * Survivor rules of thumb, in this order: the name a buyer searches for, the
 * cleaner URL, the better home in the tree (a jack kind under «Домкраты»
 * beats one under «Подъемное»), then the bigger of the two. Every surviving
 * category here already has its own description, so no written text is lost
 * in the merge.
 */

export type TaxonomyMerge = {
  /** `pathKey` of the category that disappears (301 + alias to the target). */
  from: string;
  /** `pathKey` of the category that stays. */
  into: string;
  /** Why this one survives — the counts are from prod, 2026-12-04. */
  why: string;
};

export const TAXONOMY_MERGES: TaxonomyMerge[] = [
  // Socket heads: one flat section of 4 324 and one of 3 307 in 20 kinds.
  // The flat one keeps the clean `torcevye-golovki` URL and the name people
  // type; the 20 subcategories move under it, so the merged page is the only
  // one and the better one.
  {
    from: 'ruchnoi-instrument/ruchnoi-instrument-golovki-torcovye',
    into: 'nabory-instrumentov-i-specinstrument/torcevye-golovki',
    why: '4324 товара и чистый адрес против 3307; 20 подкатегорий переезжают к выжившей',
  },

  // Pullers in four places: 1 864 (with 21 kinds) against 540, 125 and 3.
  {
    from: 'nabory-instrumentov-i-specinstrument/specialnyi-instrument-universalnoe-primenenie/universalnoe-primenenie-semniki',
    into: 'nabory-instrumentov-i-specinstrument/semniki',
    why: 'Съёмники: 1864 товара в 21 подкатегории против 540',
  },
  {
    from: 'avtomobilnye-tovary-instrumenty/avtoslesarnyi-instrument/avtoslesarnyi-instrument-semniki',
    into: 'nabory-instrumentov-i-specinstrument/semniki',
    why: 'те же съёмники, 125 товаров',
  },
  {
    from: 'ruchnoi-instrument/semniki',
    into: 'nabory-instrumentov-i-specinstrument/semniki',
    why: 'те же съёмники, 3 товара',
  },

  // Screwdrivers: `otvertki` (1 010) keeps the address; the two «Ручной
  // инструмент» sections (625 in 10 kinds, 188 in 3, 137 flat) join it.
  // Not «Диэлектрический / Отвертки» — insulated screwdrivers are their own
  // thing — and not the pneumatic ones.
  {
    from: 'ruchnoi-instrument/ruchnoi-instrument-otvertki',
    into: 'nabory-instrumentov-i-specinstrument/otvertki',
    why: 'отвёртки: 1010 товаров и адрес /otvertki против 625',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/slesarno-stolyarnyi-instrument-otvertki',
    into: 'nabory-instrumentov-i-specinstrument/otvertki',
    why: 'те же отвёртки, 188 товаров (крестообразные и шлицевые переедут подкатегориями)',
  },
  {
    from: 'ruchnoi-instrument/otvertki-i-nabory-otvertok',
    into: 'nabory-instrumentov-i-specinstrument/otvertki',
    why: 'те же отвёртки и их наборы, 137 товаров',
  },

  // Jacks: «Подъемное оборудование / Домкраты» groups every kind under one
  // parent, the «Оборудование / Подъемное» list does not — so the kinds
  // under «Домкраты» survive even where they are the smaller of the pair.
  {
    from: 'oborudovanie/oborudovanie-podemnoe/podemnoe-domkraty-butylochnye',
    into: 'podemnoe-oborudovanie/domkraty/butylochnye-gidravlicheskie-domkraty',
    why: 'бутылочные домкраты: выжившая стоит в разделе «Домкраты» рядом с остальными видами',
  },
  {
    from: 'oborudovanie/oborudovanie-podemnoe/podemnoe-domkraty-podkatnye',
    into: 'podemnoe-oborudovanie/domkraty/podkatnye-gidravlicheskie-domkraty',
    why: 'подкатные домкраты, тот же раздел «Домкраты»',
  },
  {
    from: 'oborudovanie/oborudovanie-podemnoe/podemnoe-domkraty-pnevmaticheskie',
    into: 'podemnoe-oborudovanie/domkraty/pnevmogidravlicheskie-i-pnevmaticheskie-domkraty',
    why: 'пневматические домкраты, тот же раздел «Домкраты»',
  },
  {
    from: 'oborudovanie/oborudovanie-podemnoe/podemnoe-domkraty-reechnye',
    into: 'podemnoe-oborudovanie/domkraty/reechnye-domkraty-hai-dzhek',
    why: 'реечные домкраты (хай-джек), тот же раздел «Домкраты»',
  },
  {
    from: 'oborudovanie/oborudovanie-podemnoe/podemnoe-zapchasti-dlya-domkratov',
    into: 'zapchasti-i-aksessuary-dlya-oborudovaniya/aksessuary-i-zapchasti-dlya-domkratov',
    why: 'запчасти для домкратов: 233 товара в разделе запчастей против 119',
  },

  // Tyre service: two sections with different content, so only the pairs
  // that are the same thing are folded — not the parents.
  {
    from: 'oborudovanie/oborudovanie-shinomontazhnoe/shinomontazhnoe-shinomontazhnye-stanki',
    into: 'shinomontazhnoe-oborudovanie/shinomontazhnye-stanki',
    why: 'шиномонтажные станки: 218 товаров против 3',
  },
  {
    from: 'oborudovanie/oborudovanie-shinomontazhnoe/shinomontazhnoe-bortorasshiritel',
    into: 'shinomontazhnoe-oborudovanie/vulkanizatory-i-bortorasshiriteli/bortorasshiriteli',
    why: 'борторасширители: 21 товар против 3',
  },

  // Grease and oil dispensers: «Нагнетатели масла, смазки» is the wider name
  // and the bigger section (252 against 147).
  {
    from: 'oborudovanie-dlya-zameny-masla-i-tehnicheskih-zhidkostei/nagnetateli-gustoi-smazki',
    into: 'oborudovanie/oborudovanie-dlya-zameny-teh-zhidkostei-smazka/dlya-zameny-teh-zhidkostei-smazka-nagnetateli-masla-smazki',
    why: 'нагнетатели: 252 товара и название, покрывающее и масло, и смазку, против 147',
  },

  // Hand hydraulic cylinders: «Ручные гидроцилиндры» says what they are.
  {
    from: 'oborudovanie/oborudovanie-gidravlicheskoe/gidravlicheskoe-cilindry',
    into: 'gidravlicheskoe-oborudovanie/ruchnye-gidrocilindry',
    why: 'гидроцилиндры: 151 товар и однозначное название против 143 «Цилиндры»',
  },

  // Protective clothing and PPE: one root instead of three sections. The
  // footwear redirect already points at this root
  // (`categories/removed-sections.ts`), so it is the address that must stay.
  {
    from: 'stroitelnoe-oborudovanie-stanki-specodezhda/specodezhda-i-sredstva-zashchity',
    into: 'sredstva-individualnoi-zashchity-i-specodezhda',
    why: 'СИЗ и спецодежда: корневой раздел на 850 товаров, туда же ведёт редирект с обуви',
  },
  {
    from: 'aksessuary/aksessuary-specodezhda-zashchita',
    into: 'sredstva-individualnoi-zashchity-i-specodezhda',
    why: 'тот же раздел, 99 товаров в 5 подкатегориях',
  },

  // Multimeters: the name that covers the clamp meters too, on a clean URL.
  {
    from: 'nabory-instrumentov-i-specinstrument/elektromontazhnyi-instrument/elektromontazhnyi-instrument-multimetry',
    into: 'elektrotehnicheskaya-produkciya/instrumenty-elektrika/multimetry-i-tokoizmeritelnye-kleshchi',
    why: 'мультиметры: название с токоизмерительными клещами и адрес без префикса раздела',
  },
  {
    from: 'ruchnoi-instrument/ruchnoi-instrument-elektromontazhnyi/multimetry',
    into: 'elektrotehnicheskaya-produkciya/instrumenty-elektrika/multimetry-i-tokoizmeritelnye-kleshchi',
    why: 'те же мультиметры, 3 товара',
  },
];

/**
 * What is wrong with the list, if anything — a `from` that is also someone's
 * `into` (the merge would then depend on the order), a pair twice, a merge
 * into its own subtree, a key that is not a `pathKey`. Checked by the spec,
 * so a bad rule never reaches a nightly run.
 */
export function taxonomyMergeProblems(
  merges: TaxonomyMerge[] = TAXONOMY_MERGES,
): string[] {
  const problems: string[] = [];
  const targets = new Set(merges.map((merge) => merge.into));
  const seen = new Set<string>();

  for (const { from, into } of merges) {
    if (from === into) problems.push(`${from}: сливается сама в себя`);
    if (seen.has(from)) problems.push(`${from}: правило повторяется`);
    seen.add(from);
    if (targets.has(from)) {
      problems.push(`${from}: и источник, и цель другого правила`);
    }
    if (into.startsWith(`${from}/`)) {
      problems.push(`${from}: цель внутри сливаемой ветки`);
    }
    for (const key of [from, into]) {
      if (!/^[a-z0-9-]+(\/[a-z0-9-]+)*$/.test(key)) {
        problems.push(`${key}: не похоже на pathKey`);
      }
    }
  }

  return problems;
}
