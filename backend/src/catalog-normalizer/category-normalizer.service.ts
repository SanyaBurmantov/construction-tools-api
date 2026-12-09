import { resolveCategoryKey } from '../categories/resolve-category-key';
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CategoryMergeService } from '../admin/category-merge.service';
import {
  PARSER_SOURCES,
  ParserSettingsService,
} from '../parser/parser-settings.service';
import { FALLBACK_CATEGORY_SLUG } from '../common/constants/catalog';
import {
  canonicalRootFor,
  isPlaceholderCategory,
  normalizeCategoryName,
} from '../parser/categories/taxonomy';
import {
  TAXONOMY_MERGES,
  taxonomyMergeProblems,
} from '../parser/categories/taxonomy-merges';

export type CategoryNormalizeReport = {
  /** Products hidden because their source's own filters exclude them now. */
  filteredOut: number;
  /**
   * Products this pass had hidden that their source's filters allow again,
   * put back on sale (they still have a live offer and a price).
   */
  filteredBack: number;
  /** Products moved out of a placeholder category into the unsorted one. */
  placeholderProductsMoved: number;
  /** Placeholder / merchandising-tag categories removed. */
  placeholdersRemoved: number;
  /** Supplier roots merged into a canonical root. */
  rootsMerged: number;
  /**
   * Parallel sections folded into one page (`taxonomy-merges.ts`): «Головки
   * торцовые» into «Торцевые головки», the four «Съёмники» into one…
   */
  parallelSectionsMerged: number;
  /** Categories deleted for holding neither products nor children. */
  emptyCategoriesRemoved: number;
  /**
   * Categories whose `seoTitle` / `seoDescription` was only an echo of their
   * own name and is now empty, so the admin shows the field as unwritten.
   */
  seoEchoesCleared: number;
  /** Nothing was written — the run only reported what it would do. */
  dryRun: boolean;
  /**
   * Roots this run did not touch and could not classify. The judgement calls:
   * add them to `taxonomy.ts` once a human has made the call.
   */
  unmappedRoots: Array<{ name: string; slug: string; products: number }>;
};

/** Two names that differ only in case, «ё» or spaces are one name. */
const same = (left: string, right: string) =>
  left.trim().toLowerCase().replace(/ё/g, 'е') ===
  right.trim().toLowerCase().replace(/ё/g, 'е');

/** Ids in batches, so one `updateMany` never carries 3 000 of them. */
function chunks<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let at = 0; at < items.length; at += size) {
    out.push(items.slice(at, at + size));
  }
  return out;
}

type CategoryNode = {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
};

/**
 * Makes the category tree source-independent, which is what the storefront
 * needs and what the parsers alone cannot deliver.
 *
 * A parser can only build the tree its supplier describes. Three suppliers
 * describing the same shop produced 52 root categories, a root literally named
 * `!!ПУСТО!!` holding 316 products, and 408 cosmetics products imported before
 * the category filter that excludes them was written.
 *
 * Every step is idempotent and has a `dryRun` mode, because merging categories
 * moves products and is tedious to unpick.
 */
@Injectable()
export class CategoryNormalizerService {
  private readonly logger = new Logger(CategoryNormalizerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly merges: CategoryMergeService,
    private readonly settings: ParserSettingsService,
  ) {}

  async normalize(dryRun = false): Promise<CategoryNormalizeReport> {
    // Order matters. Filtering reads the tree as the suppliers built it, so it
    // runs before any merge renames a branch; the curated section merges run
    // after the root merges (a rule's `pathKey` is the one a root merge has
    // already re-keyed); pruning runs last, once the merges have emptied
    // whatever they are going to empty.
    const { hidden: filteredOut, restored: filteredBack } =
      await this.applySourceCategoryFilters(dryRun);
    const placeholders = await this.absorbPlaceholderCategories(dryRun);
    const rootsMerged = await this.unifyRoots(dryRun);
    const parallelSectionsMerged = await this.mergeParallelSections(dryRun);
    const emptyCategoriesRemoved = await this.pruneEmptyCategories(dryRun);
    const seoEchoesCleared = await this.clearNameEchoSeo(dryRun);
    const unmappedRoots = await this.findUnmappedRoots();

    const report: CategoryNormalizeReport = {
      filteredOut,
      filteredBack,
      ...placeholders,
      rootsMerged,
      parallelSectionsMerged,
      emptyCategoriesRemoved,
      seoEchoesCleared,
      dryRun,
      unmappedRoots,
    };

    this.logger.log(
      `Category normalization${dryRun ? ' (dry run)' : ''}: ${JSON.stringify({
        ...report,
        unmappedRoots: unmappedRoots.length,
      })}`,
    );
    return report;
  }

