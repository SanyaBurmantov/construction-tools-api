import { CategoriesService } from '../categories/categories.service';
import { feedDescription, type FeedEntry } from './feed-entry';
import { LandingLinksService } from '../seo/landing-links.service';
import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  PRODUCT_PAGE_WHERE,
  productPageState,
} from './product-page-visibility';
import {
  isRemovedSection,
  removedSectionLocation,
  removedSectionTarget,
} from '../categories/removed-sections';
import { nonCoreCategoryIds } from './core-catalog';
import {
  articlePatterns,
  itemCodes,
  pickByItemCode,
  pickLegacyProduct,
  type LegacyTarget,
} from './legacy-product-slug';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ProductFilterDto } from './dto/product-filter-dto';
import { SpecSelection, parseSpecFilter } from './spec-filter';
import { searchVariants } from '../common/utils/transliterate';
import {
  isCodeLikeTerm,
  normalizeCode,
  buildFtsQuery,
  cleanSynonymGroups,
  FTS_DOCUMENT_SQL,
  ftsDocumentSql,
} from './search-fts';

/** Where accepted synonym groups live (the AI assistant writes it). */
export const SEARCH_SYNONYMS_SETTING = 'search.synonyms';
const SYNONYMS_TTL_MS = 60_000;
import { isIdentitySpec, publicSpecs } from '../parser/spec-filterable';
import {
  PLACEHOLDER_IMAGE_MARKERS,
  withoutPlaceholderImages,
} from '../common/utils/product-images';
import { MEDIA_SLIM_CURSOR_KEY } from '../media/media-slim.service';
import {
  COMPLETE_CARD_RANK,
  type FirstImageRow,
  type SitemapEntry,
  isCompleteCard,
  sitemapImage,
  sitemapLastmod,
  slimDoneAt,
} from './sitemap-entry';

/**
 * Cap the product feed so both the 384 MB API and 384 MB Nitro containers build
 * and serve `/yml.xml` & `/merchant.xml` in seconds without OOM (89k in-stock
 * rows blew the memory ceiling on prod).
 */
export const FEED_MAX_ITEMS = 5_000;

/**
 * How many matches the indexed search collects, in relevance order.
 *
 * Membership and order come from one query now (see `rankedMatchIds`): each
 * condition is its own `UNION` branch, so every branch is served by its own
 * trigram index instead of one `OR` across a join forcing a scan of the whole
 * catalogue — «перфоратор» went from ~2 s to ~0.1 s on production. Counts and
 * facets then filter by that id list. A term matching more than this (one or
 * two letters) falls back to the relational clause, so `total` is never the
 * cap instead of the truth — that was the bug of the old 1000-row list.
 */
const SEARCH_MATCH_LIMIT = 20_000;

/**
 * `total` and the facets of a listing, per filter set. They do not depend on
 * the page or the sort, and computing them is most of a listing's cost: a
 * count plus a groupBy per dimension (category, brand, price, specs) over the
 * whole filtered catalogue — ~0.5 s on production for every page turn and
 * sort change. The catalogue changes when parsers run — hourly batches — so
 * a quarter of an hour stale is invisible (it was 2 min, which made the
 * first visitor of every filter set pay the 0.5 s every two minutes); prices
 * on the cards themselves are never cached here. The popular sets are kept
 * warm by FacetsWarmupService before they expire.
 */
export const FACETS_CACHE_TTL_MS = 15 * 60_000;
const FACETS_CACHE_MAX_ENTRIES = 300;

/** Repeated searches (autocomplete, filter changes) reuse the id list. */
const SEARCH_CACHE_TTL_MS = 60_000;
const SEARCH_CACHE_MAX_ENTRIES = 100;
/** Only modest lists are cached — a bounded heap matters more than a hit. */
const SEARCH_CACHE_MAX_IDS = 5_000;
/** The frontend refreshes its sitemap snapshot hourly; crawlers never come here. */
const SITEMAP_CACHE_MS = 10 * 60_000;
/**
 * Сколько товаров сайтмапа читается за раз. Компромисс: при 5 000 это ~26
 * пар запросов на весь каталог (раз в `SITEMAP_CACHE_MS`, то есть не на
 * каждого посетителя), и одновременно в памяти живёт порция, а не каталог.
 */
const SITEMAP_CHUNK = 5_000;

/** How many characteristics a category page offers as filters. */
const SPEC_FACET_LIMIT = 40;
/** How many options one characteristic offers. */
const SPEC_FACET_VALUE_LIMIT = 30;
/**
 * An option has to narrow the list to be worth offering.
 *
 * Supplier feeds carry free-text measurements, so a characteristic often has
 * one distinct value per product: on `santehnika-2` the "Вес" facet offered 17
 * options — `0.0733`, `1.28`, `6.5` … — each matching a single product. That
 * is a list of products wearing a filter's clothes. Values below this count
 * are dropped, and a characteristic needs at least two that survive, which is
 * the same "a filter with one option filters nothing" rule applied to options
 * that actually do something.
 */
const MIN_FACET_VALUE_COUNT = 2;
const MIN_FACET_VALUES = 2;
/** word_similarity threshold: below this trigram matches are noise */
const SIMILARITY_THRESHOLD = 0.45;
/** trigram matching needs a few characters to mean anything */
const MIN_FUZZY_LENGTH = 4;

/**
 * A search term that is a barcode (EAN-8 … GTIN-14), spaces dropped, or null.
 * Matched as a whole code, never as a substring: eight digits inside a
 * barcode are not that product. Suppliers store a second code beside the main
 * one as `4810992031625 (4811207007213)`, so both positions are matched.
 */
/**
 * The cache key of a listing's total + facets: every filter that changes
 * them, and nothing that does not (page, limit, sort). Pure.
 */
export function facetsCacheKey(filter: ProductFilterDto): string {
  return JSON.stringify([
    filter.categorySlug ?? null,
    filter.categoryId ?? null,
    filter.brandId
      ? filter.brandId
          .split(',')
          .map((id) => id.trim())
          .filter(Boolean)
          .sort()
          .join(',')
      : null,
    filter.sourceCode ?? null,
    filter.priceMin ?? null,
    filter.priceMax ?? null,
    Boolean(filter.inStock),
    Boolean(filter.onSale),
    Boolean(filter.core),
    filter.specs ?? null,
    filter.search?.trim().toLowerCase() || null,
  ]);
}

export function barcodeTerm(term: string): string | null {
  const digits = term.replace(/[\s-]/g, '');
  return /^\d{8,14}$/.test(digits) ? digits : null;
}

/**
 * The category as the storefront uses it (breadcrumb, related products).
 * The whole row also carried `pathKey`/`path` — the supplier's breadcrumb
 * slugs — and the admin's curation fields.
 */
const PUBLIC_CATEGORY_SELECT = {
  select: { id: true, name: true, slug: true, parentId: true },
} as const;

/**
 * The photos as the storefront draws them. The whole row also carried
 * `sourceUrl` — the photo's address at the supplier, which stays in the
 * database as the mirror's key (`media.md`) but must not leave the admin.
 */
const PUBLIC_IMAGES = {
  orderBy: { order: 'asc' },
  select: { id: true, url: true, alt: true },
} as const;

/**
 * Сколько характеристик печатает карточка: строка каталога рисует четыре
 * (`productCatalogRow.vue`), плитка — три. `publicSpecs` сначала отсеивает
 * бумажные и сортирует по важности, поэтому резать можно только после него,
 * а не через `take` в запросе.
 */
const LIST_CARD_SPECS = 4;

/**
 * Ровно то, что рисует карточка каталога (`CatalogProduct` во
 * `frontend/app/composables/useProductActions.ts`), и ничего сверх.
 *
 * Здесь был `include`, то есть все скаляры строки: описания товара
 * (`descriptionFull` — до 6 000 знаков, `ai/ai-fields.ts`), его SEO-тексты,
 * все колонки `Brand` вместе с её описанием и SEO, и все колонки
 * `Specification` на каждую характеристику. Карточка не печатает ничего из
 * этого — витрина сама оставляет от товара 20 полей, — но Postgres читал,
 * API сериализовал, а фронт в своих 384 МБ разбирал полный каталожный текст
 * двадцати товаров на каждую страницу листинга, включая каждую смену фильтра
 * (Nitro такие ответы не кэширует).
 *
 * `_count: { sourceProducts }` здесь нет и не было намеренно: Prisma
 * разворачивает его в LEFT JOIN на `SELECT productId, count(*) FROM
 * SourceProduct GROUP BY productId` — все ~120k предложений группируются на
 * каждом листинге (7.9 с на «Крепеже», 2026-11-03). Счётчик страницы даёт
 * `offerCounts()`.
 */
