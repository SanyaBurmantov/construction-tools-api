import { Injectable, Logger } from '@nestjs/common';
import { ProductStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { FALLBACK_CATEGORY_SLUG } from '../common/constants/catalog';
import {
  MIN_SIMILARITY,
  placementFor,
  type PlacementNeighbour,
} from '../products/fallback-placement';

/** Namesakes asked per product; the rule votes over these. */
const NEIGHBOURS = 10;

/** Same cap and reason as the category-fit repair: a wrong rule shows first. */
const MAX_MOVES_PER_RUN = 300;

export type FallbackPlacementReport = {
  /** Products in the fallback category when the pass started. */
  scanned: number;
  moved: number;
  /** The run hit its cap; the rest is moved the next night. */
  capped?: boolean;
};

/**
 * Takes products out of the parsers' hidden fallback category
 * («Неразобранные товары поставщиков») into the category their closest
 * published namesakes live in (`products/fallback-placement.ts`).
 *
 * Every night, over the whole fallback (a few hundred products, one indexed
 * trigram query each): a supplier keeps adding products it files nowhere, and
 * until now only an admin could move them. A re-parse does not drag a placed
 * product back — `ProductIdentityService` never lets the fallback override a
 * real category.
 */
@Injectable()
export class FallbackPlacementService {
  private readonly logger = new Logger(FallbackPlacementService.name);

  constructor(private readonly prisma: PrismaService) {}

  async place(dryRun = false): Promise<FallbackPlacementReport> {
    const fallback = await this.prisma.category.findUnique({
      where: { slug: FALLBACK_CATEGORY_SLUG },
      select: { id: true },
    });
    if (!fallback) return { scanned: 0, moved: 0 };

    const rows = await this.prisma.product.findMany({
      where: {
        categoryId: fallback.id,
        status: { not: ProductStatus.ARCHIVED },
      },
      orderBy: { id: 'asc' },
      select: { id: true, name: true, lockedFields: true },
    });

    let moved = 0;
    let capped = false;
    for (const row of rows) {
      // An admin put it here: their choice outlives every rule.
      if (row.lockedFields.includes('categoryId')) continue;

      const target = placementFor(
        row.name,
        await this.neighbours(row.name, fallback.id),
      );
      if (!target) continue;

      moved++;
      this.logger.log(
        `${dryRun ? '[превью] ' : ''}«${row.name}» → «${target.categoryName}» (${target.votes} из ${NEIGHBOURS} соседей)`,
      );
      if (!dryRun) {
        await this.prisma.product.update({
          where: { id: row.id },
          data: { categoryId: target.categoryId },
        });
      }
      if (moved >= MAX_MOVES_PER_RUN) {
        capped = true;
        break;
      }
    }

    this.logger.log(
      `Неразобранные товары${dryRun ? ' (превью)' : ''}: ${rows.length}, разложено ${moved}`,
    );
    return { scanned: rows.length, moved, ...(capped ? { capped } : {}) };
  }

  /**
   * The closest published products in listable categories. `%` is what lets
   * the planner use `Product_name_idx` (GIN, trigram); its threshold is
   * pg_trgm's default 0.3, the rule's own floor.
   */
  private neighbours(
    name: string,
    fallbackId: string,
  ): Promise<PlacementNeighbour[]> {
    return this.prisma.$queryRaw<PlacementNeighbour[]>`
      SELECT p."name", p."categoryId", c."name" AS "categoryName",
             similarity(p."name", ${name})::float AS "similarity"
      FROM "Product" p
      JOIN "Category" c ON c."id" = p."categoryId"
      WHERE p."name" % ${name}
        AND p."status" = 'PUBLISHED'
        AND p."categoryId" <> ${fallbackId}
        AND c."isVisible" = true
        AND similarity(p."name", ${name}) >= ${MIN_SIMILARITY}
      ORDER BY 4 DESC, p."id"
      LIMIT ${NEIGHBOURS}
    `;
  }
}
