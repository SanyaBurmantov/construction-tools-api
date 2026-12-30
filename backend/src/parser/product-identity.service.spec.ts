import { Prisma } from '@prisma/client';
import { ProductIdentityService } from './product-identity.service';
import { ProductCategoryFitService } from './categories/product-category-fit.service';

/**
 * The service under test. The category-fit rule has its own spec
 * (`products/category-fit.spec.ts`) and its own tree to judge by; here it
 * answers «keep the supplier's category», which is what every expectation
 * below assumes unless it passes its own stub.
 */
const identityService = (
  prisma: PrismaService,
  categoryFit: Partial<ProductCategoryFitService> = {},
) =>
  new ProductIdentityService(prisma, {
    betterCategoryFor: () => Promise.resolve(null),
    ...categoryFit,
  } as ProductCategoryFitService);
import { PrismaService } from '../prisma/prisma.service';

const uniqueViolation = (target: string[]) =>
  new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: '5.22.0',
    meta: { target },
  });

/** In-memory stand-in for the two tables the service touches. */
function createService(
  options: {
    /** Old addresses of other products. */
    redirects?: string[];
    offers?: Record<string, string>;
    slugs?: string[];
    aiLocked?: Record<string, string[]>;
    locked?: Record<string, string[]>;
    /** Every offer of a product, oldest first (the first one owns the card). */
    productOffers?: Record<
      string,
      Array<{ sourceId: string; url: string; name: string }>
    >;
    /** Where the category-fit rule says a product belongs, if anywhere. */
    betterCategory?: { id: string; name: string; pathKey: string } | null;
    /** The product's current values, for the owner rule. */
    current?: Record<string, Record<string, unknown>>;
  } = {},
) {
  const offers = new Map(Object.entries(options.offers ?? {}));
  const slugs = new Set(options.slugs ?? []);
  const created: { slug: string }[] = [];
  const offerStubs: { sourceId: string; url: string; productId: string }[] = [];
  const createdData: Record<string, unknown>[] = [];
  const updated: { id: string; data?: Record<string, unknown> }[] = [];

  const prisma = {
    sourceProduct: {
      findUnique: jest.fn(
        ({
          where,
        }: {
          where: { sourceId_url: { sourceId: string; url: string } };
        }) => {
          const productId = offers.get(
            `${where.sourceId_url.sourceId}|${where.sourceId_url.url}`,
          );
          return Promise.resolve(productId ? { productId } : null);
        },
      ),
      upsert: jest.fn(
        ({
          create,
        }: {
          create: { sourceId: string; url: string; productId: string };
        }) => {
          offerStubs.push(create);
          return Promise.resolve({});
        },
      ),
      findMany: jest.fn(({ where }: { where: { productId: string } }) =>
        Promise.resolve(options.productOffers?.[where.productId] ?? []),
      ),
    },
    productRedirect: {
      findUnique: jest.fn(({ where }: { where: { slug: string } }) =>
        Promise.resolve(
          options.redirects?.includes(where.slug)
            ? { productId: 'other' }
            : null,
        ),
      ),
    },
    // Array transactions: every operation was already started by the caller.
    // Callback transactions run against the same mocks.
    $transaction: jest.fn(
      (ops: Promise<unknown>[] | ((tx: unknown) => Promise<unknown>)) =>
        typeof ops === 'function' ? ops(prisma) : Promise.all(ops),
    ),
    // The row lock taken before the field locks are read.
    $executeRaw: jest.fn(() => Promise.resolve(1)),
    // The parsers' fallback is the category with id `fallback`.
    category: {
      findUnique: jest.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve({
          slug:
            where.id === 'fallback'
              ? 'unmapped-supplier-products'
              : `slug-${where.id}`,
        }),
      ),
    },
    product: {
      findUnique: jest.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve({
          aiLockedFields: options.aiLocked?.[where.id] ?? [],
          lockedFields: options.locked?.[where.id] ?? [],
          category: { slug: 'some-category' },
          _count: { images: 1 },
          ...options.current?.[where.id],
        }),
      ),
      create: jest.fn(
        ({ data }: { data: { slug: string } & Record<string, unknown> }) => {
          if (slugs.has(data.slug))
            return Promise.reject(uniqueViolation(['slug']));
          slugs.add(data.slug);
          created.push({ slug: data.slug });
          createdData.push(data);
          return Promise.resolve({ id: `id-${data.slug}`, slug: data.slug });
        },
      ),
      update: jest.fn(
        ({
          where,
          data,
        }: {
          where: { id: string };
          data: Record<string, unknown>;
        }) => {
          updated.push({ id: where.id, data });
          return Promise.resolve({ id: where.id });
        },
      ),
    },
  } as unknown as PrismaService;

  return {
    service: identityService(prisma, {
      betterCategoryFor: () => Promise.resolve(options.betterCategory ?? null),
    }),
    prisma,
    created,
    createdData,
    offerStubs,
    updated,
    slugs,
  };
}

