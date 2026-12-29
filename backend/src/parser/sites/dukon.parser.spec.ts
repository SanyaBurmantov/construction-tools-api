import * as cheerio from 'cheerio';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
// The helpers are plain functions now; the spec calls them directly.
import * as parser from './dukon.parse';

describe('dukon.parse helpers', () => {
  const html = readFileSync(
    join(__dirname, 'fixtures', 'dukon-product.html'),
    'utf8',
  );
  const $ = cheerio.load(html);

  // The page the parser reads every day: the h1 is the name and nothing else.
  it('reads the name from the h1 of an ordinary product page', () => {
    expect(parser.parseProductName($)).toBe(
      'Набор инструментов тестовый DUKON-123',
    );
  });

  // A trade-offer page prints the offer's label in the same h1 — sometimes
  // instead of the name. Then the JSON-LD is the name, not the h1.
  it('skips an h1 that holds only the offer’s label', () => {
    const offer = cheerio.load(
      `<html><body><h1>(1/2", 24 мм, L=38 мм)</h1>
       <script type="application/ld+json">
         {"@type":"Product","name":"Головка торцевая 24мм L=38мм JTC"}
       </script></body></html>`,
    );
    expect(
      parser.parseProductName(offer, parser.parseJsonLdProduct(offer)),
    ).toBe('Головка торцевая 24мм L=38мм JTC');
  });

  it('parses product identity, price and description from Dukon fixture', () => {
    const specs = parser.parseSpecs($);

    expect(parser.isProductPage($)).toBe(true);
    expect(parser.findSpecValue(specs, 'артикул')).toBe('DUKON-123');
    expect(parser.findSpecValue(specs, 'производитель')).toBe('Nordberg');
    expect(parser.parsePrice($('.price.gen').first().text())).toBe(384.82);
    expect(parser.parseDescription($)).toBe('Тестовое описание товара Dukon.');
    expect(parser.parseDescriptionShort($, parser.parseDescription($))).toBe(
      'SEO описание тестового товара Dukon.',
    );
  });

  it("reads the shown offer's description, not every offer's copy", () => {
    // Real markup (trimmed): four trade offers, one text block each, three
    // hidden. The container's text was the description four times.
    const offers = cheerio.load(
      readFileSync(
        join(__dirname, 'fixtures', 'dukon-product-offers.html'),
        'utf8',
      ),
    );
    const description = parser.parseDescription(offers);
    expect(
      description.startsWith(
        'Концентрированное средство для бесконтактной мойки автомобиля',
      ),
    ).toBe(true);
    expect(description.endsWith('При необходимости обратиться к врачу.')).toBe(
      true,
    );
    expect(description.match(/Концентрированное средство/g)).toHaveLength(1);
    expect(description).not.toContain('array(');
    expect(description).not.toContain('Подробная информация');
  });

  it('rejects a category listing even when it has Product JSON-LD', () => {
    const category = cheerio.load(`
      <h1>Шкафы для газовых баллонов</h1>
      <script type="application/ld+json">
        {"@type":"Product","name":"Шкафы для газовых баллонов"}
      </script>
      <div class="prod-list__item"></div>
    `);
    expect(parser.isProductPage(category)).toBe(false);
  });

  it('parses rich json-ld and stock data from Dukon fixture', () => {
    const jsonLd = parser.parseJsonLdProduct($);

    expect(jsonLd.sku).toBe('DUKON-123');
    expect(jsonLd.mpn).toBe('N32030 G');
    expect(jsonLd.brand).toBe('Nordberg');
    expect(jsonLd.price).toBe(384.82);
    expect(jsonLd.currency).toBe('BYN');
    expect(parser.parseStockStatus($, jsonLd.availability)).toBe('in_stock');
  });

  it('reads a sold-out card from its buy block, not the InStock JSON-LD', () => {
    const soldOut = cheerio.load(
      readFileSync(
        join(__dirname, 'fixtures', 'dukon-out-of-stock.html'),
        'utf8',
      ),
    );
    const jsonLd = parser.parseJsonLdProduct(soldOut);

    expect(jsonLd.availability).toBe('https://schema.org/InStock');
    expect(parser.isShownOutOfStock(soldOut)).toBe(true);
    expect(parser.parseStockStatus(soldOut, jsonLd.availability)).toBe(
      'out_of_stock',
    );
    expect(parser.parseShownPrice(soldOut, jsonLd.price)).toBe(1056);
  });

  it('ignores the hidden «нет на складе» every dukon card carries', () => {
    const inStock = cheerio.load(`
      <div class="soloprice card-soloprice">
        <div class="buy clearfix"><a class="buy-btn">В корзину</a></div>
      </div>
      <div class="item_info_section" style="display: none;">
        <p class="not_avaible_text2">Нет в наличии</p>
        <span class="bx_notavailable" style="display: none;">нет на складе</span>
      </div>
    `);

    expect(parser.isShownOutOfStock(inStock)).toBe(false);
    expect(parser.parseStockStatus(inStock, 'https://schema.org/InStock')).toBe(
      'in_stock',
    );
  });

  it('takes the json-ld main photo and the gallery as absolute Dukon URLs', () => {
    const { images } = parser.parseJsonLdProduct($);
    expect(
      parser.parseImages($, 'Товар', images).map((image) => image.url),
    ).toEqual([
      'https://dukon.by/upload/iblock/product-main.jpg',
      'https://dukon.by/upload/iblock/gallery-1.jpg',
      'https://dukon.by/upload/iblock/gallery-2.jpg',
    ]);
  });

  // The section's own picture shows another product (2026-12-29).
  it.each([
    [
      'a second script',
      '"/upload/iblock/fen.jpg"',
      '/upload/iblock/razdel.png',
    ],
    [
      'the product itself',
      '["/upload/iblock/fen.jpg","/upload/iblock/razdel.png"]',
      '',
    ],
  ])('leaves out the section picture described in %s', (_, image, section) => {
    const page = cheerio.load(`<html><body>
      <script type="application/ld+json">{"@type":"Product","name":"Фен","image":${image}}</script>
      ${section && `<script type="application/ld+json">{"@type":"Product","name":"Промышленные фены","image":"${section}"}</script>`}
      <div class="pictures"><img class="genimage" src="/upload/iblock/fen_2.jpg"></div>
    </body></html>`);
    const { images } = parser.parseJsonLdProduct(page);
    expect(
      parser.parseImages(page, 'Фен', images).map((item) => item.url),
    ).toEqual([
      'https://dukon.by/upload/iblock/fen.jpg',
      'https://dukon.by/upload/iblock/fen_2.jpg',
    ]);
  });

  it('parses category path, child categories, products and pagination', () => {
    expect(parser.parseCurrentCategoryNames($)).toEqual([
      'Наборы инструментов и специнструмент',
      'Наборы инструментов',
      'Набор инструментов тестовый DUKON-123',
    ]);
    expect(parser.parseChildCategoryLinks($)).toEqual([
      {
        name: 'Наборы ключей',
        url: 'https://dukon.by/catalog/nabory-instrumentov/nabory-klyuchey/',
      },
    ]);
    expect(parser.parseCatalogProductUrls($)).toEqual([
      'https://dukon.by/catalog/nabory-instrumentov/product-one/',
      'https://dukon.by/catalog/nabory-instrumentov/product-two/',
    ]);
    expect(
      parser.parseCatalogPaginationUrls(
        $,
        'https://dukon.by/catalog/nabory-instrumentov/',
      ),
    ).toEqual([
      'https://dukon.by/catalog/nabory-instrumentov/?PAGEN_1=2',
      'https://dukon.by/catalog/nabory-instrumentov/?PAGEN_1=3',
      'https://dukon.by/catalog/nabory-instrumentov/?PAGEN_1=4',
    ]);
  });

  it('parses brand-page cards and PAGEN_2 pagination', () => {
    const brand = cheerio.load(`
      <div class="js-element" data-detail="/catalog/telezhki/one/"></div>
      <div class="js-element" data-detail="/catalog/telezhki/two/"></div>
      <div class="ajaxpages">
        <a data-navpagecount="4"></a>
      </div>
      <div id="paginator">
        <a href="/brands/nordberg/?PAGEN_2=2">2</a>
      </div>
    `);

    expect(parser.parseCatalogProductUrls(brand)).toEqual([
      'https://dukon.by/catalog/telezhki/one/',
      'https://dukon.by/catalog/telezhki/two/',
    ]);
    expect(
      parser.parseCatalogPaginationUrls(
        brand,
        'https://dukon.by/brands/nordberg/',
      ),
    ).toEqual([
      'https://dukon.by/brands/nordberg/?PAGEN_2=2',
      'https://dukon.by/brands/nordberg/?PAGEN_2=3',
      'https://dukon.by/brands/nordberg/?PAGEN_2=4',
    ]);
  });

  it('parses the brand index and its pagination count', () => {
    const index = cheerio.load(`
      <div class="js-element" data-detail="/brands/nordberg/"></div>
      <a href="/brands/other-brand/">Other</a>
      <a href="/brands/?PAGEN_2=2">2</a>
      <div id="paginator">
        <font class="text">1 - 20 из 141</font>
      </div>
    `);

    expect(parser.parseBrandLinks(index)).toEqual([
      'https://dukon.by/brands/nordberg/',
      'https://dukon.by/brands/other-brand/',
    ]);
    expect(
      parser.parseCatalogPaginationUrls(index, 'https://dukon.by/brands/'),
    ).toEqual([
      'https://dukon.by/brands/?PAGEN_2=2',
      'https://dukon.by/brands/?PAGEN_2=3',
      'https://dukon.by/brands/?PAGEN_2=4',
      'https://dukon.by/brands/?PAGEN_2=5',
      'https://dukon.by/brands/?PAGEN_2=6',
      'https://dukon.by/brands/?PAGEN_2=7',
      'https://dukon.by/brands/?PAGEN_2=8',
    ]);
  });

  it('ignores offsite brand and pagination links', () => {
    const page = cheerio.load(`
      <a href="https://evil.example/brands/nordberg/">Nordberg</a>
      <div data-detail="https://evil.example/brands/other/"></div>
      <a href="https://evil.example/brands/nordberg/?PAGEN_2=2">2</a>
      <div id="paginator">
        <a href="https://evil.example/brands/?PAGEN_2=9">9</a>
      </div>
    `);

    expect(parser.parseBrandLinks(page)).toEqual([]);
    expect(
      parser.parseCatalogPaginationUrls(page, 'https://dukon.by/brands/'),
    ).toEqual([]);
    expect(parser.parseCatalogProductUrls(page)).toEqual([]);
    expect(
      parser.parsePaginationParam(
        cheerio.load(`
          <div id="paginator">
            <a href="https://evil.example/catalog/x/?PAGEN_2=9">9</a>
          </div>
        `),
        'https://dukon.by/catalog/x/',
      ),
    ).toBe('PAGEN_1');
  });

  it('does not treat PAGEN_2 pagination links as categories', () => {
    const page = cheerio.load(`
      <a class="psection" href="/catalog/instrumenty/?PAGEN_2=3">3</a>
      <a class="psection" href="/catalog/instrumenty/">Инструменты</a>
    `);

    expect(parser.hasPagination('https://dukon.by/catalog/x/?PAGEN_2=3')).toBe(
      true,
    );
    expect(
      parser.parseCatalogCategoryUrls(page, 'https://dukon.by/catalog/'),
    ).toEqual(['https://dukon.by/catalog/instrumenty/']);
  });

  it('does not regenerate every page number on a paginated page', () => {
    const page = cheerio.load(`
      <div class="ajaxpages"><a data-navpagecount="100"></a></div>
      <div id="paginator">
        <a href="/catalog/x/?PAGEN_1=1">1</a>
        <a href="/catalog/x/?PAGEN_1=3">3</a>
        <a href="/catalog/x/?PAGEN_1=100">100</a>
      </div>
    `);

    expect(
      parser.parseCatalogPaginationUrls(
        page,
        'https://dukon.by/catalog/x/?PAGEN_1=2',
      ),
    ).toEqual([
      'https://dukon.by/catalog/x/?PAGEN_1=1',
      'https://dukon.by/catalog/x/?PAGEN_1=3',
      'https://dukon.by/catalog/x/?PAGEN_1=100',
    ]);
  });

  describe('price on request («Цена: уточняйте»)', () => {
    const load = (file: string) =>
      cheerio.load(readFileSync(join(__dirname, 'fixtures', file), 'utf8'));

    it('takes no price from the hidden «1 руб.» placeholder', () => {
      const page = load('dukon-price-on-request.html');
      // What the parser used to read: a 1 BYN tool trolley went on sale.
      expect(parser.parsePrice(page('.price.gen').first().text())).toBe(1);
      expect(parser.isPriceOnRequest(page)).toBe(true);
      expect(parser.parseShownPrice(page, 1)).toBeUndefined();
    });

    it('reads the retail price when the wholesale wrap is hidden', () => {
      const page = load('dukon-price-shown.html');
      expect(parser.isPriceOnRequest(page)).toBe(false);
      expect(parser.parseShownPrice(page)).toBe(62.29);
    });

    it('treats every price wrap hidden as on request, even without the note', () => {
      const page = cheerio.load(
        '<div class="soloprice card-soloprice"><div class="soloprice-wrap" style="display:none"><div class="price gen">1 руб.</div></div></div>',
      );
      expect(parser.isPriceOnRequest(page)).toBe(true);
    });

    it('leaves a page without the block alone', () => {
      expect(parser.isPriceOnRequest($)).toBe(false);
      expect(parser.parseShownPrice($)).toBe(384.82);
    });
  });

  describe('brand', () => {
    const spec = (name: string, value: string) => ({ name, value });
    const empty = cheerio.load('<html></html>');

    it('takes the manufacturer from the spec table', () => {
      expect(
        parser.resolveBrand(
          empty,
          [spec('Производитель', 'Nordberg')],
          undefined,
          [],
        ),
      ).toBe('Nordberg');
    });

    // «Производительность» contains «производитель»: a compressor's air flow
    // became the brand «420 литров/мин».
    it('does not take «Производительность» for the manufacturer', () => {
      expect(
        parser.resolveBrand(
          empty,
          [
            spec('Производительность', '420 литров/мин'),
            spec('Производитель / бренд', 'Fubag'),
          ],
          undefined,
          [],
        ),
      ).toBe('Fubag');
    });

    it('rejects a legal entity and falls through to the next candidate', () => {
      // dukon's "Производитель" is frequently the company record. A wrong brand
      // is worse than none: brand+sku is one of only two signals that auto-merge
      // duplicates, so it would silently fuse unrelated products.
      expect(
        parser.resolveBrand(
          empty,
          [
            spec(
              'Производитель',
              'ООО «Нордберг Руссия», г. Москва, ул. Ленина, д. 1',
            ),
            spec('Бренд', 'Nordberg'),
          ],
          undefined,
          [],
        ),
      ).toBe('Nordberg');
    });

    it.each([
      'ООО "Инструмент-Сервис"',
      'ИП Иванов И.И.',
      'Nordberg GmbH',
      'г. Минск, ул. Притыцкого 29',
    ])('rejects %s', (value) => {
      expect(
        parser.resolveBrand(
          empty,
          [spec('Производитель', value)],
          undefined,
          [],
        ),
      ).toBeUndefined();
    });

    it('rejects a value too long to be a name', () => {
      expect(
        parser.resolveBrand(
          empty,
          [
            spec(
              'Производитель',
              'Завод по производству пневматического инструмента и оснастки',
            ),
          ],
          undefined,
          [],
        ),
      ).toBeUndefined();
    });

    it('rejects the product category echoed back as a brand', () => {
      expect(
        parser.resolveBrand(
          empty,
          [spec('Производитель', 'Запчасти')],
          undefined,
          ['Каталог', 'Запчасти'],
        ),
      ).toBeUndefined();
    });

    it('keeps a real name that merely starts with a category word', () => {
      expect(
        parser.resolveBrand(
          empty,
          [spec('Производитель', 'Запчасти Rotake')],
          undefined,
          ['Каталог', 'Запчасти'],
        ),
      ).toBe('Запчасти Rotake');
    });

    it('falls back to JSON-LD when the table has nothing usable', () => {
      expect(parser.resolveBrand(empty, [], 'Rotake', [])).toBe('Rotake');
    });
  });
});

describe('dukon JSON-LD entities', () => {
  it('decodes the HTML entities Bitrix leaves in JSON-LD strings', () => {
    const $ = cheerio.load(
      `<script type="application/ld+json">${JSON.stringify({
        '@type': 'Product',
        name: 'Набор инструментов 343 предмета, &quot;СПЕЦИАЛИСТ 343&quot;, МАСТАК',
        brand: { name: 'R&amp;D &#171;Тест&#187;' },
      })}</script>`,
    );
    const product = parser.parseJsonLdProduct($);
    expect(product.name).toBe(
      'Набор инструментов 343 предмета, "СПЕЦИАЛИСТ 343", МАСТАК',
    );
    expect(product.brand).toBe('R&D «Тест»');
  });

  it('leaves text without entities and unknown entities alone', () => {
    expect(parser.decodeHtmlEntities('Соединитель 1/4" х 3/8"')).toBe(
      'Соединитель 1/4" х 3/8"',
    );
    expect(parser.decodeHtmlEntities('A &foo; B &#0; C')).toBe(
      'A &foo; B &#0; C',
    );
    expect(parser.decodeHtmlEntities('6&quot; &#x2014; ok')).toBe('6" — ok');
  });
});
