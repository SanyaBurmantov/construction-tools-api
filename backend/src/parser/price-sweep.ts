/**
 * One product card of a supplier listing, as the price sweeps read it
 * (`sites/th-tools-listing.parse.ts`, `sites/tools-by-listing.parse.ts`).
 */
export type ListingItem = {
  /** Canonical product URL: the key of the queue row and the offer. */
  url: string;
  /** `undefined` when the card shows no usable price. */
  price?: number;
  /** `undefined` when the card says nothing about stock. */
  inStock?: boolean;
};

/**
 * What the price sweep does with one listing card, given the offer we hold
 * for its URL. Pure, so the rules are tested without a database.
 *
 * - **Only live offers are touched**: the product is on sale and our offer
 *   has a price. A product hidden by the nightly normalizer (footwear, a
 *   category filter) still has a priced offer, and re-pricing it would let
 *   `publishIfReady` put it back on sale — the sweep sees no breadcrumbs, so
 *   it cannot apply the filters the full parse applies.
 * - An offer without a price on a product on sale, which the listing now
 *   quotes, is **re-checked**: its queue row goes first and the full parse
 *   (filters, page markers) decides.
 * - Otherwise the card's price and stock are the offer's — except that a
 *   card without a number **never withdraws a price**. A listing shows no
 *   price for an item out of stock while its product page still quotes one
 *   (th-tool.by, 2026-12-10: 14 716 of 39 650 cards; 12 of 12 such pages
 *   checked had a price; tools.by does show those prices), so the missing number is the listing's habit,
 *   not the supplier withdrawing the item. The full parse (`offerPrice`)
 *   is what nulls a price.
 */
export type SweepOffer = {
  price: number | null;
  stock: boolean;
  /** `Product.status`; `null` for an offer not attached to a product. */
  productStatus: string | null;
};

export type SweepAction =
  | { kind: 'ignore' }
  | { kind: 'recheck' }
  | { kind: 'confirm' }
  | { kind: 'update'; price?: number; stock: boolean };

export function sweepAction(offer: SweepOffer, item: ListingItem): SweepAction {
  if (offer.productStatus !== 'PUBLISHED') return { kind: 'ignore' };
  if (offer.price == null) {
    return item.price != null && item.inStock !== false
      ? { kind: 'recheck' }
      : { kind: 'ignore' };
  }

  const stock = item.inStock ?? offer.stock;
  const price =
    item.price != null && Number.isFinite(item.price) && item.price > 0
      ? item.price
      : undefined;
  const priceChanged =
    price !== undefined && Math.abs(price - offer.price) >= 0.005;

  if (!priceChanged && stock === offer.stock) return { kind: 'confirm' };
  return {
    kind: 'update',
    ...(priceChanged ? { price } : {}),
    stock,
  };
}

/**
 * Share of the live offers a complete pass must see before «not in any
 * listing» is believed. Under it the listings are not what we think they are
 * (markup changed, the page-size cookie ignored, a section missing from the
 * menu) — nothing is requeued and the run is reported as failed.
 */
export const MIN_SEEN_SHARE = 0.5;

export function seenShare(seen: number, total: number) {
  return total > 0 ? seen / total : 1;
}

/**
 * Whether the hourly sweep slot runs this hour: every `hours` hours counted
 * from midnight UTC; `0` = off.
 */
export function isPriceSweepHour(now: Date, hours: number) {
  if (!Number.isFinite(hours) || hours <= 0) return false;
  return now.getUTCHours() % Math.round(hours) === 0;
}
