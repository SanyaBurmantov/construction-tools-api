import { CATEGORY_NO_IMAGE } from './category-image';
import { NotFoundException } from '@nestjs/common';
import { CategoriesService } from './categories.service';
import { PrismaService } from '../prisma/prisma.service';

type CategoryRow = {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
  level: number;
  image: string | null;
  path: string[];
  description: string | null;
  seoTitle: string;
  seoDescription: string;
  sortOrder: number;
  isVisible: boolean;
  isFeatured: boolean;
};

function category(
  id: string,
  name: string,
  parentId: string | null,
  path: string[],
  display: Partial<
    Pick<CategoryRow, 'sortOrder' | 'isVisible' | 'isFeatured'>
  > = {},
): CategoryRow {
  return {
    id,
    name,
    slug: path[path.length - 1],
    parentId,
    level: path.length - 1,
    image: null,
    path,
    description: null,
    seoTitle: name,
    seoDescription: name,
    sortOrder: 0,
    isVisible: true,
    isFeatured: false,
    ...display,
  };
}

const rows: CategoryRow[] = [
  category('c1', 'Электроинструмент', null, ['elektro']),
  category('c2', 'Дрели', 'c1', ['elektro', 'dreli']),
  category('c3', 'Перфораторы', 'c1', ['elektro', 'perforatory']),
  category('c4', 'Пустая ветка', null, ['empty']),
];

// counts per leaf category: products live on leaves only
const counts = [
  { categoryId: 'c2', _count: { _all: 5 } },
  { categoryId: 'c3', _count: { _all: 3 } },
];

/**
 * Artwork fixtures: the dearest published product carrying a photo, per
 * category that owns products. `p-perf` is the dearest of the two, so the root
 * is expected to inherit *its* photo and not the drill's.
 */
const showcaseWinners = [
  { categoryId: 'c2', productId: 'p-drill', price: 100 },
  { categoryId: 'c3', productId: 'p-perf', price: 900 },
];
const showcaseImages = [
  { productId: 'p-drill', url: 'https://cdn/drill.jpg' },
  { productId: 'p-perf', url: 'https://cdn/perf.jpg' },
];

function artworkMocks() {
  return {
    $queryRaw: jest.fn(() => Promise.resolve(showcaseWinners)),
    productImage: {
      findMany: jest.fn(() => Promise.resolve(showcaseImages)),
    },
  };
}

function buildServiceWith(rowsOverride: CategoryRow[]) {
  const prisma = {
    category: {
      findMany: jest.fn(() => Promise.resolve(rowsOverride)),
      findUnique: jest.fn((args: { where: { slug: string } }) =>
        Promise.resolve(
          rowsOverride.find((row) => row.slug === args.where.slug) ?? null,
        ),
      ),
    },
    categoryRedirect: { findUnique: jest.fn(() => Promise.resolve(null)) },
    product: { groupBy: jest.fn(() => Promise.resolve(counts)) },
    ...artworkMocks(),
  } as unknown as PrismaService;
  return new CategoriesService(prisma);
}

function buildService() {
  const prisma = {
    category: {
      findMany: jest.fn((args?: { where?: { slug?: { in: string[] } } }) => {
        if (args?.where?.slug?.in) {
          // the service selects only id/name/slug for ancestors
          return Promise.resolve(
            rows
              .filter((row) => args.where!.slug!.in.includes(row.slug))
              .map(({ id, name, slug }) => ({ id, name, slug })),
          );
        }
        return Promise.resolve(rows);
      }),
      findUnique: jest.fn((args: { where: { slug: string } }) =>
        Promise.resolve(
          rows.find((row) => row.slug === args.where.slug) ?? null,
        ),
      ),
    },
    categoryRedirect: { findUnique: jest.fn(() => Promise.resolve(null)) },
    product: {
      groupBy: jest.fn(() => Promise.resolve(counts)),
    },
    ...artworkMocks(),
  } as unknown as PrismaService;
  return new CategoriesService(prisma);
}

describe('CategoriesService.getTree', () => {
  it('aggregates descendant counts onto parents and prunes empty branches', async () => {
    const tree = await buildService().getTree();

    expect(tree).toHaveLength(1);
    const root = tree[0];
    expect(root.slug).toBe('elektro');
    expect(root.productCount).toBe(8);
    expect(root.children.map((child) => child.slug)).toEqual([
      'dreli',
      'perforatory',
    ]);
    expect(root.children[0].productCount).toBe(5);
  });
});

describe('CategoriesService.getTree depth', () => {
  // The storefront SSR payload embeds the tree on every page; `depth` cuts it
  // without changing the numbers a shallow consumer sees.
  it('cuts the tree after N levels but keeps subtree counts and artwork', async () => {
    const tree = await buildService().getTree(1);

    expect(tree).toHaveLength(1);
    expect(tree[0].children).toEqual([]);
    expect(tree[0].productCount).toBe(8);
    expect(tree[0].image).toBe('https://cdn/drill.jpg');
  });

  it('returns the full tree when depth covers it', async () => {
    const full = await buildService().getTree();
    expect(await buildService().getTree(2)).toEqual(full);
  });
});

