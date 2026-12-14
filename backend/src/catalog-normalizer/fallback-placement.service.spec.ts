import { FallbackPlacementService } from './fallback-placement.service';
import type { PrismaService } from '../prisma/prisma.service';
import type { PlacementNeighbour } from '../products/fallback-placement';

type Row = { id: string; name: string; lockedFields: string[] };

const COVERS: PlacementNeighbour[] = [
  'Чехол на подголовник BLACK AUDI (2шт)',
  'Чехол на подголовник WHITE BMW (2шт)',
  'Чехол на подголовник BLACK VW (2шт)',
].map((name) => ({
  name,
  categoryId: 'covers',
  categoryName: 'Чехлы на подголовник',
  similarity: 0.6,
}));

function createService(products: Row[], fallback = true) {
  const updates: Array<{ id: string; categoryId: unknown }> = [];
  const prisma = {
    category: {
      findUnique: () => Promise.resolve(fallback ? { id: 'fallback' } : null),
    },
    product: {
      findMany: () => Promise.resolve(products),
      update: ({
        where,
        data,
      }: {
        where: { id: string };
        data: { categoryId: unknown };
      }) => {
        updates.push({ id: where.id, categoryId: data.categoryId });
        return Promise.resolve({});
      },
    },
    // Every product asks for its namesakes; only head-rest covers have any.
    $queryRaw: (_sql: TemplateStringsArray, name: string) =>
      Promise.resolve(name.startsWith('Чехол на подголовник') ? COVERS : []),
  } as unknown as PrismaService;
  return { service: new FallbackPlacementService(prisma), updates };
}

describe('FallbackPlacementService', () => {
  const products: Row[] = [
    {
      id: 'p1',
      name: 'Чехол на подголовник BLACK OPEL (2шт)',
      lockedFields: [],
    },
    { id: 'p2', name: 'Блендер портативный (бежевый)', lockedFields: [] },
    {
      id: 'p3',
      name: 'Чехол на подголовник WHITE KIA (2шт)',
      lockedFields: ['categoryId'],
    },
  ];

  it('moves what its namesakes place and leaves the rest hidden', async () => {
    const { service, updates } = createService(products);

    expect(await service.place()).toEqual({ scanned: 3, moved: 1 });
    // p2 has no namesakes; p3 an admin put there.
    expect(updates).toEqual([{ id: 'p1', categoryId: 'covers' }]);
  });

  it('a dry run writes nothing', async () => {
    const { service, updates } = createService(products);

    expect(await service.place(true)).toEqual({ scanned: 3, moved: 1 });
    expect(updates).toEqual([]);
  });

  it('does nothing without the fallback category', async () => {
    const { service, updates } = createService(products, false);

    expect(await service.place()).toEqual({ scanned: 0, moved: 0 });
    expect(updates).toEqual([]);
  });
});
