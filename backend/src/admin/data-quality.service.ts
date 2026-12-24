import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  countProducts,
  sampleProducts,
  staleOffers,
  IN_STOCK,
  NO_DESCRIPTIONS,
  NO_IMAGES,
  NO_SPECS,
  PUBLISHED,
} from './product-gaps';
import { normalizeName } from '../common/utils/normalize-name';
import {
  FALLBACK_CATEGORY_SLUG,
  UPLOADED_SOURCE_CODES,
} from '../common/constants/catalog';

const SAMPLE_LIMIT = 20;
/** Whole gap lists for an agent that fills them (ids and names only). */
const GAP_LIST_LIMIT = 20_000;
const GAPS = {
  images: NO_IMAGES,
  specs: NO_SPECS,
  descriptions: NO_DESCRIPTIONS,
} as const;
export type GapKind = keyof typeof GAPS;
export const GAP_KINDS = Object.keys(GAPS) as GapKind[];
const STALE_DAYS = 7;

type ProductRef = { id: string; name: string; slug: string };

export type DuplicateGroup = {
  key: string;
  products: Array<ProductRef & { sources: string[] }>;
};

@Injectable()
export class DataQualityService {
  constructor(private prisma: PrismaService) {}

  /**
   * Опубликованные товары, у которых нет фото / характеристик / обоих
   * описаний, — список целиком для заполнения от производителя (21.12).
   * Те же анти-джойны, что у счётчиков отчёта: `{ none: {} }` здесь кладёт API.
   */
  async listGaps(kind: GapKind, inStock: boolean) {
    const conditions = [PUBLISHED, GAPS[kind]];
    if (inStock) conditions.push(IN_STOCK);
    const data = await sampleProducts(
      this.prisma,
      GAP_LIST_LIMIT,
      ...conditions,
    );
    return { kind, inStock, total: data.length, data };
  }

  /**
   * One-stop catalog health report for the admin UI: how many published
   * products are missing data the storefront depends on, what fell into the
   * parser fallback category, what stopped syncing, and which products look
   * like cross-supplier duplicates.
   */
  async getReport() {
    const staleCutoff = new Date(Date.now() - STALE_DAYS * 24 * 60 * 60 * 1000);
    const published = { status: 'PUBLISHED' as const };

    const sample = { select: { id: true, name: true, slug: true } };
    // «Цена по запросу» and no brand are how the uploaded price lists are sold.
    const parsed = {
      ...published,
      NOT: {
        sourceProducts: {
          some: { source: { code: { in: UPLOADED_SOURCE_CODES } } },
        },
      },
    };
    const noPrice = {
      ...parsed,
      OR: [{ priceValue: null }, { priceValue: { lte: 0 } }],
    };
    const noBrand = { ...parsed, brandId: null };
    // "Published products with no images / no specifications / no recent
    // supplier sync" are asked as SQL anti-joins — see ./product-gaps for why
    // Prisma's `{ none: {} }` cannot be used here.
    const stale = staleOffers(staleCutoff);

    const fallbackCategory = await this.prisma.category.findUnique({
      where: { slug: FALLBACK_CATEGORY_SLUG },
      select: { id: true },
    });
    const inFallback = fallbackCategory
      ? { ...published, categoryId: fallbackCategory.id }
      : { ...published, id: 'none' };

    const [
      publishedProducts,
      totalProducts,
      withoutImages,
      withoutPrice,
      withoutSpecs,
      withoutBrand,
      inFallbackCategory,
      staleProducts,
      samples,
      allForNameChecks,
      supplierRenamed,
      supplierRenamedSample,
    ] = await Promise.all([
      this.prisma.product.count({ where: published }),
      this.prisma.product.count(),
      countProducts(this.prisma, PUBLISHED, NO_IMAGES),
      this.prisma.product.count({ where: noPrice }),
      countProducts(this.prisma, PUBLISHED, NO_SPECS),
      this.prisma.product.count({ where: noBrand }),
      this.prisma.product.count({ where: inFallback }),
      countProducts(this.prisma, PUBLISHED, stale),
      Promise.all([
        sampleProducts(this.prisma, SAMPLE_LIMIT, PUBLISHED, NO_IMAGES),
        this.prisma.product.findMany({
          where: noPrice,
          ...sample,
          take: SAMPLE_LIMIT,
        }),
        sampleProducts(this.prisma, SAMPLE_LIMIT, PUBLISHED, NO_SPECS),
        this.prisma.product.findMany({
          where: inFallback,
          ...sample,
          take: SAMPLE_LIMIT,
        }),
        sampleProducts(this.prisma, SAMPLE_LIMIT, PUBLISHED, stale),
      ]),
      // Three narrow columns per product. The nested offers+source join used
      // to come along for all ~52k rows on every request, only to label the
      // handful of duplicates shown — it is fetched for those alone below.
      this.prisma.product.findMany({
        where: published,
        select: { id: true, name: true, slug: true, brandId: true },
      }),
      // Our name is locked (AI or admin) and the supplier changed the article,
      // a size or the pack in theirs — it may be a different product now.
      this.prisma.product.count({
        where: { supplierNameChangedAt: { not: null } },
      }),
      this.prisma.product.findMany({
        where: { supplierNameChangedAt: { not: null } },
        select: { id: true, name: true, slug: true, supplierNameChange: true },
        orderBy: { supplierNameChangedAt: 'desc' },
        take: SAMPLE_LIMIT,
      }),
    ]);

    const duplicates = await this.withSources(
      this.findDuplicateGroups(allForNameChecks),
    );
    const allCaps = allForNameChecks.filter((product) =>
      this.isShoutyName(product.name),
    );

    return {
      generatedAt: new Date().toISOString(),
      summary: {
        publishedProducts,
        totalProducts,
        withoutImages,
        withoutPrice,
        withoutSpecs,
        withoutBrand,
        inFallbackCategory,
        staleProducts,
        staleDays: STALE_DAYS,
        duplicateGroups: duplicates.length,
        allCapsNames: allCaps.length,
        supplierRenamed,
      },
      samples: {
        withoutImages: samples[0],
        withoutPrice: samples[1],
        withoutSpecs: samples[2],
        inFallbackCategory: samples[3],
        stale: samples[4],
        allCapsNames: allCaps
          .slice(0, SAMPLE_LIMIT)
          .map(({ id, name, slug }) => ({ id, name, slug })),
        duplicates: duplicates.slice(0, SAMPLE_LIMIT),
        supplierRenamed: supplierRenamedSample.map((product) => {
          const change = product.supplierNameChange as { to?: string } | null;
          return {
            id: product.id,
            slug: product.slug,
            name: change?.to
              ? `${product.name} — у поставщика теперь «${change.to}»`
              : product.name,
          };
        }),
      },
    };
  }

