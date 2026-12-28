import { parseVariant, variantUrlFor } from '../media/variant-url';

/**
 * One product of the sitemap: the page, when it last changed and its main
 * photo.
 *
 * Why the photo is here (2026-12-09): on 27.11 every stored photo got a new
 * URL (1200 → 640, the old files deleted to fit the S3 plan), and in the ten
 * days after it Google's product-snippet impressions fell by 60 % and image
 * search by 64 % — the pictures it had indexed answered 404, and a page is
 * re-read on Google's schedule, not ours. The sitemap says both things at
 * once: `<image:loc>` names the current photo, and `lastmod` moves when the
 * photo did, so the page is fetched again.
 */
export type SitemapEntry = {
  slug: string;
  lastmod: Date | null;
  image?: string;
  /**
   * A complete card on sale — in stock, a real photo and a description
   * (`isCompleteCard`). The storefront lists these in sitemap files of their
   * own, so Search Console reports their indexing apart from the rest.
   */
  top?: true;
  /**
   * Станочный инструмент из прайсов (без фото, поэтому в `top` не бывает):
   * свой файл карты, чтобы Search Console показывал его индексацию отдельно.
   */
  metal?: true;
};

/** `listingRank` is photo 2 + description 1; in stock it is 4 (`ListingRankService`). */
export const COMPLETE_CARD_RANK = 3;

export function isCompleteCard(row: {
  stockStatus: string | null;
  listingRank: number;
}): boolean {
  return (
    row.stockStatus === 'in_stock' && row.listingRank >= COMPLETE_CARD_RANK
  );
}

/** The row the sitemap query returns for a product's first photo. */
export type FirstImageRow = {
  productId: string;
  url: string;
  storedAt: Date | null;
};

/**
 * The photo to list: the largest stored size of our own copy — what the
 * page's schema.org names too. A URL that is not our copy (the supplier's,
 * until the mirror stores it) is left out: the sitemap is public, and which
 * supplier a photo comes from is not.
 */
export function sitemapImage(
  url: string | null | undefined,
): string | undefined {
  if (!url || !parseVariant(url)) return undefined;
  return variantUrlFor(url, Number.POSITIVE_INFINITY);
}

/**
 * When the page last changed: its text (`contentUpdatedAt`) or its main
 * photo, whichever is later. The photo changed when the mirror stored our
 * copy (the page switched from the supplier's URL to ours), and — for a copy
 * stored before the 27.11 slimming finished — when the slimming renamed it
 * (`slimDoneAt`, from `media.slim.cursor`). Never the daily re-parse: a
 * sitemap where every URL changed today is one search engines stop believing.
 */
export function sitemapLastmod(
  contentUpdatedAt: Date | null,
  storedAt: Date | null,
  slimDoneAt: Date | null,
): Date | null {
  let photo = storedAt;
  if (photo && slimDoneAt && photo < slimDoneAt) photo = slimDoneAt;
  if (!photo) return contentUpdatedAt;
  if (!contentUpdatedAt) return photo;
  return photo > contentUpdatedAt ? photo : contentUpdatedAt;
}

/** `done:<ISO time>` in `media.slim.cursor` → that time; anything else → null. */
export function slimDoneAt(cursor: string | null | undefined): Date | null {
  if (!cursor?.startsWith('done:')) return null;
  const date = new Date(cursor.slice('done:'.length));
  return Number.isNaN(date.getTime()) ? null : date;
}
