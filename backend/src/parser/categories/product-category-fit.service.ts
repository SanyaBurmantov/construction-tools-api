import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { FALLBACK_CATEGORY_SLUG } from '../../common/constants/catalog';
import {
  categoryFitFor,
  type CategoryFit,
  type FitCandidate,
} from '../../products/category-fit';
import {
  accessoryRouteFor,
  METAL_DRILL_SOURCES,
  metalDrillRouteFor,
} from '../../products/accessory-routes';
import {
  MACHINE_ROUTE_SOURCES,
  machineRouteFor,
} from '../../products/machine-routes';
import { resolveCategoryKey } from '../../categories/resolve-category-key';

/** How long a parent's children are reused for; a parse asks per product. */
const CACHE_TTL_MS = 5 * 60_000;

type CategoryRow = {
  id: string;
  name: string;
  slug: string;
  pathKey: string;
  parentId: string | null;
};

/**
 * Where a product belongs when the supplier's breadcrumb says otherwise
 * (`products/category-fit.ts` holds the rule and the evidence).
 *
 * This is the **cause** side of the fix: it runs inside
 * `ProductIdentityService.save()`, so every parse of a misfiled offer puts
 * the product in the same place and a re-parse cannot drag it back — a
 * nightly repair alone would be undone by the next crawl, and locking the
 * field would freeze an admin's own correction out of the supplier's updates.
 *
 * Candidates are the **siblings** of the category the supplier named: that is
 * where their misfiling happens (a lawnmower under «Подметальные машины» of
 * the same garden section), and a product can never be thrown into another
 * department by a word that happens to match. Lookups are cached per parent
 * for five minutes — a batch of 150 products of one supplier walks a handful
 * of categories.
 */
@Injectable()
export class ProductCategoryFitService {
  private readonly logger = new Logger(ProductCategoryFitService.name);
  private readonly categories = new Map<
    string,
    { at: number; row: CategoryRow | null }
  >();
  private readonly children = new Map<
    string,
    { at: number; rows: FitCandidate[] }
  >();
  private readonly byPathKey = new Map<
    string,
    { at: number; row: FitCandidate | null }
  >();
  private readonly missingWarned = new Set<string>();

  constructor(private readonly prisma: PrismaService) {}

  /**
   * The category this product should be in instead of `categoryId`, or null
   * to keep what the supplier said — which is also the answer whenever the
   * rule cannot tell.
   */
  async betterCategoryFor(
    productName: string | null | undefined,
    categoryId: string | null | undefined,
  ): Promise<FitCandidate | null> {
    return (await this.verdictFor(productName, categoryId)).moveTo ?? null;
  }

  /**
   * The full verdict: whether the supplier's category matches the title, and
   * where the product would go. A misfit with nowhere to go is reported and
   * left alone — the repair pass counts those.
   */
  async verdictFor(
    productName: string | null | undefined,
    categoryId: string | null | undefined,
  ): Promise<CategoryFit> {
    if (!productName || !categoryId) return { fits: true };
    const category = await this.category(categoryId);

    // A supplier's flat heap of power-tool accessories is sorted by a written
    // list (`products/accessory-routes.ts`) before the general rule.
    const routed = accessoryRouteFor(productName, category?.pathKey);
    if (routed) {
      const target = await this.categoryByPathKey(routed);
      if (target && target.id !== categoryId) {
        return { fits: false, moveTo: target };
      }
    }

    // Sections gathered from several suppliers, sorted by a written list
    // where they came mixed: plain drills leave «Шуруповерты»
    // (`products/machine-routes.ts`), what is not a metal drill leaves the
    // metal-drill sections (`metalDrillRouteFor`).
    const routes: Array<[string | null, string[]]> = [
      [machineRouteFor(productName), MACHINE_ROUTE_SOURCES],
      [metalDrillRouteFor(productName), METAL_DRILL_SOURCES],
    ];
    for (const [route, sources] of routes) {
      if (!route || !(await this.isOneOf(categoryId, sources))) continue;
      const target = await this.categoryByPathKey(route);
      if (target && target.id !== categoryId) {
        return { fits: false, moveTo: target };
      }
    }

    // A root names a department, not a kind of item, and the parsers'
    // fallback names nothing at all.
    if (!category?.parentId) return { fits: true };
    if (category.slug === FALLBACK_CATEGORY_SLUG) return { fits: true };

    const fit = categoryFitFor(
      productName,
      category.name,
      await this.siblings(category.parentId, categoryId),
    );
    return fit.moveTo?.id === categoryId ? { fits: true } : fit;
  }

  /**
   * Whether the category is one of the written keys — compared by id, so a
   * source reached through an alias or an older key still counts.
   */
  private async isOneOf(categoryId: string, keys: string[]): Promise<boolean> {
    for (const key of keys) {
      if ((await this.categoryByPathKey(key))?.id === categoryId) return true;
    }
    return false;
  }

  /** Forget the cached tree — for a test, or after a merge moved branches. */
  reset() {
    this.categories.clear();
    this.children.clear();
    this.byPathKey.clear();
  }

  private async category(id: string): Promise<CategoryRow | null> {
    const cached = this.categories.get(id);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.row;
    const row = await this.prisma.category.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        slug: true,
        pathKey: true,
        parentId: true,
      },
    });
    this.categories.set(id, { at: Date.now(), row });
    return row;
  }

  private async categoryByPathKey(
    pathKey: string,
  ): Promise<FitCandidate | null> {
    const cached = this.byPathKey.get(pathKey);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.row;
    const found = await resolveCategoryKey(this.prisma, pathKey);
    const row: FitCandidate | null = found
      ? { id: found.id, name: found.name, pathKey: found.pathKey }
      : null;
    this.byPathKey.set(pathKey, { at: Date.now(), row });
    // A route naming a section that is not there moves nothing — say so once,
    // or a renamed section would silently switch a route off.
    if (!row && !this.missingWarned.has(pathKey)) {
      this.missingWarned.add(pathKey);
      this.logger.warn(`Route target "${pathKey}" does not exist`);
    }
    return row;
  }

  private async siblings(
    parentId: string,
    exceptId: string,
  ): Promise<FitCandidate[]> {
    const cached = this.children.get(parentId);
    const rows =
      cached && Date.now() - cached.at < CACHE_TTL_MS
        ? cached.rows
        : await this.loadChildren(parentId);
    return rows.filter((row) => row.id !== exceptId);
  }

  private async loadChildren(parentId: string): Promise<FitCandidate[]> {
    // No `_count` here on purpose: a children query is a list query, and the
    // rule only uses the size to break a tie between two equal names.
    const rows = await this.prisma.category.findMany({
      where: { parentId, isVisible: true },
      select: { id: true, name: true, pathKey: true },
    });
    this.children.set(parentId, { at: Date.now(), rows });
    return rows;
  }
}