const data = {
  update: { sku: 'X' },
  create: { name: 'Молоток', slug: 'ignored', priceCurrency: 'BYN' },
} as never;

describe('ProductIdentityService.save', () => {
  it('updates the product this supplier URL already belongs to', async () => {
    const { service, updated, created } = createService({
      offers: { 's1|https://x/1': 'product-7' },
    });

    await service.save({
      sourceId: 's1',
      url: 'https://x/1',
      baseSlug: 'molotok',
      data,
    });

    expect(updated).toEqual([{ id: 'product-7', data: { sku: 'X' } }]);
    expect(created).toHaveLength(0);
  });

  it('leaves text an AI task rewrote alone on re-parse', async () => {
    const { service, updated } = createService({
      offers: { 's1|https://x/1': 'product-7' },
      aiLocked: { 'product-7': ['descriptionFull', 'seoTitle'] },
    });

    await service.save({
      sourceId: 's1',
      url: 'https://x/1',
      baseSlug: 'molotok',
      data: {
        update: {
          name: 'Молоток',
          descriptionFull: 'Текст поставщика',
          seoTitle: 'Молоток купить в Минске',
        },
        create: { name: 'Молоток', slug: 'x', priceCurrency: 'BYN' },
      } as never,
    });

    expect(updated[0].data).toEqual({
      name: 'Молоток',
      contentUpdatedAt: expect.any(Date),
    });
  });

  // An AI task locking a field between the parser's read and its write used
  // to lose to the supplier's text: the locks are read under a row lock now.
  it('reads the field locks only after locking the row', async () => {
    const { service, prisma } = createService({
      offers: { 's1|https://x/1': 'product-7' },
    });

    await service.save({
      sourceId: 's1',
      url: 'https://x/1',
      baseSlug: 'molotok',
      data: {
        update: { name: 'Молоток' },
        create: { name: 'Молоток', slug: 'x', priceCurrency: 'BYN' },
      } as never,
    });

    const rowLock = (prisma.$executeRaw as jest.Mock).mock
      .invocationCallOrder[0];
    const lockRead = (prisma.product.findUnique as jest.Mock).mock
      .invocationCallOrder[0];
    expect(rowLock).toBeLessThan(lockRead);
  });

  it('creates a new product when the offer is unknown', async () => {
    const { service, created } = createService();

    await service.save({
      sourceId: 's1',
      url: 'https://x/1',
      baseSlug: 'molotok',
      data,
    });

    expect(created).toEqual([{ slug: 'molotok' }]);
  });

  it('does not take the old address of another product', async () => {
    const { service, created } = createService({ redirects: ['drel'] });
    await service.save({
      sourceId: 's1',
      url: 'https://a.by/new',
      baseSlug: 'drel',
      data: { update: {}, create: { name: 'Дрель', slug: 'drel' } },
    } as never);
    expect(created).toEqual([{ slug: 'drel-2' }]);
  });

  it('gives a second product its own slug instead of overwriting the first', async () => {
    // This is the bug that lost products: two different items whose names
    // slugify identically used to collapse into one row via upsert-by-slug.
    const { service, created } = createService({ slugs: ['molotok'] });

    await service.save({
      sourceId: 's1',
      url: 'https://x/2',
      baseSlug: 'molotok',
      data,
    });

    expect(created).toEqual([{ slug: 'molotok-2' }]);
  });

  it('keeps trying suffixes when several are taken', async () => {
    const { service, created } = createService({
      slugs: ['molotok', 'molotok-2', 'molotok-3'],
    });

    await service.save({
      sourceId: 's1',
      url: 'https://x/4',
      baseSlug: 'molotok',
      data,
    });

    expect(created).toEqual([{ slug: 'molotok-4' }]);
  });

  it('survives losing a race to a concurrent worker', async () => {
    // Same symptom as a taken slug — P2002 on create — so the retry covers the
    // "Unique constraint failed on the fields: (slug)" errors from the log.
    const { service, created } = createService({ slugs: ['drel'] });

    await service.save({
      sourceId: 's1',
      url: 'https://x/9',
      baseSlug: 'drel',
      data,
    });

    expect(created).toEqual([{ slug: 'drel-2' }]);
  });

  it('falls back to a generic slug rather than throwing on an empty one', async () => {
    const { service, created } = createService();

    await service.save({
      sourceId: 's1',
      url: 'https://x/1',
      baseSlug: '',
      data,
    });

    expect(created).toEqual([{ slug: 'product' }]);
  });
});

