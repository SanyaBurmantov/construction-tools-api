import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  cardStock,
  dukonTopSectionUrls,
  parseDukonListing,
} from './dukon-listing.parse';

const fixture = readFileSync(
  join(__dirname, 'fixtures', 'dukon-listing.html'),
  'utf8',
);

describe('parseDukonListing', () => {
  it('reads price and stock of each card', () => {
    expect(parseDukonListing(fixture)).toEqual([
      {
        url: 'https://dukon.by/catalog/elektroinstrument/elektrogaykoverty/bbiw121080_gaykovert_udarnyy_akkumulyatornyy_besshchyetochnyy_1_2_dr_21v_1080_nm_thorvik/',
        price: 833.83,
        inStock: false,
      },
      {
        url: 'https://dukon.by/catalog/elektroinstrument/elektrogaykoverty/in_stock_sample/',
        price: 952,
        inStock: true,
      },
    ]);
  });

  it('reads «1 056 руб.» as 1056 and drops a card shown twice', () => {
    const card = `
      <li class="prod-list__item" data-detail="/catalog/a/b/item/?from=list">
        <div class="prod-cost-cur">1 056 руб.</div>
        <form class="add2basketform"></form>
      </li>`;
    expect(parseDukonListing(`<ul>${card}${card}</ul>`)).toEqual([
      { url: 'https://dukon.by/catalog/a/b/item/', price: 1056, inStock: true },
    ]);
  });

  it('says nothing about a card without a price or a stock mark', () => {
    expect(
      parseDukonListing(
        '<li class="prod-list__item" data-detail="/catalog/a/item/"><div class="prod-cost-cur">Цена: уточняйте</div></li>',
      ),
    ).toEqual([
      {
        url: 'https://dukon.by/catalog/a/item/',
        price: undefined,
        inStock: undefined,
      },
    ]);
  });

  it('ignores cards pointing off the catalogue or off the site', () => {
    expect(
      parseDukonListing(`
        <li class="prod-list__item" data-detail="/brands/thorvik/"></li>
        <li class="prod-list__item" data-detail="https://example.com/catalog/a/"></li>`),
    ).toEqual([]);
  });
});

describe('cardStock', () => {
  it('lets a sold-out mark win over a buy form', () => {
    expect(cardStock(true, '', true)).toBe(false);
    expect(cardStock(false, ' Нет в наличии ', true)).toBe(false);
    expect(cardStock(false, '', true)).toBe(true);
    expect(cardStock(false, '', false)).toBeUndefined();
  });
});

describe('dukonTopSectionUrls', () => {
  it('keeps only /catalog/<section>/ links on dukon.by', () => {
    expect(
      dukonTopSectionUrls(`
        <a href="/catalog/">Каталог</a>
        <a href="/catalog/elektroinstrument/">Электроинструмент</a>
        <a href="/catalog/elektroinstrument/elektrogaykoverty/">Гайковерты</a>
        <a href="https://dukon.by/catalog/avtoservis/?PAGEN_1=2">Автосервис</a>
        <a href="https://example.com/catalog/fake/">Чужой</a>
        <a href="/brands/thorvik/">Thorvik</a>`),
    ).toEqual([
      'https://dukon.by/catalog/elektroinstrument/',
      'https://dukon.by/catalog/avtoservis/',
    ]);
  });
});
