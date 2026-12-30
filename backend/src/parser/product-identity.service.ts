import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { isUniqueViolation } from '../common/utils/upsert-tolerantly';
import { specLock } from './spec-lock';
import { generateSlug } from '../common/utils/generate-slug';
import { shouldBeFilterable } from './spec-filterable';
import { canonicalSpec, normalizeSpecValue } from './spec-canonical';
import { cleanProductTexts } from './supplier-text';
import { isLabelOnlyName, type ProductNameContext } from './product-name';
import { ProductCategoryFitService } from './categories/product-category-fit.service';
import { normalizeBrandName } from './brand-name';
import { supplierIdentityChanged } from './name-drift';
import { FALLBACK_CATEGORY_SLUG } from '../common/constants/catalog';
import {
  imageSourcesOf,
  mediaConfigFromEnv,
  withImageSources,
} from '../media/image-mirror';

/**
 * Fields every offer of a merged product may write, not only the owner's:
 * they describe the offer rather than the card (stock is then re-derived from
 * the best offer anyway).
 */
const SHARED_FIELDS = new Set([
  'stockStatus',
  'stockQuantity',
  'priceCurrency',
]);

/** The page's own text — a change moves `Product.contentUpdatedAt`. */
const PAGE_TEXT_FIELDS = [
  'name',
  'descriptionShort',
  'descriptionFull',
  'seoTitle',
  'seoDescription',
] as const;

/** How many `-2`, `-3`… suffixes to try before giving up on a slug. */
const MAX_SLUG_ATTEMPTS = 50;

/**
 * Columns a parse never writes, whatever the parser passes:
 * - prices belong to PricingService (`applyCost` after the offer is saved) —
 *   a parser writing them clobbered MANUAL prices and published new products
 *   at the raw supplier cost;
 * - status belongs to the publication rules in OffersService and to admins —
 *   a parse must not republish what someone hid.
 */
const PARSER_FORBIDDEN_FIELDS = [
  'priceValue',
  'oldPrice',
  'costPrice',
  'pricingMode',
  'status',
  'statusSource',
  'aiLockedFields',
  'lockedFields',
] as const;

export type ProductWriteData = {
  // Unchecked variants: the parsers set foreign keys directly (`brandId`,
  // `categoryId`) rather than through nested connects.
  update: Prisma.ProductUncheckedUpdateInput;
  create: Prisma.ProductUncheckedCreateInput;
};

/**
 * Saves a parsed product, fixing two failure modes the per-parser
 * `product.upsert({ where: { slug } })` had.
 *
 * **1. Slug was identity.** Two different products whose names slugify the same
 * (common when the supplier gives no article number) silently overwrote each
 * other: the queue said DONE, the catalogue gained nothing. Identity is now the
 * supplier offer — `SourceProduct(sourceId, url)` — which is stable across
 * re-parses and follows the product if an admin merges duplicates. The slug is
 * only a public URL, and a new product that wants a taken one gets `-2`, `-3`…
 *
 * **2. Upsert is not atomic.** With nested writes (`images: { create }`) Prisma
 * cannot use `INSERT … ON CONFLICT`, so it reads then writes. Two workers in one
 * batch both saw "no such product" and both inserted — the loser got
 * `Unique constraint failed on the fields: (slug)`. Creates now retry on P2002.
 */
@Injectable()
export class ProductIdentityService {
  private readonly logger = new Logger(ProductIdentityService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly categoryFit: ProductCategoryFitService,
  ) {}

  /**
   * Returns the product this supplier URL already belongs to, if any. This is
   * what makes re-parses idempotent without relying on the slug.
   */
  async findByOffer(sourceId: string, url: string) {
    const offer = await this.prisma.sourceProduct.findUnique({
      where: { sourceId_url: { sourceId, url } },
      select: { productId: true },
    });
    return offer?.productId ?? null;
  }

