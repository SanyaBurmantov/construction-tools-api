import * as cheerio from 'cheerio';
import { isThToolsProductUrl } from '../sitemaps/sitemaps.service';
import { TH_TOOLS_BASE_URL } from './th-tools-category.crawler';

/**
 * th-tool.by category listings, read for **price and stock only** — the
 * price sweep (`th-tools-price-sweep.service.ts`).
 *
 * A listing card carries the product link, the price («407,46 р.») and the
 * availability badge, which is all an offer needs to stay current: 200 cards
 * per page (cookie `products_per_page=200`) put the whole ~40k catalogue in
 * ~200 requests, where a product page is one product for ~380 KB. Checked on
 * 2026-12-10: price and availability of listing cards equal the product
 * pages' `itemprop` values.
 *
 * Keyed off the theme's card classes (`.s-products__item`), unlike the
 * category crawler, which only needs links: a price has to be tied to its own
 * card, and the page carries product links outside the cards (a sidebar
 * promo of hydraulic presses). If the theme changes, the sweep sees cards
 * vanish and fails loudly — see `seenShare` in the service.
 */

/** Page size we ask for; the theme's own switch offers 12/24/36/48. */
export const TH_TOOLS_LISTING_PAGE_SIZE = 200;

/** Sent with every listing request: page size and the list view. */
export const TH_TOOLS_LISTING_COOKIE = `products_per_page=${TH_TOOLS_LISTING_PAGE_SIZE}; sorting__switch=list`;

/**
 * Top-level sections that are not part of the tree: «promotion» is a
 * collection of items that also sit in their own section (~4k, 21 pages).
 */
const NOT_A_SECTION = new Set(['promotion']);

export type ThToolsListingItem = {
  /** Canonical product URL: origin + path, as the queue and the offer key it. */
  url: string;
  /** `undefined` when the card shows no plain number («от …», empty). */
  price?: number;
  /** `undefined` when the card has no availability badge. */
  inStock?: boolean;
};

export type ThToolsListingPage = {
  items: ThToolsListingItem[];
  /** Highest `?page=N` the pager links (it always links the last page). */
  maxLinkedPage: number;
};

export function parseThToolsListing(
  html: string,
  pageUrl: string,
): ThToolsListingPage {
  const $ = cheerio.load(html);
  const base = safeUrl(pageUrl) ?? new URL(TH_TOOLS_BASE_URL);

  const items: ThToolsListingItem[] = [];
  const seen = new Set<string>();
  $('.s-products__item').each((_, element) => {
    const card = $(element);
    const url = card
      .find('a[href]')
      .toArray()
      .map((link) => safeUrl($(link).attr('href') ?? '', base))
      .find(
        (candidate): candidate is URL =>
          !!candidate &&
          candidate.hostname === base.hostname &&
          isThToolsProductUrl(candidate.toString()),
      );
    if (!url) return;
    const canonical = `${url.origin}${url.pathname}`;
    if (seen.has(canonical)) return;
    seen.add(canonical);

    items.push({
      url: canonical,
      price: listingPrice(card.find('[class*="__price-new"]').first().text()),
      inStock: listingAvailability(
        card.find('[class*="products__available-"]').first().attr('class'),
      ),
    });
  });

  let maxLinkedPage = 1;
  $('a[href]').each((_, element) => {
    const url = safeUrl($(element).attr('href') ?? '', base);
    if (!url || url.pathname !== base.pathname) return;
    const page = Number(url.searchParams.get('page'));
    if (Number.isInteger(page) && page > maxLinkedPage) maxLinkedPage = page;
  });

  return { items, maxLinkedPage };
}

/**
 * «407,46 р.», «1 234 р.» → number. A range or a «from» price («от 10 р.») is
 * not the item's price, and neither is zero: `undefined`, the offer keeps the
 * price it has. Cards out of stock show no price at all.
 */
export function listingPrice(text: string | undefined): number | undefined {
  if (!text) return undefined;
  // `\s` covers the no-break space of «1 234 р.».
  const value = text.replace(/\s/g, '').toLowerCase();
  if (!value || value.startsWith('от') || value.includes('-')) return undefined;
  const match = value.match(/^(\d+(?:[.,]\d+)?)(р|руб|byn)?\.?$/);
  if (!match) return undefined;
  const price = Number.parseFloat(match[1].replace(',', '.'));
  return Number.isFinite(price) && price > 0 ? price : undefined;
}

/**
 * The badge's modifier: `in-stock` («В наличии»), `low` («≤ 10») and
 * `out-of-stock` are the three the theme's stylesheet knows.
 */
export function listingAvailability(
  className: string | undefined,
): boolean | undefined {
  const modifier = className
    ?.split(/\s+/)
    .find((name) => name.includes('products__available-'))
    ?.split('products__available-')[1];
  if (!modifier) return undefined;
  if (modifier === 'out-of-stock') return false;
  if (modifier === 'in-stock' || modifier === 'low') return true;
  return undefined;
}

/**
 * The tree's top sections (`/category/<one>/`) linked from a page — the home
 * page's menu. A section's listing includes every product below it, so these
 * cover the catalogue.
 */
export function thToolsTopSectionUrls(html: string): string[] {
  const $ = cheerio.load(html);
  const base = new URL(TH_TOOLS_BASE_URL);
  const sections = new Set<string>();
  $('a[href]').each((_, element) => {
    const url = safeUrl($(element).attr('href') ?? '', base);
    if (!url || url.hostname !== base.hostname) return;
    const segments = url.pathname.split('/').filter(Boolean);
    if (segments.length !== 2 || segments[0] !== 'category') return;
    if (NOT_A_SECTION.has(segments[1])) return;
    sections.add(`${url.origin}/category/${segments[1]}/`);
  });
  return [...sections].sort();
}

/** Page N of a listing; page 1 is the bare URL. */
export function thToolsListingPageUrl(sectionUrl: string, page: number) {
  const url = new URL(sectionUrl);
  if (page > 1) url.searchParams.set('page', String(page));
  return url.toString();
}

function safeUrl(value: string, base?: URL) {
  try {
    return new URL(value, base ?? TH_TOOLS_BASE_URL);
  } catch {
    return undefined;
  }
}
