import { offerPrice } from '../offer-price';
import { ThToolsListingItem } from './th-tools-listing.parse';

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
 * - Otherwise the card's price and stock are the offer's, by the same rule
 *   the full parse uses (`offerPrice`): no number on the card keeps the
 *   stored price, unless the card says out of stock.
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
  | { kind: 'update'; price?: number | null; stock: boolean };

export function sweepAction(
  offer: SweepOffer,
  item: ThToolsListingItem,
): SweepAction {
  if (offer.productStatus !== 'PUBLISHED') return { kind: 'ignore' };
  if (offer.price == null) {
    return item.price != null && item.inStock !== false
      ? { kind: 'recheck' }
      : { kind: 'ignore' };
  }

  const stock = item.inStock ?? offer.stock;
  const price = offerPrice(item.price, item.inStock === false);
  const priceChanged =
    price !== undefined &&
    (price === null || Math.abs(price - offer.price) >= 0.005);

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
