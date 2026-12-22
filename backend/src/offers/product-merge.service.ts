import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Product } from '@prisma/client';
import { specLock } from '../parser/spec-lock';
import { PrismaService } from '../prisma/prisma.service';
import { buildMatchKeys } from './product-matching';
import { repointLines, storedLines } from '../b2b/purchase-lists.service';

const MERGE_TX_OPTIONS = { maxWait: 10_000, timeout: 60_000 };

type MergeSide = Pick<
  Product,
  | 'name'
  | 'categoryId'
  | 'seoTitle'
  | 'seoDescription'
  | 'variantLine'
  | 'variantLabel'
  | 'sku'
  | 'barcode'
  | 'model'
  | 'brandId'
  | 'descriptionShort'
  | 'descriptionFull'
  | 'status'
  | 'statusSource'
  | 'pricingMode'
  | 'priceValue'
  | 'oldPrice'
  | 'priceReviewNeeded'
  | 'aiLockedFields'
  | 'lockedFields'
>;

/**
 * What the survivor keeps from the duplicate. Pure, so the rules are tested
 * without a database.
 *
 * - Identity gaps are filled: whichever supplier knew the barcode wins.
 * - Decisions are not lost with the deleted row: a hand-set MANUAL price, AI
 *   and admin field locks, a pending price review.
 * - A survivor the *system* had parked (DRAFT/HIDDEN) is published when the
 *   duplicate was on sale; an admin's status is never overridden.
 * - A field locked on the duplicate alone brings its **value** with the lock:
 *   the lock says «this text is ours», and moving only the lock put that
 *   label on the survivor's supplier text — publishing the supplier's SEO
 *   blurb as our own (audit 2026-10-30). The duplicate's `slug` lock stays
 *   behind with its URL, which becomes a redirect.
 */
const LOCKED_VALUE_FIELDS = [
  'name',
  'sku',
  'barcode',
  'model',
  'brandId',
  'categoryId',
  'descriptionShort',
  'descriptionFull',
  'seoTitle',
  'seoDescription',
] as const;
/** A carried value of these moves the page's text: lastmod and IndexNow. */
const PAGE_TEXT = new Set<string>([
  'name',
  'descriptionShort',
  'descriptionFull',
  'seoTitle',
  'seoDescription',
]);

export function mergedState(
  target: MergeSide,
  duplicate: MergeSide,
): Prisma.ProductUncheckedUpdateInput {
  const keepsManualPrice =
    target.pricingMode !== 'MANUAL' && duplicate.pricingMode === 'MANUAL';
  const targetLocks = new Set([
    ...target.lockedFields,
    ...target.aiLockedFields,
  ]);
  const carried: Record<string, unknown> = {};
  for (const field of LOCKED_VALUE_FIELDS) {
    const lockedOnDuplicate =
      duplicate.lockedFields.includes(field) ||
      duplicate.aiLockedFields.includes(field);
    if (lockedOnDuplicate && !targetLocks.has(field)) {
      carried[field] = duplicate[field];
    }
  }
  const withoutDuplicateSlug = (own: string[], theirs: string[]) => [
    ...new Set([...own, ...theirs.filter((field) => field !== 'slug')]),
  ];
  const publish =
    target.statusSource === 'SYSTEM' &&
    target.status !== 'PUBLISHED' &&
    target.status !== 'ARCHIVED' &&
    duplicate.status === 'PUBLISHED';
  return {
    sku: target.sku ?? duplicate.sku,
    barcode: target.barcode ?? duplicate.barcode,
    model: target.model ?? duplicate.model,
    brandId: target.brandId ?? duplicate.brandId,
    descriptionShort: target.descriptionShort ?? duplicate.descriptionShort,
    descriptionFull: target.descriptionFull ?? duplicate.descriptionFull,
    variantLine: target.variantLine ?? duplicate.variantLine,
    variantLabel: target.variantLabel ?? duplicate.variantLabel,
    ...carried,
    ...(Object.keys(carried).some((field) => PAGE_TEXT.has(field))
      ? { contentUpdatedAt: new Date() }
      : {}),
    aiLockedFields: withoutDuplicateSlug(
      target.aiLockedFields,
      duplicate.aiLockedFields,
    ),
    lockedFields: withoutDuplicateSlug(
      target.lockedFields,
      duplicate.lockedFields,
    ),
    priceReviewNeeded: target.priceReviewNeeded || duplicate.priceReviewNeeded,
    ...(keepsManualPrice
      ? {
          pricingMode: 'MANUAL' as const,
          priceValue: duplicate.priceValue,
          oldPrice: duplicate.oldPrice,
        }
      : {}),
    ...(publish ? { status: 'PUBLISHED' as const } : {}),
  };
}