describe('CategoriesService.getTree display settings', () => {
  // A branch an admin switched off must disappear from navigation whole:
  // listing its children would leave links into a category the shop has
  // decided not to sell from.
  it('prunes a hidden branch and its children', async () => {
    const hidden = rows.map((row) =>
      row.id === 'c1' ? { ...row, isVisible: false } : row,
    );
    expect(await buildServiceWith(hidden).getTree()).toEqual([]);
  });

  it('prunes a hidden child but keeps its parent and the parent count', async () => {
    const hidden = rows.map((row) =>
      row.id === 'c2' ? { ...row, isVisible: false } : row,
    );
    const tree = await buildServiceWith(hidden).getTree();

    expect(tree[0].children.map((child) => child.slug)).toEqual([
      'perforatory',
    ]);
    // The products are still in the catalogue and still reachable through the
    // parent, so the parent total keeps counting them.
    expect(tree[0].productCount).toBe(8);
  });

  // Default ordering is biggest-first; `sortOrder` is how an admin overrides
  // that without having to game the product counts. 0 means "not placed", so
  // a single pinned category leads and the rest keep their own order.
  it('orders by product count alone — a stored sortOrder no longer wins', async () => {
    const pinned = rows.map((row) =>
      row.id === 'c3' ? { ...row, sortOrder: 1 } : row,
    );
    const tree = await buildServiceWith(pinned).getTree();

    expect(tree[0].children.map((child) => child.slug)).toEqual([
      'dreli',
      'perforatory',
    ]);
  });
});

describe('CategoriesService.getBySlug', () => {
  it('returns ancestors in path order and children with counts', async () => {
    const page = await buildService().getBySlug('dreli');

    expect(page.productCount).toBe(5);
    expect(page.ancestors).toEqual([
      { id: 'c1', name: 'Электроинструмент', slug: 'elektro' },
    ]);
    expect(page.children).toEqual([]);
  });

  it('lists non-empty children for a parent category', async () => {
    const page = await buildService().getBySlug('elektro');

    expect(page.productCount).toBe(8);
    expect(page.ancestors).toEqual([]);
    expect(page.children.map((child) => child.slug)).toEqual([
      'dreli',
      'perforatory',
    ]);
  });

  it('leaves a hidden child out of the children list', async () => {
    const hidden = rows.map((row) =>
      row.id === 'c3' ? { ...row, isVisible: false } : row,
    );
    const page = await buildServiceWith(hidden).getBySlug('elektro');

    expect(page.children.map((child) => child.slug)).toEqual(['dreli']);
  });

  it('flags a name another listable category carries too', async () => {
    expect((await buildService().getBySlug('dreli')).nameShared).toBe(false);

    const twin = rows.map((row) =>
      row.id === 'c3' ? { ...row, name: ' ДРЁЛИ' } : row,
    );
    expect((await buildServiceWith(twin).getBySlug('dreli')).nameShared).toBe(
      true,
    );

    // A hidden twin is not on the storefront, so it competes with nothing.
    const hiddenTwin = twin.map((row) =>
      row.id === 'c3' ? { ...row, isVisible: false } : row,
    );
    expect(
      (await buildServiceWith(hiddenTwin).getBySlug('dreli')).nameShared,
    ).toBe(false);
  });

  it('throws 404 for an unknown slug', async () => {
    await expect(buildService().getBySlug('nope')).rejects.toThrow(
      NotFoundException,
    );
  });
});

describe('CategoriesService category redirects', () => {
  it('resolves an old address to the surviving category with its canonical slug', async () => {
    const findRedirect = jest.fn().mockResolvedValue({ category: rows[1] });
    const prisma = {
      category: {
        findUnique: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue(rows),
      },
      categoryRedirect: {
        findUnique: findRedirect,
      },
      product: { groupBy: jest.fn().mockResolvedValue(counts) },
      ...artworkMocks(),
    } as unknown as PrismaService;
    const result = await new CategoriesService(prisma).getBySlug(
      'legacy-dreli',
    );
    expect(result).toMatchObject({ id: 'c2', slug: 'dreli', productCount: 5 });
    expect(findRedirect).toHaveBeenCalledWith({
      where: { slug: 'legacy-dreli' },
      include: { category: true },
    });
  });
  it('uses actual parents for breadcrumbs when public slugs differ from identity components', async () => {
    const renamed = rows.map((r) =>
      r.id === 'c1' ? { ...r, slug: 'tools-elektro' } : r,
    );
    const prisma = {
      category: {
        findUnique: jest.fn().mockResolvedValue(renamed[1]),
        findMany: jest.fn().mockResolvedValue(renamed),
      },
      product: { groupBy: jest.fn().mockResolvedValue(counts) },
      ...artworkMocks(),
    } as unknown as PrismaService;
    const result = await new CategoriesService(prisma).getBySlug('dreli');
    expect(result.ancestors).toEqual([
      { id: 'c1', name: 'Электроинструмент', slug: 'tools-elektro' },
    ]);
  });
});

