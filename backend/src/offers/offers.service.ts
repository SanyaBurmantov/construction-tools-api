import { Injectable, Logger } from '@nestjs/common';
import { IndexNowService, productPath } from '../seo/indexnow.service';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PricingService } from '../pricing/pricing.service';
import {
  ON_REQUEST_SOURCE_CODES,
  UPLOADED_SOURCE_CODES,
} from '../common/constants/catalog';
import { pickBestOffer } from './best-offer';
import { ProductMergeService } from './product-merge.service';
import { planAutoMerge } from './auto-merge-plan';
import {
  MatchConfidence,
  MatchSignal,
  compareProducts,
} from './product-matching';

/** A supplier's article, normalised like `articleKey()` in offer-split.ts. */
const ARTICLE_SQL = Prisma.raw(
  `upper(regexp_replace(coalesce(sp."sku", ''), '[^0-9A-Za-zА-Яа-яЁё]', '', 'g'))`,
);

export type DuplicateGroup = {
  signal: MatchSignal;
  confidence: MatchConfidence;
  key: string;
  products: Array<{
    id: string;
    name: string;
    slug: string;
    sku: string | null;
    barcode: string | null;
    model: string | null;
    costPrice: number | null;
    priceValue: number | null;
    brandName: string | null;
    offerCount: number;
    image: string | null;
  }>;
};

/** A live offer of an uploaded price list: in stock, its price not published. */
const ON_REQUEST_OFFER = {
  price: null,
  stock: true,
  source: { code: { in: ON_REQUEST_SOURCE_CODES } },
} satisfies Prisma.SourceProductWhereInput;

@Injectable()
export class OffersService {
  private readonly logger = new Logger(OffersService.name);

  constructor(
    private prisma: PrismaService,
    private pricing: PricingService,
    private merge: ProductMergeService,
    private indexNow: IndexNowService,
  ) {}

  /** Best available supplier cost for a product (see `pickBestOffer`). */
  async bestOfferCost(productId: string): Promise<number | null> {
    return (await this.bestOffer(productId))?.price ?? null;
  }

  private async bestOffer(productId: string) {
    const offers = await this.prisma.sourceProduct.findMany({
      where: { productId, price: { not: null, gt: 0 } },
      select: { price: true, stock: true, specifications: true },
    });
    return pickBestOffer(offers);
  }

  /**
   * Re-prices a product from its offers (`pickBestOffer`: the most expensive
   * one in stock). Called after a parser saves a SourceProduct, so the price
   * follows every supplier rather than whichever parser happened to run last.
   */
  async recomputeFromOffers(productId: string) {
    const offer = await this.bestOffer(productId);
    if (!offer) {
      // Nobody has a price for it now. It used to keep whatever price it had
      // last — on sale at a cost the supplier no longer quotes. The card stays
      // (its page keeps its place in search), without a price and out of stock.
      await this.pricing.withdrawPrice(productId);
      const onRequest = await this.hasOnRequestOffer(productId);
      await this.prisma.product.update({
        where: { id: productId },
        data: { stockStatus: onRequest ? 'in_stock' : 'out_of_stock' },
      });
      if (onRequest) await this.publishIfReady(productId, { onRequest });
      return null;
    }
    const result = await this.pricing.applyCost(productId, offer.price, {
      oldCost: offer.oldPrice,
    });
    await this.prisma.product.update({
      where: { id: productId },
      data: { stockStatus: offer.stockStatus },
    });
    await this.publishIfReady(productId);
    return result;
  }

  /**
   * «Цена по запросу»: the product is in the admin's Excel price list, whose
   * prices are never shown. Its offer has stock and no price by design, unlike
   * a parsed offer without a price, which is a supplier's gap.
   */
  private async hasOnRequestOffer(productId: string) {
    const offers = await this.prisma.sourceProduct.count({
      where: { productId, ...ON_REQUEST_OFFER },
    });
    return offers > 0;
  }

