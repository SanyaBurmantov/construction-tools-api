import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ProductCategoryFitService } from '../parser/categories/product-category-fit.service';
import { CATEGORY_FIT_RULE_VERSION } from '../products/category-fit';

/** Ids and names per round trip — short columns only, never a description. */
const CHUNK = 500;

/**
 * Moves a night. A rule that turns out to be wrong must not be able to
 * scramble the catalogue before anyone sees it; the cursor keeps the rest for
 * the next run, so the pass finishes a few nights later either way.
 */
const MAX_MOVES_PER_RUN = 300;

/**
 * Where the pass got to under the current rule: the last product id done, or
 * `done`. A new rule version is a new key, so the pass starts over.
 */
export const CATEGORY_FIT_CURSOR_KEY = `productCategoryFit.cursor.v${CATEGORY_FIT_RULE_VERSION}`;
const DONE = 'done';

export type ProductCategoryRepairReport = {
  scanned: number;
  moved: number;
  /** Misfiled with no better neighbour: reported, left where it is. */
  stuck: number;
  /** The pass had already finished under this rule: nothing was read. */
  alreadyDone?: boolean;
  /** The run hit its cap; the rest is waiting for the next one. */
  capped?: boolean;
};

/**
 * Puts already-imported products into the category their own name asks for.
 *
 * The parse does this for every product it reads
 * (`ProductIdentityService.withFittingCategory`) — that is the fix for the
 * cause. This is the other half: a full queue cycle is days, not minutes
 * (33 000 URLs pending at th-tool.by and 45 000 at dukon.by on 2026-12-05, at
 * a batch of 150 every half hour — the 5–7 day price cycle), and a card whose
 * offer has been delisted is not parsed again at all. The misfiled products
 * are in the shop now, so they are fixed now rather than over the next week.
 *
 * Once per `CATEGORY_FIT_RULE_VERSION`, by id order, resumable through its
 * cursor, and capped per run. A product whose `categoryId` an admin edited is
 * skipped — `lockedFields` is what says so.
 */
@Injectable()
export class ProductCategoryRepairService {
  private readonly logger = new Logger(ProductCategoryRepairService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly fit: ProductCategoryFitService,
  ) {}

  async repair(dryRun = false): Promise<ProductCategoryRepairReport> {
    const cursor = await this.prisma.siteSetting.findUnique({
      where: { key: CATEGORY_FIT_CURSOR_KEY },
      select: { value: true },
    });
    if (cursor?.value === DONE && !dryRun) {
      return { scanned: 0, moved: 0, stuck: 0, alreadyDone: true };
    }

    // A dry run always previews from the start: it is the admin asking what
    // the rule would do, not the nightly pass continuing.
    let afterId = dryRun ? '' : (cursor?.value ?? '');
    let scanned = 0;
    let moved = 0;
    let stuck = 0;
    let capped = false;

    for (;;) {
      const rows = await this.prisma.product.findMany({
        where: { id: { gt: afterId } },
        orderBy: { id: 'asc' },
        take: CHUNK,
        select: {
          id: true,
          name: true,
          categoryId: true,
          lockedFields: true,
        },
      });
      if (!rows.length) break;

      for (const row of rows) {
        scanned++;
        afterId = row.id;
        // An admin moved this product: their choice outlives every rule.
        if (row.lockedFields.includes('categoryId')) continue;

        const verdict = await this.fit.verdictFor(row.name, row.categoryId);
        if (verdict.fits) continue;
        if (!verdict.moveTo) {
          stuck++;
          continue;
        }

        moved++;
        this.logger.log(
          `${dryRun ? '[превью] ' : ''}«${row.name}» → «${verdict.moveTo.name}» (${verdict.moveTo.pathKey})`,
        );
        if (!dryRun) {
          await this.prisma.product.update({
            where: { id: row.id },
            data: { categoryId: verdict.moveTo.id },
          });
        }
        if (moved >= MAX_MOVES_PER_RUN) {
          capped = true;
          break;
        }
      }

      if (capped) break;
      if (!dryRun) await this.saveCursor(afterId);
    }

    if (!dryRun) await this.saveCursor(capped ? afterId : DONE);
    this.logger.log(
      `Категории по названию товара v${CATEGORY_FIT_RULE_VERSION}${dryRun ? ' (превью)' : ''}: просмотрено ${scanned}, перенесено ${moved}, без адреса ${stuck}`,
    );
    return { scanned, moved, stuck, ...(capped ? { capped } : {}) };
  }

  private async saveCursor(value: string) {
    await this.prisma.siteSetting.upsert({
      where: { key: CATEGORY_FIT_CURSOR_KEY },
      create: { key: CATEGORY_FIT_CURSOR_KEY, value },
      update: { value },
    });
  }
}
