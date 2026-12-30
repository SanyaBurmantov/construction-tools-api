import { ArticleSection } from '@prisma/client';

/**
 * Pure rules of the articles section (`/spravochnik`, `/stati`): where an
 * article lives, what a valid address is, when it counts as published.
 * Kept apart from the service so they are tested without a database.
 */

/** The storefront prefix of each section. Stored keys — never rename. */
export const ARTICLE_SECTION_PATH: Record<ArticleSection, string> = {
  [ArticleSection.REFERENCE]: '/spravochnik',
  [ArticleSection.GUIDE]: '/stati',
};

export const articlePath = (section: ArticleSection, slug: string) =>
  `${ARTICLE_SECTION_PATH[section]}/${slug}`;

/**
 * Lowercase latin, digits and single hyphens — the shape every storefront URL
 * has (one URL per page: `canonical-url.ts` 301s anything else, so an
 * uppercase slug would redirect to a page that does not exist).
 */
export const ARTICLE_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isArticleSlug(slug: string) {
  return slug.length <= 120 && ARTICLE_SLUG_RE.test(slug);
}

/**
 * `publishedAt` after a save: set on the first publication and then kept —
 * unpublishing to fix a typo must not make the article «new» again, and a
 * draft never carries a date.
 */
export function nextPublishedAt(
  current: { isPublished: boolean; publishedAt: Date | null } | null,
  isPublished: boolean,
  now = new Date(),
): Date | null {
  if (current?.publishedAt) return current.publishedAt;
  return isPublished ? now : null;
}

/**
 * The paths a search engine should re-read after a save: the article itself
 * and its section's list, and — when the article moved or was taken down —
 * the old address too (it now answers 404 or another page).
 */
export function changedPaths(
  before: {
    section: ArticleSection;
    slug: string;
    isPublished: boolean;
  } | null,
  after: { section: ArticleSection; slug: string; isPublished: boolean } | null,
): string[] {
  const paths = new Set<string>();
  for (const state of [before, after]) {
    if (!state?.isPublished) continue;
    paths.add(articlePath(state.section, state.slug));
    paths.add(ARTICLE_SECTION_PATH[state.section]);
  }
  return [...paths];
}

/**
 * Articles for a category page, the nearest category first: `chain` is the
 * category and its ancestors (nearest first), an article ranks by the closest
 * of its categories on that chain. Stable — equal ranks keep the given order
 * (newest first).
 */
export function nearestFirst<T extends { categoryIds: string[] }>(
  rows: T[],
  chain: string[],
): T[] {
  const depth = (row: T) => {
    const found = row.categoryIds
      .map((id) => chain.indexOf(id))
      .filter((at) => at >= 0);
    return found.length ? Math.min(...found) : chain.length;
  };
  return rows
    .map((row, index) => ({ row, index, rank: depth(row) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(({ row }) => row);
}

/**
 * Статьи той же ветки каталога, самая близкая первой. Близость — глубина
 * общего раздела; общий только корень («Ручной инструмент», 30 000 товаров)
 * темой не считается. Равные остаются в исходном порядке.
 */
export function relatedByBranch<T extends { categoryIds: string[] }>(
  own: string[],
  rows: T[],
  parents: Map<string, string | null>,
): T[] {
  const branch = (id: string) => {
    const path: string[] = [];
    for (
      let at: string | null | undefined = id;
      at && parents.has(at);
      at = parents.get(at)
    )
      path.unshift(at);
    return path;
  };
  const depths = new Map<string, number>();
  for (const id of own)
    branch(id).forEach((node, depth) => depths.set(node, depth));
  // Свой раздел статьи — тема, даже если он корневой («Компрессоры»).
  const depthOf = (node: string) =>
    depths.get(node) || (own.includes(node) ? 0.5 : 0);
  return rows
    .map((row) => ({
      row,
      score: Math.max(
        0,
        ...row.categoryIds.flatMap((id) => branch(id).map(depthOf)),
      ),
    }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ row }) => row);
}
