import { headNoun } from '../offers/item-kind';

/**
 * Where a product the parsers could not place («Неразобранные товары
 * поставщиков», `FALLBACK_CATEGORY_SLUG`) belongs: the category its closest
 * namesakes already live in. Pure; `FallbackPlacementService` feeds it the
 * nearest published products by trigram similarity of the name.
 *
 * The fallback category is hidden, so a product there is on no listing — 671
 * of them on 2026-12-14, 73 added that month, and nothing but an admin moved
 * them out. The catalogue itself knows where such a thing goes: «Чехол на
 * подголовник BLACK OPEL» has ten namesakes in «Чехлы на подголовник».
 * Measured on all 671 against the published catalogue (124 752 names): 265
 * placed, the rest left where they are; the wrong ones of the first draft
 * were short names voting with spare parts («Прокладка (к-т)», «Втулка Б» →
 * «Гайковерты») and the drive size («Вороток 3/4''» → «1/2" Воротки») — the
 * two guards below.
 *
 * A neighbour votes only when it is the same kind of item (head noun,
 * `offers/item-kind.ts`) and close enough; the winner needs several votes and
 * a clear majority. Relevance over filling: a product with no clear home
 * stays hidden rather than lands on a page it does not belong to.
 */

export type PlacementNeighbour = {
  name: string;
  categoryId: string;
  categoryName: string;
  /** pg_trgm `similarity(name, neighbour)`, 0…1. */
  similarity: number;
};

/** Below this a namesake is a coincidence of a few trigrams. */
export const MIN_SIMILARITY = 0.3;
/** Votes the winning category needs… */
const MIN_VOTES = 3;
/** …and its share of all the same-kind votes. */
const MIN_SHARE = 0.7;
/** «Подшипник», «Втулка Б» say what it is, not what it is for. */
const MIN_WORDS = 3;

const stem = (word: string) => word.slice(0, 4);

const words = (name: string) =>
  name
    .toLowerCase()
    .split(/[^0-9a-zа-яё]+/)
    .filter((word) => word.length >= 3);

/** Square-drive sizes as written in names: 1/2'', 3/4", 1”. Longest first. */
const DRIVE = /(?<![\d/])(5\/16|1\/4|3\/8|1\/2|3\/4|1)\s*(?:''|"|”|″)/g;

export function driveSizes(text: string): Set<string> {
  return new Set([...text.matchAll(DRIVE)].map((match) => match[1]));
}

/**
 * A category that names a drive size other than the product's is the wrong
 * shelf, however similar the rest of the name.
 */
function sizeConflict(productName: string, categoryName: string): boolean {
  const own = driveSizes(productName);
  const shelf = driveSizes(categoryName);
  if (!own.size || !shelf.size) return false;
  return ![...own].some((size) => shelf.has(size));
}

export function placementFor(
  productName: string,
  neighbours: PlacementNeighbour[],
): { categoryId: string; categoryName: string; votes: number } | null {
  const kind = headNoun(productName);
  if (!kind || words(productName).length < MIN_WORDS) return null;

  const votes = new Map<string, { name: string; count: number }>();
  let total = 0;
  for (const neighbour of neighbours) {
    if (neighbour.similarity < MIN_SIMILARITY) continue;
    const theirs = headNoun(neighbour.name);
    if (!theirs || stem(theirs) !== stem(kind)) continue;
    total++;
    const vote = votes.get(neighbour.categoryId) ?? {
      name: neighbour.categoryName,
      count: 0,
    };
    vote.count++;
    votes.set(neighbour.categoryId, vote);
  }

  let best: { categoryId: string; categoryName: string; votes: number } | null =
    null;
  for (const [categoryId, vote] of votes) {
    if (!best || vote.count > best.votes) {
      best = { categoryId, categoryName: vote.name, votes: vote.count };
    }
  }
  if (!best || best.votes < MIN_VOTES || best.votes / total < MIN_SHARE) {
    return null;
  }
  if (sizeConflict(productName, best.categoryName)) return null;
  return best;
}