describe('ProductIdentityService: the supplier filed the product wrong', () => {
  const misfiled = {
    update: {
      name: 'Газонокосилка аккумуляторная WORTEX CLM 3640-1 Li',
      categoryId: 'podmetalnye-mashiny',
    },
    create: {
      name: 'Газонокосилка аккумуляторная WORTEX CLM 3640-1 Li',
      slug: 'gazonokosilka',
      categoryId: 'podmetalnye-mashiny',
      priceCurrency: 'BYN',
    },
  };

  // The move has to happen in the parse itself: a nightly repair alone would
  // be undone by the next crawl of the same breadcrumb.
  it('writes the category its own name asks for, on every parse', async () => {
    const { service, updated } = createService({
      offers: { 's1|https://x/1': 'product-7' },
      betterCategory: {
        id: 'gazonokosilki',
        name: 'Газонокосилки',
        pathKey: 'sadovaya-tehnika/gazonokosilki',
      },
    });

    await service.save({
      sourceId: 's1',
      url: 'https://x/1',
      baseSlug: 'gazonokosilka',
      data: misfiled,
    });

    expect(updated.map((row) => row.data?.categoryId)).toEqual([
      'gazonokosilki',
    ]);
  });

  it('keeps the supplier’s category when the rule has nothing to say', async () => {
    const { service, createdData } = createService({ betterCategory: null });

    await service.save({
      sourceId: 's1',
      url: 'https://x/2',
      baseSlug: 'gazonokosilka',
      data: misfiled,
    });

    expect(createdData[0].categoryId).toBe('podmetalnye-mashiny');
  });
});