  /**
   * The automatic half of the publication rules: a product the *system* put
   * in DRAFT (just created) or HIDDEN (every offer delisted) goes on sale as
   * soon as it has a live offer and a price. Nothing an admin set is touched
   * (`statusSource = ADMIN`), and ARCHIVED never comes back on its own.
   *
   * This replaces the per-batch `publishDraftProducts()` that republished
   * everything in DRAFT — including what an admin had parked there — and is
   * what lets a product a supplier briefly 404'd return by itself.
   */
  private async publishIfReady(
    productId: string,
    { onRequest = false }: { onRequest?: boolean } = {},
  ) {
    const published = await this.prisma.product.updateMany({
      where: {
        id: productId,
        statusSource: 'SYSTEM',
        status: { in: ['DRAFT', 'HIDDEN'] },
        ...(onRequest ? {} : { priceValue: { gt: 0 } }),
      },
      data: { status: 'PUBLISHED' },
    });
    if (published.count > 0) {
      // A page that just went on sale: tell Yandex now rather than wait for
      // its robot to find it in the sitemap. Never at the cost of publishing.
      try {
        const product = await this.prisma.product.findUnique({
          where: { id: productId },
          select: { slug: true },
        });
        if (product) await this.indexNow.enqueue([productPath(product.slug)]);
      } catch {
        /* the sitemap still lists it */
      }
    }
    return published.count > 0;
  }

  /**
   * Single hook parsers call once a product and its offer are saved.
   *
   * Order matters: the offer must already exist, otherwise the price would be
   * computed from a stale set. Match keys are refreshed here too, so a product
   * becomes findable as a duplicate as soon as a supplier supplies the barcode
   * or article number that identifies it.
   */
  async onProductParsed(productId: string) {
    await this.merge.syncMatchKeys(productId);
    return this.recomputeFromOffers(productId);
  }

  /**
   * The supplier no longer serves this URL (404/410), so the offer is withdrawn.
   *
   * Leaving it in place is the expensive failure: the card keeps the dead
   * supplier's price and in-stock flag, and a customer orders something nobody
   * can ship. Clearing the price also takes the offer out of the cost
   * calculation, so the product re-prices from whoever still carries it.
   */
  async delistOffer(sourceId: string, url: string) {
    const offer = await this.prisma.sourceProduct.findUnique({
      where: { sourceId_url: { sourceId, url } },
      select: {
        id: true,
        productId: true,
        price: true,
        stock: true,
        source: { select: { code: true } },
      },
    });
    // Unknown, or already withdrawn by an earlier pass (the weekly re-check
    // of SKIPPED rows lands here again): nothing to do.
    const live =
      offer?.price != null ||
      (offer?.stock && ON_REQUEST_SOURCE_CODES.includes(offer.source.code));
    if (!offer || !live) {
      return { delisted: false, productHidden: false };
    }

    await this.prisma.sourceProduct.update({
      where: { id: offer.id },
      data: { stock: false, price: null, lastSync: new Date() },
    });

    if (!offer.productId) return { delisted: true, productHidden: false };

    const remaining = await this.prisma.sourceProduct.count({
      where: {
        productId: offer.productId,
        OR: [{ price: { gt: 0 } }, ON_REQUEST_OFFER],
      },
    });

    if (remaining > 0) {
      await this.recomputeFromOffers(offer.productId);
      return { delisted: true, productHidden: false };
    }

    // Nobody carries it any more. Hide rather than delete: reviews, order
    // history and the slug redirect all still point here. Only a status the
    // system set is changed, and it stays SYSTEM — so `publishIfReady` brings
    // the product back when a supplier lists it again. Anything an admin
    // decided (statusSource ADMIN) is left as it is.
    const product = await this.prisma.product.findUnique({
      where: { id: offer.productId },
      select: { status: true, statusSource: true },
    });
    const hideable =
      product?.statusSource === 'SYSTEM' &&
      (product.status === 'PUBLISHED' || product.status === 'DRAFT');

    await this.prisma.product.update({
      where: { id: offer.productId },
      data: {
        stockStatus: 'out_of_stock',
        ...(hideable ? { status: 'HIDDEN' as const } : {}),
      },
    });

    this.logger.warn(
      `Product ${offer.productId} has no live offers left — hidden from the storefront`,
    );
    return { delisted: true, productHidden: hideable };
  }

