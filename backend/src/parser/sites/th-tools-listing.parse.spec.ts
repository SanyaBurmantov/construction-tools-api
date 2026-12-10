import { readFileSync } from 'fs';
import { join } from 'path';
import {
  listingAvailability,
  listingPrice,
  parseThToolsListing,
  thToolsListingPageUrl,
  thToolsTopSectionUrls,
} from './th-tools-listing.parse';
import {
  isPriceSweepHour,
  seenShare,
  sweepAction,
} from './th-tools-price-sweep';

const PAGE_URL = 'https://th-tool.by/category/ruchnoy-instrument/';
const fixture = readFileSync(
  join(__dirname, 'fixtures', 'th-tools-listing.html'),
  'utf8',
);

describe('parseThToolsListing (real page, 2026-12-10)', () => {
  const page = parseThToolsListing(fixture, PAGE_URL);

  it('reads every card with its own price and availability', () => {
    expect(page.items).toHaveLength(4);
    expect(page.items[0]).toEqual({
      url: 'https://th-tool.by/10-k-t-nabor-golovok-udarnykh-15pr-1-2-6-gr-10-12-13-14-15-17-19-21-22-24-27-30-32mm-v-lozhemente_1/',
      price: 407.46,
      inStock: true,
    });
    expect(page.items[1].price).toBe(428);
    // «≤ 10» is the theme's `low` badge — in stock.
    expect(page.items[3]).toEqual({
      url: 'https://th-tool.by/plashka-m10x1-5-30mm-v-plastikovom-futlyare/',
      price: 6.92,
      inStock: true,
    });
  });

  it('ignores product links outside the cards (the sidebar promo)', () => {
    expect(page.items.map((item) => item.url)).not.toContain(
      'https://th-tool.by/press-gidravlicheskiy-75t/',
    );
  });

  it('reads the last page from the pager', () => {
    expect(page.maxLinkedPage).toBe(93);
  });

  it('a page without cards yields nothing', () => {
    expect(
      parseThToolsListing(
        '<html><body><a href="/x/">x</a></body></html>',
        PAGE_URL,
      ).items,
    ).toEqual([]);
  });

  it('reads an out-of-stock card', () => {
    const html = `<div class="s-products__item"><a href="/item-a/">A</a>
      <div class="s-products__available"><div class="products__available-out-of-stock"><div>Нет в наличии</div></div></div>
      <div class="s-products__price"><div class="s-products__price-new">1 234,50 р.</div></div></div>`;
    expect(parseThToolsListing(html, PAGE_URL).items).toEqual([
      { url: 'https://th-tool.by/item-a/', price: 1234.5, inStock: false },
    ]);
  });
});

describe('listingPrice', () => {
  it.each([
    ['407,46 р.', 407.46],
    ['428 р.', 428],
    ['1 234,5 р.', 1234.5],
    ['1\u00a0234 руб.', 1234],
    ['0,90 р.', 0.9],
  ])('%s → %s', (text, price) => {
    expect(listingPrice(text)).toBe(price);
  });

  it.each(['', 'от 10 р.', '10 - 20 р.', '0 р.', 'Цена по запросу', 'BYN 10'])(
    '%s is no price',
    (text) => {
      expect(listingPrice(text)).toBeUndefined();
    },
  );
});

describe('listingAvailability', () => {
  it('knows the three badges of the theme', () => {
    expect(listingAvailability('products__available-in-stock')).toBe(true);
    expect(listingAvailability('products__available-low')).toBe(true);
    expect(listingAvailability('products__available-out-of-stock')).toBe(false);
  });

  it('an unknown or missing badge says nothing', () => {
    expect(listingAvailability('products__available-preorder')).toBeUndefined();
    expect(listingAvailability(undefined)).toBeUndefined();
  });
});