const LIST_SELECT = {
  id: true,
  slug: true,
  name: true,
  sku: true,
  priceValue: true,
  oldPrice: true,
  priceCurrency: true,
  stockStatus: true,
  stockQuantity: true,
  ratingAvg: true,
  ratingCount: true,
  brand: { select: { id: true, name: true, slug: true } },
  category: PUBLIC_CATEGORY_SELECT,
  images: PUBLIC_IMAGES,
  // Из характеристики нужны название и значение; остальные её колонки
  // (`canonicalKey`, `group`, флаги фильтруемости) — служебные.
  productSpecs: {
    select: { value: true, specification: { select: { name: true } } },
  },
} satisfies Prisma.ProductSelect;

type ListProduct = Prisma.ProductGetPayload<{
  select: typeof LIST_SELECT;
}>;

/**
 * Columns that must never leave the admin surface.
 *
 * `include` hands back every scalar on `Product`, and the storefront payload
 * used to be the whole row spread into the response — so `costPrice` (what we
 * pay the supplier) and the pricing bookkeeping beside it were readable in the
 * catalogue JSON and, through the SSR payload, in the page source of every
 * product card. Counting `sourceProducts` instead of returning them was only
 * half the guarantee; this is the other half.
 */
export const ADMIN_ONLY_PRODUCT_FIELDS = [
  'costPrice',
  'pricingMode',
  'appliedRuleId',
  'priceReviewNeeded',
  'matchBarcode',
  'matchSku',
  'matchModel',
  // Which texts an AI or an admin rewrote, and who set the status, are
  // editorial bookkeeping, not product data.
  'aiLockedFields',
  'lockedFields',
  'statusSource',
  // The supplier's rename of a product whose name we locked — a work item for
  // the data-quality panel, and the supplier's own wording (audit 2026-10-30).
  'supplierNameChange',
  'supplierNameChangedAt',
] as const;

type AdminOnlyProductField = (typeof ADMIN_ONLY_PRODUCT_FIELDS)[number];

/**
 * Every other `Product` column, which the storefront may see. Together with
 * `ADMIN_ONLY_PRODUCT_FIELDS` it must name every scalar of the model — a spec
 * checks that against Prisma — so a new column is a decision, not a default:
 * `supplierNameChange` reached the public JSON because nobody had to make one.
 */
export const PUBLIC_PRODUCT_FIELDS = [
  'id',
  'slug',
  'name',
  'brandId',
  'categoryId',
  'sku',
  'barcode',
  'listingRank',
  'model',
  'priceValue',
  'priceCurrency',
  'oldPrice',
  'stockStatus',
  'stockQuantity',
  'status',
  'descriptionShort',
  'descriptionFull',
  'seoTitle',
  'seoDescription',
  'createdAt',
  'updatedAt',
  'ratingAvg',
  'ratingCount',
  'contentUpdatedAt',
  'variantLine',
  'variantLabel',
] as const;

/**
 * SEO fields the storefront may use. What a parser stored there is the
 * supplier's own blurb — «купить в Минске», their phone — so the product page
 * used to ignore both columns and build its own. Only a text we wrote (an AI
 * task or an admin edit, both of which lock the field) is passed on; the rest
 * goes out as `null` and the page keeps its template.
 */
const OWN_SEO_FIELDS = ['seoTitle', 'seoDescription'] as const;

/**
 * Drops the admin-only columns from a row headed for a public response.
 *
 * `T extends object`, не `Partial<Record<AdminOnlyProductField, …>>`: выборка
 * карточки (`LIST_SELECT`) этих колонок уже не просит, и требовать их в типе
 * значило бы требовать того самого, от чего защищаемся. Проверка остаётся
 * рантаймовой — она ловит вызывающего, который передаст сюда строку целиком.
 */
function toPublicProduct<T extends object>(
  product: T,
): Omit<T, AdminOnlyProductField> {
  const rest = { ...product } as Record<string, unknown>;
  const locked = product as Partial<
    Record<'aiLockedFields' | 'lockedFields', unknown>
  >;
  const own = new Set([
    ...((locked.aiLockedFields as string[] | undefined) ?? []),
    ...((locked.lockedFields as string[] | undefined) ?? []),
  ]);
  for (const field of OWN_SEO_FIELDS) {
    if (field in rest && !own.has(field)) rest[field] = null;
  }
  for (const field of ADMIN_ONLY_PRODUCT_FIELDS) delete rest[field];
  return rest as Omit<T, AdminOnlyProductField>;
}

const CATEGORY_CACHE_TTL_MS = 30_000;

type CategoryIndexRow = {
  id: string;
  parentId: string | null;
  slug: string;
  isVisible: boolean;
};

/** User input inside a raw ILIKE pattern: `%` and `_` are literal. */
function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

/**
 * The catalogue's default order. `id` last: twins share a rank and a name
 * («Головка 30мм 6гр 1/2"» of Forsage and of RockFORCE), and without a unique
 * key Postgres may order a tie differently on every query — with OFFSET paging
 * one twin landed on pages 1 and 2 and the other on neither: 92 distinct of 96
 * places on /catalog/otvertki-nabory (SEO audit, 14.12).
 */
const DEFAULT_LISTING_ORDER: Prisma.ProductOrderByWithRelationInput[] = [
  { listingRank: 'desc' },
  { name: 'asc' },
  { id: 'asc' },
];

@Injectable()
export class ProductService {
  private readonly logger = new Logger(ProductService.name);

  constructor(
    private prisma: PrismaService,
    private readonly landingLinks: LandingLinksService,
    private readonly categories: CategoriesService,
  ) {}

  /**
   * Where an article-first address should go (legacy-product-slug.ts): the
   * card with that exact article, else — by the item code inside it — the
   * one card or a search over the packs we carry; null for a real 404.
   */
  private async findByLegacySlug(slug: string): Promise<LegacyTarget | null> {
    const patterns = articlePatterns(slug);
    if (patterns.length) {
      const exact = await this.prisma.$queryRaw<
        Array<{ slug: string; sku: string | null; name: string }>
      >`
        SELECT slug, sku, name FROM "Product"
        WHERE status = 'PUBLISHED' AND sku ILIKE ANY(${patterns}::text[])
        LIMIT 50`;
      const hit = pickLegacyProduct(slug, exact);
      if (hit) return { slug: hit.slug };
    }
    const codes = itemCodes(slug);
    if (!codes.length) return null;
    const byCode = await this.prisma.$queryRaw<
      Array<{ slug: string; sku: string | null; name: string }>
    >`
      SELECT slug, sku, name FROM "Product"
      WHERE status = 'PUBLISHED'
        AND sku ILIKE ANY(${codes.map((c) => `%${c}%`)}::text[])
      LIMIT 100`;
    return pickByItemCode(slug, byCode);
  }