  /**
   * Update the product this offer already points at, or create a new one with a
   * free slug. `baseSlug` is the pretty candidate; it is used as-is when free.
   */
  async save(params: {
    sourceId: string;
    url: string;
    baseSlug: string;
    data: ProductWriteData;
  }) {
    // Every parser saves through here, so this is the one place a supplier's
    // sales boilerplate (their phone, «купить в Минске») is kept out of our
    // product text, whichever parser forgot to clean it.
    params = {
      ...params,
      data: await this.withStoredImages(
        this.withoutForbiddenFields(
          // The category is judged against the **cleaned** name: a card whose
          // title was the supplier's offer label has a real name by now.
          await this.withFittingCategory(
            await this.withCleanTexts(params.data),
          ),
        ),
      ),
    };
    const existingId = await this.findByOffer(params.sourceId, params.url);

    if (existingId) {
      // The locks are read and honoured under a row lock. Read outside it, an
      // AI task (or an admin) could write a text and lock it between the
      // parser's read and its update — and the supplier's text went back over
      // it for good, under a lock that now protected the wrong value
      // (audit 2026-10-30). The AI writer updates the same row, so it waits.
      return this.prisma.$transaction(
        async (tx) => {
          await tx.$executeRaw`SELECT 1 FROM "Product" WHERE id = ${existingId} FOR UPDATE`;
          return tx.product.update({
            where: { id: existingId },
            data: await this.forExistingProduct(
              existingId,
              params.sourceId,
              params.url,
              params.data.update,
              tx,
            ),
          });
        },
        { maxWait: 10_000, timeout: 30_000 },
      );
    }

    return this.createWithFreeSlug(params, params.data);
  }

  /**
   * What a re-parse may still write to a product that already exists. Three
   * rules, in order:
   *
   * 1. **Ours stays ours.** Text an AI task rewrote (`aiLockedFields`) and
   *    fields an admin corrected (`lockedFields`) are skipped — the daily
   *    re-parse would otherwise put the supplier's version back within 24h.
   * 2. **One supplier owns the card.** When offers of several suppliers were
   *    merged into one product, each parser used to write *its* name,
   *    descriptions, photos, brand and category every day — the card flipped
   *    between them with every run. The offer that created the product (the
   *    oldest) owns it; the others only fill what is empty (a category only
   *    out of the hidden fallback). Stock and price are not affected: they
   *    come from the best offer (OffersService).
   * 3. **A rename is noticed.** While our name is locked the supplier's new
   *    name never shows; if it changed what identifies the product (article,
   *    size, pack) the product is flagged for an admin
   *    (`supplierNameChange`, data-quality panel).
   */
  private async forExistingProduct(
    productId: string,
    sourceId: string,
    url: string,
    update: ProductWriteData['update'],
    db: Prisma.TransactionClient = this.prisma,
  ): Promise<ProductWriteData['update']> {
    const [row, offers] = await Promise.all([
      db.product.findUnique({
        where: { id: productId },
        select: {
          aiLockedFields: true,
          lockedFields: true,
          name: true,
          sku: true,
          barcode: true,
          model: true,
          brandId: true,
          descriptionShort: true,
          descriptionFull: true,
          seoTitle: true,
          seoDescription: true,
          categoryId: true,
          category: { select: { slug: true } },
          _count: { select: { images: true } },
        },
      }),
      db.sourceProduct.findMany({
        where: { productId },
        select: { sourceId: true, url: true, name: true },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      }),
    ]);
    const fields = { ...(update as Record<string, unknown>) };
    if (!row) return update;

    const locked = new Set([...row.aiLockedFields, ...row.lockedFields]);
    for (const key of locked) delete fields[key];

    // The supplier still files it nowhere, but the nightly placement
    // (`FallbackPlacementService`) or an admin has since put it somewhere
    // real: the hidden fallback never overrides that.
    if (
      typeof fields.categoryId === 'string' &&
      fields.categoryId !== row.categoryId &&
      row.category &&
      row.category.slug !== FALLBACK_CATEGORY_SLUG
    ) {
      const incoming = await db.category.findUnique({
        where: { id: fields.categoryId },
        select: { slug: true },
      });
      if (incoming?.slug === FALLBACK_CATEGORY_SLUG) delete fields.categoryId;
    }

    const current = row as unknown as Record<string, unknown>;
    const owner = offers[0];
    const owns = !owner || (owner.sourceId === sourceId && owner.url === url);
    if (!owns) {
      for (const key of Object.keys(fields)) {
        if (SHARED_FIELDS.has(key)) continue;
        const keep =
          key === 'categoryId'
            ? row.category?.slug === FALLBACK_CATEGORY_SLUG
            : key === 'images'
              ? row._count.images === 0
              : current[key] === null ||
                current[key] === undefined ||
                current[key] === '';
        if (!keep) delete fields[key];
      }
    }

    // The page text changed (a supplier rewrote an unlocked description):
    // the sitemap's lastmod moves. A re-parse that brings the same text does
    // not — that is what makes lastmod worth believing.
    if (
      PAGE_TEXT_FIELDS.some(
        (key) =>
          typeof fields[key] === 'string' &&
          fields[key] !== (current[key] ?? ''),
      )
    ) {
      fields.contentUpdatedAt = new Date();
    }

    const previous = offers.find(
      (offer) => offer.sourceId === sourceId && offer.url === url,
    )?.name;
    if (
      locked.has('name') &&
      typeof update.name === 'string' &&
      previous &&
      supplierIdentityChanged(previous, update.name)
    ) {
      fields.supplierNameChange = {
        sourceId,
        url,
        from: previous,
        to: update.name,
      };
      fields.supplierNameChangedAt = new Date();
      this.logger.warn(
        `Supplier renamed locked product ${productId}: «${previous}» → «${update.name}»`,
      );
    }
    return fields as ProductWriteData['update'];
  }

