import {
  CATEGORY_FIT_CURSOR_KEY,
  ProductCategoryRepairService,
} from './product-category-repair.service';
import type { PrismaService } from '../prisma/prisma.service';
import type { ProductCategoryFitService } from '../parser/categories/product-category-fit.service';

type Row = {
  id: string;
  name: string;
  categoryId: string | null;
  lockedFields: string[];
};

function createService(options: {
  products: Row[];
  cursor?: string;
  /** What the rule says, by product name. */
  verdicts?: Record<string, { fits: boolean; moveTo?: { id: string } }>;
}) {
  const updates: Array<{ id: string; categoryId: unknown }> = [];
  const settings = new Map<string, string>();
  if (options.cursor) settings.set(CATEGORY_FIT_CURSOR_KEY, options.cursor);

  const prisma = {
    siteSetting: {
      findUnique: ({ where }: { where: { key: string } }) =>
        Promise.resolve(
          settings.has(where.key) ? { value: settings.get(where.key) } : null,
        ),
      upsert: ({
        where,
        create,
      }: {
        where: { key: string };
        create: { value: string };
      }) => {
        settings.set(where.key, create.value);
        return Promise.resolve({});
      },
    },
    product: {
      findMany: ({
        where,
        take,
      }: {
        where: { id: { gt: string } };
        take: number;
      }) =>
        Promise.resolve(
          options.products
            .filter((row) => row.id > where.id.gt)
            .sort((a, b) => a.id.localeCompare(b.id))
            .slice(0, take),
        ),
      update: ({
        where,
        data,
      }: {
        where: { id: string };
        data: { categoryId: string };
      }) => {
        updates.push({ id: where.id, categoryId: data.categoryId });
        return Promise.resolve({});
      },
    },
  } as unknown as PrismaService;

  const fit = {
    verdictFor: (name: string) =>
      Promise.resolve(options.verdicts?.[name] ?? { fits: true }),
  } as unknown as ProductCategoryFitService;

  return {
    service: new ProductCategoryRepairService(prisma, fit),
    updates,
    settings,
  };
}

const row = (id: string, name: string, lockedFields: string[] = []): Row => ({
  id,
  name,
  categoryId: 'c1',
  lockedFields,
});

describe('ProductCategoryRepairService', () => {
  it('moves what the rule places and reports what it cannot', async () => {
    const { service, updates, settings } = createService({
      products: [
        row('p1', 'Газонокосилка WORTEX'),
        row('p2', 'Машина подметальная WORTEX'),
        row('p3', 'Радиатор Royal Thermo'),
      ],
      verdicts: {
        'Газонокосилка WORTEX': { fits: false, moveTo: { id: 'gazon' } },
        'Радиатор Royal Thermo': { fits: false },
      },
    });

    await expect(service.repair()).resolves.toEqual({
      scanned: 3,
      moved: 1,
      stuck: 1,
    });
    expect(updates).toEqual([{ id: 'p1', categoryId: 'gazon' }]);
    expect(settings.get(CATEGORY_FIT_CURSOR_KEY)).toBe('done');
  });

  it('leaves a category an admin set alone', async () => {
    const { service, updates } = createService({
      products: [row('p1', 'Газонокосилка WORTEX', ['categoryId'])],
      verdicts: {
        'Газонокосилка WORTEX': { fits: false, moveTo: { id: 'gazon' } },
      },
    });

    await expect(service.repair()).resolves.toEqual({
      scanned: 1,
      moved: 0,
      stuck: 0,
    });
    expect(updates).toEqual([]);
  });

  it('does not read the catalogue again once the pass is done', async () => {
    const { service, updates } = createService({
      products: [row('p1', 'Газонокосилка WORTEX')],
      cursor: 'done',
      verdicts: {
        'Газонокосилка WORTEX': { fits: false, moveTo: { id: 'gazon' } },
      },
    });

    await expect(service.repair()).resolves.toEqual({
      scanned: 0,
      moved: 0,
      stuck: 0,
      alreadyDone: true,
    });
    expect(updates).toEqual([]);
  });

  it('resumes where it stopped', async () => {
    const { service, updates } = createService({
      products: [
        row('p1', 'Газонокосилка WORTEX'),
        row('p2', 'Газонокосилка WORTEX'),
      ],
      cursor: 'p1',
      verdicts: {
        'Газонокосилка WORTEX': { fits: false, moveTo: { id: 'gazon' } },
      },
    });

    await service.repair();
    expect(updates).toEqual([{ id: 'p2', categoryId: 'gazon' }]);
  });

  it('writes nothing in a dry run, and previews from the start', async () => {
    const { service, updates, settings } = createService({
      products: [row('p1', 'Газонокосилка WORTEX')],
      cursor: 'done',
      verdicts: {
        'Газонокосилка WORTEX': { fits: false, moveTo: { id: 'gazon' } },
      },
    });

    await expect(service.repair(true)).resolves.toEqual({
      scanned: 1,
      moved: 1,
      stuck: 0,
    });
    expect(updates).toEqual([]);
    expect(settings.get(CATEGORY_FIT_CURSOR_KEY)).toBe('done');
  });
});
