import * as cheerio from 'cheerio';
import { ListingItem } from '../price-sweep';

/**
 * tools.by catalogue listings, read for **price and stock only** — the
 * price sweep (`tools-by-price-sweep.service.ts`).
 *
 * A listing row (`.js-catalog-product-row`) carries the product link, its
 * own `.js-markup-price[data-price]` and a stock icon per warehouse
 * (`warehouse-remainder/<kind>-b<N>.svg`). A section's listing holds every
 * product below it, 25 rows per page and 25 more per Livewire `loadMore`.
 */

export type ToolsByListingItem = ListingItem;

const BASE_URL = 'https://tools.by';

export function parseToolsByListing(html: string): ToolsByListingItem[] {
  const $ = cheerio.load(html);
  const items: ToolsByListingItem[] = [];
  const seen = new Set<string>();

  $('.js-catalog-product-row').each((_, element) => {
    const row = $(element);
    const href = row.find('a[href*="/product/"]').first().attr('href');
    const url = href ? canonicalProductUrl(href) : undefined;
    if (!url || seen.has(url)) return;
    seen.add(url);

    // The row's own price block: the one keyed by the row's product id.
    const productId = row.attr('data-product-id');
    const priceBlock = row
      .find('.js-markup-price[data-price]')
      .filter((__, block) =>
        productId ? $(block).attr('data-product-id') === productId : true,
      )
      .first();
    const price = Number(priceBlock.attr('data-price'));

    items.push({
      url,
      price: Number.isFinite(price) && price > 0 ? price : undefined,
      inStock: warehouseStock(
        row
          .find('.product__warehouse .product-parameter__storage-value')
          .toArray()
          .map((cell) => ({
            icon: $(cell).find('img[src*="warehouse-remainder/"]').attr('src'),
            count: $(cell).find('[class*="warehouse-remainder-number"]').text(),
          })),
      ),
    });
  });

  return items;
}

/**
 * In stock when any warehouse has it. A warehouse cell is an icon —
 * `remainder-b0` «данного товара нет», `remainder-b1…b3` how long the stock
 * lasts, `reserve-*` «В резерве» — or, for a small stock, the count itself
 * («4», «На складе Брикета 31 осталось 4 единицы товара»). Checked against
 * the product pages' JSON-LD availability, which the full parse reads.
 */
export function warehouseStock(
  cells: Array<{ icon?: string; count?: string }>,
): boolean | undefined {
  let known = false;
  for (const cell of cells) {
    const count = Number((cell.count ?? '').replace(/\s/g, ''));
    if (cell.count?.trim() && Number.isFinite(count)) {
      known = true;
      if (count > 0) return true;
      continue;
    }
    const kind = cell.icon?.match(
      /warehouse-remainder\/([a-z]+-b\d+)\.svg/,
    )?.[1];
    if (!kind) continue;
    known = true;
    if (kind !== 'remainder-b0') return true;
  }
  return known ? false : undefined;
}

/**
 * Top-level sections. The catalogue menu is lazy-loaded, but the filters
 * component's snapshot lists the top-level ids on any catalogue page.
 */
export function toolsByTopSectionUrls(html: string): string[] {
  const $ = cheerio.load(html);
  const urls = new Set<string>();
  $('[wire\\:snapshot]').each((_, element) => {
    let snapshot: {
      memo?: { name?: string };
      data?: { availableCategories?: unknown };
    };
    try {
      snapshot = JSON.parse($(element).attr('wire:snapshot') ?? '') as never;
    } catch {
      return;
    }
    if (snapshot?.memo?.name !== 'catalog.filters') return;
    const categories = snapshot.data?.availableCategories;
    if (!Array.isArray(categories) || !categories[0]) return;
    for (const id of Object.keys(categories[0] as object)) {
      if (/^\d+$/.test(id)) urls.add(`${BASE_URL}/catalog/${id}`);
    }
  });
  return [...urls];
}

function canonicalProductUrl(href: string) {
  try {
    const url = new URL(href, BASE_URL);
    if (url.origin !== BASE_URL || !/^\/product\/\d+\/?$/.test(url.pathname))
      return undefined;
    url.search = '';
    url.hash = '';
    return url.toString();
  } catch {
    return undefined;
  }
}