  async getProductBySlug(slug: string) {
    const found = await this.prisma.product.findFirst({
      where: { slug, ...PRODUCT_PAGE_WHERE },
      include: {
        brand: true,
        category: PUBLIC_CATEGORY_SELECT,
        images: PUBLIC_IMAGES,
        // Supplier rows are counted, never returned: they carry the purchase
        // URL and our cost, which must not leave the admin surface.
        sourceProducts: {
          select: { stock: true, price: true, lastSync: true },
        },
        productSpecs: {
          include: { specification: true },
        },
      },
    });

    // A product the system hid (no supplier carries it now) keeps its page as
    // «нет в наличии» for a while; past that, or hidden by an admin, it is
    // not found (product-page-visibility.ts).
    const lastSeen =
      found?.sourceProducts
        .map((offer) => offer.lastSync)
        .filter((date): date is Date => date instanceof Date)
        .sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
    const pageState = found ? productPageState(found, lastSeen) : 'gone';
    const product = pageState === 'gone' ? null : found;

    // Off sale in a section the shop stopped selling (footwear,
    // categories/removed-sections.ts): a 301 to the section's replacement
    // instead of «нет в наличии» for half a year.
    if (found && pageState !== 'on-sale' && found.category) {
      const ancestors = await this.categoryAncestors(found.categoryId);
      if (
        isRemovedSection([
          ...ancestors.map((ancestor) => ancestor.name),
          found.category.name,
        ])
      ) {
        throw new NotFoundException({
          message: 'Product removed',
          code: 'PRODUCT_SECTION_REMOVED',
          locationTo: removedSectionLocation(
            await removedSectionTarget(this.prisma),
          ),
        });
      }
    }

    if (!product) {
      // The slug may belong to a product that was merged into another; tell the
      // caller where it went so the storefront can 301 instead of 404.
      const redirect = await this.prisma.productRedirect.findUnique({
        where: { slug },
        include: { product: { select: { slug: true, status: true } } },
      });
      if (redirect?.product && redirect.product.status === 'PUBLISHED') {
        throw new NotFoundException({
          message: 'Product moved',
          code: 'PRODUCT_MERGED',
          redirectTo: redirect.product.slug,
        });
      }
      // An address in someone else's scheme (article first, see
      // legacy-product-slug.ts): find the card by its article and send the
      // visitor there instead of a 404.
      const legacy = await this.findByLegacySlug(slug);
      if (legacy) {
        throw new NotFoundException({
          message: 'Product moved',
          code: 'PRODUCT_LEGACY_SLUG',
          ...('slug' in legacy
            ? { redirectTo: legacy.slug }
            : { searchTo: legacy.search }),
        });
      }
      throw new NotFoundException('Product not found');
    }

    const priced = product.sourceProducts.filter(
      (offer) => offer.price != null && offer.price > 0,
    );

    const { sourceProducts, ...rest } = product;
    void sourceProducts;
    const [categoryAncestors, twin] = await Promise.all([
      this.categoryAncestors(product.categoryId),
      // Exact name only — that is how the suppliers' twins arrive, and
      // `@@index([status, name])` answers it.
      this.prisma.product.findFirst({
        where: {
          status: 'PUBLISHED',
          name: product.name,
          id: { not: product.id },
        },
        select: { id: true },
      }),
    ]);

    const unavailable = pageState === 'unavailable';
    return {
      ...toPublicProduct(rest),
      // Off sale: no price (the last one is stale), and a flag the page turns
      // into «нет в наличии» with a request form instead of the buy box.
      ...(unavailable
        ? { priceValue: null, oldPrice: null, stockStatus: 'out_of_stock' }
        : {}),
      unavailable,
      /**
       * The category's parents, root first — the product page's breadcrumbs
       * used to jump from «Каталог» straight to the leaf.
       */
      categoryAncestors,
      landing: await this.landingLinks.nearest(product.brandId, [
        product.categoryId,
        ...categoryAncestors
          .slice()
          .reverse()
          .map((row) => row.id),
      ]),
      /**
       * Another published product has the same name — «Головка 30мм (6гр.),
       * 1/2''» of Forsage, RockFORCE, FORCEKRAFT and JCB (37 such pairs among
       * 140 cards checked, SEO audit 14.12). The page then adds the brand and
       * the SKU to its title and H1, or Google sees one page five times.
       */
      nameShared: twin !== null,
      // The gallery feeds `og:image` and the product JSON-LD as well as the
      // page, so a supplier's "нет фото" asset would be what we hand Google
      // as the product photo.
      images: withoutPlaceholderImages(product.images),
      // Supplier paperwork («Поставщик», «Импортер/Продавец», the supplier's
      // «Код», a manufacturer's legal address) stays in the database and the
      // admin API; the storefront gets consumer properties, those first.
      productSpecs: publicSpecs(
        product.productSpecs.map((productSpec) => ({
          name: productSpec.specification.name,
          value: productSpec.value,
        })),
      ),
      /** How many suppliers carry this item — no prices, no links. */
      offers: {
        count: priced.length,
        inStockCount: priced.filter((offer) => offer.stock).length,
      },
      /**
       * When the price was last checked against a supplier — the newest
       * offer sync. Shown as «Цена обновлена …» and the base of the
       * JSON-LD `priceValidUntil`. Null for a product with no offer.
       */
      priceCheckedAt: unavailable
        ? null
        : (priced
            .map((offer) => offer.lastSync)
            .sort((a, b) => b.getTime() - a.getTime())[0] ?? null),
    };
  }

  private nonCoreCache: { at: number; ids: Promise<string[]> } | null = null;

  /** Categories under the non-core roots (`core-catalog.ts`), cached 10 min. */
  nonCoreIds(): Promise<string[]> {
    const hit = this.nonCoreCache;
    if (hit && Date.now() - hit.at < 10 * 60_000) return hit.ids;
    const ids = this.prisma.category
      .findMany({ select: { id: true, parentId: true, name: true } })
      .then(nonCoreCategoryIds)
      .catch((error: unknown) => {
        this.nonCoreCache = null;
        throw error;
      });
    this.nonCoreCache = { at: Date.now(), ids };
    return ids;
  }

  /** Parents of a category, root first (by `parentId`, never `path`). */
  private async categoryAncestors(
    categoryId: string | null,
  ): Promise<Array<{ id: string; name: string; slug: string }>> {
    if (!categoryId) return [];
    try {
      return await this.prisma.$queryRaw<
        Array<{ id: string; name: string; slug: string }>
      >`
        WITH RECURSIVE up AS (
          SELECT p.id, p.name, p.slug, p."parentId", 1 AS depth
          FROM "Category" c JOIN "Category" p ON p.id = c."parentId"
          WHERE c.id = ${categoryId}
          UNION ALL
          SELECT p.id, p.name, p.slug, p."parentId", up.depth + 1
          FROM "Category" p JOIN up ON p.id = up."parentId"
          WHERE up.depth < 10
        )
        SELECT id, name, slug FROM up ORDER BY depth DESC`;
    } catch (error) {
      // Breadcrumbs are decoration: the page renders with the leaf alone.
      this.logger.warn(
        `Category ancestors: ${error instanceof Error ? error.message : error}`,
      );
      return [];
    }
  }

  /**
   * Value facets for the characteristics of the categories currently in scope.
   *
   * Grouped by **canonical key**, not by `Specification.id`. `Specification` is
   * keyed by `(categoryId, key)`, so "Вес" is one row per category — 773 of
   * them in production. Returning one facet per row put "Вес" in the sidebar
   * ten times on any parent category, each copy holding a slice of the values.
   * Grouping by `canonicalKey` (`parser/spec-canonical.ts`) folds those back
   * into one filter, and folds the supplier spellings with them: all four of
   * `Мощность ( Вт )`, `Мощность (Вт)`, `Мощность, Вт` and `Мощность, Вт.`
   * share a key.
   *
   * Each characteristic's counts are computed with its *own* selection removed,
   * so ticking "750 Вт" doesn't collapse the power filter to a single option —
   * the same rule the brand and price facets already follow. Characteristics
   * the user hasn't touched share one query; each selected one costs an extra
   * query, and there are rarely more than a few of those.
   */
  private async buildSpecFacets(
    categoryIds: string[] | undefined,
    selections: SpecSelection[],
    buildWhere: (
      omit?: 'category' | 'brand' | 'source' | 'price' | 'specs',
      omitSpecKey?: string,
    ) => Prisma.ProductWhereInput,
  ) {
    // Without a category there is nothing sensible to offer: power and blade
    // diameter are not comparable across hammers and work gloves, and the
    // aggregation would run over the whole catalogue to say so. The previous
    // code took the alphabetically first 40 characteristics of all 15k, which
    // is why the root catalogue page showed an arbitrary set of filters.
    if (!categoryIds?.length) return [];

    const inScope: Prisma.SpecificationWhereInput = {
      filterable: true,
      canonicalKey: { not: null },
      categoryId: { in: categoryIds },
    };

    // Candidates first, so the value aggregation is bounded. Ranked by how
    // many of the categories in scope use the characteristic — a far better
    // proxy for usefulness than the name's position in the alphabet.
    const candidates = await this.prisma.specification.groupBy({
      by: ['canonicalKey'],
      where: inScope,
      _count: { _all: true },
      orderBy: { _count: { canonicalKey: 'desc' } },
      take: SPEC_FACET_LIMIT,
    });

    const keys = candidates
      .map((row) => row.canonicalKey)
      .filter((key): key is string => Boolean(key));
    if (!keys.length) return [];

    // Labels: rows sharing a key can disagree on spelling, so the label is the
    // most common `canonicalName` among them. The normalizer converges these,
    // but a freshly parsed row may still be the odd one out.
    // One read serves both the labels and the id → key map used to fold the
    // grouped counts below (it used to be two identical queries).
    const labelRows = await this.prisma.specification.findMany({
      where: { ...inScope, canonicalKey: { in: keys } },
      select: {
        id: true,
        canonicalKey: true,
        canonicalName: true,
        canonicalUnit: true,
      },
    });

    const labels = this.pickSpecLabels(labelRows);
    const selectedKeys = new Set(selections.map((s) => s.specKey));
    const selectedValues = new Map(
      selections.map((selection) => [
        selection.specKey,
        new Set(selection.values),
      ]),
    );

    // The relation filter is what makes grouping by canonical key possible
    // without listing thousands of specification ids in an IN clause.
    const groupFor = (omitSpecKey?: string, only?: string[]) =>
      this.prisma.productSpecification.groupBy({
        by: ['specificationId', 'valueNorm'],
        where: {
          valueNorm: { not: null },
          specification: { ...inScope, canonicalKey: { in: only ?? keys } },
          product: buildWhere(undefined, omitSpecKey),
        },
        _count: { _all: true },
      });

    const unselected = keys.filter((key) => !selectedKeys.has(key));
    const grouped = await Promise.all([
      ...(unselected.length ? [groupFor(undefined, unselected)] : []),
      ...[...selectedKeys]
        .filter((key) => keys.includes(key))
        .map((key) => groupFor(key, [key])),
    ]);

    // groupBy can only group by scalars, so the rows come back per
    // specification id and are folded into their canonical key here.
    const specKeyById = new Map(
      labelRows.map((row) => [row.id, row.canonicalKey as string]),
    );

    const counts = new Map<string, Map<string, number>>();
    for (const row of grouped.flat()) {
      const key = specKeyById.get(row.specificationId);
      if (!key || row.valueNorm === null) continue;

      const bucket = counts.get(key) ?? new Map<string, number>();
      bucket.set(
        row.valueNorm,
        (bucket.get(row.valueNorm) ?? 0) + row._count._all,
      );
      counts.set(key, bucket);
    }

    return (
      keys
        .map((key) => {
          const label = labels.get(key);
          return {
            // The frontend treats this as an opaque filter id and puts it in the
            // `specs` query parameter, which is exactly what it now is.
            id: key,
            name: label?.name ?? key,
            unit: label?.unit ?? null,
            group: null,
            values: [...(counts.get(key) ?? new Map<string, number>())]
              .map(([value, count]) => ({ value, count }))
              // A value the visitor has already ticked stays, whatever its
              // count — otherwise an active filter would vanish from the
              // sidebar and could not be cleared.
              .filter(
                ({ value, count }) =>
                  count >= MIN_FACET_VALUE_COUNT ||
                  selectedValues.get(key)?.has(value),
              )
              // Most-common values first: the long tail of one-off values from
              // supplier feeds shouldn't push the useful options out of sight.
              .sort(
                (a, b) =>
                  b.count - a.count || compareFacetValues(a.value, b.value),
              )
              .slice(0, SPEC_FACET_VALUE_LIMIT),
          };
        })
        // Old imports may still have enabled identity fields such as Артикул.
        .filter((spec) => !isIdentitySpec(spec.name))
        // A filter with fewer than two usable options filters nothing.
        .filter((spec) => spec.values.length >= MIN_FACET_VALUES)
        .sort((a, b) => a.name.localeCompare(b.name, 'ru'))
    );
  }

