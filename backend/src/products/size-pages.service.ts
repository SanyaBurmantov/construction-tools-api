import { Injectable, NotFoundException } from '@nestjs/common';
import { TtlValue } from '../common/utils/ttl-cache';
import { PrismaService } from '../prisma/prisma.service';
import { COMPRESSOR_SPECS } from './compressor-pages';
import { recommendationCard } from './relations/recommendations.service';
import { RECOMMENDATION_CARD_SELECT } from './relations/relation-select';
import {
  buildSizePages,
  familySiblings,
  sameThread,
  SIZE_FAMILIES,
  SIZE_PREFIXES,
  type SizeFamily,
  type SizePage,
} from './size-pages';

const PAGE_SIZE = 24;
const PAIR_LIMIT = 8;
/** Остатки прайса меняются раз в две недели: десяти минут свежести хватает. */
const CACHE_MS = 10 * 60_000;

/**
 * Ветки, где лежит электроинструмент и подъёмное оборудование. `pathKey` — путь
 * поставщика: торцовочные пилы на сайте стоят в «Электроинструменте», а путь у
 * них остался от прежней ветки.
 */
const TOOL_BRANCHES = [
  'elektroinstrument',
  'elektroinstrumenty-bull-makita-wortex-fiolent',
  'podemnoe-oborudovanie',
];

@Injectable()
export class SizePagesService {
  constructor(private readonly prisma: PrismaService) {}

  private readonly pages = new TtlValue<SizePage[]>(CACHE_MS);

  private all() {
    return this.pages.get(async () => {
      const [rows, compressors, tools] = await Promise.all([
        this.prisma.product.findMany({
          where: {
            status: 'PUBLISHED',
            stockStatus: 'in_stock',
            OR: SIZE_PREFIXES.map((prefix) => ({
              name: { startsWith: prefix },
            })),
          },
          select: { id: true, name: true, stockQuantity: true },
        }),
        this.compressors(),
        this.powerTools(),
      ]);
      return buildSizePages(
        [...rows, ...compressors, ...tools].map((row) => ({
          ...row,
          stockQuantity: row.stockQuantity ?? 0,
        })),
      );
    });
  }

  /** Литры и вольты у компрессора часто только в характеристиках. */
  private async compressors() {
    const rows = await this.prisma.product.findMany({
      where: {
        status: 'PUBLISHED',
        stockStatus: 'in_stock',
        name: { contains: 'компрессор', mode: 'insensitive' },
        category: {
          OR: [
            { pathKey: 'kompressory' },
            { pathKey: { startsWith: 'kompressory/' } },
          ],
        },
      },
      select: {
        id: true,
        name: true,
        stockQuantity: true,
        productSpecs: {
          where: { specification: { name: { in: COMPRESSOR_SPECS } } },
          select: { value: true, specification: { select: { name: true } } },
        },
      },
    });
    return rows.map(({ productSpecs, ...row }) => ({
      ...row,
      specs: Object.fromEntries(
        productSpecs.map((spec) => [spec.specification.name, spec.value]),
      ),
    }));
  }

  /** Названия начинаются по-разному, поэтому берётся ветка целиком. */
  private async powerTools() {
    const rows = await this.prisma.product.findMany({
      where: {
        status: 'PUBLISHED',
        stockStatus: 'in_stock',
        category: {
          OR: TOOL_BRANCHES.flatMap((key) => [
            { pathKey: key },
            { pathKey: { startsWith: `${key}/` } },
          ]),
        },
      },
      select: {
        id: true,
        name: true,
        stockQuantity: true,
        brand: { select: { name: true } },
      },
    });
    return rows.map(({ brand, ...row }) => ({ ...row, brand: brand?.name }));
  }

  /**
   * Все страницы по семействам; `category` — только для этого раздела,
   * `brand` (slug) — только те, где есть товар этой марки.
   */
  async list(category?: string, brand?: string) {
    const inSection = (await this.all()).filter(
      ({ family }) =>
        !category || SIZE_FAMILIES[family].categories.includes(category),
    );
    const pages = brand ? await this.withBrand(inSection, brand) : inSection;
    return (Object.keys(SIZE_FAMILIES) as SizeFamily[])
      .filter(
        (family) =>
          !category || SIZE_FAMILIES[family].categories.includes(category),
      )
      .map((family) => ({
        family,
        title: SIZE_FAMILIES[family].title,
        pages: pages
          .filter((page) => page.family === family)
          .map(({ slug, h1, ids }) => ({ slug, h1, count: ids.length })),
      }))
      .filter((group) => group.pages.length);
  }

  private async withBrand(pages: SizePage[], brand: string) {
    if (!pages.length) return [];
    const rows = await this.prisma.product.findMany({
      where: {
        id: { in: [...new Set(pages.flatMap((page) => page.ids))] },
        brand: { slug: brand },
      },
      select: { id: true },
    });
    const own = new Set(rows.map((row) => row.id));
    return pages.filter((page) => page.ids.some((id) => own.has(id)));
  }

  async get(slug: string, page: number) {
    const all = await this.all();
    const found = all.find((row) => row.slug === slug);
    const total = found?.ids.length ?? 0;
    const pages = Math.ceil(total / PAGE_SIZE);
    if (!found || page > pages) throw new NotFoundException('Нет страницы');
    const { ids, pair, ...facts } = found;
    const [products, pairIds] = await Promise.all([
      this.cards(ids.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)),
      pair
        ? this.prisma.$queryRaw<Array<{ id: string }>>`
            SELECT "id" FROM "Product"
            WHERE "name" LIKE ${`${pair.prefix}%`} AND "name" ~ ${pair.pattern}
              AND "status" = 'PUBLISHED' AND "stockStatus" = 'in_stock'
            ORDER BY "stockQuantity" DESC NULLS LAST, "id"
            LIMIT ${PAIR_LIMIT}`
        : [],
    ]);
    return {
      ...facts,
      familyTitle: SIZE_FAMILIES[facts.family].title,
      categorySlug: SIZE_FAMILIES[facts.family].categories[0],
      sameThread: sameThread(all, slug),
      siblings: familySiblings(all, slug),
      pair:
        pair && pairIds.length
          ? {
              title: pair.title,
              products: await this.cards(pairIds.map((row) => row.id)),
            }
          : null,
      data: products,
      pagination: { page, pages, total, limit: PAGE_SIZE },
    };
  }

  /** Страницы подбора (/podbor/<slug>), в которые попадает этот товар. */
  async forProduct(
    productId: string,
  ): Promise<Array<{ slug: string; h1: string }>> {
    const pages: SizePage[] = await this.all().catch(() => [] as SizePage[]);
    return pages
      .filter((page) => page.ids.includes(productId))
      .map((page) => ({ slug: page.slug, h1: page.h1 }));
  }

  private async cards(ids: string[]) {
    const cards = await this.prisma.product.findMany({
      where: { id: { in: ids }, status: 'PUBLISHED' },
      select: RECOMMENDATION_CARD_SELECT,
    });
    const byId = new Map(cards.map((card) => [card.id, card]));
    return ids.flatMap((id) => {
      const card = byId.get(id);
      return card ? [recommendationCard(card)] : [];
    });
  }
}
