import { generateSlug } from '../common/utils/generate-slug';

/**
 * Finds the category a key in one of our written lists means
 * (`taxonomy-merges.ts`, `products/accessory-routes.ts`).
 *
 * A `pathKey` is not one thing on prod. A category the parser created keeps
 * the chain of its **names** (`elektroinstrument/udliniteli`); one that a
 * merge re-parented gets the chain of its **slugs**, and a slug may carry its
 * parent's prefix (`elektroinstrument/elektroinstrument-udliniteli`). The
 * lists are written from what the storefront shows, so an exact match alone
 * missed 12 of 86 keys on 2026-12-09 — and a missed key moves nothing,
 * silently. In order:
 *
 *  1. the exact `pathKey`;
 *  2. a `CategoryPathAlias` — the key the category had before a merge or a
 *     re-parent moved it (so a rule keeps working after its section moved);
 *  3. a walk down the tree, segment by segment, where a child matches by the
 *     last segment of its own `pathKey`, its slug, its slug without the
 *     parent's prefix, or its slugified name. A segment two children match is
 *     ambiguous and resolves to nothing — never to a guess.
 */

export type KeyedCategory = {
  id: string;
  name: string;
  slug: string;
  pathKey: string;
  parentId: string | null;
};

/** The reads the resolver needs; `PrismaService` satisfies it. */
export type CategoryKeyReader = {
  category: {
    findUnique(args: {
      where: { pathKey: string } | { id: string };
      select: Record<keyof KeyedCategory, true>;
    }): Promise<KeyedCategory | null>;
    findMany(args: {
      where: { parentId: string | null };
      select: Record<keyof KeyedCategory, true>;
    }): Promise<KeyedCategory[]>;
  };
  categoryPathAlias: {
    findUnique(args: {
      where: { pathKey: string };
      select: { categoryId: true };
    }): Promise<{ categoryId: string } | null>;
  };
};

const SELECT = {
  id: true,
  name: true,
  slug: true,
  pathKey: true,
  parentId: true,
} as const;

/** Does `child` answer to `segment` under a parent whose slug is `parentSlug`? */
export function matchesSegment(
  child: Pick<KeyedCategory, 'name' | 'slug' | 'pathKey'>,
  segment: string,
  parentSlug: string | null,
): boolean {
  const last = (child.pathKey ?? '').split('/').pop();
  if (last === segment || child.slug === segment) return true;
  if (parentSlug && child.slug === `${parentSlug}-${segment}`) return true;
  return generateSlug(child.name) === segment;
}

export async function resolveCategoryKey(
  db: CategoryKeyReader,
  key: string,
): Promise<KeyedCategory | null> {
  const exact = await db.category.findUnique({
    where: { pathKey: key },
    select: SELECT,
  });
  if (exact) return exact;

  const alias = await db.categoryPathAlias.findUnique({
    where: { pathKey: key },
    select: { categoryId: true },
  });
  if (alias) {
    const moved = await db.category.findUnique({
      where: { id: alias.categoryId },
      select: SELECT,
    });
    if (moved) return moved;
  }

  let parent: KeyedCategory | null = null;
  for (const segment of key.split('/')) {
    const children = await db.category.findMany({
      where: { parentId: parent?.id ?? null },
      select: SELECT,
    });
    const hits = children.filter((child) =>
      matchesSegment(child, segment, parent?.slug ?? null),
    );
    if (hits.length !== 1) return null;
    parent = hits[0];
  }
  return parent;
}
