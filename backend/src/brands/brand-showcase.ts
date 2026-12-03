import { NON_CORE_ROOT_NAMES } from '../products/core-catalog';

/**
 * The home page's «Бренды» (owner, 2026-12-03: «по профилю»).
 *
 * Ranked by published products in the **core** catalogue — the departments
 * `core-catalog.ts` keeps on the home page — not by everything a brand has:
 * by the raw count the row was led by car accessories (KING's salon covers,
 * th-tool.by's «Forsage клипса» body clips) while Makita and Bosch were out.
 * Each tile says what the brand is about: its biggest sections one level
 * below the root («Ключи», «Торцевые головки», «Саморезы и шурупы») — a
 * root («Ручной инструмент») says nothing, a leaf is too narrow.
 */
export interface ShowcaseCategory {
  id: string;
  parentId: string | null;
  name: string;
  slug: string;
  isVisible: boolean;
}

export interface ShowcaseCount {
  brandId: string | null;
  categoryId: string;
  count: number;
}

export interface ShowcaseEntry {
  brandId: string;
  /** Published products in the core catalogue. */
  count: number;
  /** Its biggest sections, biggest first. */
  sections: Array<{ name: string; slug: string }>;
}

export const SHOWCASE_SECTIONS = 3;

export function rankBrandShowcase(
  categories: ShowcaseCategory[],
  counts: ShowcaseCount[],
  limit: number,
): ShowcaseEntry[] {
  const byId = new Map(categories.map((row) => [row.id, row]));
  const nonCore = new Set<string>(NON_CORE_ROOT_NAMES);

  /** Per category: its root, its section (child of the root) and whether a hidden branch holds it. */
  const place = new Map<
    string,
    { root: ShowcaseCategory; section: ShowcaseCategory; hidden: boolean }
  >();
  const locate = (id: string) => {
    const known = place.get(id);
    if (known) return known;
    const chain: ShowcaseCategory[] = [];
    const seen = new Set<string>();
    for (
      let node = byId.get(id);
      node && !seen.has(node.id);
      node = node.parentId ? byId.get(node.parentId) : undefined
    ) {
      seen.add(node.id);
      chain.push(node);
    }
    if (!chain.length) return undefined;
    const root = chain[chain.length - 1];
    const section = chain.length > 1 ? chain[chain.length - 2] : root;
    const found = {
      root,
      section,
      hidden: chain.some((node) => !node.isVisible),
    };
    place.set(id, found);
    return found;
  };

  const brands = new Map<
    string,
    { count: number; sections: Map<string, number> }
  >();
  for (const row of counts) {
    if (!row.brandId || row.count <= 0) continue;
    const at = locate(row.categoryId);
    if (!at || at.hidden || nonCore.has(at.root.name)) continue;
    const brand = brands.get(row.brandId) ?? {
      count: 0,
      sections: new Map<string, number>(),
    };
    brand.count += row.count;
    brand.sections.set(
      at.section.id,
      (brand.sections.get(at.section.id) ?? 0) + row.count,
    );
    brands.set(row.brandId, brand);
  }

  return [...brands.entries()]
    .sort(([a, x], [b, y]) => y.count - x.count || a.localeCompare(b))
    .slice(0, limit)
    .map(([brandId, brand]) => ({
      brandId,
      count: brand.count,
      sections: [...brand.sections.entries()]
        .sort(([, x], [, y]) => y - x)
        .slice(0, SHOWCASE_SECTIONS)
        .map(([id]) => byId.get(id)!)
        .map(({ name, slug }) => ({ name, slug })),
    }));
}