describe('ProductIdentityService parser invariants', () => {
  // The product and the link from its supplier URL commit together, so a
  // failure later in the parse cannot leave an orphan for the retry to
  // duplicate as `slug-2`.
  it('creates the offer link in the same transaction as the product', async () => {
    const { service, offerStubs } = createService();

    const product = await service.save({
      sourceId: 's1',
      url: 'https://x/1',
      baseSlug: 'molotok',
      data,
    });

    expect(offerStubs).toEqual([
      expect.objectContaining({
        sourceId: 's1',
        url: 'https://x/1',
        productId: expect.any(String),
      }),
    ]);
    expect(product).toMatchObject({ slug: 'molotok' });
  });

  it('never lets a parser write prices or status', async () => {
    const { service, createdData, updated } = createService({
      offers: { 's1|https://x/2': 'product-2' },
    });

    await service.save({
      sourceId: 's1',
      url: 'https://x/1',
      baseSlug: 'molotok',
      data: {
        update: {},
        create: {
          name: 'Молоток',
          slug: 'x',
          priceValue: 10,
          oldPrice: 20,
          status: 'PUBLISHED',
        },
      } as never,
    });
    await service.save({
      sourceId: 's1',
      url: 'https://x/2',
      baseSlug: 'molotok',
      data: {
        update: { name: 'Молоток', priceValue: 10, status: 'PUBLISHED' },
        create: { name: 'Молоток', slug: 'x' },
      } as never,
    });

    // New products wait in DRAFT until priced; the update drops both.
    expect(createdData[0]).toMatchObject({
      status: 'DRAFT',
      statusSource: 'SYSTEM',
    });
    expect(createdData[0]).not.toHaveProperty('priceValue');
    expect(createdData[0]).not.toHaveProperty('oldPrice');
    expect(updated[0].data).toEqual({
      name: 'Молоток',
      contentUpdatedAt: expect.any(Date),
    });
  });

  it('never moves a placed product back into the fallback', async () => {
    const { service, updated } = createService({
      offers: { 's1|https://x/1': 'product-7' },
      current: { 'product-7': { categoryId: 'covers' } },
    });

    await service.save({
      sourceId: 's1',
      url: 'https://x/1',
      baseSlug: 'x',
      data: {
        update: { categoryId: 'fallback', sku: 'S' },
        create: { name: 'x', slug: 'x' },
      } as never,
    });

    // The supplier still files it nowhere; FallbackPlacementService put it
    // into a real category, and that stays.
    expect(updated[0].data).toEqual({ sku: 'S' });
  });

  it('a supplier moving a product to a real category still moves it', async () => {
    const { service, updated } = createService({
      offers: { 's1|https://x/1': 'product-7' },
      current: { 'product-7': { categoryId: 'covers' } },
    });

    await service.save({
      sourceId: 's1',
      url: 'https://x/1',
      baseSlug: 'x',
      data: {
        update: { categoryId: 'seat-covers' },
        create: { name: 'x', slug: 'x' },
      } as never,
    });

    expect(updated[0].data).toEqual({ categoryId: 'seat-covers' });
  });

  it('leaves fields an admin corrected alone on re-parse', async () => {
    const { service, updated } = createService({
      offers: { 's1|https://x/1': 'product-7' },
      locked: { 'product-7': ['name', 'categoryId'] },
    });

    await service.save({
      sourceId: 's1',
      url: 'https://x/1',
      baseSlug: 'molotok',
      data: {
        update: { name: 'Имя поставщика', categoryId: 'c1', sku: 'S' },
        create: { name: 'x', slug: 'x' },
      } as never,
    });

    expect(updated[0].data).toEqual({ sku: 'S' });
  });
});

