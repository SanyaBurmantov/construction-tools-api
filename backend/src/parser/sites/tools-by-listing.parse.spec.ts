import { readFileSync } from 'fs';
import { join } from 'path';
import {
  parseToolsByListing,
  toolsByTopSectionUrls,
  warehouseStock,
} from './tools-by-listing.parse';

const fixture = readFileSync(
  join(__dirname, 'fixtures', 'tools-by-listing.html'),
  'utf8',
);

describe('parseToolsByListing (real rows, 2026-12-10)', () => {
  const items = parseToolsByListing(fixture);

  it('reads every row with its own price and stock', () => {
    expect(items).toEqual([
      // «осталось более чем на 10 дней» at Брикета
      {
        url: 'https://tools.by/product/949267',
        price: 39.45,
        inStock: true,
      },
      // «осталось 4 единицы» — a count, not an icon
      {
        url: 'https://tools.by/product/1627127',
        price: 38.3,
        inStock: true,
      },
      // «В резерве» at Брикета — the product page says InStock
      {
        url: 'https://tools.by/product/1580077',
        price: 27.01,
        inStock: true,
      },
      // «данного товара нет» at both — OutOfStock, the price still shown
      {
        url: 'https://tools.by/product/1580076',
        price: 23.92,
        inStock: false,
      },
    ]);
  });

  it('a page without rows yields nothing', () => {
    expect(
      parseToolsByListing('<a href="https://tools.by/product/1">x</a>'),
    ).toEqual([]);
  });
});

describe('warehouseStock', () => {
  const icon = (kind: string) =>
    `https://tools.by/assets/images/icons/product/warehouse-remainder/${kind}.svg`;

  it('any warehouse with stock is enough', () => {
    expect(
      warehouseStock([
        { icon: icon('remainder-b0') },
        { icon: icon('remainder-b1') },
      ]),
    ).toBe(true);
    expect(
      warehouseStock([{ count: ' 4 ' }, { icon: icon('remainder-b0') }]),
    ).toBe(true);
    expect(warehouseStock([{ icon: icon('reserve-b1') }])).toBe(true);
  });

  it('none anywhere is out of stock', () => {
    expect(
      warehouseStock([
        { icon: icon('remainder-b0') },
        { icon: icon('remainder-b0') },
      ]),
    ).toBe(false);
    expect(warehouseStock([{ count: '0' }])).toBe(false);
  });

  it('no cells says nothing', () => {
    expect(warehouseStock([])).toBeUndefined();
    expect(
      warehouseStock([{ icon: 'https://tools.by/x.svg' }]),
    ).toBeUndefined();
  });
});

describe('toolsByTopSectionUrls', () => {
  it('reads the top-level ids from the filters snapshot', () => {
    const snapshot = JSON.stringify({
      memo: { name: 'catalog.filters' },
      data: {
        availableCategories: [
          {
            '53743': [{ name: 'Ручной инструмент' }, { s: 'arr' }],
            '26': [{ name: 'Оснастка' }, { s: 'arr' }],
          },
          { s: 'arr' },
        ],
      },
    }).replace(/"/g, '&quot;');
    const html = `<div wire:snapshot="${snapshot}"></div><div wire:snapshot="{}"></div>`;
    expect(toolsByTopSectionUrls(html).sort()).toEqual([
      'https://tools.by/catalog/26',
      'https://tools.by/catalog/53743',
    ]);
  });
});