  /**
   * Clears a category's `seoTitle` / `seoDescription` when it is only an echo
   * of its own name.
   *
   * `CategoryTreeService` seeded both fields with the name until 2026-12-05,
   * so 2 715 of 3 312 categories carried «Компрессоры» as the title of
   * «Компрессоры». Nothing was visibly wrong — the storefront treats a title
   * equal to the name as unwritten and renders its own template, exactly as
   * `/brand/:slug` does — but the admin showed the field as filled, which is
   * what kept the «пустое поле» filter from offering those categories for a
   * text and a human from seeing what is still unwritten. Clearing is
   * lossless and idempotent: the second night finds nothing.
   *
   * Compared on the normalised value (case, «ё», spaces), so «компрессоры »
   * counts as an echo too.
   */
  private async clearNameEchoSeo(dryRun: boolean): Promise<number> {
    const rows = await this.prisma.category.findMany({
      select: { id: true, name: true, seoTitle: true, seoDescription: true },
    });
    const echo = (value: string, name: string) =>
      Boolean(value) && same(value, name);

    const titles: string[] = [];
    const descriptions: string[] = [];
    for (const row of rows) {
      if (echo(row.seoTitle, row.name)) titles.push(row.id);
      if (echo(row.seoDescription, row.name)) descriptions.push(row.id);
    }
    const cleared = new Set([...titles, ...descriptions]).size;
    if (dryRun || !cleared) return cleared;

    for (const chunk of chunks(titles, 500)) {
      await this.prisma.category.updateMany({
        where: { id: { in: chunk } },
        data: { seoTitle: '' },
      });
    }
    for (const chunk of chunks(descriptions, 500)) {
      await this.prisma.category.updateMany({
        where: { id: { in: chunk } },
        data: { seoDescription: '' },
      });
    }
    return cleared;
  }

  /**
   * Re-applies each source's category include/exclude filters to what is
   * already imported.
   *
   * At parse time an excluded product is never created — the URL is marked
   * SKIPPED. But the filters are runtime settings that get tightened *after*
   * an import: `TH_TOOLS_CATEGORY_EXCLUDE_REGEX` once listed `косметика`, and
   * the catalogue still carried 408 cosmetics products from before it existed.
   * Those are not a taxonomy problem to be reorganised — they are products the
   * operator has already said this shop does not sell.
   *
   * **The filter is matched against the supplier's own chain**
   * (`SourceCategory`), exactly what the parser tested — never against our
   * tree. Our tree is not the supplier's: b2bit's branch starts *below* its
   * «Стройка и ремонт» department (`b2bitCatalogBranch`), so its include
   * `^Стройка и ремонт` matched none of our categories and this pass hid every
   * b2bit product each night from 2026-11-20 (~4 780 of them), while the
   * daytime re-read put them back one by one.
   *
   * Excluded products are hidden, not deleted, and the hide is a SYSTEM
   * status. The same pass puts back on sale what the filters allow again — a
   * SYSTEM-hidden product of the source whose every offer sits in an allowed
   * category and that still has a live offer and a price (the condition
   * `OffersService.publishIfReady` applies on a parse), so loosening a regex
   * or fixing this pass needs no button. A status an admin set is never
   * touched.
   */
  private async applySourceCategoryFilters(
    dryRun: boolean,
  ): Promise<{ hidden: number; restored: number }> {
    let hidden = 0;
    let restored = 0;

    for (const source of PARSER_SOURCES) {
      const filters = await this.settings.getCategoryFilters(source.code);
      const include = this.compile(filters.include, source.code, 'include');
      const exclude = this.compile(filters.exclude, source.code, 'exclude');
      if (!include && !exclude) continue;

      const nodes = await this.prisma.sourceCategory.findMany({
        where: { source: { code: source.code } },
        select: { id: true, name: true, parentId: true },
      });
      const chains = this.buildNameChains(nodes);
      const excludedIds = [...chains]
        .filter(([, chain]) => {
          const haystack = chain.join(' / ');
          return (
            (include && !include.test(haystack)) ||
            (exclude && exclude.test(haystack))
          );
        })
        .map(([id]) => id);

      // Only products this source alone brought in. A product carried by two
      // suppliers must not be hidden because one of them filters it.
      const hideWhere = {
        status: 'PUBLISHED' as const,
        statusSource: 'SYSTEM' as const,
        sourceProducts: {
          every: { source: { code: source.code } },
          some: {
            source: { code: source.code },
            sourceCategoryId: { in: excludedIds },
          },
        },
      };
      const restoreWhere = {
        status: 'HIDDEN' as const,
        statusSource: 'SYSTEM' as const,
        priceValue: { gt: 0 },
        sourceProducts: {
          every: {
            source: { code: source.code },
            sourceCategoryId: { not: null, notIn: excludedIds },
          },
          some: { source: { code: source.code }, price: { gt: 0 } },
        },
      };

      if (dryRun) {
        if (excludedIds.length)
          hidden += await this.prisma.product.count({ where: hideWhere });
        restored += await this.prisma.product.count({ where: restoreWhere });
        continue;
      }

      if (excludedIds.length) {
        const result = await this.prisma.product.updateMany({
          where: hideWhere,
          data: { status: 'HIDDEN' },
        });
        if (result.count) {
          this.logger.log(
            `${source.code}: hid ${result.count} products in categories its filters exclude`,
          );
        }
        hidden += result.count;
      }

      const back = await this.prisma.product.updateMany({
        where: restoreWhere,
        data: { status: 'PUBLISHED' },
      });
      if (back.count) {
        this.logger.log(
          `${source.code}: put back on sale ${back.count} products its filters allow`,
        );
      }
      restored += back.count;
    }

    return { hidden, restored };
  }