  /** Admin view: every offer with supplier, price and freshness. */
  /**
   * Which supplier(s) each of these products was parsed from — admin-only, and
   * the one query behind the "откуда спаршен" line on the admin screens.
   *
   * Batched on purpose: the products list, an order's items and the catalogue
   * cards all need it for many products at once, and one `IN` beats N
   * requests. Returns a plain map so the caller can look up by product id.
   */
  async adminSourcesFor(productIds: string[]) {
    if (!productIds.length) return {};

    const offers = await this.prisma.sourceProduct.findMany({
      where: { productId: { in: productIds } },
      orderBy: [{ stock: 'desc' }, { price: 'asc' }],
      select: {
        productId: true,
        url: true,
        price: true,
        currency: true,
        stock: true,
        lastSync: true,
        source: { select: { id: true, name: true, code: true } },
      },
    });
    // The Excel list's own prices, for the manager who quotes one on request.
    // Asked for apart: other suppliers' snapshots are large and unused here.
    const priceLists = await this.prisma.sourceProduct.findMany({
      where: {
        productId: { in: productIds },
        source: { code: { in: UPLOADED_SOURCE_CODES } },
      },
      select: { url: true, specifications: true },
    });
    const priceListByUrl = new Map(
      priceLists.map((offer) => [offer.url, offer.specifications]),
    );

    const byProduct: Record<
      string,
      Array<{
        sourceId: string;
        sourceName: string;
        sourceCode: string;
        url: string;
        price: number | null;
        currency: string | null;
        stock: boolean;
        lastSync: Date;
        priceList?: Prisma.JsonValue;
      }>
    > = {};

    for (const offer of offers) {
      if (!offer.productId) continue;
      (byProduct[offer.productId] ??= []).push({
        sourceId: offer.source.id,
        sourceName: offer.source.name,
        sourceCode: offer.source.code,
        url: offer.url,
        price: offer.price,
        currency: offer.currency,
        stock: offer.stock,
        lastSync: offer.lastSync,
        priceList: priceListByUrl.get(offer.url),
      });
    }

    return byProduct;
  }

  async adminOffers(productId: string) {
    const offers = await this.prisma.sourceProduct.findMany({
      where: { productId },
      orderBy: [{ stock: 'desc' }, { price: 'asc' }],
      select: {
        id: true,
        url: true,
        name: true,
        sku: true,
        price: true,
        currency: true,
        stock: true,
        lastSync: true,
        source: { select: { id: true, name: true, code: true } },
      },
    });

    // Same rule the price is computed by: in stock wins, and with nothing in
    // stock the cheapest offer of any kind is still the one priced from — it
    // used to be marked nowhere.
    const best = pickBestOffer(
      offers.map((offer) => ({ ...offer, specifications: null })),
    );
    const anyInStock = offers.some(
      (offer) => offer.stock && offer.price != null && offer.price > 0,
    );
    return {
      data: offers.map((offer) => ({
        ...offer,
        isBest:
          best != null &&
          offer.price === best.price &&
          (offer.stock || !anyInStock),
      })),
      bestCost: best?.price ?? null,
    };
  }

  /**
   * Manual merge from the admin: fold the duplicate in, then re-price, since
   * the survivor may now have a cheaper offer than it did a moment ago.
   */
  async mergeAndReprice(targetId: string, duplicateId: string) {
    const result = await this.merge.merge(targetId, duplicateId);
    await this.recomputeFromOffers(targetId);
    return result;
  }

