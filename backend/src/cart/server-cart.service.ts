import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { withoutPlaceholderImages } from '../common/utils/product-images';
import { CartItemsDto } from './dto/server-cart.dto';
import { MAX_CART_LINES, MAX_LINE_QUANTITY } from './cart-limits';

/** One line as the storefront needs it: identity, quantity and a live price. */
export type ServerCartLine = {
  productId: string;
  slug: string;
  name: string;
  sku: string | null;
  image: string | null;
  /** The condition its price holds under (`Product.orderNote`). */
  note: string | null;
  price: number | null;
  oldPrice: number | null;
  currency: string;
  stockStatus: string | null;
  quantity: number;
};

/** A line that could not be kept, and why — the client shows this once. */
export type DroppedCartLine = {
  productId: string;
  name: string | null;
  reason: 'unavailable' | 'limit';
};

export type ServerCart = {
  items: ServerCartLine[];
  dropped: DroppedCartLine[];
  updatedAt: Date | null;
};

const DEFAULT_TTL_DAYS = 90;

/**
 * The account's cart, stored server-side.
 *
 * Three rules make this safe to layer onto the existing localStorage cart:
 *
 * 1. **Only identity and quantity are stored.** Prices are read from `Product`
 *    whenever the cart is served, so a row can never resurrect an old price —
 *    the same reason `OrderItem` snapshots prices and this does not.
 * 2. **The client cart stays the one the UI renders.** This is a backup:
 *    merged into the local cart on sign-in, overwritten from it on change.
 *    Guests are unaffected, and a sync failure costs nothing.
 * 3. **Merging takes the larger quantity, never the sum.** Summing looks
 *    reasonable until the same cart syncs twice (two tabs, a re-login, an
 *    offline edit) and every line silently doubles.
 */
@Injectable()
export class ServerCartService {
  private readonly logger = new Logger(ServerCartService.name);

  constructor(private prisma: PrismaService) {}

  /** Collapses duplicate ids and clamps quantities, as createOrder does. */
  private normalize(dto: CartItemsDto): Map<string, number> {
    const quantities = new Map<string, number>();
    for (const item of dto.items) {
      const next = (quantities.get(item.productId) ?? 0) + item.quantity;
      quantities.set(item.productId, Math.min(next, MAX_LINE_QUANTITY));
    }
    return quantities;
  }

