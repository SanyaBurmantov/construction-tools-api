import { NotFoundException } from '@nestjs/common';
import { ProductService } from './products.service';
import { PrismaService } from '../prisma/prisma.service';

/**
 * A card of a section the shop stopped selling (footwear, owner 2026-12-03)
 * answers a 301 to «Средства индивидуальной защиты и спецодежда» — or to the
 * catalogue when that is not listable — instead of «нет в наличии».
 */
function createService(options: {
  status: 'PUBLISHED' | 'HIDDEN';
  categoryName: string;
  ancestors: string[];
  target?: { slug: string; isVisible: boolean } | null;
  targetHasProducts?: boolean;
}) {
  const card = {
    id: 'p1',
    slug: 'botinki-rabochie-1',
    status: options.status,
    statusSource: 'SYSTEM',
    categoryId: 'c-leaf',
    category: {
      id: 'c-leaf',
      name: options.categoryName,
      slug: 'leaf',
      parentId: 'c-parent',
    },
    sourceProducts: [{ stock: 0, price: 10, lastSync: new Date() }],
    images: [],
    productSpecs: [],
    brand: null,
  };
  const prisma = {
    product: {
      findFirst: jest.fn((args: { select?: { id?: boolean } }) =>
        Promise.resolve(
          args.select?.id
            ? options.targetHasProducts === false
              ? null
              : { id: 'other' }
            : card,
        ),
      ),
    },
    category: {
      findUnique: jest.fn(() =>
        Promise.resolve(
          options.target === undefined
            ? {
                slug: 'sredstva-individualnoi-zashchity-i-specodezhda',
                isVisible: true,
              }
            : options.target,
        ),
      ),
    },
    productRedirect: { findUnique: jest.fn(() => Promise.resolve(null)) },
    $queryRaw: jest.fn(() =>
      Promise.resolve(
        options.ancestors.map((name, index) => ({
          id: `a${index}`,
          name,
          slug: `a${index}`,
        })),
      ),
    ),
  };
  return new ProductService(
    prisma as unknown as PrismaService,
    { nearest: jest.fn().mockResolvedValue(null) } as never,
    {} as never,
  );
}

async function locationOf(service: ProductService) {
  try {
    await service.getProductBySlug('botinki-rabochie-1');
  } catch (error) {
    if (error instanceof NotFoundException) {
      return (error.getResponse() as { locationTo?: string }).locationTo;
    }
    throw error;
  }
  return 'page';
}

const SIZ = 'Средства индивидуальной защиты и спецодежда';

describe('ProductService.getProductBySlug — removed sections', () => {
  it('moves a hidden footwear card to the СИЗ category', async () => {
    const service = createService({
      status: 'HIDDEN',
      categoryName: 'Ботинки и полуботинки рабочие',
      ancestors: [SIZ, 'Обувь'],
    });
    await expect(locationOf(service)).resolves.toBe(
      '/catalog/sredstva-individualnoi-zashchity-i-specodezhda',
    );
  });

  it('falls back to the catalogue when the СИЗ category has nothing on sale', async () => {
    const service = createService({
      status: 'HIDDEN',
      categoryName: 'Обувь',
      ancestors: ['Аксессуары', 'Спецодежда, защита'],
      targetHasProducts: false,
    });
    await expect(locationOf(service)).resolves.toBe('/catalog');
  });

  it('falls back to the catalogue when the СИЗ category is gone', async () => {
    const service = createService({
      status: 'HIDDEN',
      categoryName: 'Галоши из ЭВА',
      ancestors: [SIZ, 'Обувь', 'Обувь из ЭВА'],
      target: null,
    });
    await expect(locationOf(service)).resolves.toBe('/catalog');
  });

  it('keeps the «нет в наличии» page of any other hidden card', async () => {
    const service = createService({
      status: 'HIDDEN',
      categoryName: 'Перчатки',
      ancestors: [SIZ],
    });
    await expect(locationOf(service)).resolves.toBe('page');
  });

  it('leaves a card on sale alone, even in a removed section', async () => {
    const service = createService({
      status: 'PUBLISHED',
      categoryName: 'Обувь',
      ancestors: [SIZ],
    });
    await expect(locationOf(service)).resolves.toBe('page');
  });
});
