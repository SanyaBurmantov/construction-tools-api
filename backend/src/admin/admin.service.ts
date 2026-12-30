import { assertSeoChanges, forbiddenSeoChanges, SeoEntity } from './seo-access';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AiEntity, OrderStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { rekeyCategory } from '../categories/category-path-alias';
import { ProductMergeService } from '../offers/product-merge.service';
import { PricingService } from '../pricing/pricing.service';
import { ParserJobRequestService } from '../parser/parser-job-request.service';
import { SupplierQueueParser } from '../parser/supplier-queue-parser';
import { QueueSourceCode } from '../parser/queue-table';
import {
  countProducts,
  fromSource,
  NO_IMAGES,
  PUBLISHED,
} from './product-gaps';
import { AdminCreateBrandDto } from './dto/admin-create-brand.dto';
import { AdminCreateCategoryDto } from './dto/admin-create-category.dto';
import { AdminCreateProductDto } from './dto/admin-create-product.dto';
import { AdminUpdateProductDto } from './dto/admin-update-product.dto';
import { AdminAiFieldsDto } from './dto/admin-ai-fields.dto';
import { AI_FIELDS, isKnownField } from '../ai/ai-fields';
import { AdminProductQueryDto } from './dto/admin-product-query.dto';
import { ThToolsParserService } from '../parser/sites/th-tools-source.parser';
import { DukonParserService } from '../parser/sites/dukon.parser';
import { ToolsByParserService } from '../parser/sites/tools-by-source.parser';
import { B2bitParserService } from '../parser/sites/b2bit-source.parser';
import { AdminUpdateBrandDto } from './dto/admin-update-brand.dto';
import { AdminUpdateCategoryDto } from './dto/admin-update-category.dto';
import { AdminSitemapQueryDto } from './dto/admin-sitemap-query.dto';
import { ParserLogService } from '../parser/parser-log.service';
import { ParserRuntimeStatusService } from '../parser/parser-runtime-status.service';
import { AdminImportSourceProductDto } from './dto/admin-import-source-product.dto';
import { redirectOldSlug } from '../products/product-slug';
import {
  IndexNowService,
  categoryPath,
  productPath,
} from '../seo/indexnow.service';
import { definedOnly } from '../common/utils/defined-only';
import { PARSER_SOURCES } from '../parser/parser-settings.service';
import { UPSELL_LABELS, type UpsellSource } from '../orders/upsell-source';

/**
 * A button press waits for its batch inside one HTTP request, so it is capped
 * well below a cron batch — and an unvalidated `limit` from the body could ask
 * for thousands of URLs.
 */
const MAX_MANUAL_BATCH = 50;
const manualBatch = (limit: unknown) => {
  const value = Math.trunc(Number(limit));
  return Number.isFinite(value) && value > 0
    ? Math.min(value, MAX_MANUAL_BATCH)
    : 25;
};

/**
 * Product fields a parse also writes. An admin edit to any of them locks it
 * against the re-parse (`Product.lockedFields`).
 */