  /**
   * Enforced here rather than trusted to each parser: four parsers drifted,
   * and every one wrote `priceValue` on create.
   */
  private withoutForbiddenFields(data: ProductWriteData): ProductWriteData {
    const strip = <T extends object>(input: T): T => {
      const fields = { ...(input as Record<string, unknown>) };
      for (const key of PARSER_FORBIDDEN_FIELDS) delete fields[key];
      return fields as T;
    };
    return {
      update: strip(data.update),
      create: {
        ...strip(data.create),
        // Not on the storefront until PricingService has priced it and
        // OffersService publishes it — a half-saved product is invisible.
        status: 'DRAFT',
        statusSource: 'SYSTEM',
      },
    };
  }

  /**
   * Parsers write the supplier's photo URLs; a photo already copied to our S3
   * (media/image-mirror.service.ts) is written as our copy, with the supplier
   * URL kept in `sourceUrl`. Without this the daily re-parse recreated every
   * image row with the supplier's URL and the copy served for a day at most.
   */
  private async withStoredImages(
    data: ProductWriteData,
  ): Promise<ProductWriteData> {
    const sources = [
      ...imageSourcesOf(data.update.images),
      ...imageSourcesOf(data.create.images),
    ];
    const media = mediaConfigFromEnv();
    const stored = new Map<string, string>();
    if (media && sources.length > 0) {
      const rows = await this.prisma.imageMirror.findMany({
        where: { sourceUrl: { in: [...new Set(sources)] }, status: 'STORED' },
        select: { sourceUrl: true, key: true },
      });
      for (const row of rows) {
        if (row.key)
          stored.set(row.sourceUrl, `${media.publicBase}/${row.key}`);
      }
    }
    const lookup = (url: string) => stored.get(url);
    return {
      update: {
        ...data.update,
        images: withImageSources(data.update.images, lookup),
      },
      create: {
        ...data.create,
        images: withImageSources(data.create.images, lookup),
      },
    } as ProductWriteData;
  }

  private async withCleanTexts(
    data: ProductWriteData,
  ): Promise<ProductWriteData> {
    const context = await this.nameContextFor(data);
    const clean = <T extends object>(input: T): T => {
      const fields = input as Record<string, unknown>;
      const text = (key: string) =>
        typeof fields[key] === 'string' ? fields[key] : undefined;
      const patch = cleanProductTexts(
        {
          name: text('name'),
          descriptionShort: text('descriptionShort'),
          descriptionFull: text('descriptionFull'),
          seoTitle: text('seoTitle'),
          seoDescription: text('seoDescription'),
        },
        context,
      );
      return Object.keys(patch).length ? { ...input, ...patch } : input;
    };
    return { update: clean(data.update), create: clean(data.create) };
  }