describe('ProductIdentityService: a product with several suppliers', () => {
  const offers = {
    'product-7': [
      {
        sourceId: 'tools',
        url: 'https://tools/1',
        name: 'Перфоратор MAKITA HR2470',
      },
      {
        sourceId: 'th',
        url: 'https://th/1',
        name: 'Перфоратор MAKITA HR2470 в чем.',
      },
    ],
  };
  const update = {
    name: 'Перфоратор Makita HR2470 (чемодан)',
    descriptionFull: 'Текст второго поставщика',
    categoryId: 'th-category',
    brandId: 'th-brand',
    stockStatus: 'in_stock',
    images: { deleteMany: {}, create: [] },
  };

  it('lets only the oldest offer rewrite the card; others fill gaps', async () => {
    const { service, updated } = createService({
      offers: { 'th|https://th/1': 'product-7' },
      productOffers: offers,
      current: {
        'product-7': {
          name: 'Перфоратор MAKITA HR2470',
          descriptionFull: null,
          brandId: 'tools-brand',
        },
      },
    });

    await service.save({
      sourceId: 'th',
      url: 'https://th/1',
      baseSlug: 'x',
      data: { update, create: { name: 'x', slug: 'x' } } as never,
    });

    // Empty description filled, stock passes; name, brand, category and
    // photos stay the owner's.
    expect(updated[0].data).toEqual({
      descriptionFull: 'Текст второго поставщика',
      stockStatus: 'in_stock',
      contentUpdatedAt: expect.any(Date),
    });
  });

  it('takes a category from a second supplier only out of the fallback', async () => {
    const { service, updated } = createService({
      offers: { 'th|https://th/1': 'product-7' },
      productOffers: offers,
      current: {
        'product-7': {
          name: 'x',
          descriptionFull: 'есть',
          brandId: 'b',
          category: { slug: 'unmapped-supplier-products' },
        },
      },
    });

    await service.save({
      sourceId: 'th',
      url: 'https://th/1',
      baseSlug: 'x',
      data: { update, create: { name: 'x', slug: 'x' } } as never,
    });

    expect(updated[0].data).toMatchObject({ categoryId: 'th-category' });
  });

  it('the owner still updates everything that is not locked', async () => {
    const { service, updated } = createService({
      offers: { 'tools|https://tools/1': 'product-7' },
      productOffers: offers,
    });

    await service.save({
      sourceId: 'tools',
      url: 'https://tools/1',
      baseSlug: 'x',
      data: { update, create: { name: 'x', slug: 'x' } } as never,
    });

    expect(updated[0].data).toEqual({
      ...update,
      contentUpdatedAt: expect.any(Date),
    });
  });
});

describe('ProductIdentityService: sitemap lastmod', () => {
  const save = async (current: Record<string, unknown>) => {
    const { service, updated } = createService({
      offers: { 's1|https://x/1': 'product-7' },
      current: { 'product-7': current },
    });
    await service.save({
      sourceId: 's1',
      url: 'https://x/1',
      baseSlug: 'x',
      data: {
        update: {
          name: 'Молоток',
          descriptionFull: 'Текст',
          stockStatus: 'in_stock',
        },
        create: { name: 'x', slug: 'x' },
      } as never,
    });
    return updated[0].data;
  };

  it('stays put when the supplier sends the same text again', async () => {
    expect(
      await save({ name: 'Молоток', descriptionFull: 'Текст' }),
    ).not.toHaveProperty('contentUpdatedAt');
  });

  it('moves when the supplier rewrote an unlocked text', async () => {
    expect(
      await save({ name: 'Молоток', descriptionFull: 'Старый текст' }),
    ).toHaveProperty('contentUpdatedAt', expect.any(Date));
  });
});

describe('ProductIdentityService: supplier renames a product whose name we locked', () => {
  const productOffers = {
    'product-7': [
      { sourceId: 's1', url: 'https://x/1', name: 'Перфоратор MAKITA HR2470' },
    ],
  };

  it('flags a new article for an admin and keeps our name', async () => {
    const { service, updated } = createService({
      offers: { 's1|https://x/1': 'product-7' },
      aiLocked: { 'product-7': ['name'] },
      productOffers,
    });

    await service.save({
      sourceId: 's1',
      url: 'https://x/1',
      baseSlug: 'x',
      data: {
        update: { name: 'Перфоратор MAKITA HR2470FT', sku: 'S' },
        create: { name: 'x', slug: 'x' },
      } as never,
    });

    expect(updated[0].data).toMatchObject({
      sku: 'S',
      supplierNameChange: {
        sourceId: 's1',
        url: 'https://x/1',
        from: 'Перфоратор MAKITA HR2470',
        to: 'Перфоратор MAKITA HR2470FT',
      },
      supplierNameChangedAt: expect.any(Date),
    });
    expect(updated[0].data).not.toHaveProperty('name');
  });

  it('stays quiet on a reworded name', async () => {
    const { service, updated } = createService({
      offers: { 's1|https://x/1': 'product-7' },
      aiLocked: { 'product-7': ['name'] },
      productOffers,
    });

    await service.save({
      sourceId: 's1',
      url: 'https://x/1',
      baseSlug: 'x',
      data: {
        update: { name: 'Перфоратор Makita HR2470, чемодан' },
        create: { name: 'x', slug: 'x' },
      } as never,
    });

    expect(updated[0].data).toEqual({});
  });
});

