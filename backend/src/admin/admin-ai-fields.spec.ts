import { AdminService } from './admin.service';
import type { PrismaService } from '../prisma/prisma.service';

/**
 * Пометка «изменено ИИ» по HTTPS: до неё `aiLockedFields` писал только
 * раннер, и текст, написанный агентом через админский API, помечался лишь
 * скриптом внутри контейнера по SSH.
 */
function build(products: Array<Record<string, unknown>>) {
  const update = jest.fn(
    (_args: { data: Record<string, unknown> }): Promise<unknown> =>
      Promise.resolve({}),
  );
  const prisma = {
    product: {
      findMany: jest.fn(() => Promise.resolve(products)),
      update,
    },
  } as unknown as PrismaService;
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
    unused,
    { syncMatchKeys } as never,
  );
  return { service, update };
}

const card = (over: Record<string, unknown> = {}) => ({
  id: 'p1',
  aiLockedFields: [],
  name: 'Дрель',
  descriptionShort: 'Короткое описание дрели.',
  descriptionFull: null,
  seoTitle: 'Дрель купить',
  seoDescription: null,
  ...over,
});

describe('AdminService.markAiFields', () => {
  it('добавляет названные поля к уже помеченным, без повторов', async () => {
    const { service, update } = build([
      card({ aiLockedFields: ['descriptionShort'] }),
    ]);
    const result = await service.markAiFields({
      ids: ['p1'],
      fields: ['descriptionShort', 'seoTitle'],
    });
    expect(update.mock.calls[0][0].data).toEqual({
      aiLockedFields: ['descriptionShort', 'seoTitle'],
    });
    expect(result.products).toEqual([
      { id: 'p1', fields: ['descriptionShort', 'seoTitle'] },
    ]);
  });

  it('пустое поле не помечает — там ничего не написано', async () => {
    const { service, update } = build([card()]);
    const result = await service.markAiFields({
      ids: ['p1'],
      fields: ['seoDescription'],
    });
    expect(update).not.toHaveBeenCalled();
    expect(result.products).toEqual([{ id: 'p1', fields: [] }]);
  });

  it('не трогает текст: в update идёт только aiLockedFields', async () => {
    const { service, update } = build([card()]);
    await service.markAiFields({ ids: ['p1'], fields: ['seoTitle'] });
    expect(Object.keys(update.mock.calls[0][0].data)).toEqual([
      'aiLockedFields',
    ]);
  });

  it('снимает пометку', async () => {
    const { service, update } = build([
      card({ aiLockedFields: ['seoTitle', 'descriptionShort'] }),
    ]);
    await service.markAiFields({
      ids: ['p1'],
      fields: ['seoTitle'],
      remove: true,
    });
    expect(update.mock.calls[0][0].data).toEqual({
      aiLockedFields: ['descriptionShort'],
    });
  });

  it('отказывает в полях, которых ИИ не пишет', async () => {
    const { service } = build([card()]);
    await expect(
      service.markAiFields({ ids: ['p1'], fields: ['priceValue'] }),
    ).rejects.toThrow(/ИИ не пишет поля: priceValue/);
  });

  it('отказывает, если товар не найден', async () => {
    const { service } = build([card()]);
    await expect(
      service.markAiFields({ ids: ['p1', 'p2'], fields: ['seoTitle'] }),
    ).rejects.toThrow(/Товары не найдены: p2/);
  });
});
