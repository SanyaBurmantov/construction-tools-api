import { PLACEHOLDER_IMAGE_MARKERS } from '../common/utils/product-images';
import { FEED_MAX_ITEMS, ProductFeedService } from './product-feed.service';
import { ProductService } from './products.service';
import { COMPLETE_CARD_RANK } from './sitemap-entry';
import { ProductController } from './products.controller';
import { feedDescription } from './feed-entry';
import { isCodeLikeTerm, normalizeCode } from './search-fts';

const photo = 'https://storage.example/v/ab/' + 'a'.repeat(40) + '/640.webp';
function setup(rows: unknown[] = []) {
  const prisma = { product: { findMany: jest.fn().mockResolvedValue(rows) } };
  const categories = {
    listableByIds: jest.fn().mockResolvedValue(new Map([['visible', {}]])),
  };
  const service = new ProductFeedService(prisma as never, categories as never);
  return { service, prisma, categories };
}

/** Поиск остался в `ProductService` — у него свой набор зависимостей. */
function setupSearch() {
  const prisma = { product: { findMany: jest.fn().mockResolvedValue([]) } };
  return {
    service: new ProductService(prisma as never, {} as never, {} as never),
  };
}
const row = {
  id: 'p',
  slug: 'product',
  name: 'Product',
  sku: 'sku',
  categoryId: 'visible',
  status: 'PUBLISHED',
  stockStatus: 'in_stock',
  priceValue: '10.5',
  oldPrice: '12',
  brand: { name: 'Brand' },
  images: [{ url: photo }],
  descriptionShort: '<p>Hello</p>\nworld',
  descriptionFull: 'Full',
};

describe('product feed', () => {
  it('filters unavailable, unpriced, hidden and imageless products; exposes only feed fields', async () => {
    const { service, prisma, categories } = setup([
      row,
      { ...row, stockStatus: 'out_of_stock' },
      { ...row, status: 'HIDDEN' },
      { ...row, priceValue: 0 },
      { ...row, priceValue: -1 },
      { ...row, priceValue: null },
      { ...row, categoryId: 'hidden-ancestor' },
      { ...row, categoryId: null },
      { ...row, images: [] },
      { ...row, images: [{ url: 'https://example/no_photo.jpg' }] },
      { ...row, images: [{ url: 'https://example/image.jpg' }] },
    ]);
    expect(await service.getFeedEntries()).toEqual([
      {
        id: 'p',
        slug: 'product',
        name: 'Product',
        sku: 'sku',
        categoryId: 'visible',
        brand: 'Brand',
        price: 10.5,
        oldPrice: 12,
        image: photo,
        description: 'Hello world',
      },
    ]);
    expect(prisma.product.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: 'PUBLISHED',
          stockStatus: 'in_stock',
          priceValue: { gt: 0 },
          listingRank: { gte: COMPLETE_CARD_RANK },
        },
      }),
    );
    expect(categories.listableByIds).toHaveBeenCalled();
  });
  it.each([null, '9', '10.5'])(
    'drops old price %s when it is not a reduction',
    async (oldPrice) => {
      const { service } = setup([
        {
          ...row,
          oldPrice,
          brand: null,
          sku: null,
          descriptionShort: '',
          descriptionFull: '<b>Full</b>\ntext',
        },
      ]);
      expect((await service.getFeedEntries())[0]).toMatchObject({
        oldPrice: null,
        brand: null,
        sku: null,
        description: 'Full text',
      });
    },
  );
  it('paginates without retaining all source descriptions and uses the first non-placeholder image', async () => {
    const { service, prisma } = setup();
    prisma.product.findMany
      .mockResolvedValueOnce(
        Array.from({ length: 500 }, (_, i) => ({ ...row, id: String(i) })),
      )
      .mockResolvedValueOnce([
        {
          ...row,
          id: 'last',
          images: [{ url: 'https://example/no_photo.jpg' }, { url: photo }],
        },
      ]);
    expect(await service.getFeedEntries()).toHaveLength(501);
    expect(prisma.product.findMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ cursor: { id: '499' }, skip: 1 }),
    );
    const args = prisma.product.findMany.mock.calls[0][0];
    expect(args.select.images).toMatchObject({
      take: 1,
      orderBy: { order: 'asc' },
    });
    expect(args.select.images.where.AND).toHaveLength(
      PLACEHOLDER_IMAGE_MARKERS.length,
    );
  });
  it('stops once FEED_MAX_ITEMS is reached to stay within the 384 MB container cap', async () => {
    const { service, prisma } = setup();
    let batch = 0;
    prisma.product.findMany.mockImplementation(() => {
      const start = batch++ * 500;
      return Promise.resolve(
        Array.from({ length: 500 }, (_, i) => ({
          ...row,
          id: String(start + i),
        })),
      );
    });
    const items = await service.getFeedEntries();
    expect(items).toHaveLength(FEED_MAX_ITEMS);
    expect(prisma.product.findMany).toHaveBeenCalledTimes(FEED_MAX_ITEMS / 500);
  });
  it('cleans and truncates descriptions at a word boundary', () => {
    const value = feedDescription(
      '<script>bad()</script><p>' + 'word '.repeat(130) + '</p>',
    );
    expect(value.length).toBeLessThanOrEqual(500);
    expect(value.endsWith('word')).toBe(true);
    expect(value).not.toContain('bad');
    expect(value).not.toMatch(/[<>\n]/);
  });
  it('shares in-flight/one-hour cache, expires and retries failures', async () => {
    const { service } = setup();
    const spy = jest.spyOn(service, 'getFeedEntries').mockResolvedValue([]);
    const now = jest.spyOn(Date, 'now').mockReturnValue(0);
    try {
      const a = service.getFeedJson();
      expect(service.getFeedJson()).toBe(a);
      expect(await a).toBe('[]');
      now.mockReturnValue(3_599_999);
      await service.getFeedJson();
      expect(spy).toHaveBeenCalledTimes(1);
      now.mockReturnValue(3_600_000);
      spy.mockRejectedValueOnce(new Error('db'));
      await expect(service.getFeedJson()).rejects.toThrow('db');
      await expect(service.getFeedJson()).resolves.toBe('[]');
      expect(spy).toHaveBeenCalledTimes(3);
    } finally {
      now.mockRestore();
    }
  });
  it('returns 404 externally and ready JSON to internal callers', async () => {
    const getFeedJson = jest.fn().mockResolvedValue('[]');
    const controller = new ProductController(
      {} as never,
      {
        getFeedJson,
      } as never,
    );
    const response = { type: jest.fn().mockReturnThis(), send: jest.fn() };
    await expect(
      controller.getFeed({ ip: '8.8.8.8' } as never, response as never),
    ).rejects.toMatchObject({ status: 404 });
    expect(getFeedJson).not.toHaveBeenCalled();
    await controller.getFeed({ ip: '127.0.0.1' } as never, response as never);
    expect(response.type).toHaveBeenCalledWith('application/json');
    expect(response.send).toHaveBeenCalledWith('[]');
  });
});