  /**
   * Groups products that share a normalized identity key.
   *
   * Uses the stored match keys so this is three indexed group-bys rather than a
   * scan of the whole catalogue against itself.
   */
  async findDuplicates(limit = 50): Promise<DuplicateGroup[]> {
    const groups: DuplicateGroup[] = [];

    const dimensions: Array<{
      field: 'matchBarcode' | 'matchSku' | 'matchModel';
      signal: MatchSignal;
      confidence: MatchConfidence;
    }> = [
      { field: 'matchBarcode', signal: 'barcode', confidence: 'exact' },
      { field: 'matchSku', signal: 'sku', confidence: 'strong' },
      { field: 'matchModel', signal: 'model', confidence: 'likely' },
    ];

    // A product already reported under a stronger signal isn't reported again.
    const seen = new Set<string>();

    for (const dimension of dimensions) {
      if (groups.length >= limit) break;

      // A key shared by products one supplier lists under different articles
      // is a reused barcode (one EAN per th-tool.by series), not a duplicate:
      // left out here, in SQL, so thousands of them at the head of the list
      // cannot hide the real duplicates behind them.
      const column = Prisma.raw(`"${dimension.field}"`);
      const rows = await this.prisma.$queryRaw<Array<{ key: string }>>`
        SELECT p.${column} AS key FROM "Product" p
        WHERE p.${column} IS NOT NULL
        GROUP BY p.${column}
        HAVING count(*) > 1 AND NOT EXISTS (
          SELECT 1 FROM "SourceProduct" sp
          JOIN "Product" q ON q."id" = sp."productId"
          WHERE q.${column} = p.${column}
          GROUP BY sp."sourceId"
          HAVING count(DISTINCT ${ARTICLE_SQL}) FILTER (WHERE ${ARTICLE_SQL} <> '') > 1)
        ORDER BY 1
        LIMIT ${limit}`;
      for (const row of rows) {
        if (groups.length >= limit) break;
        const key = row.key;

        const products = await this.prisma.product.findMany({
          where: { [dimension.field]: key },
          select: {
            id: true,
            name: true,
            slug: true,
            sku: true,
            barcode: true,
            model: true,
            costPrice: true,
            priceValue: true,
            brand: { select: { name: true } },
            images: {
              orderBy: { order: 'asc' },
              take: 1,
              select: { url: true },
            },
            _count: { select: { sourceProducts: true } },
          },
        });

        const fresh = products.filter((product) => !seen.has(product.id));
        if (fresh.length < 2) continue;
        fresh.forEach((product) => seen.add(product.id));

        groups.push({
          signal: dimension.signal,
          confidence: dimension.confidence,
          key,
          products: fresh.map((product) => ({
            id: product.id,
            name: product.name,
            slug: product.slug,
            sku: product.sku,
            barcode: product.barcode,
            model: product.model,
            costPrice: product.costPrice,
            priceValue: product.priceValue,
            brandName: product.brand?.name ?? null,
            offerCount: product._count.sourceProducts,
            image: product.images[0]?.url ?? null,
          })),
        });
      }
    }

    return groups;
  }

  /**
   * Merges barcode and brand+sku groups by `planAutoMerge`: different
   * suppliers, one product each, and nothing that says two different items.
   * A group that does say so (titles of different kinds, prices > 3× apart)
   * is recorded as a `MergeConflict` for `/admin/duplicates` instead; one an
   * admin called «разные товары» is never touched again.
   *
   * Runs on its own (`AutoMergeCron`, hourly, `limit` merges a run) and from
   * the admin button. The keys come from SQL that already drops groups where
   * one supplier lists two of the products, so the groups no rule will ever
   * merge do not fill the batch and stall it run after run.
   */
  async autoMerge(limit = 200) {
    const startedAt = new Date();
    // «Разные товары» covers the products, not just the key it was pressed
    // on: one pair often shares a barcode *and* a brand+sku, and listing it
    // twice (2026-11-23: a Bosch drill bit at b2bit and tools.by) made a
    // dismissed pair come back under the other key.
    const dismissedRows = await this.prisma.mergeConflict.findMany({
      where: { dismissedAt: { not: null } },
      select: { signal: true, key: true, productIds: true },
    });
    const dismissed = new Set(
      dismissedRows.map((row) => `${row.signal}:${row.key}`),
    );
    const dismissedProducts = new Set(
      dismissedRows.map((row) => [...row.productIds].sort().join(',')),
    );
    const touched = new Set<string>();
    let groups = 0;
    let merged = 0;
    let skipped = 0;
    let conflicts = 0;
    let complete = true;
    const reasons: Record<string, number> = {};

    for (const [field, signal] of [
      ['matchBarcode', 'barcode'],
      ['matchSku', 'sku'],
    ] as const) {
      const column = Prisma.raw(`"${field}"`);
      const keys = await this.prisma.$queryRaw<Array<{ key: string }>>`
        SELECT p.${column} AS key FROM "Product" p
        WHERE p.${column} IS NOT NULL
        GROUP BY p.${column}
        HAVING count(*) > 1 AND NOT EXISTS (
          SELECT 1 FROM "SourceProduct" sp
          JOIN "Product" q ON q."id" = sp."productId"
          WHERE q.${column} = p.${column}
          GROUP BY sp."sourceId"
          HAVING count(DISTINCT q."id") > 1)
        ORDER BY 1
        LIMIT 20000`;

      for (const { key } of keys) {
        if (merged >= limit) {
          complete = false;
          break;
        }
        if (dismissed.has(`${signal}:${key}`)) continue;
        const rows = await this.prisma.product.findMany({
          where: { [field]: key },
          select: {
            id: true,
            name: true,
            status: true,
            statusSource: true,
            priceValue: true,
            aiLockedFields: true,
            images: { take: 1, select: { id: true } },
            sourceProducts: { select: { sourceId: true, price: true } },
          },
        });
        // A product merged earlier in this run has moved; its group is
        // re-read on the next run.
        if (rows.length < 2 || rows.some((row) => touched.has(row.id))) {
          continue;
        }
        if (
          dismissedProducts.has(
            rows
              .map((row) => row.id)
              .sort()
              .join(','),
          )
        ) {
          continue;
        }
        groups += 1;
        const plan = planAutoMerge(
          rows.map((row) => ({
            id: row.id,
            name: row.name,
            status: row.status,
            statusSource: row.statusSource,
            priceValue: row.priceValue,
            liveOffers: row.sourceProducts.filter(
              (offer) => offer.price != null && offer.price > 0,
            ).length,
            offerCount: row.sourceProducts.length,
            hasImage: row.images.length > 0,
            hasAiText: row.aiLockedFields.length > 0,
            sourceIds: [
              ...new Set(row.sourceProducts.map((offer) => offer.sourceId)),
            ],
          })),
        );
        if ('skip' in plan) {
          skipped += 1;
          reasons[plan.skip] = (reasons[plan.skip] ?? 0) + 1;
          continue;
        }
        if ('conflict' in plan) {
          conflicts += 1;
          const productIds = rows.map((row) => row.id);
          await this.prisma.mergeConflict.upsert({
            where: { signal_key: { signal, key } },
            create: {
              signal,
              key,
              reason: plan.conflict,
              productIds,
              priceRatio: plan.priceRatio,
            },
            update: {
              reason: plan.conflict,
              productIds,
              priceRatio: plan.priceRatio,
              lastSeenAt: new Date(),
            },
          });
          // Listed once: the same products under the next key are skipped.
          rows.forEach((row) => touched.add(row.id));
          continue;
        }

        for (const duplicateId of plan.duplicateIds) {
          try {
            await this.merge.merge(plan.targetId, duplicateId);
            merged += 1;
          } catch (error) {
            this.logger.error(
              `Auto-merge ${duplicateId} -> ${plan.targetId} failed: ${String(error)}`,
            );
          }
        }
        rows.forEach((row) => touched.add(row.id));
        await this.recomputeFromOffers(plan.targetId);
      }
      if (!complete) break;
    }

    // A full pass saw every live conflict: the rest were resolved some other
    // way (merged by hand, a product re-keyed or gone) and leave the list.
    if (complete) {
      await this.prisma.mergeConflict.deleteMany({
        where: { dismissedAt: null, lastSeenAt: { lt: startedAt } },
      });
    }

    if (merged || skipped || conflicts) {
      this.logger.log(
        `Auto-merge: ${merged} merged, ${conflicts} conflicts for /admin/duplicates, ${skipped} skipped ${JSON.stringify(reasons)}`,
      );
    }
    return { groups, merged, skipped, conflicts, reasons };
  }