  /**
   * Puts the product where its own title says it belongs when the supplier's
   * breadcrumb contradicts it (`products/category-fit.ts`). Applied on every
   * parse, so a re-parse keeps the product in place instead of dragging it
   * back to the supplier's category — no field lock involved, so an admin's
   * own move still wins through `lockedFields`.
   */
  private async withFittingCategory(
    data: ProductWriteData,
  ): Promise<ProductWriteData> {
    const fields = {
      ...(data.create as Record<string, unknown>),
      ...(data.update as Record<string, unknown>),
    };
    const name = typeof fields.name === 'string' ? fields.name : null;
    const categoryId =
      typeof fields.categoryId === 'string' ? fields.categoryId : null;
    const better = await this.categoryFit.betterCategoryFor(name, categoryId);
    if (!better) return data;

    this.logger.log(
      `Product "${name}" moved to "${better.name}" (${better.pathKey}): the supplier's category does not match its name`,
    );
    const withCategory = <T extends object>(input: T): T =>
      (input as Record<string, unknown>).categoryId
        ? { ...input, categoryId: better.id }
        : input;
    return {
      update: withCategory(data.update),
      create: withCategory(data.create),
    };
  }

  /**
   * What a name that is only a trade-offer label — `(1/2", 24 мм, L=38 мм)`,
   * dukon.by — can be rebuilt from. Two indexed lookups, and only for such a
   * name: an ordinary name needs no context, so the common parse pays
   * nothing. The parsers' fallback category («Неразобранные товары
   * поставщиков») names no item, so a name is left as it is rather than built
   * out of it.
   */
  private async nameContextFor(
    data: ProductWriteData,
  ): Promise<ProductNameContext> {
    const fields = {
      ...(data.create as Record<string, unknown>),
      ...(data.update as Record<string, unknown>),
    };
    const names = [data.create, data.update].map((part) => {
      const name = (part as Record<string, unknown>).name;
      return typeof name === 'string' ? name : '';
    });
    if (!names.some((name) => name && isLabelOnlyName(name))) return {};

    const categoryId =
      typeof fields.categoryId === 'string' ? fields.categoryId : null;
    const brandId = typeof fields.brandId === 'string' ? fields.brandId : null;
    const [category, brand] = await Promise.all([
      categoryId
        ? this.prisma.category.findUnique({
            where: { id: categoryId },
            select: { name: true, slug: true },
          })
        : null,
      brandId
        ? this.prisma.brand.findUnique({
            where: { id: brandId },
            select: { name: true },
          })
        : null,
    ]);
    return {
      categoryName:
        category && category.slug !== FALLBACK_CATEGORY_SLUG
          ? category.name
          : null,
      brandName: brand?.name ?? null,
    };
  }

  /**
   * Creates the product **together with** a stub of its SourceProduct, in one
   * transaction. The full offer row is written later in the parse (after
   * categories and specs); before, it was the only link from the URL to the
   * product, so any failure in between left a product no offer pointed at,
   * and the retry created another one as `slug-2`. With the stub committed
   * alongside, a retry finds the product through `findByOffer`. The stub has
   * no price, so it never counts as a live offer.
   */
  private async createWithFreeSlug(
    params: { sourceId: string; url: string; baseSlug: string },
    data: ProductWriteData,
  ) {
    const base = params.baseSlug || 'product';

    for (let attempt = 0; attempt <= MAX_SLUG_ATTEMPTS; attempt++) {
      const slug = attempt === 0 ? base : `${base}-${attempt + 1}`;
      const id = randomUUID();

      // Another product's old address keeps its 301: a new card there would
      // answer the indexed URL with a different product.
      const redirect = await this.prisma.productRedirect.findUnique({
        where: { slug },
        select: { productId: true },
      });
      if (redirect) continue;

      // A product may already exist under this slug from an earlier run of a
      // *different* supplier URL. That is a genuine second product, so it gets
      // its own slug rather than overwriting the first.
      try {
        const [created] = await this.prisma.$transaction([
          this.prisma.product.create({ data: { ...data.create, id, slug } }),
          this.prisma.sourceProduct.upsert({
            where: {
              sourceId_url: { sourceId: params.sourceId, url: params.url },
            },
            create: {
              sourceId: params.sourceId,
              url: params.url,
              externalId: params.url,
              name: String(data.create.name),
              price: null,
              stock: false,
              images: [],
              specifications: {},
              productId: id,
            },
            // A row left with `productId: null` (its product was deleted
            // before soft-delete existed) is re-linked to the new product.
            update: { productId: id },
          }),
        ]);

        if (attempt > 0) {
          this.logger.debug(
            `Slug "${base}" was taken; created "${slug}" instead`,
          );
        }
        return created;
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
        // A concurrent worker may have just created this very offer's
        // product; use it rather than minting a duplicate.
        const raced = await this.findByOffer(params.sourceId, params.url);
        if (raced) {
          return this.prisma.product.update({
            where: { id: raced },
            data: await this.forExistingProduct(
              raced,
              params.sourceId,
              params.url,
              data.update,
            ),
          });
        }
        // Slug taken — next candidate.
      }
    }

    throw new Error(`Could not find a free product slug for "${base}"`);
  }