  /**
   * Same normalized name + same brand from different Product rows usually
   * means the same supplier item imported twice (e.g. by two sources).
   */
  private findDuplicateGroups(
    products: Array<{
      id: string;
      name: string;
      slug: string;
      brandId: string | null;
    }>,
  ): DuplicateGroup[] {
    const groups = new Map<string, DuplicateGroup['products']>();
    for (const product of products) {
      const normalized = normalizeName(product.name);
      if (!normalized) continue;
      const key = `${product.brandId ?? '-'}::${normalized}`;
      const list = groups.get(key) ?? [];
      list.push({
        id: product.id,
        name: product.name,
        slug: product.slug,
        sources: [],
      });
      groups.set(key, list);
    }

    return [...groups.entries()]
      .filter(([, list]) => list.length > 1)
      .map(([key, list]) => ({ key: key.split('::')[1], products: list }))
      .sort((a, b) => b.products.length - a.products.length);
  }

  /** Fills in supplier names for the groups the report actually shows. */
  private async withSources(groups: DuplicateGroup[]) {
    const shown = groups.slice(0, SAMPLE_LIMIT);
    const ids = shown.flatMap((group) => group.products.map((p) => p.id));
    if (!ids.length) return groups;
    const offers = await this.prisma.sourceProduct.findMany({
      where: { productId: { in: ids } },
      select: { productId: true, source: { select: { name: true } } },
    });
    const byProduct = new Map<string, Set<string>>();
    for (const offer of offers) {
      if (!offer.productId) continue;
      const names = byProduct.get(offer.productId) ?? new Set<string>();
      names.add(offer.source.name);
      byProduct.set(offer.productId, names);
    }
    for (const group of shown) {
      for (const product of group.products) {
        product.sources = [...(byProduct.get(product.id) ?? [])];
      }
    }
    return groups;
  }

  /** Supplier names that are all caps read badly on the storefront. */
  private isShoutyName(name: string) {
    const letters = name.replace(/[^a-zа-яё]/gi, '');
    if (letters.length < 8) return false;
    return letters === letters.toUpperCase();
  }
}
