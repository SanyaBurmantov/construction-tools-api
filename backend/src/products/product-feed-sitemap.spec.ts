import { ProductFeedService, SITEMAP_CHUNK } from './product-feed.service';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Предохранитель перед оптимизацией сборки сайтмапа: `/sitemap-*.xml` строится
 * из этого списка, и файл обязан остаться тем же. Тест фиксирует состав,
 * порядок, `lastmod`, фильтр плейсхолдеров и пометку `top` на моках Prisma —
 * чтобы переход на порционное чтение ловился здесь, а не в Search Console.
 */

type ProductRow = {
  id: string;
  slug: string;
  contentUpdatedAt: Date | null;
  stockStatus: string | null;
  listingRank: number;
  sourceProducts: { id: string }[];
};

type ImageRow = { productId: string; url: string; storedAt: Date | null };

/**
 * Наш зеркальный адрес (`media/variant-url.ts`: `v/<2 hex>/<sha1>/<cap>.webp`)
 * — только такой проходит `sitemapImage`.
 */
const mirrored = (hex: string) =>
  `https://s3.gost.by/media/v/${hex.slice(0, 2)}/${hex.repeat(40).slice(0, 40)}/640.webp`;

const products: ProductRow[] = [
  {
    id: 'p1',
    slug: 'drel-udarnaya-bosch',
    contentUpdatedAt: new Date('2026-12-10T09:00:00.000Z'),
    stockStatus: 'in_stock',
    listingRank: 3,
    sourceProducts: [],
  },
  {
    id: 'p2',
    slug: 'nabor-golovok-forsage',
    contentUpdatedAt: new Date('2026-12-09T08:00:00.000Z'),
    stockStatus: 'in_stock',
    listingRank: 1,
    sourceProducts: [],
  },
  {
    id: 'p3',
    slug: 'kluch-rozhkovyj-bez-foto',
    contentUpdatedAt: new Date('2026-12-08T07:00:00.000Z'),
    stockStatus: 'out_of_stock',
    listingRank: 3,
    sourceProducts: [],
  },
  {
    id: 'p4',
    slug: 'perforator-bez-daty',
    contentUpdatedAt: null,
    stockStatus: 'in_stock',
    listingRank: 3,
    sourceProducts: [],
  },
];

const images: ImageRow[] = [
  // Фото моложе текста — `lastmod` берёт дату фото.
  {
    productId: 'p1',
    url: mirrored('a1'),
    storedAt: new Date('2026-12-12T10:00:00.000Z'),
  },
  // Адрес поставщика (не наш вариант) — в сайтмап не попадает.
  {
    productId: 'p2',
    url: 'https://th-tool.by/shop/products/golovki.jpg',
    storedAt: null,
  },
  // p3 без фото вовсе.
  {
    productId: 'p4',
    url: mirrored('b2'),
    storedAt: new Date('2026-12-01T10:00:00.000Z'),
  },
];

function buildService(cursor: string | null = null) {
  const productFindMany = jest.fn<Promise<ProductRow[]>, [unknown]>(() =>
    Promise.resolve(products),
  );
  const queryRaw = jest.fn<Promise<ImageRow[]>, [unknown]>(() =>
    Promise.resolve(images),
  );
  const prisma = {
    product: { findMany: productFindMany },
    siteSetting: {
      findUnique: jest.fn(() =>
        Promise.resolve(cursor === null ? null : { value: cursor }),
      ),
    },
    $queryRaw: queryRaw,
  } as unknown as PrismaService;
  return {
    service: new ProductFeedService(prisma, {} as never),
    productFindMany,
    queryRaw,
  };
}

