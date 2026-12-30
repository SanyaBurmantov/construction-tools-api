import { AdminService } from './admin.service';
import type { PrismaService } from '../prisma/prisma.service';
import type { IndexNowService } from '../seo/indexnow.service';

/**
 * A category's page text is a page text: rewriting it has to move the
 * section's `lastmod` in the sitemap and tell Yandex, exactly as a card's
 * does. Until 2026-12-16 it did neither — `Category` had no timestamp and
 * `updateCategory` queued nothing — so 640 sections written by hand gave the
 * crawlers no reason to come back.
 */
function build(current: Record<string, unknown> = {}, foreignAlias = false) {
  const alias = foreignAlias
    ? { categoryId: 'other', category: { name: 'Рулетки' } }
    : null;
  const row = {
    id: 'c1',
    name: 'Дальномеры',
    slug: 'dalnomery',
    pathKey: 'izmeritelnyi-instrument/dalnomery',
    parentId: 'root',
    level: 1,
    path: ['izmeritelnyi-instrument', 'dalnomery'],
    description: null,
    seoTitle: 'Дальномеры',
    seoDescription: 'Дальномеры',
    ...current,
  };
  const update = jest.fn(({ data }: { data: Record<string, unknown> }) =>
    Promise.resolve({ ...row, ...data }),
  );
  const prisma = {
    category: {
      findUnique: jest.fn(() => Promise.resolve(row)),
      findMany: jest.fn(() =>
        Promise.resolve([
          {
            id: 'root',
            parentId: null,
            slug: 'izmeritelnyi-instrument',
            pathKey: 'izmeritelnyi-instrument',
            level: 0,
            path: ['izmeritelnyi-instrument'],
          },
          {
            id: row.id,
            parentId: row.parentId,
            slug: row.slug,
            pathKey: row.pathKey,
            level: row.level,
            path: row.path,
          },
        ]),
      ),
    },
    categoryRedirect: {
      findUnique: jest.fn(() => Promise.resolve(alias)),
    },
    $transaction: jest.fn((fn: (tx: unknown) => unknown) =>
      fn({
        // A re-slug also re-keys the row and leaves the old chain as an
        // alias (`rekeyCategory`), so the transaction client needs those too.
        category: { update, findUnique: jest.fn(() => Promise.resolve(null)) },
        categoryRedirect: { deleteMany: jest.fn(), upsert: jest.fn() },
        categoryPathAlias: { deleteMany: jest.fn(), upsert: jest.fn() },
      }),
    ),
  } as unknown as PrismaService;
  const enqueue = jest.fn(() => Promise.resolve());
  const indexNow = { enqueue } as unknown as IndexNowService;
  const unused = null as never;
  const syncMatchKeys = jest.fn(() => Promise.resolve());
  const service = new AdminService(
    prisma,
    unused,
    unused,
    unused,
    unused,
    unused,
    unused,
    unused,
    unused,
    indexNow,
    { syncMatchKeys } as never,
  );
  return { service, update, enqueue };
}

describe('AdminService.updateCategory — page text', () => {
  it('stamps contentUpdatedAt and tells Yandex when the text changed', async () => {
    const { service, update, enqueue } = build();
    await service.updateCategory('c1', {
      description: 'Лазерные дальномеры 30–100 м.',
      seoDescription: 'Лазерные дальномеры 30–100 м, точность ±1,5–2 мм.',
    });
    expect(update.mock.calls[0][0].data.contentUpdatedAt).toBeInstanceOf(Date);
    expect(enqueue).toHaveBeenCalledWith(['/catalog/dalnomery', null]);
  });

  it('leaves both alone when the same text is sent again', async () => {
    // The admin form posts every field on every save; re-sending what is
    // already stored is not a change and must not fake a fresh `lastmod`.
    const { service, update, enqueue } = build({
      description: 'Лазерные дальномеры 30–100 м.',
    });
    await service.updateCategory('c1', {
      name: 'Дальномеры',
      description: 'Лазерные дальномеры 30–100 м.',
    });
    expect(update.mock.calls[0][0].data.contentUpdatedAt).toBeUndefined();
    expect(enqueue).not.toHaveBeenCalled();
  });

  it('refuses the old address of another section: its 301 would break', async () => {
    const { service } = build({}, true);
    await expect(
      service.updateCategory('c1', { slug: 'ruletki' }),
    ).rejects.toThrow(/old address/);
  });

  it('queues the old address too when the section is re-slugged', async () => {
    const { service, enqueue } = build();
    await service.updateCategory('c1', { slug: 'lazernye-dalnomery' });
    expect(enqueue).toHaveBeenCalledWith([
      '/catalog/lazernye-dalnomery',
      '/catalog/dalnomery',
    ]);
  });

  it('a presentation-only change is not a text change', async () => {
    const { service, update, enqueue } = build();
    await service.updateCategory('c1', { isFeatured: true, sortOrder: 3 });
    expect(update.mock.calls[0][0].data.contentUpdatedAt).toBeUndefined();
    expect(enqueue).not.toHaveBeenCalled();
  });
});