  /**
   * Brand upsert that tolerates two workers creating the same brand at once.
   * Returns undefined for names that slugify to nothing, and for supplier
   * values that are not a brand at all («без товарного знака», «запчасти…»,
   * «Измерители» — see `brand-name.ts`): such a product gets no brand rather
   * than a bogus brand page.
   *
   * Case-variant spellings («MAKITA» / «Makita») resolve to one row because
   * the lookup is by slug, which is lowercase; the first spelling seen stays.
   */
  async upsertBrand(rawName: string) {
    const name = normalizeBrandName(rawName);
    if (!name) return undefined;
    const slug = generateSlug(name);
    if (!slug) return undefined;

    // A brand an admin merged away: its spelling now means the survivor.
    const alias = await this.prisma.brandAlias.findUnique({
      where: { slug },
      select: { brandId: true },
    });
    if (alias) return alias.brandId;

    try {
      const brand = await this.prisma.brand.upsert({
        where: { slug },
        update: {},
        create: { name, slug, seoTitle: name, seoDescription: name },
      });
      return brand.id;
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;

      const raced = await this.prisma.brand.findUnique({
        where: { slug },
        select: { id: true },
      });
      return raced?.id;
    }
  }

  /**
   * Writes a parsed product's characteristics.
   *
   * Every parser had its own copy of this loop. They are now one method, which
   * is also what guarantees the canonical identity and the normalized value are
   * written on *every* source — a parser that forgot either would quietly drop
   * its products out of the facets.
   */
  async saveSpecifications(
    specs: Array<{ name: string; value: string }>,
    productId: string,
    supplierCategoryId: string,
    { overwriteLocked = false } = {},
  ) {
    // Under the category the product is *in*, not the one this supplier's
    // breadcrumbs point at: an admin's move (a locked `categoryId`) or another
    // supplier owning the card leaves them different, and specs defined on
    // the other category drop out of the filters of this one.
    const product = await this.prisma.product.findUnique({
      where: { id: productId },
      select: { categoryId: true, lockedFields: true },
    });
    const categoryId = product?.categoryId ?? supplierCategoryId;
    const locked = new Set(overwriteLocked ? [] : product?.lockedFields);
    for (const spec of specs) {
      const key = generateSlug(spec.name);
      if (!key || locked.has(specLock(key))) continue;

      const specification = await this.upsertSpecification(
        categoryId,
        spec.name,
        key,
        spec.value,
      );
      if (!specification) continue;

      const { display, facet } = normalizeSpecValue(
        spec.value,
        specification.canonicalUnit ?? undefined,
        specification.canonicalKey ?? undefined,
      );

      const identity = {
        productId,
        specificationId: specification.id,
      };

      // A value that carries no information is not stored at all. Keeping it
      // would put a supplier's "-" or its impossible `Вес = "0 кг"` (6188
      // products had one) on the product page while the filter ignored it.
      // deleteMany, not delete: the row usually does not exist.
      if (facet === null) {
        await this.prisma.productSpecification.deleteMany({ where: identity });
        continue;
      }

      await this.prisma.productSpecification.upsert({
        where: { productId_specificationId: identity },
        update: { value: display, valueNorm: facet },
        create: { ...identity, value: display, valueNorm: facet },
      });
    }

    await this.foldMovedSpecifications(productId);
  }

