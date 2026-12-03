import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { rankBrandShowcase } from './brand-showcase';

/**
 * How long the public brand list is shared. Every server render of a
 * catalogue page asks for it (the brand facet), crawlers walk thousands of
 * filter URLs, and each answer counted the published products of all ~650
 * brands: 512 000 calls, ~164 ms each, the database's single biggest cost
 * (pg_stat_statements, 2026-11-03…23). Counts drift slowly; a new brand shows
 * up within this.
 */
export const BRANDS_CACHE_TTL_MS = 10 * 60_000;

type PublicBrands = Awaited<ReturnType<BrandsService['findAllUncached']>>;

/** The home page's brand row: how many tiles, and how long it is shared. */
export const SHOWCASE_LIMIT = 12;
export const SHOWCASE_CACHE_TTL_MS = 30 * 60_000;

export interface BrandShowcaseTile {
  id: string;
  name: string;
  slug: string;
  logo: string | null;
  count: number;
  sections: Array<{ name: string; slug: string }>;
}

@Injectable()
export class BrandsService {
  constructor(private prisma: PrismaService) {}

  private cache: { promise: Promise<PublicBrands>; expiresAt: number } | null =
    null;

  private showcaseCache: {
    promise: Promise<BrandShowcaseTile[]>;
    expiresAt: number;
  } | null = null;

  /**
   * The home page's «Бренды» (brand-showcase.ts), shared for
   * SHOWCASE_CACHE_TTL_MS: it groups every published product by brand and
   * category, which the home page must not pay for on each render.
   */
  showcase(now = Date.now()): Promise<BrandShowcaseTile[]> {
    if (this.showcaseCache && this.showcaseCache.expiresAt > now) {
      return this.showcaseCache.promise;
    }
    const promise = this.showcaseUncached();
    this.showcaseCache = { promise, expiresAt: now + SHOWCASE_CACHE_TTL_MS };
    promise.catch(() => {
      if (this.showcaseCache?.promise === promise) this.showcaseCache = null;
    });
    return promise;
  }

  private async showcaseUncached(): Promise<BrandShowcaseTile[]> {
    const [categories, grouped] = await Promise.all([
      this.prisma.category.findMany({
        select: {
          id: true,
          parentId: true,
          name: true,
          slug: true,
          isVisible: true,
        },
      }),
      this.prisma.product.groupBy({
        by: ['brandId', 'categoryId'],
        where: { status: 'PUBLISHED', brandId: { not: null } },
        _count: { _all: true },
      }),
    ]);
    // A few spare in case a brand row cannot be shown (no slug).
    const ranked = rankBrandShowcase(
      categories,
      grouped.map((row) => ({
        brandId: row.brandId,
        categoryId: row.categoryId,
        count: row._count._all,
      })),
      SHOWCASE_LIMIT + 4,
    );
    const brands = await this.prisma.brand.findMany({
      where: {
        id: { in: ranked.map((entry) => entry.brandId) },
        slug: { not: '' },
      },
      select: { id: true, name: true, slug: true, logo: true },
    });
    const byId = new Map(brands.map((brand) => [brand.id, brand]));
    return ranked
      .filter((entry) => byId.has(entry.brandId))
      .slice(0, SHOWCASE_LIMIT)
      .map((entry) => {
        const brand = byId.get(entry.brandId)!;
        return {
          id: brand.id,
          name: brand.name,
          slug: brand.slug,
          logo: brand.logo?.trim() || null,
          count: entry.count,
          sections: entry.sections,
        };
      });
  }

  /**
   * The public list, shared for BRANDS_CACHE_TTL_MS. The promise is cached, so
   * a burst of renders waits for one query instead of starting its own; a
   * failure is not kept. Callers only serialise it.
   */
  findAll(now = Date.now()): Promise<PublicBrands> {
    if (this.cache && this.cache.expiresAt > now) return this.cache.promise;
    const promise = this.findAllUncached();
    this.cache = { promise, expiresAt: now + BRANDS_CACHE_TTL_MS };
    promise.catch(() => {
      if (this.cache?.promise === promise) this.cache = null;
    });
    return promise;
  }

  private findAllUncached() {
    return this.prisma.brand.findMany({
      // A brand whose slug is empty has no landing page and no usable filter
      // value — production carries one such row (supplier name ","), created
      // before `upsertBrand` started rejecting names that slugify to nothing.
      //
      // A brand with nothing published is not listed either: its tile reads
      // «0 товаров» and links to an empty page (the same rule as categories).
      // Admin screens use `/admin/brands`, which still lists every row.
      where: {
        slug: { not: '' },
        products: { some: { status: 'PUBLISHED' } },
      },
      include: {
        _count: {
          select: { products: { where: { status: 'PUBLISHED' } } },
        },
      },
      orderBy: { name: 'asc' },
    });
  }

  /** Brand landing page payload: categories the brand has published products in. */
  async getCategories(slug: string) {
    const brand = await this.prisma.brand.findFirst({
      where: { OR: [{ slug }, { id: slug }] },
      select: {
        id: true,
        name: true,
        slug: true,
        logo: true,
        description: true,
        seoTitle: true,
        seoDescription: true,
      },
    });
    if (!brand) {
      // A brand merged into another (admin «Объединить») leaves a
      // `BrandAlias`: its old page moves to the survivor instead of a 404.
      const alias = await this.prisma.brandAlias.findUnique({
        where: { slug },
        select: { brand: { select: { slug: true } } },
      });
      if (alias?.brand.slug) {
        throw new NotFoundException({
          message: 'Brand moved',
          code: 'BRAND_MERGED',
          redirectTo: alias.brand.slug,
        });
      }
      throw new NotFoundException('Brand not found');
    }
    // The parser seeds both SEO fields with the name — that is «not written»,
    // and the page builds its own title then (as categories do).
    const own = (value: string | null) =>
      value?.trim() && value.trim() !== brand.name ? value.trim() : null;

    const counts = await this.prisma.product.groupBy({
      by: ['categoryId'],
      where: { brandId: brand.id, status: 'PUBLISHED' },
      _count: { _all: true },
    });

    const categories = counts.length
      ? await this.prisma.category.findMany({
          // A hidden category (the parsers' «Неразобранные товары
          // поставщиков», or a branch an admin switched off) is not a link a
          // brand page may offer — the same rule as the tree and the facets.
          where: {
            id: { in: counts.map((item) => item.categoryId) },
            isVisible: true,
          },
          select: { id: true, name: true, slug: true },
        })
      : [];
    const countByCategory = new Map(
      counts.map((item) => [item.categoryId, item._count._all]),
    );
    // A published «категория + бренд» landing: the brand page links to its
    // pretty URL (`/catalog/<category>/<brand>`) instead of the filtered view.
    const landings = new Set(
      (
        await this.prisma.brandCategoryLanding.findMany({
          where: { brandId: brand.id, isPublished: true },
          select: { categoryId: true },
        })
      ).map((row) => row.categoryId),
    );

    return {
      brand: {
        ...brand,
        description: brand.description?.trim() || null,
        seoTitle: own(brand.seoTitle),
        seoDescription: own(brand.seoDescription),
      },
      categories: categories
        .map((category) => ({
          ...category,
          count: countByCategory.get(category.id) ?? 0,
          landing: landings.has(category.id),
        }))
        .sort(
          (a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ru'),
        ),
    };
  }
}