type MergeSpec = { specificationId: string; specification: { key: string } };
type SpecSide<T> = { lockedFields: string[]; productSpecs: T[] };

/**
 * Which spec rows change hands. The survivor's own value wins, except where
 * only the duplicate's was corrected by hand (`specLock`): `mergedState`
 * carries that lock over, so its value has to come with it.
 */
export function mergedSpecs<T extends MergeSpec>(
  target: SpecSide<T>,
  duplicate: SpecSide<T>,
): { move: T[]; drop: T[] } {
  const corrected = new Set(
    duplicate.productSpecs
      .map((spec) => spec.specification.key)
      .filter(
        (key) =>
          duplicate.lockedFields.includes(specLock(key)) &&
          !target.lockedFields.includes(specLock(key)),
      ),
  );
  const drop = target.productSpecs.filter((spec) =>
    corrected.has(spec.specification.key),
  );
  const kept = new Set(
    target.productSpecs
      .filter((spec) => !drop.includes(spec))
      .map((spec) => spec.specificationId),
  );
  // `@@unique([productId, specificationId])` means moving a spec the target
  // already has would throw, so overlaps stay behind instead.
  const move = duplicate.productSpecs.filter(
    (spec) => !kept.has(spec.specificationId),
  );
  return { move, drop };
}