  /**
   * Values a product still holds under a category it is no longer in.
   *
   * `Specification` is per category, so a product that moved (the supplier
   * re-filed it, a mapping changed, an admin moved it) got its next parse
   * written under the new category's rows while the old category's rows stayed
   * — the product page listed «Бренд», «Вес», «Код» twice, the old copy
   * sometimes with a stale value (2068 products on 2026-11-12).
   *
   * A left-behind value with a twin under the current category (same key or
   * canonical key) is deleted — the twin is the fresher one. One without a
   * twin is moved onto the current category's row, so nothing the supplier
   * no longer repeats is lost. `productId` limits it to one product (after a
   * parse); without it, the whole catalogue (the nightly pass).
   */
  async foldMovedSpecifications(
    productId?: string,
    dryRun = false,
  ): Promise<{ dropped: number; moved: number }> {
    const onlyProduct = productId
      ? Prisma.sql`AND p.id = ${productId}`
      : Prisma.empty;
    const twin = Prisma.sql`EXISTS (
      SELECT 1 FROM "ProductSpecification" k
      JOIN "Specification" ks ON ks.id = k."specificationId"
      WHERE k."productId" = ps."productId"
        AND ks."categoryId" = p."categoryId"
        AND (ks.key = s.key OR ks."canonicalKey" = s."canonicalKey")
    )`;

    if (dryRun) {
      const [row] = await this.prisma.$queryRaw<
        Array<{ dropped: number; moved: number }>
      >`
        SELECT count(*) FILTER (WHERE ${twin})::int AS dropped,
               count(*) FILTER (WHERE NOT ${twin})::int AS moved
        FROM "ProductSpecification" ps
        JOIN "Specification" s ON s.id = ps."specificationId"
        JOIN "Product" p ON p.id = ps."productId"
        WHERE s."categoryId" <> p."categoryId" ${onlyProduct}
      `;
      return row ?? { dropped: 0, moved: 0 };
    }

    let dropped = await this.prisma.$executeRaw`
      DELETE FROM "ProductSpecification" ps
      USING "Specification" s, "Product" p
      WHERE s.id = ps."specificationId"
        AND p.id = ps."productId"
        AND s."categoryId" <> p."categoryId"
        ${onlyProduct}
        AND ${twin}
    `;

    const orphans = await this.prisma.$queryRaw<
      Array<{
        id: string;
        categoryId: string;
        name: string;
        key: string;
        value: string;
      }>
    >`
      SELECT ps.id, p."categoryId", s.name, s.key, ps.value
      FROM "ProductSpecification" ps
      JOIN "Specification" s ON s.id = ps."specificationId"
      JOIN "Product" p ON p.id = ps."productId"
      WHERE s."categoryId" <> p."categoryId" ${onlyProduct}
      ORDER BY ps."productId", ps.id
      LIMIT 5000
    `;

    let moved = 0;
    for (const row of orphans) {
      const specification = await this.upsertSpecification(
        row.categoryId,
        row.name,
        row.key,
        row.value,
      );
      if (!specification) continue;
      try {
        await this.prisma.productSpecification.update({
          where: { id: row.id },
          data: { specificationId: specification.id },
        });
        moved++;
      } catch (error) {
        // Two old categories left the same key behind: the first one moved,
        // this one is its duplicate.
        if (!isUniqueViolation(error)) throw error;
        await this.prisma.productSpecification.deleteMany({
          where: { id: row.id },
        });
        dropped++;
      }
    }

    return { dropped, moved };
  }

  /**
   * Same race, same fix, for `Specification(categoryId, key)`.
   *
   * `filterable` is decided once, when the spec first appears in a category —
   * see `shouldBeFilterable`. Existing specs keep whatever an admin set.
   *
   * The canonical columns are written on create *and* backfilled on update: the
   * normalizer cron needs them everywhere, and a row created before this
   * existed would otherwise never get them.
   */
  async upsertSpecification(
    categoryId: string,
    name: string,
    key: string,
    value?: string,
  ) {
    const canonical = canonicalSpec(name);
    const canonicalFields = canonical
      ? {
          canonicalKey: canonical.key,
          canonicalName: canonical.name,
          canonicalUnit: canonical.unit ?? null,
        }
      : {};

    try {
      return await this.prisma.specification.upsert({
        where: { categoryId_key: { categoryId, key } },
        // Only the canonical columns — `filterable` and `name` stay as an
        // admin left them.
        update: canonicalFields,
        create: {
          name,
          key,
          categoryId,
          filterable: shouldBeFilterable(name, value),
          ...canonicalFields,
        },
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;

      return this.prisma.specification.findUnique({
        where: { categoryId_key: { categoryId, key } },
      });
    }
  }
}