describe('CategoriesService removed sections', () => {
  // Owner, 2026-12-03: footwear is gone, its addresses 301 to СИЗ.
  const shoes = [
    category('s1', 'Средства индивидуальной защиты и спецодежда', null, [
      'siz',
    ]),
    category('s2', 'Обувь', 's1', ['siz', 'siz-obuv']),
    category('s3', 'Галоши из ЭВА', 's2', ['siz', 'siz-obuv', 'galoshi']),
    category('s4', 'Перчатки', 's1', ['siz', 'perchatki']),
  ];

  function service(target: unknown, onSale: unknown) {
    const prisma = {
      category: {
        findUnique: jest.fn((args: { where: { slug?: string } }) =>
          Promise.resolve(
            args.where.slug
              ? (shoes.find((row) => row.slug === args.where.slug) ?? null)
              : target,
          ),
        ),
        findMany: jest.fn().mockResolvedValue(shoes),
      },
      product: {
        groupBy: jest
          .fn()
          .mockResolvedValue([{ categoryId: 's4', _count: { _all: 2 } }]),
        findFirst: jest.fn().mockResolvedValue(onSale),
      },
      ...artworkMocks(),
    } as unknown as PrismaService;
    return new CategoriesService(prisma);
  }

  async function locationOf(slug: string, target: unknown, onSale: unknown) {
    try {
      await service(target, onSale).getBySlug(slug);
      return 'page';
    } catch (error) {
      return (
        (error as NotFoundException).getResponse() as {
          locationTo?: string;
        }
      ).locationTo;
    }
  }

  const siz = { slug: 'siz', isVisible: true };

  it.each(['siz-obuv', 'galoshi'])('moves %s to СИЗ', async (slug) => {
    await expect(locationOf(slug, siz, { id: 'p' })).resolves.toBe(
      '/catalog/siz',
    );
  });

  it('moves to the catalogue when СИЗ is hidden or empty', async () => {
    await expect(
      locationOf('galoshi', { ...siz, isVisible: false }, { id: 'p' }),
    ).resolves.toBe('/catalog');
    await expect(locationOf('galoshi', siz, null)).resolves.toBe('/catalog');
  });

  it('leaves the rest of СИЗ alone', async () => {
    await expect(locationOf('perchatki', siz, { id: 'p' })).resolves.toBe(
      'page',
    );
  });
});

describe('CategoriesService category artwork', () => {
  it('fills a category without a picture from its typical product', async () => {
    const tree = await buildService().getTree();
    const [drills, perforators] = tree[0].children;

    expect(drills.image).toBe('https://cdn/drill.jpg');
    expect(perforators.image).toBe('https://cdn/perf.jpg');
  });

  // A root holds no products of its own: its tile borrows the picture of its
  // biggest part — drills (5 products), not perforators (3).
  it('inherits the picture of the biggest child onto the parent', async () => {
    const tree = await buildService().getTree();
    expect(tree[0].image).toBe('https://cdn/drill.jpg');
  });

  it('never overwrites a picture an admin set', async () => {
    const curated = rows.map((row) =>
      row.id === 'c1' ? { ...row, image: 'https://cdn/by-hand.jpg' } : row,
    );
    const tree = await buildServiceWith(curated).getTree();
    expect(tree[0].image).toBe('https://cdn/by-hand.jpg');
  });

  // «Без картинки»: no borrowed photo on that tile, but the parent still
  // inherits through it.
  it('leaves a category marked «без картинки» on its letter plate', async () => {
    const plain = rows.map((row) =>
      row.id === 'c1' ? { ...row, image: CATEGORY_NO_IMAGE } : row,
    );
    const tree = await buildServiceWith(plain).getTree();
    expect(tree[0].image).toBeNull();
    expect(tree[0].children[0].image).toBe('https://cdn/drill.jpg');
  });

  // Artwork is decoration; the menu is not. A failing artwork query leaves
  // every tile on its letter plate instead of taking navigation down.
  it('still returns the tree when the artwork query fails', async () => {
    const prisma = {
      category: { findMany: jest.fn(() => Promise.resolve(rows)) },
      categoryRedirect: { findUnique: jest.fn(() => Promise.resolve(null)) },
      product: { groupBy: jest.fn(() => Promise.resolve(counts)) },
      $queryRaw: jest.fn(() => Promise.reject(new Error('timeout'))),
      productImage: { findMany: jest.fn() },
    } as unknown as PrismaService;

    const tree = await new CategoriesService(prisma).getTree();
    expect(tree[0].image).toBeNull();
    expect(tree[0].productCount).toBe(8);
  });
});
