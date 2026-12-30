import { ListMatchService } from './list-match.service';

const product = (id: string, sku: string | null = null) => ({
  id,
  slug: id,
  name: `Товар ${id}`,
  sku,
  priceValue: 10,
  priceCurrency: 'BYN',
  stockStatus: 'in_stock',
  images: [],
});

function setup(
  codeRows: { id: string; code: string }[],
  ranked: Record<string, string[] | null> = {},
) {
  const rankedMatchIds = jest.fn((term: string) =>
    Promise.resolve(ranked[term] ?? []),
  );
  const prisma = {
    $queryRaw: jest.fn().mockResolvedValue(codeRows),
    product: {
      findMany: jest.fn(({ where }: { where: { id: { in: string[] } } }) =>
        // База отдаёт строки в своём порядке, а не в порядке id.
        Promise.resolve([...where.id.in].reverse().map((id) => product(id))),
      ),
    },
  };
  const service = new ListMatchService(
    prisma as never,
    { rankedMatchIds } as never,
  );
  return { service, rankedMatchIds, prisma };
}

describe('ListMatchService', () => {
  it('один товар с артикулом — точное совпадение, поиск не нужен', async () => {
    const { service, rankedMatchIds } = setup([{ id: 'a', code: '571207' }]);
    const [line] = await service.match({ lines: [{ name: '571207' }] });
    expect(line.status).toBe('exact');
    expect(line.products[0].id).toBe('a');
    expect(rankedMatchIds).not.toHaveBeenCalled();
  });

  it('один артикул у двух товаров — выбирает человек', async () => {
    const { service } = setup([
      { id: 'a', code: '571207' },
      { id: 'b', code: '571207' },
    ]);
    const [line] = await service.match({ lines: [{ name: '571207' }] });
    expect(line.status).toBe('choose');
    expect(line.products.map((p) => p.id)).toEqual(['a', 'b']);
  });

  it('общий артикул, но в названии он у одного — всё равно выбирает человек', async () => {
    const { service, prisma } = setup([
      { id: 'a', code: '571207' },
      { id: 'b', code: '571207' },
    ]);
    prisma.product.findMany.mockResolvedValueOnce([
      { ...product('a'), name: 'Бита 571207' },
      product('b'),
    ]);
    const [line] = await service.match({ lines: [{ name: '571207' }] });
    expect(line.status).toBe('choose');
    expect(line.products).toHaveLength(2);
  });

  it('без артикула — варианты поиска по порядку, не больше пяти', async () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
    const { service } = setup([], { 'шайба м12': ids });
    const [line] = await service.match({ lines: [{ name: 'шайба м12' }] });
    expect(line.status).toBe('choose');
    expect(line.products.map((p) => p.id)).toEqual(ids.slice(0, 5));
  });

  it('ничего не нашлось — none, порядок строк сохраняется', async () => {
    const { service } = setup([{ id: 'a', code: '571207' }], {
      'слишком общий': null,
    });
    const lines = await service.match({
      lines: [
        { name: 'резец т15к6' },
        { name: 'слишком общий' },
        { code: '571207', name: 'Бита' },
      ],
    });
    expect(lines.map((line) => line.status)).toEqual(['none', 'none', 'exact']);
  });

  it('упаковка указана: «200 шт» в заявке — не 200 упаковок', async () => {
    const { service, prisma } = setup([{ id: 'a', code: '1' }]);
    prisma.product.findMany.mockResolvedValueOnce([
      { ...product('a'), name: 'Шайба М12, DIN 125 (5 шт в зип-локе) STARFIX' },
    ]);
    const [line] = await service.match({ lines: [{ code: '1', name: 'x' }] });
    expect(line.products[0].pack).toEqual({ quantity: 5, unit: 'шт' });
  });
});
