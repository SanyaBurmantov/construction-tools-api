import { BadRequestException, ConflictException } from '@nestjs/common';
import { OrdersService, canMoveOrder } from './orders.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { PromoService } from '../promo/promo.service';
import { MailService } from '../notifications/mail.service';
import { TelegramService } from '../notifications/telegram.service';
import { ServerCartService } from '../cart/server-cart.service';
import {
  OrderNotificationsService,
  OUTBOX_MAX_ATTEMPTS,
  outboxAfterAttempt,
} from './order-notifications.service';
import { PromoCode, PromoCodeType } from '@prisma/client';
import type { PayerAccount } from './order-payer';
import { PayerRegistryService } from '../requisites/payer-registry.service';

function buildPromoCode(overrides: Partial<PromoCode> = {}): PromoCode {
  return {
    id: 'promo-1',
    code: 'SALE10',
    description: null,
    type: PromoCodeType.PERCENT,
    value: 10,
    minOrderTotal: null,
    maxUses: null,
    usedCount: 0,
    startsAt: null,
    endsAt: null,
    isActive: true,
    freeDelivery: false,
    isPublic: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

type ProductRow = {
  id: string;
  name: string;
  slug: string;
  status: string;
  priceValue: number | null;
  priceCurrency: string | null;
  oldPrice?: number | null;
  images: { url: string }[];
};

function buildService(
  products: ProductRow[],
  promoCode?: PromoCode,
  account?: PayerAccount,
  /** Orders to the customer's address in the last 24 h, this one included. */
  recentOrdersToAddress = 1,
  payerRegistry?: PayerRegistryService,
) {
  const created: Array<Record<string, unknown>> = [];
  const createMock = jest.fn((args: { data: unknown }) => {
    const data = args.data as { items?: { create?: unknown[] } };
    // `include: { items: true }` hands the created lines back as an array.
    const order = {
      id: `order-${created.length + 1}`,
      number: created.length + 1,
      ...(args.data as object),
      items: data.items?.create ?? [],
    };
    created.push(order);
    return order;
  });
  // The outbox, in memory: enqueue writes rows, the claim hands back the
  // pending ones, an attempt updates them.
  type Row = {
    id: string;
    kind: string;
    payload: { orderId: string };
    status: string;
    attempts: number;
  };
  const outbox: Row[] = [];
  // The conditional "claim one use" UPDATE; 1 row = the code had a use left.
  const promoUpdateMock = jest.fn(() => Promise.resolve(1));
  const tx = {
    order: { create: createMock },
    $executeRaw: promoUpdateMock,
    outboxMessage: {
      createMany: jest.fn(
        (args: { data: Array<Pick<Row, 'kind' | 'payload'>> }) => {
          for (const row of args.data)
            outbox.push({
              id: `m${outbox.length + 1}`,
              status: 'PENDING',
              attempts: 0,
              ...row,
            });
          return { count: args.data.length };
        },
      ),
    },
  };
  const prisma = {
    product: {
      findMany: jest.fn(() => Promise.resolve(products)),
    },
    order: {
      create: createMock,
      count: jest.fn(() => Promise.resolve(recentOrdersToAddress)),
      findUnique: jest.fn(
        (args: { where: { id?: string; idempotencyKey?: string } }) =>
          Promise.resolve(
            created.find((o) =>
              args.where.id
                ? o.id === args.where.id
                : o.idempotencyKey === args.where.idempotencyKey,
            ) ?? null,
          ),
      ),
    },
    $queryRaw: jest.fn(() => {
      const claimed = outbox.filter((m) => m.status === 'PENDING');
      for (const m of claimed) {
        m.status = 'CLAIMED';
        m.attempts += 1;
      }
      return Promise.resolve(claimed.map((m) => ({ ...m })));
    }),
    outboxMessage: {
      update: jest.fn(
        (args: { where: { id: string }; data: { status: string } }) => {
          const row = outbox.find((m) => m.id === args.where.id)!;
          row.status = args.data.status;
          return Promise.resolve(row);
        },
      ),
    },
    promoCode: {
      findUnique: jest.fn(() => Promise.resolve(promoCode ?? null)),
    },
    user: {
      findUnique: jest.fn(() => Promise.resolve(account ?? null)),
    },
    // Run the callback inline against the same mocks — these tests assert on
    // the data passed to order.create, not on transactional semantics.
    $transaction: jest.fn((fn: (client: typeof tx) => unknown) => fn(tx)),
  } as unknown as PrismaService;
  const promo = new PromoService(prisma);
  const notifyMock = jest.fn(() => Promise.resolve(true));
  const telegram = {
    enabled: true,
    notifyNewOrder: notifyMock,
  } as unknown as TelegramService;
  const clearCartMock = jest.fn(() =>
    Promise.resolve({ ok: true, removed: 0 }),
  );
  const serverCart = {
    clear: clearCartMock,
  } as unknown as ServerCartService;

  const mailMock = jest.fn(() => Promise.resolve(true));
  const customerMailMock = jest.fn(() => Promise.resolve(true));
  const mail = {
    enabled: true,
    sendToAdmins: mailMock,
    send: customerMailMock,
  } as unknown as MailService;
  const notifications = new OrderNotificationsService(prisma, telegram, mail);

  return {
    service: new OrdersService(
      prisma,
      promo,
      serverCart,
      notifications,
      payerRegistry,
    ),
    outbox,
    createMock,
    mailMock,
    customerMailMock,
    promoUpdateMock,
    notifyMock,
    clearCartMock,
  };
}

const drillRow: ProductRow = {
  id: 'p1',
  name: 'Дрель',
  slug: 'drel',
  status: 'PUBLISHED',
  priceValue: 10,
  priceCurrency: 'BYN',
  images: [],
};

/** Lets the fire-and-forget delivery after the commit run to its end. */
async function settle() {
  for (let i = 0; i < 20; i++)
    await new Promise((resolve) => setImmediate(resolve));
}

// The site sells to organisations and ИП by invoice only (2026-11-06).
const baseCustomer = {
  customerName: 'Иван',
  customerPhone: '+375290000000',
  paymentMethod: 'INVOICE' as const,
  payerName: 'ООО «Ромашка»',
  payerTaxId: '391807521',
};
const {
  payerName: _payerName,
  payerTaxId: _payerTaxId,
  ...noPayer
} = baseCustomer;

// The order minimums have their own tests below; everything else here is
// about other rules and orders a 50-rouble drill.
const savedEnv = { ...process.env };
beforeEach(() => {
  process.env.ORDER_MIN_INDIVIDUAL = '0';
  process.env.ORDER_MIN_COMPANY = '0';
  delete process.env.DELIVERY_COST_COURIER;
  delete process.env.DELIVERY_COST_POST;
});
afterAll(() => {
  process.env = savedEnv;
});

describe('OrdersService.createOrder', () => {
  it('re-prices items from the DB and sums totals with pickup (no delivery cost)', async () => {
    const { service, createMock } = buildService([
      {
        id: 'p1',
        name: 'Дрель',
        slug: 'drel',
        status: 'PUBLISHED',
        priceValue: 100,
        priceCurrency: 'BYN',
        images: [{ url: 'http://img/1.jpg' }],
      },
      {
        id: 'p2',
        name: 'Бур',
        slug: 'bur',
        status: 'PUBLISHED',
        priceValue: 25.5,
        priceCurrency: 'BYN',
        images: [],
      },
    ]);

    const dto: CreateOrderDto = {
      ...baseCustomer,
      deliveryMethod: 'PICKUP',
      items: [
        { productId: 'p1', quantity: 2 },
        { productId: 'p2', quantity: 1 },
      ],
    };

    await service.createOrder(dto);

    const data = createMock.mock.calls[0][0].data as {
      itemsTotal: number;
      deliveryCost: number;
      total: number;
      items: { create: { unitPrice: number; lineTotal: number }[] };
    };
    expect(data.itemsTotal).toBe(225.5);
    expect(data.deliveryCost).toBe(0);
    expect(data.total).toBe(225.5);
    expect(data.items.create[0].unitPrice).toBe(100);
    expect(data.items.create[0].lineTotal).toBe(200);
  });

  it('adds courier delivery cost', async () => {
    const { service, createMock } = buildService([
      {
        id: 'p1',
        name: 'Дрель',
        slug: 'drel',
        status: 'PUBLISHED',
        priceValue: 50,
        priceCurrency: 'BYN',
        images: [],
      },
    ]);

    await service.createOrder({
      ...baseCustomer,
      deliveryMethod: 'COURIER',
      deliveryAddress: 'ул. Ленина, 1',
      items: [{ productId: 'p1', quantity: 1 }],
    });

    const data = createMock.mock.calls[0][0].data as {
      deliveryCost: number;
      total: number;
    };
    expect(data.deliveryCost).toBe(20);
    expect(data.total).toBe(70);
  });

  it('refuses a cash or card order: organisations pay by invoice', async () => {
    const { service, createMock } = buildService([
      {
        id: 'p1',
        name: 'Дрель',
        slug: 'drel',
        status: 'PUBLISHED',
        priceValue: 250,
        priceCurrency: 'BYN',
        images: [],
      },
    ]);
    for (const paymentMethod of ['CASH', 'CARD'] as const) {
      await expect(
        service.createOrder({
          ...noPayer,
          paymentMethod,
          deliveryMethod: 'PICKUP',
          items: [{ productId: 'p1', quantity: 1 }],
        }),
      ).rejects.toThrow(/только с организациями и ИП/);
    }
    expect(createMock).not.toHaveBeenCalled();
  });

  it('refuses a УНП the payer registry rules out, but not a registry outage', async () => {
    const drill = {
      id: 'p1',
      name: 'Дрель',
      slug: 'drel',
      status: 'PUBLISHED',
      priceValue: 100,
      priceCurrency: 'BYN',
      images: [],
    };
    const order = {
      ...baseCustomer,
      deliveryMethod: 'PICKUP' as const,
      items: [{ productId: 'p1', quantity: 1 }],
    };
    const registry = (status: 'not_found' | 'unavailable') => {
      const service = new PayerRegistryService();
      jest.spyOn(service, 'lookup').mockResolvedValue({ status });
      return service;
    };

    const unknown = buildService(
      [drill],
      undefined,
      undefined,
      1,
      registry('not_found'),
    );
    await expect(unknown.service.createOrder(order)).rejects.toThrow(
      /не найден в реестре/,
    );
    expect(unknown.createMock).not.toHaveBeenCalled();

    const outage = buildService(
      [drill],
      undefined,
      undefined,
      1,
      registry('unavailable'),
    );
    await outage.service.createOrder(order);
    expect(outage.createMock).toHaveBeenCalled();
  });

  it('collapses duplicate productIds into one summed line', async () => {
    const { service, createMock } = buildService([
      {
        id: 'p1',
        name: 'Дрель',
        slug: 'drel',
        status: 'PUBLISHED',
        priceValue: 10,
        priceCurrency: 'BYN',
        images: [],
      },
    ]);

    await service.createOrder({
      ...baseCustomer,
      deliveryMethod: 'PICKUP',
      items: [
        { productId: 'p1', quantity: 2 },
        { productId: 'p1', quantity: 3 },
      ],
    });

    const data = createMock.mock.calls[0][0].data as {
      items: { create: { quantity: number; lineTotal: number }[] };
      itemsTotal: number;
    };
    expect(data.items.create).toHaveLength(1);
    expect(data.items.create[0].quantity).toBe(5);
    expect(data.itemsTotal).toBe(50);
  });

  it('records which recommendation block sold a line', async () => {
    const { service, createMock } = buildService([
      {
        id: 'p1',
        name: 'Болгарка',
        slug: 'bolgarka',
        status: 'PUBLISHED',
        priceValue: 100,
        priceCurrency: 'BYN',
        images: [],
      },
      {
        id: 'p2',
        name: 'Круг 125',
        slug: 'krug',
        status: 'PUBLISHED',
        priceValue: 2,
        priceCurrency: 'BYN',
        images: [],
      },
    ]);

    await service.createOrder({
      ...baseCustomer,
      deliveryMethod: 'PICKUP',
      items: [
        { productId: 'p1', quantity: 1 },
        { productId: 'p2', quantity: 5, upsellSource: 'consumables' },
      ],
    });

    const data = createMock.mock.calls[0][0].data as {
      items: { create: { upsellSource: string | null }[] };
    };
    expect(data.items.create.map((item) => item.upsellSource)).toEqual([
      null,
      'consumables',
    ]);
  });

  it('rejects unavailable products', async () => {
    const { service } = buildService([]);
    await expect(
      service.createOrder({
        ...baseCustomer,
        deliveryMethod: 'PICKUP',
        items: [{ productId: 'missing', quantity: 1 }],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('applies a percent promo code and counts the use', async () => {
    const { service, createMock, promoUpdateMock } = buildService(
      [
        {
          id: 'p1',
          name: 'Дрель',
          slug: 'drel',
          status: 'PUBLISHED',
          priceValue: 200,
          priceCurrency: 'BYN',
          images: [],
        },
      ],
      buildPromoCode({ value: 10 }),
    );

    await service.createOrder({
      ...baseCustomer,
      deliveryMethod: 'PICKUP',
      items: [{ productId: 'p1', quantity: 1 }],
      promoCode: 'sale10',
    });

    const data = createMock.mock.calls[0][0].data as {
      itemsTotal: number;
      discountTotal: number;
      total: number;
      promoCodeLabel: string;
    };
    expect(data.itemsTotal).toBe(200);
    expect(data.discountTotal).toBe(20);
    expect(data.total).toBe(180);
    expect(data.promoCodeLabel).toBe('SALE10');
    expect(promoUpdateMock).toHaveBeenCalledTimes(1);
  });

  it('caps a fixed promo code at the cart subtotal', async () => {
    const { service, createMock } = buildService(
      [
        {
          id: 'p1',
          name: 'Бур',
          slug: 'bur',
          status: 'PUBLISHED',
          priceValue: 30,
          priceCurrency: 'BYN',
          images: [],
        },
      ],
      buildPromoCode({ type: PromoCodeType.FIXED, value: 500 }),
    );

    await service.createOrder({
      ...baseCustomer,
      deliveryMethod: 'PICKUP',
      items: [{ productId: 'p1', quantity: 1 }],
      promoCode: 'SALE10',
    });

    const data = createMock.mock.calls[0][0].data as {
      discountTotal: number;
      total: number;
    };
    expect(data.discountTotal).toBe(30);
    expect(data.total).toBe(0);
  });

  // Parallel checkouts all pass evaluate(); the conditional increment decides.
  it('rejects the order when the last use was taken concurrently', async () => {
    const { service, promoUpdateMock } = buildService(
      [
        {
          id: 'p1',
          name: 'Бур',
          slug: 'bur',
          status: 'PUBLISHED',
          priceValue: 30,
          priceCurrency: 'BYN',
          images: [],
        },
      ],
      buildPromoCode({ maxUses: 1 }),
    );
    promoUpdateMock.mockResolvedValueOnce(0);

    await expect(
      service.createOrder({
        ...baseCustomer,
        deliveryMethod: 'PICKUP',
        items: [{ productId: 'p1', quantity: 1 }],
        promoCode: 'SALE10',
      }),
    ).rejects.toThrow('Промокод исчерпан');
  });

  it('rejects an expired promo code', async () => {
    const { service } = buildService(
      [
        {
          id: 'p1',
          name: 'Бур',
          slug: 'bur',
          status: 'PUBLISHED',
          priceValue: 30,
          priceCurrency: 'BYN',
          images: [],
        },
      ],
      buildPromoCode({ endsAt: new Date('2020-01-01') }),
    );

    await expect(
      service.createOrder({
        ...baseCustomer,
        deliveryMethod: 'PICKUP',
        items: [{ productId: 'p1', quantity: 1 }],
        promoCode: 'SALE10',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('snapshots oldPrice only when it is above the current price', async () => {
    const { service, createMock } = buildService([
      {
        id: 'p1',
        name: 'Дрель',
        slug: 'drel',
        status: 'PUBLISHED',
        priceValue: 80,
        oldPrice: 100,
        priceCurrency: 'BYN',
        images: [],
      },
      {
        id: 'p2',
        name: 'Бур',
        slug: 'bur',
        status: 'PUBLISHED',
        priceValue: 50,
        oldPrice: 40,
        priceCurrency: 'BYN',
        images: [],
      },
    ]);

    await service.createOrder({
      ...baseCustomer,
      deliveryMethod: 'PICKUP',
      items: [
        { productId: 'p1', quantity: 1 },
        { productId: 'p2', quantity: 1 },
      ],
    });

    const data = createMock.mock.calls[0][0].data as {
      items: { create: { unitOldPrice: number | null }[] };
    };
    expect(data.items.create[0].unitOldPrice).toBe(100);
    expect(data.items.create[1].unitOldPrice).toBeNull();
  });

  it('notifies Telegram and the shop mailbox about the created order', async () => {
    const { service, notifyMock, mailMock } = buildService([
      {
        id: 'p1',
        name: 'Дрель',
        slug: 'drel',
        status: 'PUBLISHED',
        priceValue: 10,
        priceCurrency: 'BYN',
        images: [],
      },
    ]);

    await service.createOrder({
      ...baseCustomer,
      deliveryMethod: 'PICKUP',
      items: [{ productId: 'p1', quantity: 1 }],
    });

    // Delivered off the request path, right after the commit.
    await settle();
    expect(notifyMock).toHaveBeenCalledTimes(1);
    expect(mailMock).toHaveBeenCalledTimes(1);
    const [letter] = mailMock.mock.calls[0] as unknown as [
      { subject: string; text: string },
    ];
    expect(letter.text).toContain('Дрель');
    expect(letter.subject).toContain('Новый заказ');
  });

  // The order is already committed by the time we notify, so a failing
  // notification must never surface as a failed order.
  it('still returns the order when the Telegram notification fails', async () => {
    const { service, notifyMock, outbox } = buildService([drillRow]);
    notifyMock.mockRejectedValueOnce(new Error('telegram is down') as never);

    await expect(
      service.createOrder({
        ...baseCustomer,
        deliveryMethod: 'PICKUP',
        items: [{ productId: 'p1', quantity: 1 }],
      }),
    ).resolves.toMatchObject({ id: 'order-1' });
    // …and the failed send waits in the outbox for the worker's retry.
    await settle();
    expect(outbox.find((m) => m.kind === 'order.telegram')?.status).toBe(
      'PENDING',
    );
  });

  it('writes the notifications in the order transaction and marks them sent', async () => {
    const { service, outbox } = buildService([drillRow]);
    await service.createOrder({
      ...baseCustomer,
      customerEmail: 'buyer@example.by',
      deliveryMethod: 'PICKUP',
      items: [{ productId: 'p1', quantity: 1 }],
    });
    expect(outbox.map((m) => m.kind).sort()).toEqual([
      'order.mail.admins',
      'order.mail.customer',
      'order.telegram',
    ]);
    await settle();
    expect(outbox.every((m) => m.status === 'SENT')).toBe(true);
  });

  // A lost response, a double click: the retry carries the same key.
  it('answers a repeated checkout attempt with the order it already created', async () => {
    const { service, createMock, notifyMock } = buildService([drillRow]);
    const attempt = {
      ...baseCustomer,
      deliveryMethod: 'PICKUP' as const,
      items: [{ productId: 'p1', quantity: 1 }],
      idempotencyKey: '0b8e3a52-4c1f-4f7e-9d43-3c1f5e9a7a10',
    };
    const first = await service.createOrder(attempt);
    const second = await service.createOrder(attempt);
    expect(second.id).toBe(first.id);
    expect(createMock).toHaveBeenCalledTimes(1);
    await settle();
    expect(notifyMock).toHaveBeenCalledTimes(1);
  });

  it('refuses a key replayed from another account', async () => {
    const { service } = buildService([drillRow]);
    const attempt = {
      ...baseCustomer,
      deliveryMethod: 'PICKUP' as const,
      items: [{ productId: 'p1', quantity: 1 }],
      idempotencyKey: '0b8e3a52-4c1f-4f7e-9d43-3c1f5e9a7a10',
    };
    await service.createOrder(attempt, 'user-a');
    await expect(service.createOrder(attempt, 'user-b')).rejects.toThrow(
      ConflictException,
    );
  });

  // Supplier prices drift daily, so an order must never quietly cost more
  // than the cart the customer was looking at.
  it('rejects the order when the total the customer saw no longer matches', async () => {
    const { service, createMock } = buildService([
      {
        id: 'p1',
        name: 'Дрель',
        slug: 'drel',
        status: 'PUBLISHED',
        priceValue: 210,
        priceCurrency: 'BYN',
        images: [],
      },
    ]);

    await expect(
      service.createOrder({
        ...baseCustomer,
        deliveryMethod: 'PICKUP',
        items: [{ productId: 'p1', quantity: 1 }],
        expectedItemsTotal: 189.9,
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(createMock).not.toHaveBeenCalled();
  });

  it('accepts the order when the expected total still matches', async () => {
    const { service, createMock } = buildService([
      {
        id: 'p1',
        name: 'Дрель',
        slug: 'drel',
        status: 'PUBLISHED',
        priceValue: 189.9,
        priceCurrency: 'BYN',
        images: [],
      },
    ]);

    await service.createOrder({
      ...baseCustomer,
      deliveryMethod: 'PICKUP',
      items: [{ productId: 'p1', quantity: 1 }],
      expectedItemsTotal: 189.9,
    });

    expect(createMock).toHaveBeenCalledTimes(1);
  });

  it('skips the price check when the client sends no expected total', async () => {
    const { service, createMock } = buildService([
      {
        id: 'p1',
        name: 'Дрель',
        slug: 'drel',
        status: 'PUBLISHED',
        priceValue: 210,
        priceCurrency: 'BYN',
        images: [],
      },
    ]);

    await service.createOrder({
      ...baseCustomer,
      deliveryMethod: 'PICKUP',
      items: [{ productId: 'p1', quantity: 1 }],
    });

    expect(createMock).toHaveBeenCalledTimes(1);
  });

  it('stamps the order with the account when one placed it', async () => {
    const { service, createMock } = buildService([
      {
        id: 'p1',
        name: 'Дрель',
        slug: 'drel',
        status: 'PUBLISHED',
        priceValue: 100,
        priceCurrency: 'BYN',
        images: [],
      },
    ]);

    await service.createOrder(
      {
        ...baseCustomer,
        deliveryMethod: 'PICKUP',
        items: [{ productId: 'p1', quantity: 1 }],
      },
      'u1',
    );

    const data = createMock.mock.calls[0][0].data as { userId: string | null };
    expect(data.userId).toBe('u1');
  });

  it('empties the stored cart of the account that ordered', async () => {
    const { service, clearCartMock } = buildService([
      {
        id: 'p1',
        name: 'Дрель',
        slug: 'drel',
        status: 'PUBLISHED',
        priceValue: 100,
        priceCurrency: 'BYN',
        images: [],
      },
    ]);

    await service.createOrder(
      {
        ...baseCustomer,
        deliveryMethod: 'PICKUP',
        items: [{ productId: 'p1', quantity: 1 }],
      },
      'u1',
    );

    expect(clearCartMock).toHaveBeenCalledWith('u1');
  });

  // The order is already committed when the cart is cleared, so a failure
  // there must not reach the customer.
  it('still returns the order when clearing the stored cart fails', async () => {
    const { service, clearCartMock } = buildService([
      {
        id: 'p1',
        name: 'Дрель',
        slug: 'drel',
        status: 'PUBLISHED',
        priceValue: 100,
        priceCurrency: 'BYN',
        images: [],
      },
    ]);
    clearCartMock.mockRejectedValueOnce(new Error('db is down'));

    const order = await service.createOrder(
      {
        ...baseCustomer,
        deliveryMethod: 'PICKUP',
        items: [{ productId: 'p1', quantity: 1 }],
      },
      'u1',
    );

    expect(order.id).toBe('order-1');
  });

  // Guest checkout is still the default path: no account, no link.
  it('leaves userId null for a guest order', async () => {
    const { service, createMock } = buildService([
      {
        id: 'p1',
        name: 'Дрель',
        slug: 'drel',
        status: 'PUBLISHED',
        priceValue: 100,
        priceCurrency: 'BYN',
        images: [],
      },
    ]);

    await service.createOrder({
      ...baseCustomer,
      deliveryMethod: 'PICKUP',
      items: [{ productId: 'p1', quantity: 1 }],
    });

    const data = createMock.mock.calls[0][0].data as { userId: string | null };
    expect(data.userId).toBeNull();
  });

  it('requires delivery address for courier', async () => {
    const { service } = buildService([
      {
        id: 'p1',
        name: 'Дрель',
        slug: 'drel',
        status: 'PUBLISHED',
        priceValue: 10,
        priceCurrency: 'BYN',
        images: [],
      },
    ]);
    await expect(
      service.createOrder({
        ...baseCustomer,
        deliveryMethod: 'COURIER',
        items: [{ productId: 'p1', quantity: 1 }],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('canMoveOrder', () => {
  it('allows forward moves, including skipping a step', () => {
    expect(canMoveOrder('NEW', 'CONFIRMED')).toBe(true);
    expect(canMoveOrder('NEW', 'SHIPPED')).toBe(true);
  });

  it('allows cancelling an active order', () => {
    expect(canMoveOrder('SHIPPED', 'CANCELLED')).toBe(true);
  });

  it('refuses to move backwards or out of a final status', () => {
    expect(canMoveOrder('SHIPPED', 'NEW')).toBe(false);
    expect(canMoveOrder('CANCELLED', 'NEW')).toBe(false);
    expect(canMoveOrder('DELIVERED', 'CANCELLED')).toBe(false);
  });
});

describe('OrdersService.createOrder — payer', () => {
  const drill: ProductRow = {
    id: 'p1',
    name: 'Дрель',
    slug: 'drel',
    status: 'PUBLISHED',
    priceValue: 100,
    priceCurrency: 'BYN',
    images: [],
  };

  it('freezes the company account requisites into the order', async () => {
    const { service, createMock } = buildService([drill], undefined, {
      customerType: 'COMPANY',
      companyName: 'ООО «Ромашка»',
      taxId: '391807521',
      legalAddress: null,
    });

    await service.createOrder(
      {
        ...noPayer,
        deliveryMethod: 'PICKUP',
        items: [{ productId: 'p1', quantity: 1 }],
      },
      'u1',
    );

    const data = createMock.mock.calls[0][0].data as Record<string, unknown>;
    expect(data.payerType).toBe('COMPANY');
    expect(data.payerName).toBe('ООО «Ромашка»');
    expect(data.payerTaxId).toBe('391807521');
  });

  it('takes an organisation’s invoice order from 50 BYN and delivers free from 600', async () => {
    delete process.env.ORDER_MIN_INDIVIDUAL;
    delete process.env.ORDER_MIN_COMPANY;
    const invoice = {
      ...baseCustomer,
      paymentMethod: 'INVOICE' as const,
      payerName: 'ООО «Ромашка»',
      payerTaxId: '391807521',
      deliveryMethod: 'COURIER' as const,
      deliveryAddress: 'Витебск',
    };
    const small = buildService([{ ...drill, priceValue: 40 }]);
    await expect(
      small.service.createOrder({
        ...invoice,
        items: [{ productId: 'p1', quantity: 1 }],
      }),
    ).rejects.toThrow(/для организаций — 50 BYN/);

    const paid = buildService([drill]);
    await paid.service.createOrder({
      ...invoice,
      items: [{ productId: 'p1', quantity: 1 }],
    });
    expect(paid.createMock.mock.calls[0][0].data).toMatchObject({
      deliveryCost: 20,
    });

    // Three drills are 300 BYN: the old threshold, no longer one.
    const under = buildService([drill]);
    await under.service.createOrder({
      ...invoice,
      items: [{ productId: 'p1', quantity: 3 }],
    });
    expect(under.createMock.mock.calls[0][0].data).toMatchObject({
      deliveryCost: 20,
      total: 320,
    });

    const free = buildService([drill]);
    await free.service.createOrder({
      ...invoice,
      items: [{ productId: 'p1', quantity: 6 }],
    });
    expect(free.createMock.mock.calls[0][0].data).toMatchObject({
      deliveryCost: 0,
      total: 600,
    });
  });

  // Nobody types the payer's legal address any more (owner, 2026-12-05); the
  // УНП check that every invoice order runs already knows it.
  it('takes the payer’s address from the tax registry', async () => {
    const registry = {
      assertBillable: jest.fn(() =>
        Promise.resolve({
          status: 'found' as const,
          payer: {
            unp: '391807521',
            shortName: 'ООО «Ромашка»',
            fullName: 'ООО «Ромашка»',
            address: 'г. Витебск, ул. Ленина, 1',
            active: true,
            state: null,
          },
        }),
      ),
    } as unknown as PayerRegistryService;
    const { service, createMock } = buildService(
      [drill],
      undefined,
      undefined,
      1,
      registry,
    );

    await service.createOrder({
      ...baseCustomer,
      paymentMethod: 'INVOICE',
      payerName: 'ООО «Ромашка»',
      payerTaxId: '391807521',
      deliveryMethod: 'PICKUP',
      items: [{ productId: 'p1', quantity: 1 }],
    });

    const data = createMock.mock.calls[0][0].data as Record<string, unknown>;
    expect(data.payerAddress).toBe('г. Витебск, ул. Ленина, 1');
    expect(data.payerAccount).toBeNull();
  });

  it('refuses a guest invoice without an organisation', async () => {
    const { service, createMock } = buildService([drill]);
    await expect(
      service.createOrder({
        ...noPayer,
        deliveryMethod: 'PICKUP',
        items: [{ productId: 'p1', quantity: 1 }],
      }),
    ).rejects.toThrow(/по счёту/);
    expect(createMock).not.toHaveBeenCalled();
  });

  it('mails the customer a confirmation when an e-mail was given', async () => {
    const { service, customerMailMock } = buildService([drill]);
    await service.createOrder({
      ...baseCustomer,
      customerEmail: 'buyer@example.by',
      deliveryMethod: 'PICKUP',
      items: [{ productId: 'p1', quantity: 1 }],
    });
    await settle();
    expect(customerMailMock).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'buyer@example.by' }),
      expect.any(String),
    );
  });

  // Guest orders take any address: past a handful a day, someone is using
  // our mailbox against that address.
  it('stops mailing an address that got too many orders today', async () => {
    const { service, customerMailMock, mailMock } = buildService(
      [drill],
      undefined,
      undefined,
      6,
    );
    await service.createOrder({
      ...baseCustomer,
      customerEmail: 'victim@example.by',
      deliveryMethod: 'PICKUP',
      items: [{ productId: 'p1', quantity: 1 }],
    });
    await settle();
    expect(customerMailMock).not.toHaveBeenCalled();
    // The shop still hears about the order.
    expect(mailMock).toHaveBeenCalled();
  });
});

describe('outboxAfterAttempt', () => {
  const now = new Date('2026-11-04T10:00:00Z');

  it('retries a failed send later, then gives up', () => {
    const first = outboxAfterAttempt('failed', 1, now, 'down');
    expect(first.status).toBe('PENDING');
    expect((first.nextAttemptAt as Date).getTime() - now.getTime()).toBe(
      60_000,
    );
    const fourth = outboxAfterAttempt('failed', 4, now);
    expect((fourth.nextAttemptAt as Date).getTime() - now.getTime()).toBe(
      60 * 60_000,
    );
    expect(outboxAfterAttempt('failed', OUTBOX_MAX_ATTEMPTS, now).status).toBe(
      'FAILED',
    );
  });

  it('closes a sent or skipped message', () => {
    expect(outboxAfterAttempt('sent', 1, now)).toMatchObject({
      status: 'SENT',
      sentAt: now,
    });
    expect(outboxAfterAttempt('skipped', 1, now).status).toBe('SKIPPED');
  });
});
