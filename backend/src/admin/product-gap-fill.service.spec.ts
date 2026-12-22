import { NotFoundException } from '@nestjs/common';
import { ProductGapFillService } from './product-gap-fill.service';

/**
 * Фото и характеристики от производителя только дополняют карточку: то, что
 * уже есть, не трогается — иначе документ производителя молча переписал бы
 * данные поставщика или админа.
 */
function build(product: Record<string, unknown> | null) {
  const prisma = {
    product: {
      findUnique: jest.fn(() => Promise.resolve(product)),
      update: jest.fn(() => Promise.resolve({})),
    },
    productImage: { create: jest.fn(() => Promise.resolve({})) },
  };
  const identity = { saveSpecifications: jest.fn(() => Promise.resolve()) };
  const service = new ProductGapFillService(prisma as never, identity as never);
  return { service, prisma, identity };
}

describe('ProductGapFillService.addImage', () => {
  it('ставит фото в конец ряда, url = sourceUrl, alt — название', async () => {
    const { service, prisma } = build({
      name: 'Метчик M8',
      images: [{ sourceUrl: 'https://a/1.jpg', order: 0 }],
    });
    const result = await service.addImage('p1', { url: 'https://m/2.jpg' });
    expect(result).toEqual({ added: true, order: 1 });
    expect(prisma.productImage.create).toHaveBeenCalledWith({
      data: {
        productId: 'p1',
        url: 'https://m/2.jpg',
        sourceUrl: 'https://m/2.jpg',
        alt: 'Метчик M8',
        order: 1,
      },
    });
  });

  it('то же фото второй раз не добавляет', async () => {
    const { service, prisma } = build({
      name: 'Метчик M8',
      images: [{ sourceUrl: 'https://m/2.jpg', order: 0 }],
    });
    expect(await service.addImage('p1', { url: 'https://m/2.jpg' })).toEqual({
      added: false,
    });
    expect(prisma.productImage.create).not.toHaveBeenCalled();
  });

  it('нет товара — 404', async () => {
    const { service } = build(null);
    await expect(
      service.addImage('p1', { url: 'https://m/2.jpg' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('ProductGapFillService.addSpecs', () => {
  it('пишет только новые ключи, имеющиеся и повторы пропускает', async () => {
    const { service, prisma, identity } = build({
      categoryId: 'c1',
      productSpecs: [{ specification: { key: 'ves' } }],
    });
    const result = await service.addSpecs('p1', {
      specs: [
        { name: 'Вес', value: '2 кг' },
        { name: ' Присоединение ', value: ' 1/2" ' },
        { name: 'присоединение', value: '3/8"' },
      ],
    });
    expect(identity.saveSpecifications).toHaveBeenCalledWith(
      [{ name: 'Присоединение', value: '1/2"' }],
      'p1',
      'c1',
      { overwriteLocked: undefined },
    );
    expect(prisma.product.update).not.toHaveBeenCalled();
    expect(result).toEqual({
      added: ['Присоединение'],
      skipped: ['Вес', 'присоединение'],
    });
  });

  it('нечего добавить — парсерный путь не вызывается', async () => {
    const { service, identity } = build({
      categoryId: 'c1',
      productSpecs: [{ specification: { key: 'ves' } }],
    });
    await service.addSpecs('p1', { specs: [{ name: 'Вес', value: '1' }] });
    expect(identity.saveSpecifications).not.toHaveBeenCalled();
  });

  it('replace: заменяет имеющееся и закрепляет от перепарсинга', async () => {
    const { service, prisma, identity } = build({
      categoryId: 'c1',
      lockedFields: ['name'],
      productSpecs: [{ specification: { key: 'ves' } }],
    });
    await service.addSpecs('p1', {
      specs: [{ name: 'Вес', value: '2 кг' }],
      replace: true,
    });
    expect(identity.saveSpecifications).toHaveBeenCalledWith(
      [{ name: 'Вес', value: '2 кг' }],
      'p1',
      'c1',
      { overwriteLocked: true },
    );
    expect(prisma.product.update).toHaveBeenCalledWith({
      where: { id: 'p1' },
      data: { lockedFields: ['name', 'spec:ves'] },
    });
  });
});