const PARSER_OWNED_FIELDS = [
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

/** A form value against the stored one; a blank and `null` are the same. */
function differs(value: unknown, stored: unknown) {
  const norm = (v: unknown) =>
    v === undefined || v === ''
      ? null
      : typeof v === 'string'
        ? v.trim() || null
        : v;
  return norm(value) !== norm(stored);
}

/** The page's own text: a change moves `contentUpdatedAt` (sitemap lastmod). */
const PAGE_TEXT_FIELDS = [
  'name',
  'descriptionShort',
  'descriptionFull',
  'seoTitle',
  'seoDescription',
] as const;

/**
 * The size switch (relations/variants.ts): a change moves `contentUpdatedAt`
 * too, so the relations worker re-reads the card within a tick.
 */
const VARIANT_FIELDS = ['variantLine', 'variantLabel'] as const;

/** Same budget CategoryMergeService gives a subtree rewrite. */
const CATEGORY_TX_OPTIONS = { maxWait: 10_000, timeout: 120_000 };

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly thToolsParserService: ThToolsParserService,
    private readonly dukonParserService: DukonParserService,
    private readonly toolsByParserService: ToolsByParserService,
    private readonly b2bitParserService: B2bitParserService,
    private readonly parserLogService: ParserLogService,
    private readonly runtimeStatus: ParserRuntimeStatusService,
    private readonly pricing: PricingService,
    private readonly jobRequests: ParserJobRequestService,
    private readonly indexNow: IndexNowService,
    private readonly merges: ProductMergeService,
  ) {}

  /** See AdminController.getInbox(). */
  async getInbox() {
    const [newOrders, newLeads, lastOrder, lastLead, mail] = await Promise.all([
      this.prisma.order.count({ where: { status: 'NEW' } }),
      this.prisma.lead.count({ where: { status: 'NEW' } }),
      this.prisma.order.findFirst({
        orderBy: { number: 'desc' },
        select: {
          id: true,
          number: true,
          customerName: true,
          payerName: true,
          total: true,
          currency: true,
        },
      }),
      this.prisma.lead.findFirst({
        orderBy: { number: 'desc' },
        select: {
          id: true,
          number: true,
          kind: true,
          companyName: true,
          contactName: true,
          phone: true,
        },
      }),
      this.prisma.mailbox.aggregate({ _sum: { unseen: true } }),
    ]);
    return {
      newOrders,
      newLeads,
      lastOrder,
      lastLead,
      unseenMail: mail._sum.unseen ?? 0,
    };
  }

  async getStats() {
    // Revenue counts only orders that weren't cancelled.
    const revenueWhere = { status: { not: OrderStatus.CANCELLED } } as const;
    const since = new Date();
    since.setDate(since.getDate() - 13);
    since.setHours(0, 0, 0, 0);

    const [
      products,
      publishedProducts,
      categories,
      brands,
      sources,
      queuedSitemaps,
      orders,
      newOrders,
      pendingReviews,
      activePromoCodes,
      priceReviewNeeded,
      productsWithoutImages,
      users,
      admins,
      revenue,
      ordersByStatus,
      recentOrders,
      dailyOrders,
      topProducts,
      recentErrors,
      newLeads,
      mergeConflicts,
    ] = await Promise.all([
      this.prisma.product.count(),
      this.prisma.product.count({ where: { status: 'PUBLISHED' } }),
      this.prisma.category.count(),
      this.prisma.brand.count(),
      this.prisma.source.count(),
      this.prisma.sitemapsThTools.count({ where: { isVisited: false } }),
      this.prisma.order.count(),
      this.prisma.order.count({ where: { status: 'NEW' } }),
      this.prisma.review.count({ where: { status: 'PENDING' } }),
      this.prisma.promoCode.count({ where: { isActive: true } }),
      this.prisma.product.count({ where: { priceReviewNeeded: true } }),
      // The single biggest driver of "this shop looks cheap": a grid of grey
      // boxes where product photos should be.
      countProducts(this.prisma, PUBLISHED, NO_IMAGES),
      this.prisma.user.count(),
      this.prisma.user.count({ where: { role: 'ADMIN', isActive: true } }),
      this.prisma.order.aggregate({
        where: revenueWhere,
        _sum: { total: true },
        _avg: { total: true },
      }),
      this.prisma.order.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
      this.prisma.order.findMany({
        take: 8,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          number: true,
          status: true,
          customerName: true,
          total: true,
          currency: true,
          createdAt: true,
        },
      }),
      this.prisma.order.findMany({
        where: { ...revenueWhere, createdAt: { gte: since } },
        select: { createdAt: true, total: true },
      }),
      this.prisma.orderItem.groupBy({
        by: ['productId', 'productName', 'productSlug'],
        where: { productId: { not: null } },
        _sum: { quantity: true, lineTotal: true },
        orderBy: { _sum: { quantity: 'desc' } },
        take: 8,
      }),
      // Drives the «Ошибки» badge in the admin sidebar: server errors of the
      // last day. Indexed on (statusCode, createdAt), so it is a cheap count
      // even when something is failing in a loop.
      this.prisma.errorLog.count({
        where: {
          statusCode: { gte: 500 },
          lastSeenAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
        },
      }),
      this.prisma.lead.count({ where: { status: 'NEW' } }),
      // «Дубли» badge: groups the auto-merge left for a human.
      this.prisma.mergeConflict.count({ where: { dismissedAt: null } }),
    ]);

    // Bucket the last 14 days client-side; the row count here is small and it
    // keeps empty days in the series so the chart doesn't skip gaps.
    const buckets = new Map<string, { orders: number; revenue: number }>();
    for (let i = 0; i < 14; i += 1) {
      const day = new Date(since);
      day.setDate(since.getDate() + i);
      buckets.set(day.toISOString().slice(0, 10), { orders: 0, revenue: 0 });
    }
    for (const order of dailyOrders) {
      const key = order.createdAt.toISOString().slice(0, 10);
      const bucket = buckets.get(key);
      if (bucket) {
        bucket.orders += 1;
        bucket.revenue = Math.round((bucket.revenue + order.total) * 100) / 100;
      }
    }

    return {
      products,
      publishedProducts,
      categories,
      brands,
      sources,
      queuedSitemaps,
      orders,
      newOrders,
      pendingReviews,
      activePromoCodes,
      priceReviewNeeded,
      productsWithoutImages,
      users,
      admins,
      recentErrors,
      newLeads,
      mergeConflicts,
      revenueTotal: Math.round((revenue._sum.total ?? 0) * 100) / 100,
      averageOrder: Math.round((revenue._avg.total ?? 0) * 100) / 100,
      ordersByStatus: Object.fromEntries(
        ordersByStatus.map((row) => [row.status, row._count._all]),
      ),
      recentOrders,
      salesSeries: [...buckets.entries()].map(([date, value]) => ({
        date,
        ...value,
      })),
      topProducts: topProducts.map((row) => ({
        productId: row.productId,
        name: row.productName,
        slug: row.productSlug,
        quantity: row._sum.quantity ?? 0,
        revenue: Math.round((row._sum.lineTotal ?? 0) * 100) / 100,
      })),
      bySource: await this.salesBySource(),
      upsell: await this.upsellBySource(),
    };
  }

  /**
   * What the recommendation blocks sold over the last 90 days: lines, orders
   * and revenue per block (`OrderItem.upsellSource`), cancelled orders left
   * out — the answer to «do the upsell blocks pay».
   */
  private async upsellBySource() {
    const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
    const where = {
      order: {
        createdAt: { gte: since },
        status: { not: OrderStatus.CANCELLED },
      },
    };
    const [lines, total] = await Promise.all([
      this.prisma.orderItem.groupBy({
        by: ['upsellSource'],
        where: { ...where, upsellSource: { not: null } },
        _count: { _all: true },
        _sum: { lineTotal: true },
      }),
      this.prisma.orderItem.aggregate({ where, _sum: { lineTotal: true } }),
    ]);
    const orders = await Promise.all(
      lines.map((line) =>
        this.prisma.orderItem
          .findMany({
            where: { ...where, upsellSource: line.upsellSource },
            distinct: ['orderId'],
            select: { orderId: true },
          })
          .then((rows) => rows.length),
      ),
    );
    const revenue = (value: number | null | undefined) =>
      Math.round((value ?? 0) * 100) / 100;
    return {
      totalRevenue: revenue(total._sum.lineTotal),
      sources: lines
        .map((line, index) => ({
          source: line.upsellSource!,
          label:
            UPSELL_LABELS[line.upsellSource as UpsellSource] ??
            line.upsellSource!,
          lines: line._count._all,
          orders: orders[index],
          revenue: revenue(line._sum.lineTotal),
        }))
        .sort((a, b) => b.revenue - a.revenue),
    };
  }

  /**
   * Orders and leads per traffic source over the last 90 days — the answer
   * to «what does the site actually bring». Cancelled orders are left out;
   * rows recorded before attribution existed show as «не записан».
   */
  private async salesBySource() {
    const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
    const [orders, leads] = await Promise.all([
      this.prisma.order.groupBy({
        by: ['trafficSource'],
        where: {
          createdAt: { gte: since },
          status: { not: OrderStatus.CANCELLED },
        },
        _count: { _all: true },
        _sum: { total: true },
      }),
      this.prisma.lead.groupBy({
        by: ['trafficSource'],
        where: { createdAt: { gte: since } },
        _count: { _all: true },
      }),
    ]);
    const rows = new Map<
      string,
      { source: string; orders: number; revenue: number; leads: number }
    >();
    const row = (source: string | null) => {
      const key = source ?? 'не записан';
      const existing = rows.get(key) ?? {
        source: key,
        orders: 0,
        revenue: 0,
        leads: 0,
      };
      rows.set(key, existing);
      return existing;
    };
    for (const o of orders) {
      const r = row(o.trafficSource);
      r.orders = o._count._all;
      r.revenue = Math.round((o._sum.total ?? 0) * 100) / 100;
    }
    for (const l of leads) row(l.trafficSource).leads = l._count._all;
    return [...rows.values()].sort(
      (a, b) =>
        b.revenue - a.revenue || b.orders - a.orders || b.leads - a.leads,
    );
  }

  /** One product as the list shows it, read fresh when the editor opens. */
  async getProduct(id: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: {
        brand: true,
        category: true,
        sourceProducts: { include: { source: true } },
      },
    });
    if (!product) throw new NotFoundException('Товар не найден');
    return product;
  }

  async getProducts(query: AdminProductQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 25;
    const skip = (page - 1) * limit;
    const where = {
      ...(query.search
        ? { name: { contains: query.search, mode: 'insensitive' as const } }
        : {}),
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.brandId ? { brandId: query.brandId } : {}),
      ...(query.status ? { status: query.status } : {}),
    };
    const sortBy =
      query.sortBy === 'created'
        ? 'createdAt'
        : query.sortBy === 'updated'
          ? 'updatedAt'
          : query.sortBy || 'name';

    const [data, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        orderBy: { [sortBy]: query.sortOrder || 'asc' },
        skip,
        take: limit,
        include: {
          brand: true,
          category: true,
          sourceProducts: { include: { source: true } },
          // First photo only: the storefront screen's product picker shows it.
          images: { orderBy: { order: 'asc' }, take: 1 },
        },
      }),
      this.prisma.product.count({ where }),
    ]);

    return {
      data,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * A product made by hand is the admin's from the start: its status is
   * ADMIN (no automation publishes or hides it) and a price typed in is a
   * MANUAL price, which no parse overwrites.
   */
  async createProduct(dto: AdminCreateProductDto) {
    const slug = dto.slug.trim();
    await this.ensureProductSlugFree(slug);
    const product = await this.prisma.product.create({
      data: {
        name: dto.name.trim(),
        slug,
        categoryId: dto.categoryId,
        brandId: dto.brandId || null,
        priceValue: dto.priceValue,
        oldPrice: dto.oldPrice ?? null,
        costPrice: dto.costPrice ?? null,
        pricingMode:
          dto.pricingMode ?? (dto.priceValue != null ? 'MANUAL' : 'AUTO'),
        stockStatus: dto.stockStatus || 'in_stock',
        stockQuantity: dto.stockQuantity ?? null,
        status: dto.status || 'PUBLISHED',
        statusSource: 'ADMIN',
        descriptionShort: dto.descriptionShort || null,
        descriptionFull: dto.descriptionFull || null,
        sku: dto.sku || null,
        model: dto.model || null,
        priceCurrency: dto.priceCurrency || 'BYN',
        seoTitle: dto.seoTitle || dto.name,
        seoDescription: dto.seoDescription || dto.descriptionShort || dto.name,
        variantLine: dto.variantLine || null,
        variantLabel: dto.variantLabel || null,
        // The storefront shows only SEO text marked as ours.
        lockedFields: (['seoTitle', 'seoDescription'] as const).filter(
          (field) => dto[field],
        ),
      },
    });
    await this.merges.syncMatchKeys(product.id);
    return product;
  }

  /**
   * Three rules make this more than a `product.update`:
   *
   * - **Corrected fields stay corrected.** Every field an admin edits that a
   *   parser also writes joins `lockedFields`, which the re-parse skips —
   *   the daily refresh used to put the supplier's name or category back.
   * - **A typed price is a MANUAL price** (unless the request says AUTO), and
   *   the change goes to PriceHistory. Writing `priceValue` on an AUTO
   *   product was silently undone by the next parse. Switching back to AUTO
   *   re-prices from the cost through PricingService.
   * - **A status set here is the admin's** (`statusSource = ADMIN`): the
   *   automatic publish/hide rules leave it alone. A renamed slug leaves a
   *   ProductRedirect behind so indexed URLs keep working.
   */
  /**
   * Refuses an SEO specialist's change to a field outside its part
   * (`seo-access.ts`): a price, a status, a category, the tree…
   */
  async assertSeoEdit(entity: SeoEntity, id: string, dto: object) {
    const current =
      entity === 'product'
        ? await this.ensureProductExists(id)
        : entity === 'category'
          ? await this.ensureCategoryExists(id)
          : await this.ensureBrandExists(id);
    assertSeoChanges(forbiddenSeoChanges(entity, dto, current, differs));
  }

  async updateProduct(id: string, dto: AdminUpdateProductDto) {
    const current = await this.ensureProductExists(id);
    const data: Prisma.ProductUncheckedUpdateInput = this.productData(dto);

    const slug = dto.slug?.trim();
    const slugChanged = slug !== undefined && slug !== current.slug;
    if (slugChanged) await this.ensureProductSlugFree(slug, id);

    // Only what the admin actually changed. The product form sends every
    // field on every save, so «sent» used to lock the name, the category and
    // every description against the supplier's updates the first time anyone
    // fixed a price — and made the supplier's SEO text count as ours.
    const sent = dto as Record<string, unknown>;
    const stored = current as Record<string, unknown>;
    const locked: string[] = PARSER_OWNED_FIELDS.filter(
      (field) =>
        sent[field] !== undefined && differs(sent[field], stored[field]),
    );
    // A URL set by hand is final: an AI rename must not move it again.
    if (slugChanged) locked.push('slug');
    if (locked.length) {
      data.lockedFields = [...new Set([...current.lockedFields, ...locked])];
    }
    // Only a status the admin actually changed becomes theirs. The form sends
    // the current one on every save, and fixing a name used to take the
    // product away from the automation for good: a SYSTEM-hidden product
    // never came back on sale, a delisted one was never hidden again.
    if (dto.status !== undefined && dto.status !== current.status) {
      data.statusSource = 'ADMIN';
    }

    // The page text changed: the sitemap's lastmod moves and Yandex is told.
    const textChanged =
      slugChanged ||
      [...PAGE_TEXT_FIELDS, ...VARIANT_FIELDS].some(
        (field) =>
          sent[field] !== undefined && differs(sent[field], stored[field]),
      );
    if (textChanged) data.contentUpdatedAt = new Date();
    // Saving the card from the form (it always carries the name) is the
    // admin's answer to a supplier rename; a one-field PATCH (a status toggle
    // in the list) is not a review of it.
    if (dto.name !== undefined) {
      data.supplierNameChange = Prisma.DbNull;
      data.supplierNameChangedAt = null;
    }

    // A value equal to the stored one is not a change: the price form used to
    // send everything, so «sent» re-priced products nobody had touched.
    const priceTouched =
      (dto.priceValue !== undefined &&
        differs(dto.priceValue, current.priceValue)) ||
      (dto.oldPrice !== undefined && differs(dto.oldPrice, current.oldPrice));
    const modeChanged =
      dto.pricingMode !== undefined && dto.pricingMode !== current.pricingMode;
    const costChanged =
      dto.costPrice !== undefined && differs(dto.costPrice, current.costPrice);
    const mode = dto.pricingMode ?? (priceTouched ? 'MANUAL' : undefined);
    if (mode) data.pricingMode = mode;
    if (mode === 'AUTO') {
      // The engine owns the price again; a typed value would be overwritten
      // on the next parse anyway, so it is not written at all.
      delete data.priceValue;
      delete data.oldPrice;
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.product.update({ where: { id }, data });
      if (slugChanged) {
        await redirectOldSlug(tx, id, current.slug, slug);
      }
      if (
        (data.priceValue !== undefined &&
          row.priceValue !== current.priceValue) ||
        (data.costPrice !== undefined && row.costPrice !== current.costPrice)
      ) {
        await tx.priceHistory.create({
          data: {
            productId: id,
            costPrice: row.costPrice,
            oldPrice: current.priceValue,
            newPrice: row.priceValue,
            reason: 'manual',
          },
        });
      }
      return row;
    });

    // The hourly auto-merge groups by these keys: with the old ones a card
    // whose wrong SKU was just corrected still merged into another product.
    if (
      updated.sku !== current.sku ||
      updated.model !== current.model ||
      updated.brandId !== current.brandId
    ) {
      await this.merges.syncMatchKeys(id);
    }

    if (textChanged) {
      await this.indexNow.enqueue([
        productPath(updated.slug),
        slugChanged ? productPath(current.slug) : null,
      ]);
    }

    // Re-priced only when what the price is derived from changed. Every save
    // used to run the engine — over a cost the form had loaded minutes
    // earlier, clearing a pending spike review on the way (audit 2026-10-30).
    if (
      mode === 'AUTO' &&
      (modeChanged || costChanged) &&
      updated.costPrice != null
    ) {
      await this.pricing.applyCost(id, updated.costPrice, {
        preserveOldPrice: true,
      });
      return this.prisma.product.findUnique({ where: { id } });
    }
    return updated;
  }

  /**
   * Archive, not delete. A hard delete cascaded away the product's customer
   * reviews and price history, and the next parse recreated the product as
   * new anyway (its offer pointed nowhere). ARCHIVED with an ADMIN status
   * hides it everywhere and no automation brings it back; the URL 404s like
   * any unpublished product, and an admin can restore it by status.
   */
  /**
   * Marks text fields as **written by an AI** (`Product.aiLockedFields`) —
   * what the admin shows as «изменено ИИ».
   *
   * Until now only the AI runner wrote that array, so text an agent had
   * written over the admin API (the `/traffic-polish` and
   * `/claude-edit-products` runs) could be marked only with a script inside
   * the container over SSH; from a box whose IP is blocked there was no way
   * at all. The mark is not cosmetic: the plans' «Карточек с ИИ-текстами»
   * counts it, the assistant's autopilot and the «ИИ не писал поле» filter
   * skip such a field (so DeepSeek does not rewrite an agent's text), and a
   * re-parse keeps its hands off it as off any AI field.
   *
   * The caller names the fields it wrote: marking the supplier's own text as
   * ours would quietly take it out of every AI task. A field that is empty on
   * the product is skipped — nothing was written there. Only the text fields
   * an AI task may write are allowed (`ai/ai-fields.ts`), never identity;
   * `slug` is left out on purpose — it means "the URL is ours" and is set by
   * the rename that moved it, not by hand. The text itself is not touched, so
   * `contentUpdatedAt` stays as it was and nothing is re-sent to IndexNow.
   */
  async markAiFields(dto: AdminAiFieldsDto) {
    const unknown = dto.fields.filter(
      (field) => !isKnownField(AiEntity.PRODUCT, field),
    );
    if (unknown.length) {
      throw new BadRequestException(
        `ИИ не пишет поля: ${unknown.join(', ')}. Можно: ${AI_FIELDS[
          AiEntity.PRODUCT
        ]
          .map((field) => field.key)
          .join(', ')}`,
      );
    }

    const products = await this.prisma.product.findMany({
      where: { id: { in: dto.ids } },
      select: {
        id: true,
        aiLockedFields: true,
        name: true,
        descriptionShort: true,
        descriptionFull: true,
        seoTitle: true,
        seoDescription: true,
      },
    });
    const missing = dto.ids.filter(
      (id) => !products.some((product) => product.id === id),
    );
    if (missing.length) {
      throw new NotFoundException(`Товары не найдены: ${missing.join(', ')}`);
    }

    const result: Array<{ id: string; fields: string[] }> = [];
    for (const product of products) {
      const row = product as unknown as Record<string, unknown>;
      // Nothing was written into an empty field, so there is nothing to mark.
      const fields = dto.remove
        ? dto.fields
        : dto.fields.filter((field) => {
            const value = row[field];
            return typeof value === 'string' && value.trim() !== '';
          });
      const before = product.aiLockedFields;
      const after = dto.remove
        ? before.filter((field) => !fields.includes(field))
        : [...new Set([...before, ...fields])];
      if (after.length !== before.length) {
        await this.prisma.product.update({
          where: { id: product.id },
          data: { aiLockedFields: after },
        });
      }
      result.push({ id: product.id, fields: after });
    }
    return {
      ok: true,
      marked: result.length,
      removed: Boolean(dto.remove),
      products: result,
    };
  }

  async deleteProduct(id: string) {
    await this.ensureProductExists(id);
    await this.prisma.product.update({
      where: { id },
      data: { status: 'ARCHIVED', statusSource: 'ADMIN' },
    });
    return { ok: true, archived: true };
  }

  /** Product slugs are public URLs, unique across products and redirects. */
  private async ensureProductSlugFree(slug: string, exceptId?: string) {
    if (!slug) throw new BadRequestException('Slug не может быть пустым');
    const [taken, redirect] = await Promise.all([
      this.prisma.product.findUnique({
        where: { slug },
        select: { id: true, name: true },
      }),
      this.prisma.productRedirect.findUnique({
        where: { slug },
        select: { productId: true },
      }),
    ]);
    if (taken && taken.id !== exceptId) {
      throw new ConflictException(
        `Slug «${slug}» уже занят товаром «${taken.name}»`,
      );
    }
    if (redirect && redirect.productId !== exceptId) {
      throw new ConflictException(
        `Slug «${slug}» — старый адрес другого товара`,
      );
    }
  }

  getSources() {
    return this.prisma.source.findMany({ orderBy: { name: 'asc' } });
  }

  async importSourceProduct(dto: AdminImportSourceProductDto) {
    const parser = await this.resolveSourceParser(dto);

    const product = parser.isDukon
      ? await this.dukonParserService.parseProductUrl(dto.url)
      : parser.isToolsBy
        ? await this.toolsByParserService.parseProductUrl(dto.url)
        : parser.isB2bit
          ? await this.b2bitParserService.parseProductUrl(dto.url)
          : await this.thToolsParserService.parseProductUrl(dto.url);

    return { ok: true, product };
  }

  async previewSourceProduct(dto: AdminImportSourceProductDto) {
    const parser = await this.resolveSourceParser(dto);

    const parsed = parser.isDukon
      ? await this.dukonParserService.previewProductUrl(dto.url)
      : parser.isToolsBy
        ? await this.toolsByParserService.previewProductUrl(dto.url)
        : parser.isB2bit
          ? await this.b2bitParserService.previewProductUrl(dto.url)
          : await this.thToolsParserService.previewProductUrl(dto.url);

    return { ok: true, dryRun: true, parsed };
  }

  async getParserRuntimeStatus() {
    return this.runtimeStatus.getAll();
  }

  async getParserHealth() {
    return this.runtimeStatus.getHealth();
  }

  async getParserRuns(key?: string, limit?: number) {
    return this.runtimeStatus.getRuns(key, limit);
  }

  async getSupplierCatalogSummary() {
    const sources = await this.prisma.source.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, name: true, code: true },
    });

    return Promise.all(
      sources.map(async (source) => {
        const where = { sourceProducts: { some: { sourceId: source.id } } };
        const [
          total,
          published,
          draft,
          hidden,
          archived,
          withoutPrice,
          withoutImages,
          withoutSku,
        ] = await Promise.all([
          this.prisma.product.count({ where }),
          this.prisma.product.count({
            where: { ...where, status: 'PUBLISHED' },
          }),
          this.prisma.product.count({ where: { ...where, status: 'DRAFT' } }),
          this.prisma.product.count({ where: { ...where, status: 'HIDDEN' } }),
          this.prisma.product.count({
            where: { ...where, status: 'ARCHIVED' },
          }),
          this.prisma.product.count({
            where: { ...where, OR: [{ priceValue: null }, { priceValue: 0 }] },
          }),
          countProducts(this.prisma, fromSource(source.id), NO_IMAGES),
          this.prisma.product.count({
            where: { ...where, OR: [{ sku: null }, { sku: '' }] },
          }),
        ]);

        return {
          source,
          total,
          published,
          draft,
          hidden,
          archived,
          withoutPrice,
          withoutImages,
          withoutSku,
        };
      }),
    );
  }

  /* ------------------------------------------------- supplier queues ---- */

  /**
   * The supplier parser behind a queue. One lookup instead of four copies of
   * every queue method — the routes stay per supplier, the code does not.
   */
  private queueParser(code: QueueSourceCode): SupplierQueueParser {
    switch (code) {
      case 'th-tools':
        return this.thToolsParserService;
      case 'dukon':
        return this.dukonParserService;
      case 'tools-by':
        return this.toolsByParserService;
      case 'b2bit':
        return this.b2bitParserService;
    }
  }

  queueStats(code: QueueSourceCode) {
    return this.queueParser(code).getQueueStats();
  }

  /** `isVisited` is the old filter of the th-tools screen; status wins. */
  queueRows(code: QueueSourceCode, query: AdminSitemapQueryDto) {
    const status =
      query.status ??
      (query.isVisited === undefined
        ? undefined
        : query.isVisited
          ? 'DONE'
          : 'PENDING');
    return this.queueParser(code).getSitemaps({ ...query, status });
  }

  /**
   * Discovery for one supplier (sitemap, or a catalogue crawl where there is
   * none), under the same per-source lock as the cron jobs.
   */
  async refreshQueue(code: QueueSourceCode) {
    // Run by the worker; this request waits for it (see ParserJobRequestService).
    await this.jobRequests.runAndWait(code, 'refresh');
    return this.queueParser(code).getQueueStats();
  }

  async processQueue(code: QueueSourceCode, limit: unknown) {
    await this.jobRequests.runAndWait(code, 'process', {
      limit: manualBatch(limit),
    });
    return this.queueParser(code).getQueueStats();
  }

  retryQueueRow(code: QueueSourceCode, id: string) {
    return this.queueParser(code).retrySitemap(id);
  }

  retryQueueProblems(code: QueueSourceCode) {
    return this.queueParser(code).retryProblemSitemaps();
  }

  getBrands() {
    return this.prisma.brand.findMany({ orderBy: { name: 'asc' } });
  }

  createBrand(dto: AdminCreateBrandDto) {
    return this.prisma.brand.create({
      data: {
        ...dto,
        seoTitle: dto.seoTitle?.trim() || dto.name,
        seoDescription:
          dto.seoDescription?.trim() || dto.description || dto.name,
      },
    });
  }

  /**
   * Only what was sent changes. The SEO pair used to be overwritten with the
   * name and the description on every save, so a typed brand title never
   * reached the page.
   */
  async updateBrand(id: string, dto: AdminUpdateBrandDto) {
    const current = await this.ensureBrandExists(id);
    const sent = definedOnly(dto);
    const name = sent.name ?? current.name;

    return this.prisma.brand.update({
      where: { id },
      data: {
        ...sent,
        // Both columns are NOT NULL: a blank falls back as on create.
        ...(sent.seoTitle !== undefined
          ? { seoTitle: sent.seoTitle?.trim() || name }
          : {}),
        ...(sent.seoDescription !== undefined
          ? {
              seoDescription:
                sent.seoDescription?.trim() ||
                (sent.description ?? current.description) ||
                name,
            }
          : {}),
      },
    });
  }

  async deleteBrand(id: string) {
    await this.ensureBrandExists(id);
    // A BRAND pricing rule whose brand is gone never matches again and keeps
    // showing in the rules list as if it worked.
    const rules = await this.prisma.pricingRule.count({
      where: { brandId: id },
    });
    if (rules) {
      throw new BadRequestException(
        `К бренду привязано правил наценки: ${rules}. Удалите их или объедините бренд с другим.`,
      );
    }
    await this.prisma.$transaction([
      this.prisma.product.updateMany({
        where: { brandId: id },
        data: { brandId: null },
      }),
      this.prisma.brand.delete({ where: { id } }),
    ]);
    return { ok: true };
  }

  async mergeBrand(id: string, targetBrandId: string) {
    if (id === targetBrandId) {
      throw new BadRequestException('Cannot merge brand into itself');
    }

    await this.ensureBrandExists(id);
    await this.ensureBrandExists(targetBrandId);

    return this.prisma.$transaction(async (tx) => {
      const source = await tx.brand.findUniqueOrThrow({
        where: { id },
        select: { slug: true },
      });
      const updated = await tx.product.updateMany({
        where: { brandId: id },
        data: { brandId: targetBrandId },
      });
      await tx.pricingRule.updateMany({
        where: { brandId: id },
        data: { brandId: targetBrandId },
      });
      // The supplier keeps spelling the old brand; without the alias the next
      // parse recreates it and pulls its products back.
      await tx.brandAlias.updateMany({
        where: { brandId: id },
        data: { brandId: targetBrandId },
      });
      await tx.brandAlias.upsert({
        where: { slug: source.slug },
        create: { slug: source.slug, brandId: targetBrandId },
        update: { brandId: targetBrandId },
      });
      await tx.brand.delete({ where: { id } });

      return { ok: true, movedProducts: updated.count };
    });
  }

  /**
   * Flat category list for the admin tree.
   *
   * Counts come along because the page needs them to decide anything: whether
   * a branch is safe to hide, which "Прочее" is the real one, whether a row is
   * deletable. It rendered `row._count.products` already — the payload just
   * never carried it, so the column was always blank.
   */
  getCategories() {
    return this.prisma.category.findMany({
      orderBy: [{ level: 'asc' }, { sortOrder: 'asc' }, { name: 'asc' }],
      include: {
        _count: { select: { products: true, children: true } },
      },
    });
  }

  getSourceCategories(sourceId?: string) {
    return this.prisma.sourceCategory.findMany({
      where: sourceId ? { sourceId } : {},
      orderBy: [{ source: { name: 'asc' } }, { level: 'asc' }, { name: 'asc' }],
      include: { source: true, mappedCategory: true },
    });
  }

  async mapSourceCategory(id: string, categoryId?: string) {
    if (categoryId) await this.ensureCategoryExists(categoryId);

    return this.prisma.sourceCategory.update({
      where: { id },
      data: { mappedCategoryId: categoryId || null },
      include: { source: true, mappedCategory: true },
    });
  }

  async createCategory(dto: AdminCreateCategoryDto) {
    const slug = dto.slug.trim();
    const parent = dto.parentId
      ? await this.prisma.category.findUnique({ where: { id: dto.parentId } })
      : null;
    if (dto.parentId && !parent) {
      throw new NotFoundException('Parent category not found');
    }
    await this.ensureSlugFree(slug);

    return this.prisma.category.create({
      data: {
        name: dto.name.trim(),
        slug,
        parentId: dto.parentId,
        description: dto.description,
        image: dto.image,
        level: parent ? parent.level + 1 : 0,
        path: parent ? [...parent.path, slug] : [slug],
        // Identity must match what the parsers build, or a hand-made category
        // and a parsed one at the same place in the tree become two rows.
        pathKey: parent ? `${parent.pathKey}/${slug}` : slug,
        seoTitle: dto.seoTitle?.trim() || dto.name.trim(),
        seoDescription:
          dto.seoDescription?.trim() || dto.description || dto.name.trim(),
        sortOrder: dto.sortOrder ?? 0,
        isVisible: dto.isVisible ?? true,
        isFeatured: dto.isFeatured ?? false,
      },
    });
  }

  /**
   * Edit one category. Everything the storefront reads is editable here,
   * including the display settings (`sortOrder` / `isVisible` / `isFeatured`)
   * that decide where it appears in the menu.
   *
   * Two things make this more than a `category.update`:
   *
   * - **Moving or renaming rewrites identity.** `pathKey` is the full slug
   *   chain and is what the parsers upsert on, so a move that only changed
   *   `parentId` left the row keyed at its old position and the next parse
   *   recreated it there — the category came back where the admin moved it
   *   from. `path`, `level` and `pathKey` are rebuilt for the whole subtree,
   *   the same way `CategoryMergeService` does it.
   * - **A renamed slug keeps its old URL.** The old slug becomes a
   *   `CategoryRedirect`, which `GET /categories/:slug` and the `categorySlug`
   *   product filter already follow, so indexed links and anything a customer
   *   bookmarked keep resolving instead of 404ing.
   */
  async updateCategory(id: string, dto: AdminUpdateCategoryDto) {
    const current = await this.ensureCategoryExists(id);

    const categories = await this.prisma.category.findMany({
      select: {
        id: true,
        parentId: true,
        slug: true,
        pathKey: true,
        level: true,
        path: true,
      },
    });
    const descendants = this.collectSubtree(id, categories);

    const parentId =
      dto.parentId === undefined ? current.parentId : dto.parentId || null;
    if (parentId === id) {
      throw new BadRequestException('Category cannot be its own parent');
    }
    if (parentId && descendants.some((row) => row.id === parentId)) {
      throw new BadRequestException(
        'Cannot move a category into its own subcategory',
      );
    }
    const parent = parentId
      ? categories.find((row) => row.id === parentId)
      : null;
    if (parentId && !parent) {
      throw new NotFoundException('Parent category not found');
    }

    const slug = dto.slug?.trim() || current.slug;
    if (slug !== current.slug) await this.ensureSlugFree(slug, id);

    const parentPath = parent?.path ?? [];
    const path = [...parentPath, slug];
    const moved =
      parentId !== current.parentId ||
      path.join('/') !== current.path.join('/');

    // The section's page text changed: its sitemap `lastmod` moves and Yandex
    // is told, exactly as for a product card. Without it the 600 category
    // texts written by hand since 2026-12-04 reached neither — a category URL
    // carried no `lastmod` at all and nothing was queued for IndexNow.
    const textChanged =
      slug !== current.slug ||
      (dto.name !== undefined && dto.name.trim() !== current.name) ||
      (dto.description !== undefined &&
        (dto.description ?? '') !== (current.description ?? '')) ||
      (dto.seoTitle !== undefined &&
        dto.seoTitle.trim() !== (current.seoTitle ?? '')) ||
      (dto.seoDescription !== undefined &&
        dto.seoDescription !== (current.seoDescription ?? ''));

    const updated = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.category.update({
        where: { id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.slug !== undefined ? { slug } : {}),
          ...(dto.parentId !== undefined ? { parentId } : {}),
          ...(dto.description !== undefined
            ? { description: dto.description }
            : {}),
          ...(dto.image !== undefined ? { image: dto.image || null } : {}),
          ...(dto.seoTitle !== undefined
            ? {
                seoTitle:
                  dto.seoTitle.trim() || dto.name?.trim() || current.name,
              }
            : {}),
          ...(dto.seoDescription !== undefined
            ? { seoDescription: dto.seoDescription }
            : {}),
          ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
          ...(dto.isVisible !== undefined ? { isVisible: dto.isVisible } : {}),
          ...(dto.isFeatured !== undefined
            ? { isFeatured: dto.isFeatured }
            : {}),
          ...(moved ? { path, level: parentPath.length } : {}),
          ...(textChanged ? { contentUpdatedAt: new Date() } : {}),
        },
      });
      if (moved) {
        // Parser identity follows the move; the old chain stays an alias.
        await rekeyCategory(tx, id, current.pathKey, path.join('/'));
      }

      if (slug !== current.slug) {
        // The new slug may itself be an alias left behind by an earlier
        // rename; a row cannot be both a category and a redirect.
        await tx.categoryRedirect.deleteMany({ where: { slug } });
        await tx.categoryRedirect.upsert({
          where: { slug: current.slug },
          create: { slug: current.slug, categoryId: id },
          update: { categoryId: id },
        });
      }

      if (moved) {
        await this.rebuildSubtreePaths(tx, id, path, categories);
      }

      return updated;
      // A move rewrites every descendant row by row; Prisma's default 5 s
      // interactive-transaction timeout failed moves of large branches.
    }, CATEGORY_TX_OPTIONS);

    if (textChanged) {
      await this.indexNow.enqueue([
        categoryPath(updated.slug),
        slug !== current.slug ? categoryPath(current.slug) : null,
      ]);
    }

    return updated;
  }

  /** Every category below `id`, breadth-first. */
  private collectSubtree<T extends { id: string; parentId: string | null }>(
    id: string,
    categories: T[],
  ): T[] {
    const childrenByParent = new Map<string, T[]>();
    for (const row of categories) {
      if (!row.parentId) continue;
      const list = childrenByParent.get(row.parentId) ?? [];
      list.push(row);
      childrenByParent.set(row.parentId, list);
    }

    const result: T[] = [];
    const queue = [...(childrenByParent.get(id) ?? [])];
    while (queue.length) {
      const current = queue.shift() as T;
      result.push(current);
      queue.push(...(childrenByParent.get(current.id) ?? []));
    }
    return result;
  }

  /**
   * Rewrites `path` / `level` / `pathKey` under a category that just moved.
   * Each row keeps its own slug; only the chain above it changes.
   */
  private async rebuildSubtreePaths(
    tx: Prisma.TransactionClient,
    rootId: string,
    rootPath: string[],
    categories: Array<{
      id: string;
      parentId: string | null;
      slug: string;
      pathKey: string;
    }>,
  ) {
    const childrenByParent = new Map<string, typeof categories>();
    for (const row of categories) {
      if (!row.parentId) continue;
      const list = childrenByParent.get(row.parentId) ?? [];
      list.push(row);
      childrenByParent.set(row.parentId, list);
    }

    const walk = async (parentId: string, parentPath: string[]) => {
      for (const child of childrenByParent.get(parentId) ?? []) {
        const path = [...parentPath, child.slug];
        await rekeyCategory(tx, child.id, child.pathKey, path.join('/'), {
          path,
          level: parentPath.length,
        });
        await walk(child.id, path);
      }
    };

    await walk(rootId, rootPath);
  }

  /** A slug is a public URL and is unique across categories and aliases. */
  private async ensureSlugFree(slug: string, exceptId?: string) {
    const taken = await this.prisma.category.findUnique({
      where: { slug },
      select: { id: true, name: true },
    });
    if (taken && taken.id !== exceptId) {
      throw new BadRequestException(
        `Slug "${slug}" is already used by category "${taken.name}"`,
      );
    }
    // Старый адрес другой категории: заняв его, мы сломали бы её 301.
    const alias = await this.prisma.categoryRedirect.findUnique({
      where: { slug },
      select: { categoryId: true, category: { select: { name: true } } },
    });
    if (alias && alias.categoryId !== exceptId) {
      throw new BadRequestException(
        `Slug "${slug}" is an old address of category "${alias.category.name}"`,
      );
    }
  }

  /**
   * Renumber a row of sibling categories. Positions start at 1, so 0 keeps
   * meaning "never curated" and those rows stay sorted by product count.
   */
  async reorderCategories(ids: string[]) {
    const found = await this.prisma.category.findMany({
      where: { id: { in: ids } },
      select: { id: true },
    });
    if (found.length !== ids.length) {
      throw new NotFoundException('Some categories no longer exist');
    }

    await this.prisma.$transaction(
      ids.map((id, index) =>
        this.prisma.category.update({
          where: { id },
          data: { sortOrder: index + 1 },
        }),
      ),
    );
    return { ok: true, updated: ids.length };
  }

  async deleteCategory(id: string) {
    await this.ensureCategoryExists(id);
    const [children, products] = await Promise.all([
      this.prisma.category.count({ where: { parentId: id } }),
      this.prisma.product.count({ where: { categoryId: id } }),
    ]);

    if (children || products) {
      throw new BadRequestException(
        `Cannot delete category: ${children} child categories, ${products} products linked`,
      );
    }

    // Spec definitions are RESTRICT on the category, and values can outlive
    // the products that moved away — both must go first, in one transaction,
    // or the delete fails half-way with a 500.
    await this.prisma.$transaction([
      this.prisma.productSpecification.deleteMany({
        where: { specification: { categoryId: id } },
      }),
      this.prisma.specification.deleteMany({ where: { categoryId: id } }),
      this.prisma.category.delete({ where: { id } }),
    ]);
    return { ok: true };
  }

  getParserErrors() {
    return this.parserLogService.getErrors();
  }

  clearParserErrors() {
    return this.parserLogService.clearErrors();
  }

  private async ensureProductExists(id: string) {
    const product = await this.prisma.product.findUnique({ where: { id } });
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }

  private async ensureBrandExists(id: string) {
    const brand = await this.prisma.brand.findUnique({ where: { id } });
    if (!brand) throw new NotFoundException('Brand not found');
    return brand;
  }

  private async ensureCategoryExists(id: string) {
    const category = await this.prisma.category.findUnique({ where: { id } });
    if (!category) throw new NotFoundException('Category not found');
    return category;
  }

  private productData(dto: AdminCreateProductDto | AdminUpdateProductDto) {
    return {
      ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
      ...(dto.slug !== undefined ? { slug: dto.slug.trim() } : {}),
      ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
      ...(dto.brandId !== undefined ? { brandId: dto.brandId || null } : {}),
      ...(dto.priceValue !== undefined ? { priceValue: dto.priceValue } : {}),
      ...(dto.stockStatus !== undefined
        ? { stockStatus: dto.stockStatus || 'in_stock' }
        : {}),
      ...(dto.status !== undefined ? { status: dto.status } : {}),
      ...(dto.descriptionShort !== undefined
        ? { descriptionShort: dto.descriptionShort || null }
        : {}),
      ...(dto.descriptionFull !== undefined
        ? { descriptionFull: dto.descriptionFull || null }
        : {}),
      ...(dto.sku !== undefined ? { sku: dto.sku || null } : {}),
      ...(dto.model !== undefined ? { model: dto.model || null } : {}),
      ...(dto.oldPrice !== undefined ? { oldPrice: dto.oldPrice ?? null } : {}),
      ...(dto.costPrice !== undefined
        ? { costPrice: dto.costPrice ?? null }
        : {}),
      ...(dto.pricingMode !== undefined
        ? { pricingMode: dto.pricingMode }
        : {}),
      ...(dto.priceCurrency !== undefined
        ? { priceCurrency: dto.priceCurrency || 'BYN' }
        : {}),
      ...(dto.stockQuantity !== undefined
        ? { stockQuantity: dto.stockQuantity ?? null }
        : {}),
      ...(dto.seoTitle !== undefined ? { seoTitle: dto.seoTitle } : {}),
      ...(dto.seoDescription !== undefined
        ? { seoDescription: dto.seoDescription }
        : {}),
      ...(dto.variantLine !== undefined
        ? { variantLine: dto.variantLine?.trim() || null }
        : {}),
      ...(dto.variantLabel !== undefined
        ? { variantLabel: dto.variantLabel?.trim() || null }
        : {}),
    };
  }

  /**
   * The URL must be the supplier's own page. The import fetches it server
   * side and returns the error text, so any URL turned it into a probe of
   * the internal network (`http://db:5432`, `http://frontend:3000`) for
   * whoever held the admin token — and saved offers for foreign hosts.
   */
  private assertSupplierUrl(
    url: string,
    source: { code: string; url: string },
  ) {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw new BadRequestException('Некорректный URL');
    }
    const host =
      PARSER_SOURCES.find((known) => known.code === source.code)?.host ??
      new URL(source.url).hostname;
    const hostname = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const allowed = host.toLowerCase().replace(/^www\./, '');
    if (
      !/^https?:$/.test(parsed.protocol) ||
      (hostname !== allowed && !hostname.endsWith(`.${allowed}`)) ||
      // The supplier's site, not some other service on its address.
      parsed.port !== '' ||
      parsed.username !== '' ||
      parsed.password !== ''
    ) {
      throw new BadRequestException(`URL должен вести на ${allowed}`);
    }
  }

  private async resolveSourceParser(dto: AdminImportSourceProductDto) {
    const source = await this.prisma.source.findUnique({
      where: { id: dto.sourceId },
    });
    if (!source) throw new NotFoundException('Source not found');
    this.assertSupplierUrl(dto.url, source);

    // By the source alone: a URL that merely *mentions* another supplier
    // (`?r=dukon.by`) used to pick that supplier's parser.
    const isDukon = source.code === 'dukon';
    const isThTools = source.code === 'th-tools';
    const isToolsBy = source.code === 'tools-by';
    const isB2bit = source.code === 'b2bit';
    if (!isThTools && !isDukon && !isToolsBy && !isB2bit) {
      throw new BadRequestException('Unsupported source parser');
    }

    return { isDukon, isThTools, isToolsBy, isB2bit };
  }
}
