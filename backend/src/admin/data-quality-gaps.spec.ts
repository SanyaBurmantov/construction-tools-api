import { Prisma } from '@prisma/client';
import { DataQualityService } from './data-quality.service';

/** Списки пробелов — те же анти-джойны, что у счётчиков (product-gaps.ts). */
function build() {
  const queryRaw = jest.fn((_sql: Prisma.Sql) =>
    Promise.resolve([{ id: 'p1', name: 'Метчик', slug: 'metchik' }]),
  );
  const service = new DataQualityService({ $queryRaw: queryRaw } as never);
  return { service, queryRaw };
}

describe('DataQualityService.listGaps', () => {
  it('без фото — NOT EXISTS, а не NOT IN', async () => {
    const { service, queryRaw } = build();
    const result = await service.listGaps('images', false);
    const sql = queryRaw.mock.calls[0][0].sql;
    expect(sql).toContain('NOT EXISTS');
    expect(sql).toContain('"ProductImage"');
    expect(sql).not.toContain('stockStatus');
    expect(result.total).toBe(1);
  });

  it('в наличии добавляет условие остатка', async () => {
    const { service, queryRaw } = build();
    await service.listGaps('descriptions', true);
    const sql = queryRaw.mock.calls[0][0].sql;
    expect(sql).toContain('"descriptionFull"');
    expect(sql).toContain('"stockStatus"');
  });
});