describe('ProductFeedService.getSitemapEntries', () => {
  it('lists every published product with its own lastmod and mirrored photo', async () => {
    const { service } = buildService();

    await expect(service.getSitemapEntries()).resolves.toEqual([
      {
        slug: 'drel-udarnaya-bosch',
        lastmod: new Date('2026-12-12T10:00:00.000Z'),
        image: mirrored('a1'),
        top: true,
      },
      {
        slug: 'nabor-golovok-forsage',
        lastmod: new Date('2026-12-09T08:00:00.000Z'),
      },
      {
        slug: 'kluch-rozhkovyj-bez-foto',
        lastmod: new Date('2026-12-08T07:00:00.000Z'),
      },
      {
        slug: 'perforator-bez-daty',
        lastmod: new Date('2026-12-01T10:00:00.000Z'),
        image: mirrored('b2'),
        top: true,
      },
    ]);
  });

  it('lifts a photo stored before the slimming to the slimming date', async () => {
    const { service } = buildService('done:2026-12-05T00:00:00.000Z');
    const entries = await service.getSitemapEntries();

    // p4: фото сохранено 01.12, но переименовано обрезкой 05.12 — страницу
    // надо перечитать по дате обрезки.
    expect(entries[3]).toEqual({
      slug: 'perforator-bez-daty',
      lastmod: new Date('2026-12-05T00:00:00.000Z'),
      image: mirrored('b2'),
      top: true,
    });
  });

  /**
   * Второй и следующие проходы: курсор по `id`, свой запрос фото на порцию и
   * запятая между порциями в готовом JSON. На фикстуре из четырёх товаров
   * ничего этого не видно — порция кончается, не начавшись.
   */
  it('walks the catalogue in chunks, keyed by the last id of the previous one', async () => {
    const total = SITEMAP_CHUNK + 2;
    const all: ProductRow[] = Array.from({ length: total }, (_, index) => ({
      // id отсортированы лексикографически, как их вернул бы Postgres.
      id: `p${String(index).padStart(6, '0')}`,
      slug: `tovar-${index}`,
      contentUpdatedAt: new Date('2026-12-10T09:00:00.000Z'),
      stockStatus: 'in_stock',
      listingRank: 3,
      sourceProducts: [],
    }));
    const { service, productFindMany, queryRaw } = buildService();
    productFindMany.mockImplementation((args) => {
      const { take, cursor, skip } = args as {
        take: number;
        cursor?: { id: string };
        skip?: number;
      };
      const from = cursor
        ? all.findIndex((row) => row.id === cursor.id) + (skip ?? 0)
        : 0;
      return Promise.resolve(all.slice(from, from + take));
    });
    // Фото только у последнего товара — так видно, что второй проход
    // спрашивает свои id, а не переиспользует карту первого.
    queryRaw.mockImplementation((...args: unknown[]) => {
      const ids = (args[1] ?? []) as string[];
      const last = all[all.length - 1].id;
      return Promise.resolve(
        ids.includes(last)
          ? [{ productId: last, url: mirrored('c3'), storedAt: null }]
          : [],
      );
    });

    const entries = await service.getSitemapEntries();

    expect(entries).toHaveLength(total);
    expect(productFindMany).toHaveBeenCalledTimes(2);
    // Вторая порция началась после последнего id первой, не с начала.
    expect(productFindMany.mock.calls[1][0]).toMatchObject({
      cursor: { id: all[SITEMAP_CHUNK - 1].id },
      skip: 1,
    });
    expect(entries[0]).toMatchObject({ slug: 'tovar-0' });
    expect(entries[SITEMAP_CHUNK]).toMatchObject({
      slug: `tovar-${SITEMAP_CHUNK}`,
    });
    // Фото нашлось именно у товара из второй порции.
    expect(entries[total - 1]).toMatchObject({ image: mirrored('c3') });
    expect(queryRaw).toHaveBeenCalledTimes(2);

    // И в готовом JSON порции склеены запятой, а не слиты в «}{».
    const json = await service.getSitemapJson();
    expect(JSON.parse(json)).toHaveLength(total);
    expect(json).not.toContain('}{');
  });

  it('builds the JSON once and shares it with concurrent callers', async () => {
    const { service, productFindMany } = buildService();

    const [first, second] = await Promise.all([
      service.getSitemapJson(),
      service.getSitemapJson(),
    ]);

    expect(first).toBe(second);
    expect(JSON.parse(first)).toHaveLength(products.length);
    expect(productFindMany).toHaveBeenCalledTimes(1);
  });

  it('does not cache a failed build', async () => {
    const { service, queryRaw } = buildService();
    (queryRaw as jest.Mock).mockRejectedValueOnce(new Error('db down'));

    await expect(service.getSitemapJson()).rejects.toThrow('db down');
    await expect(service.getSitemapJson()).resolves.toContain(
      'drel-udarnaya-bosch',
    );
  });
});
