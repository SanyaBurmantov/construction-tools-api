import { PRICE_LIST_SOURCE_CODE } from '../common/constants/catalog';
import { OffersService } from './offers.service';

/** Товар из прайса Excel: остаток есть, цена «по запросу». */
function setup(onRequestOffers: number, offer?: object) {
  const product = {
    findUnique: jest.fn(() =>
      Promise.resolve({ status: 'PUBLISHED', statusSource: 'SYSTEM' }),
    ),
    update: jest.fn(() => Promise.resolve({})),
    updateMany: jest.fn(() => Promise.resolve({ count: 0 })),
  };
  const sourceProduct = {
    findMany: jest.fn(() => Promise.resolve([])),
    findUnique: jest.fn(() => Promise.resolve(offer ?? null)),
    update: jest.fn(() => Promise.resolve({})),
    count: jest.fn(() => Promise.resolve(onRequestOffers)),
  };
  const service = new OffersService(
    { product, sourceProduct } as never,
    { withdrawPrice: jest.fn(), applyCost: jest.fn() } as never,
    { syncMatchKeys: jest.fn() } as never,
    { enqueue: jest.fn() } as never,
  );
  return { service, product, sourceProduct };
}

describe('цена по запросу', () => {
  it('публикует товар прайса без цены и оставляет его в наличии', async () => {
    const { service, product } = setup(1);
    await service.recomputeFromOffers('p1');
    expect(product.update).toHaveBeenCalledWith({
      where: { id: 'p1' },
      data: { stockStatus: 'in_stock' },
    });
    expect(product.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'p1',
        statusSource: 'SYSTEM',
        status: { in: ['DRAFT', 'HIDDEN'] },
      },
      data: { status: 'PUBLISHED' },
    });
  });

  it('товар другого поставщика без цены по-прежнему не продаётся', async () => {
    const { service, product } = setup(0);
    await service.recomputeFromOffers('p1');
    expect(product.update).toHaveBeenCalledWith({
      where: { id: 'p1' },
      data: { stockStatus: 'out_of_stock' },
    });
    expect(product.updateMany).not.toHaveBeenCalled();
  });

  it('исчезнувший из прайса товар снимается с витрины', async () => {
    const { service, product } = setup(0, {
      id: 'o1',
      productId: 'p1',
      price: null,
      stock: true,
      source: { code: PRICE_LIST_SOURCE_CODE },
    });
    expect(await service.delistOffer('s1', 'price-list:a1')).toEqual({
      delisted: true,
      productHidden: true,
    });
    expect(product.update).toHaveBeenCalledWith({
      where: { id: 'p1' },
      data: { stockStatus: 'out_of_stock', status: 'HIDDEN' },
    });
  });
});