  /**
   * One label per canonical key: the spelling most of the rows agree on, with
   * the name as the tie-break so the choice is stable between requests.
   */
  private pickSpecLabels(
    rows: Array<{
      canonicalKey: string | null;
      canonicalName: string | null;
      canonicalUnit: string | null;
    }>,
  ) {
    const tally = new Map<string, Map<string, number>>();
    const units = new Map<string, string | null>();

    for (const row of rows) {
      if (!row.canonicalKey) continue;
      const names = tally.get(row.canonicalKey) ?? new Map<string, number>();
      const name = row.canonicalName?.trim();
      if (name) names.set(name, (names.get(name) ?? 0) + 1);
      tally.set(row.canonicalKey, names);
      if (!units.has(row.canonicalKey)) {
        units.set(row.canonicalKey, row.canonicalUnit);
      }
    }

    const labels = new Map<string, { name: string; unit: string | null }>();
    for (const [key, names] of tally) {
      const best = [...names].sort(
        (a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ru'),
      )[0];
      if (!best) continue;
      labels.set(key, { name: best[0], unit: units.get(key) ?? null });
    }

    return labels;
  }

  /**
   * Slim list of published products for sitemap generation: the slug, when
   * the page last changed and its main photo (`sitemap-entry.ts`).
   * `lastmod` is the text (`contentUpdatedAt`) or the photo, never
   * `updatedAt`: every product is re-parsed daily, and a sitemap where all
   * 74k URLs changed "today" is one search engines stop believing.
   * The first photo comes from one query over all published products — an
   * hourly build, one short URL per product, no text column.
   */
  async getSitemapEntries(): Promise<SitemapEntry[]> {
    const entries: SitemapEntry[] = [];
    for await (const chunk of this.sitemapChunks()) entries.push(...chunk);
    return entries;
  }

  /**
   * Порции сайтмапа, по `SITEMAP_CHUNK` товаров. Один проход читал **весь**
   * опубликованный каталог сразу — ~126k строк, плюс `DISTINCT ON` по всему
   * `ProductImage`, плюс собранный массив, плюс готовый JSON: четыре копии
   * каталога живут одновременно в heap, у которого всего 512 МБ (замер на
   * 126k товаров: пик +142 МБ). Порядок задаёт keyset по `id`, а не
   * `contentUpdatedAt desc`: витрина всё равно пересортировывает оба списка
   * по slug (`frontend/server/utils/sitemap.ts`, `bySlug`), чтобы товар не
   * прыгал между файлами между снимками, так что порядок здесь ни на что не
   * влияет — а по `id` есть курсор.
   */
  private async *sitemapChunks(): AsyncGenerator<SitemapEntry[]> {
    const cursorRow = await this.prisma.siteSetting.findUnique({
      where: { key: MEDIA_SLIM_CURSOR_KEY },
    });
    const slimmed = slimDoneAt(cursorRow?.value);
    let cursor: string | undefined;
    for (;;) {
      const rows = await this.prisma.product.findMany({
        where: { status: 'PUBLISHED' },
        select: {
          id: true,
          slug: true,
          contentUpdatedAt: true,
          stockStatus: true,
          listingRank: true,
        },
        orderBy: { id: 'asc' },
        take: SITEMAP_CHUNK,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      });
      if (!rows.length) return;
      const photos = await this.firstImages(rows.map((row) => row.id));
      yield rows.map((row) => {
        const photo = photos.get(row.id);
        const image = sitemapImage(photo?.url);
        return {
          slug: row.slug,
          lastmod: sitemapLastmod(
            row.contentUpdatedAt,
            image ? (photo?.storedAt ?? null) : null,
            slimmed,
          ),
          ...(image ? { image } : {}),
          ...(isCompleteCard(row) ? { top: true as const } : {}),
        };
      });
      if (rows.length < SITEMAP_CHUNK) return;
      cursor = rows[rows.length - 1].id;
    }
  }

  /** Главное фото каждого из товаров порции: первое не-плейсхолдерное. */
  private async firstImages(
    ids: string[],
  ): Promise<Map<string, FirstImageRow>> {
    if (!ids.length) return new Map();
    const rows = await this.prisma.$queryRaw<FirstImageRow[]>`
      SELECT DISTINCT ON (pi."productId")
             pi."productId", pi.url, m."storedAt"
      FROM "ProductImage" pi
      LEFT JOIN "ImageMirror" m
             ON m."sourceUrl" = pi."sourceUrl" AND m.status = 'STORED'
      WHERE pi."productId" IN (${Prisma.join(ids)})
        AND ${Prisma.join(
          PLACEHOLDER_IMAGE_MARKERS.map(
            (marker) =>
              Prisma.sql`position(${marker}::text in lower(pi.url)) = 0`,
          ),
          ' AND ',
        )}
      ORDER BY pi."productId", pi."order"`;
    return new Map(rows.map((row) => [row.productId, row]));
  }

  async getFeedEntries(): Promise<FeedEntry[]> {
    const entries: FeedEntry[] = [];
    let cursor: string | undefined;
    // Текст читаем порциями: одновременно не держим полные описания всего каталога.
    for (;;) {
      const rows = await this.prisma.product.findMany({
        where: {
          status: 'PUBLISHED',
          stockStatus: 'in_stock',
          priceValue: { gt: 0 },
          listingRank: { gte: COMPLETE_CARD_RANK },
        },
        select: {
          id: true,
          slug: true,
          name: true,
          sku: true,
          categoryId: true,
          status: true,
          stockStatus: true,
          priceValue: true,
          oldPrice: true,
          descriptionShort: true,
          descriptionFull: true,
          brand: { select: { name: true } },
          images: {
            where: {
              AND: PLACEHOLDER_IMAGE_MARKERS.map((marker) => ({
                NOT: {
                  url: { contains: marker, mode: 'insensitive' as const },
                },
              })),
            },
            orderBy: { order: 'asc' },
            take: 1,
            select: { url: true },
          },
        },
        orderBy: { id: 'asc' },
        take: 500,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      });
      if (!rows.length) break;
      const listable = await this.categories.listableByIds([
        ...new Set(
          rows.map((row) => row.categoryId).filter((id): id is string => !!id),
        ),
      ]);
      for (const row of rows) {
        const image = sitemapImage(
          withoutPlaceholderImages(row.images)[0]?.url,
        );
        const price = Number(row.priceValue);
        if (
          row.status !== 'PUBLISHED' ||
          row.stockStatus !== 'in_stock' ||
          !(price > 0) ||
          !row.categoryId ||
          !listable.has(row.categoryId) ||
          !image
        )
          continue;
        const oldPrice = row.oldPrice ? Number(row.oldPrice) : 0;
        entries.push({
          id: row.id,
          slug: row.slug,
          name: row.name,
          sku: row.sku,
          brand: row.brand?.name ?? null,
          categoryId: row.categoryId,
          price,
          oldPrice: oldPrice > price ? oldPrice : null,
          image,
          description: feedDescription(
            row.descriptionShort || row.descriptionFull || '',
          ),
        });
        if (entries.length >= FEED_MAX_ITEMS) break;
      }
      if (entries.length >= FEED_MAX_ITEMS || rows.length < 500) break;
      cursor = rows[rows.length - 1].id;
    }
    return entries;
  }

  private feedJson?: {
    expires: number;
    body: Promise<string>;
    pending: boolean;
  };

  getFeedJson(): Promise<string> {
    const now = Date.now();
    if (this.feedJson && (this.feedJson.pending || this.feedJson.expires > now))
      return this.feedJson.body;
    const body = this.getFeedEntries().then((rows) => JSON.stringify(rows));
    const entry = { expires: now + 60 * 60_000, body, pending: true };
    this.feedJson = entry;
    void body.then(
      () => {
        entry.pending = false;
      },
      () => {
        if (this.feedJson === entry) this.feedJson = undefined;
      },
    );
    return body;
  }

  private sitemapJson?: { expires: number; body: Promise<string> };

  /**
   * The sitemap list as ready JSON (~12 MB for 126k products), built once per
   * `SITEMAP_CACHE_MS` and shared by concurrent callers. Two or three parallel
   * builds — the rows, the mapped objects and the serialised string each —
   * ran the API out of memory (audit 2026-10-30); the frontend asks hourly.
   *
   * Собирается по порциям и **сериализуется на лету**: готовый массив из 126k
   * объектов нужен был только затем, чтобы `JSON.stringify` прошёл по нему
   * один раз, и держать его рядом с уже готовой строкой — вторая копия
   * каталога в heap. Куски строки склеиваются в конце одним `join`.
   */
  getSitemapJson(): Promise<string> {
    const now = Date.now();
    if (this.sitemapJson && this.sitemapJson.expires > now)
      return this.sitemapJson.body;
    const body = (async () => {
      const parts: string[] = [];
      for await (const chunk of this.sitemapChunks()) {
        for (const entry of chunk) parts.push(JSON.stringify(entry));
      }
      return `[${parts.join(',')}]`;
    })();
    const entry = { expires: now + SITEMAP_CACHE_MS, body };
    this.sitemapJson = entry;
    // A failure is not cached.
    body.catch(() => {
      if (this.sitemapJson === entry) this.sitemapJson = undefined;
    });
    return body;
  }

  /**
   * Catalogue cards for a hand-picked list, in the list's order. Only what
   * is on sale makes it — published with a price — so a pick an admin made
   * last month cannot show a hidden or archived product.
   */
  async cardsByIds(ids: string[]) {
    if (!ids.length) return [];
    const products = await this.prisma.product.findMany({
      where: {
        id: { in: ids },
        status: 'PUBLISHED',
        priceValue: { not: null },
      },
      select: LIST_SELECT,
    });
    const offers = await this.offerCounts(products.map((p) => p.id));
    const byId = new Map(products.map((product) => [product.id, product]));
    return ids
      .map((id) => byId.get(id))
      .filter((product): product is ListProduct => product !== undefined)
      .map((product) => toListCard(product, offers.get(product.id) ?? 0));
  }

  /**
   * `refreshSummaryOlderThanMs`: recompute the cached total + facets when they
   * are older than this — the warm-up passes it so a popular listing is
   * refreshed before it expires, never by a visitor.
   */
  async findAllFiltered(
    filter: ProductFilterDto,
    options: { refreshSummaryOlderThanMs?: number } = {},
  ) {
    const page = filter.page ?? 1;
    const limit = Math.min(filter.limit ?? 20, 100);
    const skip = (page - 1) * limit;

    const { filterIds: categoryIds, facetScope } =
      await this.loadCategoryScope(filter);
    const brandIds = filter.brandId
      ? filter.brandId
          .split(',')
          .map((id) => id.trim())
          .filter(Boolean)
      : undefined;

    // Membership is a relational clause, so every count below covers the whole
    // match; the ranked id list that follows only decides the order.
    const searchTerm = filter.search?.trim();
    const rankedIds = searchTerm
      ? await this.rankedMatchIds(searchTerm)
      : undefined;
    const searchWhere = searchTerm
      ? rankedIds
        ? { id: { in: rankedIds } }
        : this.buildSearchWhere(searchTerm)
      : undefined;

    const specSelections = parseSpecFilter(filter.specs);
    const nonCore = filter.core ? await this.nonCoreIds() : null;

    // Where is rebuilt per facet with that facet's own dimension excluded,
    // so counts answer "what would I get if I picked this value instead".
    // `omitSpecId` does the same for one specification's own values.
    const buildWhere = (
      omit?: 'category' | 'brand' | 'source' | 'price' | 'specs',
      omitSpecKey?: string,
    ): Prisma.ProductWhereInput => {
      const where: Prisma.ProductWhereInput = { status: 'PUBLISHED' };
      // Collected and applied as one AND below, because the spec filters want
      // `AND` too and the last writer would otherwise win.
      const and: Prisma.ProductWhereInput[] = [];
      if (searchWhere) and.push(searchWhere);
      if (nonCore?.length) and.push({ categoryId: { notIn: nonCore } });
      if (filter.inStock) where.stockStatus = 'in_stock';
      // A product counts as discounted only when oldPrice really exceeds the
      // current price — parsers sometimes leave a stale oldPrice behind.
      if (filter.onSale) {
        where.oldPrice = { gt: this.prisma.product.fields.priceValue };
      }
      if (omit !== 'category' && categoryIds) {
        where.categoryId = { in: categoryIds };
      }
      if (omit !== 'brand' && brandIds?.length) {
        where.brandId = { in: brandIds };
      }
      if (omit !== 'source' && filter.sourceCode) {
        where.sourceProducts = {
          some: { source: { code: filter.sourceCode } },
        };
      }
      if (
        omit !== 'price' &&
        (filter.priceMin !== undefined || filter.priceMax !== undefined)
      ) {
        where.priceValue = {};
        if (filter.priceMin !== undefined)
          where.priceValue.gte = filter.priceMin;
        if (filter.priceMax !== undefined)
          where.priceValue.lte = filter.priceMax;
      }

      // One AND clause per selected characteristic: values inside one are
      // alternatives, different characteristics must all hold.
      //
      // Matching goes through the canonical key and the normalized value, so a
      // selection made on a parent category keeps working across the whole
      // subtree — each subcategory has its own `Specification` row, and they
      // all share the canonical key.
      if (omit !== 'specs') {
        const applicable = specSelections.filter(
          (selection) => selection.specKey !== omitSpecKey,
        );
        for (const selection of applicable) {
          and.push({
            productSpecs: {
              some: {
                specification: { canonicalKey: selection.specKey },
                valueNorm: { in: selection.values },
              },
            },
          });
        }
      }

      if (and.length) where.AND = and;
      return where;
    };
    const where = buildWhere();

    const SORT_FIELDS = {
      price: 'priceValue',
      rating: 'ratingAvg',
      name: 'name',
      createdAt: 'createdAt',
      updatedAt: 'updatedAt',
    } as const;

    // `nulls` is only accepted on nullable columns, so it's opt-in per field.
    // For those, unpriced / unrated products sort last in either direction
    // instead of leading the list as NULLs.
    const NULLABLE_SORT_FIELDS = new Set<string>(['priceValue', 'ratingAvg']);

    const orderBy: Prisma.ProductOrderByWithRelationInput[] = (() => {
      // Default order: complete cards (photo, description) first, then by
      // name — see ListingRankService.
      if (!filter.sortBy) return DEFAULT_LISTING_ORDER;

      const field = SORT_FIELDS[filter.sortBy];
      const direction = filter.sortOrder ?? 'asc';

      return [
        {
          [field]: NULLABLE_SORT_FIELDS.has(field)
            ? { sort: direction, nulls: 'last' }
            : direction,
        } as Prisma.ProductOrderByWithRelationInput,
        { id: 'asc' },
      ];
    })();
    // no explicit sort + active search → keep the relevance ranking
    const useRelevance = !filter.sortBy && searchTerm !== undefined;

    const computeSummary = async () => {
      const specFacets = await this.buildSpecFacets(
        categoryIds,
        specSelections,
        buildWhere,
      );

      const [total, categoryCounts, brandCounts, price] = await Promise.all([
        this.prisma.product.count({ where }),
        this.prisma.product.groupBy({
          by: ['categoryId'],
          where: buildWhere('category'),
          _count: { _all: true },
        }),
        this.prisma.product.groupBy({
          by: ['brandId'],
          where: { ...buildWhere('brand'), brandId: { not: null } },
          _count: { _all: true },
        }),
        this.prisma.product.aggregate({
          where: { ...buildWhere('price'), priceValue: { gt: 0 } },
          _min: { priceValue: true },
          _max: { priceValue: true },
        }),
      ]);

      // Per-leaf counts, folded into one subtree total per category the sidebar
      // renders. The frontend used to do this fold itself, which is why the map
      // had to carry every category in the catalogue.
      const leafCounts = new Map(
        categoryCounts.map((item) => [item.categoryId, item._count._all]),
      );
      const facets = {
        // Categories that match nothing in the current context are left out
        // entirely rather than reported as `0`. A zero is not a filter the
        // visitor can use: the storefront rendered those rows as "Дрели 0",
        // links to a grid guaranteed to be empty.
        categories: Object.fromEntries(
          facetScope
            .map(
              (node) =>
                [
                  node.id,
                  node.descendants.reduce(
                    (sum, id) => sum + (leafCounts.get(id) ?? 0),
                    0,
                  ),
                ] as const,
            )
            .filter(([, count]) => count > 0),
        ),
        brands: Object.fromEntries(
          brandCounts
            .filter((item) => item.brandId)
            .map((item) => [item.brandId as string, item._count._all]),
        ),
        /**
         * No `sources` facet on purpose. The «Поставщик» filter is admin-only
         * (which supplier carries what is internal), so counting it cost four
         * semi-joins over `SourceProduct` on every listing — and on every filter
         * change, which Nitro does not cache — to produce numbers nobody but an
         * admin could ever see. The admin facet renders the supplier list from
         * `GET /sources` without counts.
         */
        priceRange:
          price._min.priceValue !== null
            ? {
                min: Math.floor(price._min.priceValue),
                max: Math.ceil(price._max.priceValue ?? price._min.priceValue),
              }
            : null,
        specs: specFacets,
      };
      return { total, facets };
    };

    const [products, { total, facets }] = await Promise.all([
      useRelevance && searchTerm
        ? this.findPageByRelevance(where, rankedIds ?? undefined, skip, limit)
        : this.prisma.product.findMany({
            where,
            skip,
            take: limit,
            orderBy,
            select: LIST_SELECT,
          }),
      this.cachedSummary(
        facetsCacheKey(filter),
        computeSummary,
        options.refreshSummaryOlderThanMs,
      ),
    ]);

    const offers = await this.offerCounts(products.map((p) => p.id));
    const data = products.map((product) =>
      toListCard(product, offers.get(product.id) ?? 0),
    );

    return {
      data,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
      facets,
    };
  }

  /**
   * Supplier offers per product for one page of cards — the
   * «от X · N предложений» line. One indexed GROUP BY over ≤ 100 ids.
   */
  private async offerCounts(ids: string[]): Promise<Map<string, number>> {
    if (!ids.length) return new Map();
    const rows = await this.prisma.sourceProduct.groupBy({
      by: ['productId'],
      where: { productId: { in: ids } },
      _count: { _all: true },
    });
    return new Map(
      rows
        .filter((row) => row.productId)
        .map((row) => [row.productId as string, row._count._all]),
    );
  }

  /**
   * Page of products in relevance order. `rankedIds` is every match, best
   * first; the relational `where` narrows it by the other filters. Without
   * the list (a term too broad for it) the page is alphabetical.
   */
  private async findPageByRelevance(
    where: Prisma.ProductWhereInput,
    rankedIds: string[] | undefined,
    skip: number,
    limit: number,
  ): Promise<ListProduct[]> {
    let pageIds: string[];
    if (rankedIds) {
      const position = new Map(rankedIds.map((id, index) => [id, index]));
      const filtered = rankedIds.length
        ? await this.prisma.product.findMany({ where, select: { id: true } })
        : [];
      pageIds = filtered
        .map((row) => row.id)
        .sort(
          (a, b) =>
            (position.get(a) ?? Number.MAX_SAFE_INTEGER) -
            (position.get(b) ?? Number.MAX_SAFE_INTEGER),
        )
        .slice(skip, skip + limit);
    } else {
      pageIds = (
        await this.prisma.product.findMany({
          where,
          select: { id: true },
          orderBy: DEFAULT_LISTING_ORDER,
          skip,
          take: limit,
        })
      ).map((row) => row.id);
    }

    const rows = await this.prisma.product.findMany({
      where: { id: { in: pageIds } },
      select: LIST_SELECT,
    });
    const byId = new Map(rows.map((row) => [row.id, row]));
    return pageIds
      .map((id) => byId.get(id))
      .filter((row): row is NonNullable<typeof row> => Boolean(row));
  }

  /**
   * The relational form of the match, for a term too broad for the id list
   * (`rankedMatchIds` answered null). Slow on purpose-free terms, but correct:
   * every count covers every match. No typo tolerance here — a one- or
   * two-letter term has nothing to be tolerant about.
   */
  private buildSearchWhere(term: string): Prisma.ProductWhereInput {
    const variants = searchVariants(term);
    // No usable variants means the term was punctuation: match nothing rather
    // than silently dropping the filter and returning the whole catalogue.
    if (!variants.length) return { id: { in: [] } };
    const substring: Prisma.ProductWhereInput[] = variants.flatMap(
      (variant) => {
        const contains = { contains: variant, mode: 'insensitive' as const };
        return [
          { name: contains },
          { sku: contains },
          { model: contains },
          { brand: { name: contains } },
        ];
      },
    );
    const barcode = barcodeTerm(term);
    if (barcode) {
      substring.push(
        { barcode },
        { barcode: { startsWith: `${barcode} ` } },
        { barcode: { contains: `(${barcode})` } },
      );
    }
    return { OR: substring };
  }

  /** filter set → { total, facets }. Insertion order doubles as LRU order. */
  private readonly summaryCache = new Map<
    string,
    { at: number; value: Promise<unknown> }
  >();

  /**
   * Shares one computation of `total` + facets among every request for the
   * same filter set within FACETS_CACHE_TTL_MS — concurrent ones included, so
   * a crawler paging through a category computes them once, not per page.
   */
  private cachedSummary<T>(
    key: string,
    compute: () => Promise<T>,
    maxAgeMs = FACETS_CACHE_TTL_MS,
  ): Promise<T> {
    const now = Date.now();
    const hit = this.summaryCache.get(key);
    if (hit && now - hit.at < Math.min(maxAgeMs, FACETS_CACHE_TTL_MS)) {
      this.summaryCache.delete(key);
      this.summaryCache.set(key, hit);
      return hit.value as Promise<T>;
    }
    const value = compute();
    const entry = { at: now, value };
    this.summaryCache.set(key, entry);
    // A failure is not remembered: the next request recomputes.
    value.catch(() => {
      if (this.summaryCache.get(key) === entry) this.summaryCache.delete(key);
    });
    while (this.summaryCache.size > FACETS_CACHE_MAX_ENTRIES) {
      const oldest = this.summaryCache.keys().next().value as string;
      this.summaryCache.delete(oldest);
    }
    return value;
  }

  /** term → ranked ids, for a minute. Insertion order doubles as LRU order. */
  private readonly searchCache = new Map<
    string,
    { at: number; ids: Promise<string[] | null> }
  >();

  /**
   * Every published product a term matches, best first — or null when it
   * matches more than SEARCH_MATCH_LIMIT (the caller falls back to the
   * relational clause). Concurrent and repeated calls for the same term share
   * one query: the listing, its facets and the header suggestions all ask.
   */
  rankedMatchIds(term: string): Promise<string[] | null> {
    const key = term.trim().toLowerCase();
    const now = Date.now();
    const hit = this.searchCache.get(key);
    if (hit && now - hit.at < SEARCH_CACHE_TTL_MS) {
      this.searchCache.delete(key);
      this.searchCache.set(key, hit);
      return hit.ids;
    }
    const ids = this.queryRankedMatchIds(key);
    const entry = { at: now, ids };
    this.searchCache.set(key, entry);
    // Keep only modest lists, and drop a failed query so the next call retries.
    ids.then(
      (result) => {
        if (result && result.length > SEARCH_CACHE_MAX_IDS) {
          if (this.searchCache.get(key) === entry) this.searchCache.delete(key);
        }
      },
      () => {
        if (this.searchCache.get(key) === entry) this.searchCache.delete(key);
      },
    );
    while (this.searchCache.size > SEARCH_CACHE_MAX_ENTRIES) {
      const oldest = this.searchCache.keys().next().value as string;
      this.searchCache.delete(oldest);
    }
    return ids;
  }

  /**
   * One query: the match as a `UNION` of index-served branches (trigram GIN
   * on name, sku, model and brand name, the barcode, typo-tolerant `<%`),
   * ranked over the matched rows only — exact/prefix SKU and barcode first,
   * then name prefix, substring, model, brand, and word similarity.
   */
  /** Accepted synonym groups, re-read at most once a minute; a failed read is «none». */
  private synonyms: { at: number; groups: Promise<string[][]> } | null = null;
  private extraSynonyms(): Promise<string[][]> {
    if (this.synonyms && Date.now() - this.synonyms.at < SYNONYMS_TTL_MS) {
      return this.synonyms.groups;
    }
    // Through a resolved promise: a test double without `siteSetting` must
    // degrade to «no extra synonyms», not throw out of the search.
    const groups = Promise.resolve()
      .then(() =>
        this.prisma.siteSetting.findUnique({
          where: { key: SEARCH_SYNONYMS_SETTING },
        }),
      )
      .then((row) => cleanSynonymGroups(row ? JSON.parse(row.value) : []))
      .catch(() => [] as string[][]);
    this.synonyms = { at: Date.now(), groups };
    return groups;
  }

  private async queryRankedMatchIds(term: string): Promise<string[] | null> {
    const variants = searchVariants(term);
    if (!variants.length) return [];
    const codeLike = isCodeLikeTerm(term);
    const synonyms = await this.extraSynonyms();
    const barcode = barcodeTerm(term);

    const branches: Prisma.Sql[] = [];
    // Russian full text (search-fts.ts): every word in some form, any order.
    // The branch uses the GIN expression index, so its document must be the
    // unqualified FTS_DOCUMENT_SQL; ranking reads the same document off `p`.
    const ftsQueries = [
      ...new Set(
        variants
          .map((variant) => buildFtsQuery(variant, synonyms))
          .filter((q): q is string => q !== null),
      ),
    ];
    for (const tsquery of ftsQueries) {
      branches.push(
        Prisma.sql`SELECT "id" FROM "Product" WHERE ${Prisma.raw(FTS_DOCUMENT_SQL)} @@ to_tsquery('russian', ${tsquery})`,
      );
    }
    for (const variant of variants) {
      const like = `%${escapeLike(variant)}%`;
      branches.push(
        Prisma.sql`SELECT "id" FROM "Product" WHERE "name" ILIKE ${like}`,
        Prisma.sql`SELECT "id" FROM "Product" WHERE "sku" ILIKE ${like}`,
        Prisma.sql`SELECT "id" FROM "Product" WHERE "model" ILIKE ${like}`,
        Prisma.sql`SELECT "id" FROM "Product" WHERE "brandId" IN (SELECT "id" FROM "Brand" WHERE "name" ILIKE ${like})`,
      );
      if (!codeLike && variant.length >= MIN_FUZZY_LENGTH) {
        branches.push(
          Prisma.sql`SELECT "id" FROM "Product" WHERE ${variant} <% "name"`,
        );
      }
    }
    if (codeLike) {
      for (const variant of variants) {
        const code = normalizeCode(variant);
        for (const column of ['sku', 'model']) {
          // Выражение совпадает с индексом Product_*_normalized_idx.
          const normalized = Prisma.raw(
            `regexp_replace(lower("${column}"), '[-[:space:]/.]', '', 'g')`,
          );
          branches.push(
            Prisma.sql`SELECT "id" FROM "Product" WHERE ${normalized} = ${code}`,
          );
        }
      }
    }
    // Suppliers store a second code beside the main one as `A (B)`.
    const barcodeHit = barcode
      ? Prisma.sql`(p."barcode" = ${barcode}
          OR p."barcode" LIKE ${`${barcode} %`}
          OR p."barcode" LIKE ${`%(${barcode})%`})`
      : null;
    if (barcode) {
      branches.push(
        Prisma.sql`SELECT "id" FROM "Product" p WHERE ${barcodeHit!}`,
      );
    }

    const rankClauses = variants.map((variant) => {
      const like = `%${escapeLike(variant)}%`;
      const prefix = `${escapeLike(variant)}%`;
      const fuzzy =
        !codeLike && variant.length >= MIN_FUZZY_LENGTH
          ? Prisma.sql`(word_similarity(${variant}, p."name") * 50)::int`
          : Prisma.sql`0`;
      return Prisma.sql`GREATEST(
        CASE WHEN lower(p."sku") = lower(${variant}) THEN 100 ELSE 0 END,
        CASE WHEN lower(p."model") = lower(${variant}) THEN 95 ELSE 0 END,
        CASE WHEN p."sku" ILIKE ${prefix} THEN 90 ELSE 0 END,
        CASE WHEN p."model" ILIKE ${prefix} THEN 85 ELSE 0 END,
        CASE WHEN p."name" ILIKE ${prefix} THEN 75 ELSE 0 END,
        CASE WHEN p."name" ILIKE ${like} THEN 65 ELSE 0 END,
        CASE WHEN p."model" ILIKE ${like} THEN 60 ELSE 0 END,
        CASE WHEN b."name" ILIKE ${like} THEN 50 ELSE 0 END,
        ${fuzzy}
      )`;
    });
    if (codeLike) {
      for (const variant of variants) {
        const code = normalizeCode(variant);
        rankClauses.push(Prisma.sql`CASE WHEN regexp_replace(lower(p."sku"), '[-[:space:]/.]', '', 'g') = ${code}
          OR regexp_replace(lower(p."model"), '[-[:space:]/.]', '', 'g') = ${code} THEN 92 ELSE 0 END`);
      }
    }
    if (barcodeHit) {
      rankClauses.push(Prisma.sql`CASE WHEN ${barcodeHit} THEN 100 ELSE 0 END`);
    }
    // A full-text match sits between a name substring (65) and a model hit
    // (60) when the words are only somewhere in the name, and above the
    // substring when they are the product's kind — its first two words,
    // weighted A (ts_rank ≈ 0.6+ there, ≈ 0.06 elsewhere).
    for (const tsquery of ftsQueries) {
      const doc = Prisma.raw(ftsDocumentSql('p'));
      rankClauses.push(
        Prisma.sql`CASE WHEN ${doc} @@ to_tsquery('russian', ${tsquery})
          THEN 55 + LEAST(20, (ts_rank(${doc}, to_tsquery('russian', ${tsquery})) * 20)::int)
          ELSE 0 END`,
      );
    }

    const rows = await this.withTrigramThreshold<{ id: string }>(
      Prisma.sql`
        WITH matched AS (${Prisma.join(branches, ' UNION ')})
        SELECT p."id"
        FROM "Product" p
        LEFT JOIN "Brand" b ON b."id" = p."brandId"
        WHERE p."status" = 'PUBLISHED' AND p."id" IN (SELECT "id" FROM matched)
        ORDER BY GREATEST(${Prisma.join(rankClauses, ', ')}) DESC, p."listingRank" DESC, p."name" ASC
        LIMIT ${SEARCH_MATCH_LIMIT + 1}
      `,
    );
    if (rows.length > SEARCH_MATCH_LIMIT) return null;
    return rows.map((row) => row.id);
  }

  /**
   * Runs a query with `pg_trgm.word_similarity_threshold` set for this
   * transaction only, so the typo-tolerant match can be written as the
   * `<%` operator. `word_similarity(a, b) > x` is a function call the GIN
   * trigram index on `name` cannot serve — every search was a sequential
   * scan of the catalogue; the operator form is an index lookup.
   *
   * A *batch* transaction, not an interactive one: the interactive kind is
   * cut at 5 s, and under load (a crawler, a parser batch writing products)
   * the search ran past that — ~100 catalogue and suggest requests answered
   * 500 «Transaction already closed» on 27–28.10. A batch is the same single
   * transaction with no client-side timer and no connection held between
   * round trips.
   */
  private async withTrigramThreshold<T>(query: Prisma.Sql): Promise<T[]> {
    const [, rows] = await this.prisma.$transaction([
      this.prisma
        .$executeRaw`SELECT set_config('pg_trgm.word_similarity_threshold', ${String(SIMILARITY_THRESHOLD)}, true)`,
      this.prisma.$queryRaw<T[]>(query),
    ]);
    return rows;
  }

  /** Live header suggestions: top products, categories and brands for a query. */
  async suggest(query: string) {
    // Header autocomplete: capped like `search` so one request cannot carry a
    // page of text into the trigram scan.
    const term = (query?.trim() ?? '').slice(0, 100);
    if (term.length < 2) {
      return { products: [], categories: [], brands: [] };
    }

    const variants = searchVariants(term);
    const nameMatch = {
      OR: variants.map((variant) => ({
        name: { contains: variant, mode: 'insensitive' as const },
      })),
    };

    const ids = ((await this.rankedMatchIds(term)) ?? []).slice(0, 6);
    const [rows, categories, brands] = await Promise.all([
      this.prisma.product.findMany({
        where: { id: { in: ids } },
        select: {
          id: true,
          name: true,
          slug: true,
          sku: true,
          priceValue: true,
          priceCurrency: true,
          images: { orderBy: { order: 'asc' }, select: { url: true } },
        },
      }),
      this.prisma.category.findMany({
        // `isVisible` is an admin decision to keep a branch out of navigation;
        // a search suggestion is navigation.
        where: {
          ...nameMatch,
          isVisible: true,
          products: { some: { status: 'PUBLISHED' } },
        },
        select: { id: true, name: true, slug: true },
        take: 4,
        orderBy: { name: 'asc' },
      }),
      this.prisma.brand.findMany({
        where: { ...nameMatch, products: { some: { status: 'PUBLISHED' } } },
        select: { id: true, name: true, slug: true },
        take: 4,
        orderBy: { name: 'asc' },
      }),
    ]);

    const byId = new Map(rows.map((row) => [row.id, row]));
    const products = ids
      .map((id) => byId.get(id))
      .filter((row): row is NonNullable<typeof row> => Boolean(row))
      .map(({ images, ...row }) => ({
        ...row,
        image: withoutPlaceholderImages(images)[0]?.url ?? null,
      }));

    return { products, categories, brands };
  }

  /**
   * The category context for one request: which ids the filter covers, and
   * which categories the sidebar will render counts for.
   *
   * Both come from the same single read of the category table — the filter
   * needs the target's whole subtree (products hang off leaves, so picking a
   * parent must include its descendants) and the facet needs one aggregated
   * number per rendered node.
   */
  private async loadCategoryScope(filter: ProductFilterDto): Promise<{
    /** Subtree of the filtered category; undefined when nothing is filtered. */
    filterIds: string[] | undefined;
    /** Categories the facet reports on, each with its descendants. */
    facetScope: Array<{ id: string; descendants: string[] }>;
  }> {
    const categories = await this.categoryIndex();

    const childrenByParent = new Map<string, string[]>();
    for (const category of categories) {
      const key = category.parentId ?? '';
      const list = childrenByParent.get(key) ?? [];
      list.push(category.id);
      childrenByParent.set(key, list);
    }
    // The seen-set guards against a parentId cycle (raw SQL edits, an old
    // parser repair), which would otherwise hang the event loop on every
    // catalogue request.
    const descendantsOf = (id: string) => {
      const seen = new Set<string>();
      const queue = [id];
      while (queue.length) {
        const current = queue.shift() as string;
        if (seen.has(current)) continue;
        seen.add(current);
        queue.push(...(childrenByParent.get(current) ?? []));
      }
      return [...seen];
    };

    const target =
      filter.categoryId || filter.categorySlug
        ? ((await this.resolveTargetCategory(filter, categories)) ?? null)
        : undefined;

    // `undefined` target → no filter; `null` → a filter nobody matches.
    const filterIds =
      target === undefined
        ? undefined
        : target === null
          ? []
          : descendantsOf(target.id);

    // The storefront lists the current category's children, or the roots at
    // the top level, and shows a subtree total beside each. Reporting every
    // category instead sent the whole 1500-row map on every request — half the
    // response — for a sidebar that renders a few dozen rows.
    const scopeParents = target
      ? (childrenByParent.get(target.id) ?? [])
      : target === null
        ? []
        : (childrenByParent.get('') ?? []);

    // A branch an admin switched off is not a navigable option, so it must not
    // be offered as one — the storefront renders this facet as the
    // subcategory links beside the grid.
    const visible = new Set(
      categories.filter((category) => category.isVisible).map((c) => c.id),
    );

    return {
      filterIds,
      facetScope: scopeParents
        .filter((id) => visible.has(id))
        .map((id) => ({
          id,
          descendants: descendantsOf(id),
        })),
    };
  }

  private categoryCache: {
    promise: Promise<CategoryIndexRow[]>;
    expiresAt: number;
  } | null = null;

  /**
   * Every category's id/parent/slug/visibility, shared for a few seconds.
   * Every `/products` call needs it to expand a category filter into its
   * subtree, and filter changes on the storefront are client-side requests
   * Nitro does not cache.
   */
  private categoryIndex(): Promise<CategoryIndexRow[]> {
    const now = Date.now();
    if (this.categoryCache && this.categoryCache.expiresAt > now) {
      return this.categoryCache.promise;
    }
    const promise = this.prisma.category.findMany({
      select: { id: true, parentId: true, slug: true, isVisible: true },
    });
    this.categoryCache = { promise, expiresAt: now + CATEGORY_CACHE_TTL_MS };
    promise.catch(() => {
      if (this.categoryCache?.promise === promise) this.categoryCache = null;
    });
    return promise;
  }

  /** The category a `categoryId` / `categorySlug` filter points at. */
  private async resolveTargetCategory(
    filter: ProductFilterDto,
    categories: Array<{ id: string; parentId: string | null; slug: string }>,
  ) {
    const target = categories.find(
      (category) =>
        (filter.categoryId && category.id === filter.categoryId) ||
        (filter.categorySlug && category.slug === filter.categorySlug),
    );
    if (target) return target;
    // A slug collision or a merge leaves the old slug behind as a
    // `CategoryRedirect`. `GET /categories/:slug` follows those, so the
    // category page resolved while this filter returned an empty list — the
    // header claimed 9609 products above an empty grid.
    if (filter.categorySlug) {
      const alias = await this.prisma.categoryRedirect.findUnique({
        where: { slug: filter.categorySlug },
        select: { categoryId: true },
      });
      if (alias) {
        return categories.find((category) => category.id === alias.categoryId);
      }
    }
    return undefined;
  }
}

/**
 * Orders two facet options. Numeric options sort as numbers, so a power filter
 * reads 500 · 750 · 1000 rather than 1000 · 500 · 750; everything else falls
 * back to Russian collation.
 */
function compareFacetValues(a: string, b: string): number {
  const left = Number(a);
  const right = Number(b);
  if (Number.isFinite(left) && Number.isFinite(right)) return left - right;
  return a.localeCompare(b, 'ru');
}

/** One catalogue card as `GET /products` lists it. */
function toListCard(product: ListProduct, offerCount: number) {
  return {
    // Выборка карточки (`LIST_SELECT`) и так не содержит админских колонок;
    // это второй рубеж — он ловит нового вызывающего, который передаст сюда
    // строку целиком.
    ...toPublicProduct(product),
    images: withoutPlaceholderImages(product.images),
    // Важные первыми (`publicSpecs`), и только те, что карточка печатает:
    // в ответе ехали все ~20–40 характеристик товара, а рисуются четыре.
    productSpecs: publicSpecs(
      product.productSpecs.map((productSpec) => ({
        name: productSpec.specification.name,
        value: productSpec.value,
      })),
    ).slice(0, LIST_CARD_SPECS),
    /** Drives the "от X · N предложений" treatment on the card. */
    offerCount,
  };
}