describe('ProductIdentityService.upsertBrand', () => {
  it('returns the winner when two workers create the same brand at once', async () => {
    const prisma = {
      brandAlias: { findUnique: jest.fn(() => Promise.resolve(null)) },
      brand: {
        upsert: jest.fn(() => Promise.reject(uniqueViolation(['slug']))),
        findUnique: jest.fn(() => Promise.resolve({ id: 'brand-1' })),
      },
    } as unknown as PrismaService;

    await expect(identityService(prisma).upsertBrand('Makita')).resolves.toBe(
      'brand-1',
    );
  });

  it('ignores a name that slugifies to nothing', async () => {
    const { service } = createService();

    await expect(service.upsertBrand('!!!')).resolves.toBeUndefined();
  });
});

describe('ProductIdentityService brand aliases', () => {
  // An admin merged «Makita Corp» into «Makita»: the supplier's spelling must
  // not resurrect the merged-away brand.
  it('resolves a merged brand to the survivor', async () => {
    const upsert = jest.fn();
    const prisma = {
      brandAlias: {
        findUnique: jest.fn(() => Promise.resolve({ brandId: 'makita' })),
      },
      brand: { upsert },
    } as unknown as PrismaService;

    await expect(
      identityService(prisma).upsertBrand('Makita Corp'),
    ).resolves.toBe('makita');
    expect(upsert).not.toHaveBeenCalled();
  });
});

describe('ProductIdentityService.saveSpecifications: исправленное вручную', () => {
  const build = () => {
    const prisma = {
      product: {
        findUnique: jest.fn(() =>
          Promise.resolve({ categoryId: 'c1', lockedFields: ['spec:tip'] }),
        ),
      },
      productSpecification: { upsert: jest.fn(() => Promise.resolve({})) },
    };
    const service = new ProductIdentityService(prisma as never, {} as never);
    jest
      .spyOn(
        service as unknown as { upsertSpecification: jest.Mock },
        'upsertSpecification',
      )
      .mockImplementation((_category: string, _name: string, key: string) =>
        Promise.resolve({ id: key, canonicalUnit: null }),
      );
    jest
      .spyOn(service, 'foldMovedSpecifications')
      .mockResolvedValue({ dropped: 0, moved: 0 });
    const written = () =>
      (
        prisma.productSpecification.upsert.mock.calls as unknown as Array<
          [{ create: { specificationId: string } }]
        >
      ).map(([args]) => args.create.specificationId);
    return { service, written };
  };
  const specs = [
    { name: 'Тип', value: 'Замок' },
    { name: 'Цвет', value: 'Серый' },
  ];

  it('перепарсинг не трогает закреплённую характеристику', async () => {
    const { service, written } = build();
    await service.saveSpecifications(specs, 'p1', 'c1');
    expect(written()).toEqual(['cvet']);
  });

  it('админское исправление пишет и закреплённую', async () => {
    const { service, written } = build();
    await service.saveSpecifications(specs, 'p1', 'c1', {
      overwriteLocked: true,
    });
    expect(written()).toEqual(['tip', 'cvet']);
  });
});