  /**
   * Moves products out of placeholder and merchandising-tag categories into the
   * unsorted category, then removes the category.
   *
   * `!!ПУСТО!!` is a supplier's way of saying "no category"; `Акция` is what
   * `onSale` already answers. Neither should be a department the storefront
   * lists, and the unsorted category is where the admin catalogue tools look
   * for products that need placing.
   */
  private async absorbPlaceholderCategories(dryRun: boolean): Promise<{
    placeholderProductsMoved: number;
    placeholdersRemoved: number;
  }> {
    const nodes = await this.loadTree();
    const placeholders = nodes.filter(
      (node) =>
        isPlaceholderCategory(node.name) &&
        node.slug !== FALLBACK_CATEGORY_SLUG,
    );
    if (!placeholders.length) {
      return { placeholderProductsMoved: 0, placeholdersRemoved: 0 };
    }

    const ids = placeholders.map((node) => node.id);
    const products = await this.prisma.product.count({
      where: { categoryId: { in: ids } },
    });

    if (dryRun) {
      return {
        placeholderProductsMoved: products,
        placeholdersRemoved: placeholders.length,
      };
    }

    const fallbackId = await this.ensureFallbackCategory();
    let removed = 0;

    for (const placeholder of placeholders) {
      if (placeholder.id === fallbackId) continue;
      try {
        // The merge service moves products, supplier mappings, pricing rules
        // and child categories, and leaves a redirect behind — so an indexed
        // URL does not start 404ing.
        await this.merges.merge(placeholder.id, fallbackId);
        removed++;
      } catch (error) {
        this.logger.warn(
          `Could not absorb placeholder category "${placeholder.name}": ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }

    return { placeholderProductsMoved: products, placeholdersRemoved: removed };
  }

  /**
   * Merges supplier roots that are the same department under another name,
   * using the hand-written synonym table in `taxonomy.ts`.
   *
   * Only roots: a supplier's deeper branches keep their own shape, which is
   * usually finer-grained than anything we would invent, and merging them would
   * be a much larger judgement call for much less benefit.
   */
  private async unifyRoots(dryRun: boolean): Promise<number> {
    const roots = (await this.loadTree()).filter((node) => !node.parentId);
    const byName = new Map(
      roots.map((root) => [normalizeCategoryName(root.name), root]),
    );

    let merged = 0;
    for (const root of roots) {
      const targetName = canonicalRootFor(root.name);
      if (!targetName) continue;

      const target = byName.get(normalizeCategoryName(targetName));
      if (!target) {
        // The canonical department does not exist in this catalogue, so there
        // is nothing to merge into. Renaming the root instead would be a
        // different (and reversible-by-hand) decision.
        this.logger.warn(
          `Canonical root "${targetName}" for "${root.name}" does not exist — skipped`,
        );
        continue;
      }
      if (target.id === root.id) continue;

      if (dryRun) {
        merged++;
        continue;
      }

      try {
        await this.merges.merge(root.id, target.id);
        this.logger.log(`Merged root "${root.name}" into "${target.name}"`);
        merged++;
      } catch (error) {
        this.logger.warn(
          `Could not merge root "${root.name}" into "${target.name}": ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }

    return merged;
  }

  /**
   * Folds the hand-written list of parallel sections
   * (`parser/categories/taxonomy-merges.ts`) into one page each.
   *
   * Idempotent in the only way that matters: once a merge has happened the
   * source `pathKey` is gone (it lives on as a `CategoryPathAlias` pointing
   * at the survivor), so the rule finds nothing and does nothing. A rule
   * whose source the suppliers never created is silent too; a rule whose
   * **target** is missing is a mistake in the list and says so in the log.
   */
  private async mergeParallelSections(dryRun: boolean): Promise<number> {
    const problems = taxonomyMergeProblems();
    if (problems.length) {
      // A broken list must not move products around; the spec catches this
      // before a deploy, this is the belt for a hand-edited DB.
      this.logger.error(
        `Parallel-section merges are not applied — the list is broken: ${problems.join('; ')}`,
      );
      return 0;
    }

    // Resolved one rule at a time, against the tree as the previous rules
    // left it: a key may be spelt by names or by slugs, or point at a section
    // an earlier rule has just moved (`resolveCategoryKey`).
    let merged = 0;
    for (const rule of TAXONOMY_MERGES) {
      const source = await resolveCategoryKey(this.prisma, rule.from);
      if (!source) continue;
      const target = await resolveCategoryKey(this.prisma, rule.into);
      if (!target) {
        this.logger.warn(
          `Parallel-section merge skipped: "${rule.into}" does not exist (for "${rule.from}")`,
        );
        continue;
      }
      if (source.id === target.id) continue;
      // A move is done once the section sits under its new parent.
      if (rule.asChild && source.parentId === target.id) continue;

      if (dryRun) {
        merged++;
        continue;
      }

      try {
        if (rule.asChild) {
          await this.merges.moveUnder(source.id, target.id);
          this.logger.log(
            `Moved "${source.name}" (${rule.from}) under "${target.name}" (${rule.into}): ${rule.why}`,
          );
        } else {
          await this.merges.merge(source.id, target.id);
          this.logger.log(
            `Merged "${source.name}" (${rule.from}) into "${target.name}" (${rule.into}): ${rule.why}`,
          );
        }
        merged++;
      } catch (error) {
        this.logger.warn(
          `Could not ${rule.asChild ? 'move' : 'merge'} "${rule.from}" into "${rule.into}": ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }

    return merged;
  }

  /**
   * Deletes categories that hold neither products nor children.
   *
   * These accumulate from supplier branches that were filtered out, merged
   * away, or simply never had a product attached. The storefront already
   * prunes them from the tree, so this is about the admin surface — 1685
   * categories to scroll when a few hundred are live.
   *
   * Repeats until nothing changes: deleting a leaf can orphan its parent.
   */
  private async pruneEmptyCategories(dryRun: boolean): Promise<number> {
    let removed = 0;

    for (let pass = 0; pass < 10; pass++) {
      // NOT EXISTS rather than Prisma's `{ none: {} }`, which compiles to the
      // NOT IN shape that stalled for minutes on the full catalogue
      // (see product-gaps.ts). Curated categories are configuration, not
      // debris, even while empty: pinned (featured), hand-ordered, hidden by
      // an admin, or moved by one (they carry a path alias).
      const empties = await this.prisma.$queryRaw<Array<{ id: string }>>`
        SELECT c."id" FROM "Category" c
        WHERE c."slug" <> ${FALLBACK_CATEGORY_SLUG}
          AND c."isFeatured" = false
          AND c."sortOrder" = 0
          AND c."isVisible" = true
          AND NOT EXISTS (SELECT 1 FROM "Product" p WHERE p."categoryId" = c."id")
          AND NOT EXISTS (SELECT 1 FROM "Category" k WHERE k."parentId" = c."id")
          AND NOT EXISTS (SELECT 1 FROM "SourceCategory" s WHERE s."mappedCategoryId" = c."id")
          AND NOT EXISTS (SELECT 1 FROM "PricingRule" r WHERE r."categoryId" = c."id")
          AND NOT EXISTS (SELECT 1 FROM "CategoryPathAlias" a WHERE a."categoryId" = c."id")
      `;
      if (!empties.length) break;
      if (dryRun) {
        removed += empties.length;
        break;
      }

      // One transaction per category: a single bad row used to fail the
      // whole `DELETE … IN (…)`, throw out of normalize() and skip the spec
      // pass every night.
      let removedThisPass = 0;
      for (const { id } of empties) {
        try {
          await this.prisma.$transaction([
            // Values left behind by products that moved to another category
            // still reference these specs (RESTRICT); they are stale.
            this.prisma.productSpecification.deleteMany({
              where: { specification: { categoryId: id } },
            }),
            this.prisma.specification.deleteMany({
              where: { categoryId: id },
            }),
            this.prisma.categoryRedirect.deleteMany({
              where: { categoryId: id },
            }),
            this.prisma.category.delete({ where: { id } }),
          ]);
          removedThisPass++;
        } catch (error) {
          this.logger.warn(
            `Could not prune empty category ${id}: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }
      removed += removedThisPass;
      if (!removedThisPass) break;
    }

    return removed;
  }

  /**
   * Roots the synonym table says nothing about. This is the queue of
   * judgement calls — "is `Оборудование` a department or a catch-all?" — that
   * a human answers by adding a line to `taxonomy.ts`.
   */
  private async findUnmappedRoots() {
    const roots = await this.prisma.category.findMany({
      where: { parentId: null, slug: { not: FALLBACK_CATEGORY_SLUG } },
      select: { id: true, name: true, slug: true },
      orderBy: { name: 'asc' },
    });

    const counts = await this.prisma.product.groupBy({
      by: ['categoryId'],
      where: { status: 'PUBLISHED' },
      _count: { _all: true },
    });
    const direct = new Map(
      counts.map((row) => [row.categoryId, row._count._all]),
    );

    return roots
      .filter(
        (root) =>
          !canonicalRootFor(root.name) && !isPlaceholderCategory(root.name),
      )
      .map((root) => ({
        name: root.name,
        slug: root.slug,
        products: direct.get(root.id) ?? 0,
      }));
  }

  /** The whole tree, in one query — every step needs it. */
  private loadTree(): Promise<CategoryNode[]> {
    return this.prisma.category.findMany({
      select: { id: true, name: true, slug: true, parentId: true },
    });
  }

  /**
   * Name chain from the root for every category, which is what the category
   * filters match against — the parsers test `names.join(' / ')`, so the
   * retroactive check has to build the same string.
   */
  private buildNameChains(
    nodes: Array<Pick<CategoryNode, 'id' | 'name' | 'parentId'>>,
  ): Map<string, string[]> {
    const byId = new Map(nodes.map((node) => [node.id, node]));
    const chains = new Map<string, string[]>();

    const chainFor = (id: string, guard: Set<string>): string[] => {
      const cached = chains.get(id);
      if (cached) return cached;

      const node = byId.get(id);
      if (!node || guard.has(id)) return [];
      guard.add(id);

      const chain = node.parentId
        ? [...chainFor(node.parentId, guard), node.name]
        : [node.name];
      chains.set(id, chain);
      return chain;
    };

    for (const node of nodes) chainFor(node.id, new Set());
    return chains;
  }

  /**
   * Compiles a configured regex, tolerating a broken one. The settings writer
   * validates these, but a value that reached the DB another way must not take
   * the whole normalizer down.
   */
  private compile(
    pattern: string,
    sourceCode: string,
    kind: 'include' | 'exclude',
  ): RegExp | null {
    if (!pattern?.trim()) return null;
    try {
      return new RegExp(pattern, 'i');
    } catch (error) {
      this.logger.warn(
        `Ignoring invalid ${kind} filter for ${sourceCode}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return null;
    }
  }

  private async ensureFallbackCategory(): Promise<string> {
    const existing = await this.prisma.category.findUnique({
      where: { slug: FALLBACK_CATEGORY_SLUG },
      select: { id: true },
    });
    if (existing) return existing.id;

    const created = await this.prisma.category.create({
      data: {
        name: 'Неразобранные товары поставщиков',
        slug: FALLBACK_CATEGORY_SLUG,
        pathKey: FALLBACK_CATEGORY_SLUG,
        // Never listed on the storefront — see FALLBACK_CATEGORY_SLUG.
        isVisible: false,
        level: 0,
        path: [FALLBACK_CATEGORY_SLUG],
        seoTitle: 'Неразобранные товары поставщиков',
        seoDescription: 'Неразобранные товары поставщиков',
      },
      select: { id: true },
    });
    return created.id;
  }

  /** Root-level shape of the catalogue, for the admin report. */
  async getReport() {
    const [roots, unmapped] = await Promise.all([
      this.prisma.category.findMany({
        where: { parentId: null },
        select: {
          id: true,
          name: true,
          slug: true,
          _count: { select: { products: true, children: true } },
        },
        orderBy: { name: 'asc' },
      }),
      this.findUnmappedRoots(),
    ]);

    return {
      totals: {
        categories: await this.prisma.category.count(),
        roots: roots.length,
        unmappedRoots: unmapped.length,
      },
      roots: roots.map((root) => ({
        name: root.name,
        slug: root.slug,
        directProducts: root._count.products,
        children: root._count.children,
        placeholder: isPlaceholderCategory(root.name),
        mergesInto: canonicalRootFor(root.name) ?? null,
      })),
      unmappedRoots: unmapped,
    };
  }
}