describe('code search SQL', () => {
  it.each(['4932471309', 'hw1000c', 'ott47b-r', 'dga504'])(
    'recognizes %s',
    (value) => expect(isCodeLikeTerm(value)).toBe(true),
  );
  it.each(['ab', '12', 'перфоратор', 'дрель 18'])('rejects %s', (value) =>
    expect(isCodeLikeTerm(value)).toBe(false),
  );
  it('normalizes code separators', () =>
    expect(normalizeCode(' HW-1000/C. ')).toBe('hw1000c'));
  it.each(['4932471309', 'hw1000c', 'перфоратор'])(
    'keeps fuzzy only for words: %s',
    async (term) => {
      const { service } = setupSearch();
      // Capture Prisma SQL without a database or pg_trgm session.
      const query = jest
        .spyOn(service as never, 'withTrigramThreshold' as never)
        .mockResolvedValue([] as never);
      await service.rankedMatchIds(term);
      const sql = (query.mock.calls[0] as unknown as [{ sql: string }])[0].sql;
      expect(sql.includes('<%')).toBe(!isCodeLikeTerm(term));
      expect(sql.includes('word_similarity')).toBe(!isCodeLikeTerm(term));
      expect(sql).toContain('lower(p."model") = lower(');
      expect(sql).toContain('THEN 95');
      expect(sql).toContain('THEN 100');
      expect(sql).toContain('THEN 90');
      expect(sql).toContain('THEN 85');
      if (isCodeLikeTerm(term)) {
        expect(sql).toContain('regexp_replace(lower("model")');
        expect(sql).toContain('THEN 92');
      } else expect(sql).not.toContain('regexp_replace');
    },
  );

  it('ничего не нашлось — повтор в русской раскладке', async () => {
    const { service } = setupSearch();
    const query = jest
      .spyOn(service as never, 'withTrigramThreshold' as never)
      .mockResolvedValueOnce([] as never)
      .mockResolvedValueOnce([
        { id: 'a', name: 'Отвертка', score: 65 },
      ] as never);
    expect(await service.rankedMatchIds('jndthnrf')).toEqual(['a']);
    const { values } = (
      query.mock.calls[1] as unknown as [{ values: unknown[] }]
    )[0];
    expect(values).toContain('%отвертка%');
  });
});
