import * as cheerio from 'cheerio';
import { ListingItem } from '../price-sweep';
import {
  DUKON_BASE_URL,
  absoluteUrl,
  clean,
  isCatalogUrl,
  isDukonUrl,
  parsePrice,
} from './dukon.parse';

/**
 * dukon.by catalogue listings, read for **price and stock only** — the price
 * sweep (`dukon-price-sweep.service.ts`).
 *
 * A card is `li.prod-list__item[data-detail]` (2026-12-11):
 * - price: `.prod-cost-cur` («833.83 руб.»); `.prod-cost-old` is the struck
 *   one;
 * - sold out: the card carries the class `not_avaible` and shows
 *   `.prod-exist .count_title` «Нет в наличии» — while its
 *   `p.not_avaible_text` with the same words is `display: none`, so the
 *   hidden-or-not of that paragraph says nothing;
 * - in stock: the buy form (`form.add2basketform`, «В корзину»).
 * A card showing none of them says nothing about stock (`undefined`), and
 * the sweep then keeps what the offer has.
 */
export function parseDukonListing(html: string): ListingItem[] {
  const $ = cheerio.load(html);
  const items: ListingItem[] = [];
  const seen = new Set<string>();

  $('li.prod-list__item').each((_, element) => {
    const card = $(element);
    const href =
      card.attr('data-detail') || card.find('a.prod-name').first().attr('href');
    const url = href ? canonicalProductUrl(href) : undefined;
    if (!url || seen.has(url)) return;
    seen.add(url);

    const price = parsePrice(card.find('.prod-cost-cur').first().text());
    items.push({
      url,
      price: price !== undefined && price > 0 ? price : undefined,
      inStock: cardStock(
        card.hasClass('not_avaible'),
        card
          .find('.prod-exist .count_title')
          .toArray()
          .filter((node) => !isHidden($, node))
          .map((node) => $(node).text())
          .join(' '),
        card.find('form.add2basketform').length > 0,
      ),
    });
  });

  return items;
}

/** Sold out wins over a buy form; neither says nothing. */
export function cardStock(
  soldOutClass: boolean,
  shownStatus: string,
  hasBuyForm: boolean,
): boolean | undefined {
  if (soldOutClass || /нет в наличии/i.test(clean(shownStatus))) return false;
  if (hasBuyForm) return true;
  return undefined;
}

/** Hidden by an inline `display: none` on itself or an ancestor. */
function isHidden(
  $: cheerio.CheerioAPI,
  node: Parameters<cheerio.CheerioAPI>[0],
) {
  return $(node)
    .parents()
    .addBack()
    .toArray()
    .some((el) => /display\s*:\s*none/i.test($(el).attr('style') ?? ''));
}

/** The URL the offer is stored under: absolute, no query, no fragment. */
function canonicalProductUrl(href: string) {
  const absolute = absoluteUrl(href);
  if (!isDukonUrl(absolute) || !isCatalogUrl(absolute)) return undefined;
  const url = new URL(absolute);
  url.protocol = 'https:';
  url.hostname = new URL(DUKON_BASE_URL).hostname;
  url.search = '';
  url.hash = '';
  return url.toString();
}

/**
 * The top catalogue sections (`/catalog/<section>/`) linked from the
 * catalogue root. A section's listing holds every product below it — the
 * catalogue repeats products across parent and leaf categories — so walking
 * the top sections covers the catalogue once.
 */
export function dukonTopSectionUrls(html: string) {
  const $ = cheerio.load(html);
  const urls = new Set<string>();
  $('a[href*="/catalog/"]').each((_, link) => {
    const href = $(link).attr('href');
    if (!href) return;
    const absolute = absoluteUrl(href);
    if (!isDukonUrl(absolute)) return;
    const url = new URL(absolute);
    if (!/^\/catalog\/[^/]+\/$/.test(url.pathname)) return;
    urls.add(`${DUKON_BASE_URL}${url.pathname}`);
  });
  return [...urls];
}
