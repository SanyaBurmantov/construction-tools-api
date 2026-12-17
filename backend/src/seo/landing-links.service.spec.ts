import { LandingLinksService } from './landing-links.service';
import { CategoriesService } from '../categories/categories.service';
import { FALLBACK_CATEGORY_SLUG } from '../common/constants/catalog';

function setup() {
  const nodes = [
    {
      id: 'root',
      slug: 'root',
      name: 'Root',
      parentId: null,
      isVisible: true,
      productCount: 3,
    },
    {
      id: 'leaf',
      slug: 'leaf',
      name: 'Leaf',
      parentId: 'root',
      isVisible: true,
      productCount: 3,
    },
    {
      id: 'fallback',
      slug: FALLBACK_CATEGORY_SLUG,
      parentId: null,
      isVisible: true,
      productCount: 1,
    },
  ];
  const categoryService = new CategoriesService({} as never);
  jest
    .spyOn(categoryService as never, 'buildCountedTree' as never)
    .mockResolvedValue({
      nodes: new Map(nodes.map((n) => [n.id, n])),
    } as never);
  const findMany = jest.fn().mockResolvedValue(
    ['root', 'leaf', 'fallback'].map((categoryId) => ({
      categoryId,
      category: { slug: categoryId },
      brand: { id: 'b', slug: 'brand', name: 'Brand' },
      h1: categoryId,
      updatedAt: new Date(),
    })),
  );
  const groupBy = jest
    .fn()
    .mockResolvedValue([
      { categoryId: 'leaf', brandId: 'b', _count: { _all: 3 } },
    ]);
  const prisma = {
    brandCategoryLanding: { findMany },
    category: { findMany: jest.fn().mockResolvedValue(nodes) },
    product: { groupBy },
  };
  return {
    service: new LandingLinksService(prisma as never, categoryService),
    findMany,
    groupBy,
    nodes,
  };
}

describe('live landing links', () => {
  it('counts descendants, excludes fallback and matches filters', async () => {
    const { service, findMany } = setup();
    expect(await service.list('root', 'brand')).toEqual([
      expect.objectContaining({
        productCount: 3,
        categorySlug: 'root',
        brandId: 'b',
      }),
    ]);
    expect((await service.all()).map((r) => r.categoryId)).toEqual([
      'root',
      'leaf',
    ]);
    expect(findMany.mock.calls[0][0].where).toEqual({ isPublished: true });
    expect(await service.list(undefined, 'missing')).toEqual([]);
  });
  it('excludes a category with a hidden ancestor and empty pairs', async () => {
    const { service, nodes, groupBy } = setup();
    nodes[0].isVisible = false;
    expect(await service.all()).toEqual([]);
    nodes[0].isVisible = true;
    groupBy.mockResolvedValue([]);
    service.invalidate();
    expect(await service.all()).toEqual([]);
  });
  it('shares in-flight and TTL cache, expires and invalidates it', async () => {
    const { service, findMany } = setup();
    await Promise.all([service.all(0), service.all(0)]);
    await service.all(59_999);
    expect(findMany).toHaveBeenCalledTimes(1);
    await service.all(60_000);
    service.invalidate();
    await service.all(60_001);
    expect(findMany).toHaveBeenCalledTimes(3);
  });
  it('does not cache failures or repopulate from an invalidated in-flight read', async () => {
    const { service, findMany } = setup();
    findMany.mockRejectedValueOnce(new Error('db'));
    await expect(service.all()).rejects.toThrow('db');
    await service.all();
    expect(findMany).toHaveBeenCalledTimes(2);
    service.invalidate();
    const old = service.all();
    service.invalidate();
    await old;
    await service.all();
    expect(findMany).toHaveBeenCalledTimes(4);
  });
  it('selects the nearest category in caller order and handles absent brands', async () => {
    const { service } = setup();
    expect(await service.nearest('b', ['leaf', 'root'])).toEqual({
      path: '/catalog/leaf/brand',
      h1: 'leaf',
    });
    expect(await service.nearest('b', ['missing', 'root'])).toEqual({
      path: '/catalog/root/brand',
      h1: 'root',
    });
    expect(await service.nearest(null, ['leaf'])).toBeNull();
    expect(await service.nearest('other', ['leaf'])).toBeNull();
  });
});

describe('landing cache during slow reads', () => {
  it('deduplicates in-flight work even beyond TTL', async () => {
    const { service, findMany } = setup();
    let resolve!: (value: never[]) => void;
    findMany.mockImplementationOnce(
      () =>
        new Promise<never[]>((done) => {
          resolve = done;
        }),
    );
    const first = service.all(0);
    expect(service.all(60_001)).toBe(first);
    resolve([]);
    await first;
    expect(findMany).toHaveBeenCalledTimes(1);
  });
  it('sorts by subtree count then brand name', async () => {
    const { service, findMany, groupBy } = setup();
    findMany.mockResolvedValue(
      ['Zulu', 'Alpha', 'Large'].map((name) => ({
        categoryId: 'root',
        category: { slug: 'root' },
        brand: { id: name, slug: name, name },
        h1: name,
      })),
    );
    groupBy.mockResolvedValue(
      ['Zulu', 'Alpha', 'Large'].map((name) => ({
        categoryId: 'leaf',
        brandId: name,
        _count: { _all: name === 'Large' ? 5 : 2 },
      })),
    );
    expect((await service.all()).map((row) => row.brandName)).toEqual([
      'Large',
      'Alpha',
      'Zulu',
    ]);
  });
});
