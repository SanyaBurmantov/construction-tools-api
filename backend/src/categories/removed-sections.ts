import type { PrismaClient } from '@prisma/client';
import { FOOTWEAR_EXCLUDE_REGEX } from '../parser/parser-defaults';

/**
 * Sections the shop stopped selling (owner, 2026-12-03: all footwear, work
 * boots included).
 *
 * The parsers' exclude filter takes the products off sale (new ones are
 * skipped, the nightly `CategoryNormalizerService` hides the ones already
 * imported). That alone would leave every card answering «нет в наличии»
 * for 180 days and the category pages empty, so the old addresses of a
 * removed section answer a 301 instead: to «Средства индивидуальной защиты и
 * спецодежда», or to the catalogue when that is gone too (owner: «если что
 * редирект на каталог просто»).
 *
 * A section is recognised by the names of its category chain — the same
 * pattern the parsers apply to the suppliers' breadcrumbs — not by a list of
 * slugs, so a footwear category a re-parse creates or re-slugs is covered.
 */
const REMOVED_SECTION = new RegExp(FOOTWEAR_EXCLUDE_REGEX, 'i');

/** `pathKey` of the category a removed section's addresses move to. */
export const REMOVED_SECTION_TARGET_PATH_KEY =
  'sredstva-individualnoi-zashchity-i-specodezhda';

/** Where a removed section's address goes when the target is not listable. */
export const REMOVED_SECTION_FALLBACK = '/catalog';

/** Whether a category, given its names from the root down, is removed. */
export function isRemovedSection(chain: string[]): boolean {
  const names = chain.map((name) => name.trim()).filter(Boolean);
  return names.length > 0 && REMOVED_SECTION.test(names.join(' / '));
}

/** The storefront path a removed section's address answers with a 301. */
export function removedSectionLocation(
  target: { slug: string; listable: boolean } | null,
): string {
  return target?.listable
    ? `/catalog/${target.slug}`
    : REMOVED_SECTION_FALLBACK;
}

/**
 * The target category and whether the storefront lists it: visible (it is a
 * root, so no ancestor can hide it) with a product on sale in its subtree.
 * Two indexed lookups; asked only for an address of a removed section.
 */
export async function removedSectionTarget(
  prisma: Pick<PrismaClient, 'category' | 'product'>,
): Promise<{ slug: string; listable: boolean } | null> {
  const target = await prisma.category.findUnique({
    where: { pathKey: REMOVED_SECTION_TARGET_PATH_KEY },
    select: { slug: true, isVisible: true },
  });
  if (!target) return null;
  if (!target.isVisible) return { slug: target.slug, listable: false };
  const onSale = await prisma.product.findFirst({
    where: {
      status: 'PUBLISHED',
      category: {
        OR: [
          { pathKey: REMOVED_SECTION_TARGET_PATH_KEY },
          { pathKey: { startsWith: `${REMOVED_SECTION_TARGET_PATH_KEY}/` } },
        ],
      },
    },
    select: { id: true },
  });
  return { slug: target.slug, listable: Boolean(onSale) };
}