  /**
   * Suggestions for one product, for the "is this a duplicate of…" panel.
   * Scoped to the same category to keep the candidate set small.
   */
  async suggestionsFor(productId: string, limit = 10) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      select: {
        id: true,
        name: true,
        sku: true,
        barcode: true,
        model: true,
        categoryId: true,
        brand: { select: { name: true } },
      },
    });
    if (!product) return [];

    const candidates = await this.prisma.product.findMany({
      where: { categoryId: product.categoryId, id: { not: productId } },
      select: {
        id: true,
        name: true,
        slug: true,
        sku: true,
        barcode: true,
        model: true,
        priceValue: true,
        brand: { select: { name: true } },
      },
      take: 500,
    });

    const identity = {
      id: product.id,
      name: product.name,
      brandName: product.brand?.name ?? null,
      sku: product.sku,
      barcode: product.barcode,
      model: product.model,
    };

    return candidates
      .map((candidate) => ({
        candidate,
        match: compareProducts(identity, {
          id: candidate.id,
          name: candidate.name,
          brandName: candidate.brand?.name ?? null,
          sku: candidate.sku,
          barcode: candidate.barcode,
          model: candidate.model,
        }),
      }))
      .filter((row) => row.match !== null)
      .sort((a, b) => b.match!.score - a.match!.score)
      .slice(0, limit)
      .map((row) => ({
        id: row.candidate.id,
        name: row.candidate.name,
        slug: row.candidate.slug,
        priceValue: row.candidate.priceValue,
        brandName: row.candidate.brand?.name ?? null,
        signal: row.match!.signal,
        confidence: row.match!.confidence,
        score: row.match!.score,
      }));
  }
}
