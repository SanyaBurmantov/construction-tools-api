import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CategoriesService } from '../categories/categories.service';

@Injectable()
export class LandingLinksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly categories: CategoriesService,
  ) {}

  private cache: {
    promise: ReturnType<LandingLinksService['load']>;
    expiresAt: number;
    pending: boolean;
  } | null = null;

  invalidate() {
    this.cache = null;
  }

  all(now = Date.now()) {
    if (this.cache && (this.cache.pending || this.cache.expiresAt > now))
      return this.cache.promise;
    const promise = this.load();
    this.cache = { promise, expiresAt: now + 60_000, pending: true };
    void promise.then(
      () => {
        if (this.cache?.promise === promise) this.cache.pending = false;
      },
      () => {},
    );
    promise.catch(() => {
      if (this.cache?.promise === promise) this.cache = null;
    });
    return promise;
  }

  async list(category?: string, brand?: string) {
    return (await this.all())
      .filter(
        (row) =>
          (!category || row.categorySlug === category) &&
          (!brand || row.brandSlug === brand),
      )
      .map(({ categoryId: _id, ...row }) => row);
  }

  async nearest(brandId: string | null, categoryIds: Array<string | null>) {
    if (!brandId) return null;
    const rows = await this.all();
    for (const id of categoryIds) {
      const row = rows.find(
        (item) => item.categoryId === id && item.brandId === brandId,
      );
      if (row) return { path: this.path(row), h1: row.h1 };
    }
    return null;
  }

  path(row: { categorySlug: string; brandSlug: string }) {
    return `/catalog/${row.categorySlug}/${row.brandSlug}`;
  }

  private async load() {
    const rows = await this.prisma.brandCategoryLanding.findMany({
      where: { isPublished: true },
      select: {
        categoryId: true,
        h1: true,
        updatedAt: true,
        category: { select: { slug: true } },
        brand: { select: { id: true, slug: true, name: true } },
      },
    });
    if (!rows.length) return [];
    const [listable, categories, counts] = await Promise.all([
      this.categories.listableByIds(rows.map((row) => row.categoryId)),
      this.prisma.category.findMany({ select: { id: true, parentId: true } }),
      this.prisma.product.groupBy({
        by: ['categoryId', 'brandId'],
        where: {
          status: 'PUBLISHED',
          brandId: { in: [...new Set(rows.map((row) => row.brand.id))] },
        },
        _count: { _all: true },
      }),
    ]);
    const parents = new Map(categories.map((row) => [row.id, row.parentId]));
    const totals = new Map<string, number>();
    for (const count of counts) {
      const seen = new Set<string>();
      for (
        let id: string | null = count.categoryId;
        id && !seen.has(id);
        id = parents.get(id) ?? null
      ) {
        seen.add(id);
        const key = `${id}:${count.brandId}`;
        totals.set(key, (totals.get(key) ?? 0) + count._count._all);
      }
    }
    return rows
      .filter((row) => listable.has(row.categoryId))
      .map((row) => ({
        categoryId: row.categoryId,
        categorySlug: row.category.slug,
        brandSlug: row.brand.slug,
        brandId: row.brand.id,
        brandName: row.brand.name,
        h1: row.h1,
        productCount: totals.get(`${row.categoryId}:${row.brand.id}`) ?? 0,
        updatedAt: row.updatedAt,
      }))
      .filter((row) => row.productCount > 0)
      .sort(
        (a, b) =>
          b.productCount - a.productCount ||
          a.brandName.localeCompare(b.brandName, 'ru'),
      );
  }
}
