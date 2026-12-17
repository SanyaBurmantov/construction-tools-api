import { BRANDS_CACHE_TTL_MS, BrandsService } from './brands.service';
import type { PrismaService } from '../prisma/prisma.service';

function setup(findMany: jest.Mock) {
  return new BrandsService(
    {
      brand: { findMany },
    } as unknown as PrismaService,
    {} as never,
    {} as never,
  );
}

describe('BrandsService.findAll', () => {
  it('shares one query among concurrent and later callers within the TTL', async () => {
    const findMany = jest.fn().mockResolvedValue([{ id: 'b1' }]);
    const service = setup(findMany);

    const [a, b] = await Promise.all([
      service.findAll(1_000),
      service.findAll(1_000),
    ]);
    await service.findAll(1_000 + BRANDS_CACHE_TTL_MS - 1);

    expect(a).toEqual([{ id: 'b1' }]);
    expect(b).toBe(a);
    expect(findMany).toHaveBeenCalledTimes(1);
  });

  it('asks again once the TTL is over', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const service = setup(findMany);

    await service.findAll(0);
    await service.findAll(BRANDS_CACHE_TTL_MS);

    expect(findMany).toHaveBeenCalledTimes(2);
  });

  it('does not keep a failure', async () => {
    const findMany = jest
      .fn()
      .mockRejectedValueOnce(new Error('db down'))
      .mockResolvedValueOnce([{ id: 'b1' }]);
    const service = setup(findMany);

    await expect(service.findAll(0)).rejects.toThrow('db down');
    await expect(service.findAll(1)).resolves.toEqual([{ id: 'b1' }]);
  });
});

describe('BrandsService.getCategories — merged brands', () => {
  function service(alias: unknown) {
    return new BrandsService(
      {
        brand: { findFirst: jest.fn().mockResolvedValue(null) },
        brandAlias: { findUnique: jest.fn().mockResolvedValue(alias) },
      } as unknown as PrismaService,
      {} as never,
      {} as never,
    );
  }

  async function answer(alias: unknown) {
    try {
      await service(alias).getCategories('forsage-klipsa');
      return null;
    } catch (error) {
      return (error as { getResponse(): unknown }).getResponse();
    }
  }

  it('sends the old slug of a merged brand to the survivor', async () => {
    await expect(answer({ brand: { slug: 'forsage' } })).resolves.toMatchObject(
      { code: 'BRAND_MERGED', redirectTo: 'forsage' },
    );
  });

  it('stays a plain 404 for an unknown slug', async () => {
    await expect(answer(null)).resolves.not.toHaveProperty('redirectTo');
  });
});

describe('BrandsService.showcase', () => {
  it('shares one build within the TTL and joins the brand rows', async () => {
    const groupBy = jest
      .fn()
      .mockResolvedValue([
        { brandId: 'b1', categoryId: 'keys', _count: { _all: 5 } },
      ]);
    const service = new BrandsService(
      {
        category: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: 'hand',
              parentId: null,
              name: 'Ручной инструмент',
              slug: 'hand',
              isVisible: true,
            },
            {
              id: 'keys',
              parentId: 'hand',
              name: 'Ключи',
              slug: 'keys',
              isVisible: true,
            },
          ]),
        },
        product: { groupBy },
        brand: {
          findMany: jest
            .fn()
            .mockResolvedValue([
              { id: 'b1', name: 'Forsage', slug: 'forsage', logo: ' ' },
            ]),
        },
      } as unknown as PrismaService,
      {} as never,
      {} as never,
    );

    const tiles = await service.showcase(0);
    await service.showcase(1);

    expect(tiles).toEqual([
      {
        id: 'b1',
        name: 'Forsage',
        slug: 'forsage',
        logo: null,
        count: 5,
        sections: [{ name: 'Ключи', slug: 'keys' }],
      },
    ]);
    expect(groupBy).toHaveBeenCalledTimes(1);
  });
});