  /**
   * Which of these ids may be in a cart at all. Everything else is reported as
   * dropped: an unpublished or deleted product must not sit in a cart that is
   * then restored on another device weeks later.
   */
  private async orderableProducts(productIds: string[]) {
    if (!productIds.length) return new Map<string, { id: string }>();
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds }, status: 'PUBLISHED' },
      select: { id: true },
    });
    return new Map(products.map((product) => [product.id, product]));
  }

  async getCart(userId: string): Promise<ServerCart> {
    const rows = await this.prisma.cartItem.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
      include: {
        product: {
          include: { images: { orderBy: { order: 'asc' } } },
        },
      },
    });

    const items: ServerCartLine[] = [];
    const dropped: DroppedCartLine[] = [];
    const staleIds: string[] = [];

    for (const row of rows) {
      const product = row.product;
      if (product.status !== 'PUBLISHED') {
        dropped.push({
          productId: row.productId,
          name: product.name,
          reason: 'unavailable',
        });
        staleIds.push(row.productId);
        continue;
      }

      items.push({
        productId: product.id,
        slug: product.slug,
        name: product.name,
        sku: product.sku,
        image: withoutPlaceholderImages(product.images)[0]?.url ?? null,
        note: product.orderNote,
        price: product.priceValue,
        oldPrice:
          product.oldPrice != null &&
          product.priceValue != null &&
          product.oldPrice > product.priceValue
            ? product.oldPrice
            : null,
        currency: product.priceCurrency ?? 'BYN',
        stockStatus: product.stockStatus,
        quantity: row.quantity,
      });
    }

    // Tidy up as we go: a line we refuse to serve should not be stored either.
    if (staleIds.length) {
      await this.prisma.cartItem
        .deleteMany({ where: { userId, productId: { in: staleIds } } })
        .catch(() => undefined);
    }

    const updatedAt = rows.reduce<Date | null>(
      (latest, row) =>
        !latest || row.updatedAt > latest ? row.updatedAt : latest,
      null,
    );

    return { items, dropped, updatedAt };
  }

  /**
   * Makes the stored cart exactly what the client sent. This is the sync
   * direction used after every local change: last write wins, which is the
   * honest contract for a cart edited on one device at a time.
   */
  async replace(userId: string, dto: CartItemsDto): Promise<ServerCart> {
    const quantities = this.normalize(dto);
    const orderable = await this.orderableProducts([...quantities.keys()]);

    const data: Prisma.CartItemCreateManyInput[] = [];
    for (const [productId, quantity] of quantities) {
      if (orderable.has(productId)) data.push({ userId, productId, quantity });
    }

    await this.prisma.$transaction([
      this.prisma.cartItem.deleteMany({ where: { userId } }),
      ...(data.length
        ? [this.prisma.cartItem.createMany({ data, skipDuplicates: true })]
        : []),
    ]);

    return this.getCart(userId);
  }

  /**
   * Union of the stored cart and the one in the browser, used once per
   * sign-in: what was picked as a guest is added to what the account already
   * had, and a product in both keeps the larger quantity (see the class note
   * on why not the sum).
   */
  async merge(userId: string, dto: CartItemsDto): Promise<ServerCart> {
    const incoming = this.normalize(dto);
    const overLimit: DroppedCartLine[] = [];

    if (incoming.size) {
      const orderable = await this.orderableProducts([...incoming.keys()]);
      // Two full carts make one that checkout refuses: what the account
      // already has stays, new lines are taken while there is room.
      const stored = await this.prisma.cartItem.findMany({
        where: { userId },
        select: { productId: true },
      });
      const storedIds = new Set(stored.map((row) => row.productId));
      let room = MAX_CART_LINES - storedIds.size;
      for (const productId of orderable.keys()) {
        if (storedIds.has(productId)) continue;
        if (room > 0) {
          room -= 1;
          continue;
        }
        overLimit.push({ productId, name: null, reason: 'limit' });
        incoming.delete(productId);
      }
      // One upsert per line, keeping the larger quantity in SQL. Read-then-
      // create raced a second tab's merge (or a PUT) inserting the same
      // (userId, productId): P2002, the whole merge rolled back, 500.
      const writes = [...incoming]
        .filter(([productId]) => orderable.has(productId))
        .map(
          ([productId, quantity]) => this.prisma.$executeRaw`
            INSERT INTO "CartItem" ("id", "userId", "productId", "quantity", "createdAt", "updatedAt")
            VALUES (${randomUUID()}, ${userId}, ${productId}, ${quantity}, NOW(), NOW())
            ON CONFLICT ("userId", "productId") DO UPDATE
            SET "quantity" = GREATEST("CartItem"."quantity", EXCLUDED."quantity"),
                "updatedAt" = NOW()`,
        );
      if (writes.length) await this.prisma.$transaction(writes);
    }

    const cart = await this.getCart(userId);
    return { ...cart, dropped: [...cart.dropped, ...overLimit] };
  }

  async clear(userId: string) {
    const { count } = await this.prisma.cartItem.deleteMany({
      where: { userId },
    });
    return { ok: true, removed: count };
  }

  /**
   * Called by the cleanup cron. A cart nobody has touched for months is not a
   * cart any more, and without this the table only ever grows.
   */
  async purgeStale() {
    const days = Number(process.env.CART_TTL_DAYS);
    const ttlDays = Number.isFinite(days) && days > 0 ? days : DEFAULT_TTL_DAYS;
    const cutoff = new Date(Date.now() - ttlDays * 24 * 60 * 60 * 1000);

    // Whole carts, by their newest line. Per-line pruning removed the lines a
    // sign-in merge happened not to touch from a cart that was otherwise in
    // active use.
    const count = await this.prisma.$executeRaw`
      DELETE FROM "CartItem" c
      WHERE c."userId" IN (
        SELECT "userId" FROM "CartItem"
        GROUP BY "userId"
        HAVING MAX("updatedAt") <= ${cutoff}
      )`;
    if (count) this.logger.log(`Removed ${count} stale cart line(s)`);
    return count;
  }
}
