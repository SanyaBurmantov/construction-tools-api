import { AiAssistService } from '../ai/assist/ai-assist.service';
import { ArticlesService } from '../articles/articles.service';
import { BrandsService } from '../brands/brands.service';
import { ProductService } from '../products/products.service';

const tree = [
  { id: 'root', parentId: null },
  { id: 'parent', parentId: 'root' },
  { id: 'elsewhere', parentId: 'root' },
];

const live = {
  categoryId: 'parent',
  categorySlug: 'parent',
  brandId: 'brand',
  brandSlug: 'brand',
  brandName: 'Brand',
  h1: 'Landing',
  productCount: 8,
};
const links = () => ({
  all: jest.fn().mockResolvedValue([live]),
  path: () => '/catalog/parent/brand',
  nearest: jest
    .fn()
    .mockResolvedValue({ path: '/catalog/parent/brand', h1: 'Landing' }),
});

describe('landing API consumers', () => {
  it('brand excludes unlistable direct categories and adds a parent landing with subtree count', async () => {
    const categories = {
      listableByIds: jest
        .fn()
        .mockResolvedValue(
          new Map([
            ['parent', { id: 'parent', name: 'Parent', slug: 'parent' }],
          ]),
        ),
    };
    const prisma = {
      brand: {
        findFirst: jest.fn().mockResolvedValue({ id: 'brand', name: 'Brand' }),
      },
      product: {
        groupBy: jest
          .fn()
          .mockResolvedValue([{ categoryId: 'hidden', _count: { _all: 4 } }]),
      },
    };
    const service = new BrandsService(
      prisma as never,
      links() as never,
      categories as never,
    );
    expect((await service.getCategories('brand')).categories).toEqual([
      { id: 'parent', name: 'Parent', slug: 'parent', count: 8, landing: true },
    ]);
    expect(categories.listableByIds).toHaveBeenCalledWith(['hidden', 'parent']);
  });
  it('article returns only same-branch articles and relevant landings', async () => {
    const findMany = jest.fn().mockResolvedValue([
      { id: 'fresh', categoryIds: ['elsewhere'] },
      { id: 'shared', categoryIds: ['parent'] },
    ]);
    const prisma = {
      article: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'current',
          categoryIds: ['parent'],
          section: 'GUIDE',
        }),
        findMany,
      },
      category: { findMany: jest.fn().mockResolvedValue(tree) },
    };
    const service = new ArticlesService(
      prisma as never,
      { listableByIds: jest.fn().mockResolvedValue(new Map()) } as never,
      {} as never,
      links() as never,
    );
    const result = await service.getPublished('article');
    expect(result.related.map((x) => x.id)).toEqual(['shared']);
    expect(result.landings).toEqual([
      { path: '/catalog/parent/brand', h1: 'Landing', productCount: 8 },
    ]);
    expect(findMany).toHaveBeenCalledTimes(1);
  });
  it('article caps landings and related articles', async () => {
    const findMany = jest.fn().mockResolvedValue(
      Array.from({ length: 6 }, (_, id) => ({
        id: String(id),
        categoryIds: ['parent'],
      })),
    );
    const service = new ArticlesService(
      {
        article: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'current',
            categoryIds: ['parent'],
            section: 'GUIDE',
          }),
          findMany,
        },
        category: { findMany: jest.fn().mockResolvedValue(tree) },
      } as never,
      { listableByIds: jest.fn().mockResolvedValue(new Map()) } as never,
      {} as never,
      {
        ...links(),
        all: jest
          .fn()
          .mockResolvedValue(
            Array.from({ length: 8 }, () => live).concat([
              { ...live, categoryId: 'other' },
            ]),
          ),
      } as never,
    );
    const page = await service.getPublished('article');
    expect(page.landings).toHaveLength(6);
    expect(page.related).toHaveLength(4);
  });
  it('product detail chooses leaf then ancestors nearest first and exposes the landing object', async () => {
    const landingLinks = links();
    const prisma = {
      product: {
        findFirst: jest
          .fn()
          .mockResolvedValueOnce({
            id: 'p',
            status: 'PUBLISHED',
            categoryId: 'leaf',
            brandId: 'brand',
            sourceProducts: [],
            images: [],
            productSpecs: [],
          })
          .mockResolvedValueOnce(null),
      },
      $queryRaw: jest
        .fn()
        .mockResolvedValue([{ id: 'root' }, { id: 'parent' }]),
    };
    const service = new ProductService(
      prisma as never,
      landingLinks as never,
      {} as never,
    );
    expect((await service.getProductBySlug('p')).landing).toEqual({
      path: '/catalog/parent/brand',
      h1: 'Landing',
    });
    expect(landingLinks.nearest).toHaveBeenCalledWith('brand', [
      'leaf',
      'parent',
      'root',
    ]);
    landingLinks.nearest.mockResolvedValueOnce(null);
    prisma.product.findFirst.mockResolvedValueOnce({
      id: 'p',
      status: 'PUBLISHED',
      categoryId: 'leaf',
      brandId: 'brand',
      sourceProducts: [],
      images: [],
      productSpecs: [],
    });
    expect((await service.getProductBySlug('p')).landing).toBeNull();
  });
});

describe('public landing detail', () => {
  it('rejects a non-live pair before loading its texts, supports id and slug', async () => {
    const findFirst = jest.fn().mockResolvedValue({ h1: 'Landing' });
    const all = jest.fn().mockResolvedValue([]);
    const service = new AiAssistService(
      { brandCategoryLanding: { findFirst } } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      { all } as never,
    );
    expect(await service.publicLanding('parent', { slug: 'brand' })).toBeNull();
    expect(findFirst).not.toHaveBeenCalled();
    all.mockResolvedValue([live]);
    expect(await service.publicLanding('parent', { id: 'brand' })).toEqual({
      h1: 'Landing',
    });
    expect(await service.publicLanding('parent', { slug: 'brand' })).toEqual({
      h1: 'Landing',
    });
    expect(await service.publicLanding('parent', {})).toBeNull();
  });
});

describe('landing mutation cache invalidation', () => {
  it('invalidates after toggle and delete', async () => {
    const invalidate = jest.fn();
    const prisma = {
      brandCategoryLanding: {
        findUnique: jest.fn().mockResolvedValue({
          category: { slug: 'cat' },
          brand: { slug: 'brand' },
        }),
        update: jest.fn().mockResolvedValue({}),
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    const service = new AiAssistService(
      prisma as never,
      {} as never,
      {} as never,
      {} as never,
      { enqueue: jest.fn().mockResolvedValue(undefined) } as never,
      { invalidate } as never,
    );
    await service.setLandingPublished('id', false);
    await service.deleteLanding('id');
    expect(invalidate).toHaveBeenCalledTimes(2);
  });
});