describe('thToolsTopSectionUrls', () => {
  it('takes one-level sections of the menu, without «promotion»', () => {
    const html = `
      <a href="/category/ruchnoy-instrument/">Ручной</a>
      <a href="/category/ruchnoy-instrument/klyuchi/">Ключи</a>
      <a href="https://th-tool.by/category/aksessuary/">Аксессуары</a>
      <a href="/category/promotion/">Акции</a>
      <a href="/category/aksessuary/">again</a>
      <a href="https://other.by/category/x/">other</a>
      <a href="/dostavka/">Доставка</a>`;
    expect(thToolsTopSectionUrls(html)).toEqual([
      'https://th-tool.by/category/aksessuary/',
      'https://th-tool.by/category/ruchnoy-instrument/',
    ]);
  });

  it('builds page URLs', () => {
    expect(thToolsListingPageUrl(PAGE_URL, 1)).toBe(PAGE_URL);
    expect(thToolsListingPageUrl(PAGE_URL, 3)).toBe(`${PAGE_URL}?page=3`);
  });
});

describe('sweepAction', () => {
  const live = { price: 100, stock: true, productStatus: 'PUBLISHED' };
  const card = { url: 'https://th-tool.by/a/' };

  it('same price and stock → confirm', () => {
    expect(sweepAction(live, { ...card, price: 100, inStock: true })).toEqual({
      kind: 'confirm',
    });
  });

  it('a new price → update', () => {
    expect(sweepAction(live, { ...card, price: 112.5, inStock: true })).toEqual(
      { kind: 'update', price: 112.5, stock: true },
    );
  });

  it('out of stock keeps the quoted price', () => {
    expect(sweepAction(live, { ...card, price: 100, inStock: false })).toEqual({
      kind: 'update',
      stock: false,
    });
  });

  it('out of stock without a price keeps the price (listings hide it)', () => {
    expect(sweepAction(live, { ...card, inStock: false })).toEqual({
      kind: 'update',
      stock: false,
    });
  });

  it('no number on the card keeps the stored price', () => {
    expect(sweepAction(live, { ...card, inStock: true })).toEqual({
      kind: 'confirm',
    });
  });

  it('no badge keeps the stored stock', () => {
    const outOfStock = { ...live, stock: false };
    expect(sweepAction(outOfStock, { ...card, price: 100 })).toEqual({
      kind: 'confirm',
    });
  });

  it('back in stock → update', () => {
    expect(
      sweepAction(
        { ...live, stock: false },
        { ...card, price: 100, inStock: true },
      ),
    ).toEqual({ kind: 'update', stock: true });
  });

  it('never touches a product that is not on sale (filters, footwear)', () => {
    for (const productStatus of ['HIDDEN', 'DRAFT', 'ARCHIVED', null]) {
      expect(
        sweepAction(
          { ...live, productStatus },
          { ...card, price: 50, inStock: true },
        ),
      ).toEqual({ kind: 'ignore' });
    }
  });

  it('an offer without a price is handed to the full parse', () => {
    const priceless = { ...live, price: null, stock: false };
    expect(
      sweepAction(priceless, { ...card, price: 50, inStock: true }),
    ).toEqual({ kind: 'recheck' });
    expect(sweepAction(priceless, { ...card, inStock: true })).toEqual({
      kind: 'ignore',
    });
  });

  it('a rounding difference is not a change', () => {
    expect(
      sweepAction(
        { ...live, price: 6.92 },
        { ...card, price: 6.920000001, inStock: true },
      ),
    ).toEqual({ kind: 'confirm' });
  });
});

describe('seenShare / isPriceSweepHour', () => {
  it('share of live offers seen', () => {
    expect(seenShare(30, 60)).toBe(0.5);
    expect(seenShare(0, 0)).toBe(1);
  });

  it('every N hours from midnight UTC, 0 = off', () => {
    const at = (hour: number) => new Date(Date.UTC(2026, 11, 10, hour, 15));
    expect(isPriceSweepHour(at(0), 4)).toBe(true);
    expect(isPriceSweepHour(at(8), 4)).toBe(true);
    expect(isPriceSweepHour(at(9), 4)).toBe(false);
    expect(isPriceSweepHour(at(9), 1)).toBe(true);
    expect(isPriceSweepHour(at(0), 0)).toBe(false);
  });
});