@Injectable()
export class ProductMergeService {
  private readonly logger = new Logger(ProductMergeService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Folds `duplicateId` into `targetId`, so one canonical card carries every
   * supplier's offer.
   *
   * Everything that hangs off the duplicate is moved first — `Review` and
   * `PriceHistory` cascade on delete, so skipping that would silently destroy
   * customer reviews. The duplicate's slug becomes a redirect rather than a
   * 404, and the whole thing runs in one transaction: a half-merged product
   * would be worse than either outcome.
   */
  async merge(targetId: string, duplicateId: string) {
    if (targetId === duplicateId) {
      throw new BadRequestException('Нельзя объединить товар с самим собой');
    }

    await this.prisma.$transaction(async (tx) => {
      // Read inside the transaction: a parse writing a spec or image to the
      // target between a read outside and the moves below made the spec move
      // hit the unique constraint and fail the whole merge.
      const [target, duplicate] = await Promise.all([
        tx.product.findUnique({
          where: { id: targetId },
          include: {
            images: true,
            productSpecs: {
              include: { specification: { select: { key: true } } },
            },
          },
        }),
        tx.product.findUnique({
          where: { id: duplicateId },
          include: {
            images: true,
            productSpecs: {
              include: { specification: { select: { key: true } } },
            },
          },
        }),
      ]);

      if (!target) throw new NotFoundException('Целевой товар не найден');
      if (!duplicate) throw new NotFoundException('Дубль не найден');

      const targetImageUrls = new Set(target.images.map((image) => image.url));

      // Images the target doesn't already have, appended after its own.
      const imagesToMove = duplicate.images.filter(
        (image) => !targetImageUrls.has(image.url),
      );
      let nextOrder = target.images.length;

      const specs = mergedSpecs(target, duplicate);

      // Offers: the whole point of the merge.
      await tx.sourceProduct.updateMany({
        where: { productId: duplicateId },
        // `merged` keeps the split (offer-split.ts) from undoing this.
        data: { productId: targetId, merged: true },
      });

      // Cascade-deleted relations — must move before the delete below.
      await tx.review.updateMany({
        where: { productId: duplicateId },
        data: { productId: targetId },
      });
      await tx.priceHistory.updateMany({
        where: { productId: duplicateId },
        data: { productId: targetId },
      });

      // Customers' stored carts, wishlists and comparisons cascade too: a
      // barcode auto-merge used to quietly remove the product from every
      // account that had it. Where the account already holds the target,
      // the two rows become one (the larger quantity, same rule as the cart
      // merge); the rest are re-pointed.
      await tx.$executeRaw`
        UPDATE "CartItem" t SET "quantity" = GREATEST(t."quantity", d."quantity")
        FROM "CartItem" d
        WHERE t."productId" = ${targetId} AND d."productId" = ${duplicateId}
          AND t."userId" = d."userId"`;
      await tx.$executeRaw`
        DELETE FROM "CartItem" d USING "CartItem" t
        WHERE d."productId" = ${duplicateId} AND t."productId" = ${targetId}
          AND t."userId" = d."userId"`;
      await tx.cartItem.updateMany({
        where: { productId: duplicateId },
        data: { productId: targetId },
      });
      await tx.$executeRaw`
        DELETE FROM "UserListItem" d USING "UserListItem" t
        WHERE d."productId" = ${duplicateId} AND t."productId" = ${targetId}
          AND t."userId" = d."userId" AND t."kind" = d."kind"`;
      await tx.userListItem.updateMany({
        where: { productId: duplicateId },
        data: { productId: targetId },
      });

      // Purchase lists keep product ids inside JSON, where no foreign key
      // re-points them: the company's monthly list showed the merged-away
      // line as «Товар удалён» and dropped it on «в корзину».
      const lists = await tx.$queryRaw<
        Array<{ id: string; items: Prisma.JsonValue }>
      >`SELECT "id", "items" FROM "PurchaseList"
        WHERE "items" @> ${JSON.stringify([{ productId: duplicateId }])}::jsonb`;
      for (const list of lists) {
        await tx.purchaseList.update({
          where: { id: list.id },
          data: {
            items: repointLines(storedLines(list.items), duplicateId, targetId),
          },
        });
      }

      // Order lines keep pointing at a real product so order history stays
      // navigable (they also carry their own name/price snapshot).
      await tx.orderItem.updateMany({
        where: { productId: duplicateId },
        data: { productId: targetId },
      });

      for (const image of imagesToMove) {
        await tx.productImage.update({
          where: { id: image.id },
          data: { productId: targetId, order: nextOrder },
        });
        nextOrder += 1;
      }
      await tx.productImage.deleteMany({ where: { productId: duplicateId } });

      await tx.productSpecification.deleteMany({
        where: { id: { in: specs.drop.map((spec) => spec.id) } },
      });
      for (const spec of specs.move) {
        await tx.productSpecification.update({
          where: { id: spec.id },
          data: { productId: targetId },
        });
      }
      await tx.productSpecification.deleteMany({
        where: { productId: duplicateId },
      });

      // Redirects pointing at the duplicate must follow it, or they'd break.
      await tx.productRedirect.updateMany({
        where: { productId: duplicateId },
        data: { productId: targetId },
      });
      await tx.productRedirect.upsert({
        where: { slug: duplicate.slug },
        update: { productId: targetId },
        create: { slug: duplicate.slug, productId: targetId },
      });

      await tx.product.delete({ where: { id: duplicateId } });

      await tx.product.update({
        where: { id: targetId },
        data: mergedState(target, duplicate),
      });
    }, MERGE_TX_OPTIONS);

    // Rating and match keys depend on the merged-in rows, so they're rebuilt
    // after the transaction commits.
    await this.syncRating(targetId);
    await this.syncMatchKeys(targetId);

    this.logger.log(`Merged product ${duplicateId} into ${targetId}`);
    return { ok: true, targetId };
  }

  /** Recomputes the denormalized review aggregate after reviews moved. */
  private async syncRating(productId: string) {
    const grouped = await this.prisma.review.groupBy({
      by: ['rating'],
      where: { productId, status: 'APPROVED' },
      _count: { rating: true },
    });

    let count = 0;
    let sum = 0;
    for (const row of grouped) {
      count += row._count.rating;
      sum += row.rating * row._count.rating;
    }

    await this.prisma.product.update({
      where: { id: productId },
      data: {
        ratingAvg: count ? Math.round((sum / count) * 10) / 10 : null,
        ratingCount: count,
      },
    });
  }

  /** Rebuilds the dedup keys from the product's current identity fields. */
  async syncMatchKeys(productId: string) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      select: {
        id: true,
        name: true,
        sku: true,
        barcode: true,
        model: true,
        brand: { select: { name: true } },
      },
    });
    if (!product) return;

    const keys = buildMatchKeys({
      id: product.id,
      name: product.name,
      brandName: product.brand?.name ?? null,
      sku: product.sku,
      barcode: product.barcode,
      model: product.model,
    });

    await this.prisma.product.update({ where: { id: productId }, data: keys });
  }

  /** Backfill for products created before match keys existed. */
  async rebuildAllMatchKeys() {
    let cursor: string | undefined;
    let processed = 0;

    for (;;) {
      const batch = await this.prisma.product.findMany({
        select: {
          id: true,
          name: true,
          sku: true,
          barcode: true,
          model: true,
          brand: { select: { name: true } },
        },
        orderBy: { id: 'asc' },
        take: 500,
        ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
      });
      if (!batch.length) break;

      for (const product of batch) {
        const keys = buildMatchKeys({
          id: product.id,
          name: product.name,
          brandName: product.brand?.name ?? null,
          sku: product.sku,
          barcode: product.barcode,
          model: product.model,
        });
        await this.prisma.product.update({
          where: { id: product.id },
          data: keys,
        });
        processed += 1;
      }

      cursor = batch[batch.length - 1].id;
    }

    return { processed };
  }
}
