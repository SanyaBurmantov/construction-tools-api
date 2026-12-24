import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { CategoriesService } from '../categories/categories.service';
import { MEDIA_SLIM_CURSOR_KEY } from '../media/media-slim.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  CUTTERS_SOURCE_CODE,
  OWN_IMPORT_SOURCE_CODE,
  PRICE_LIST_SOURCE_CODE,
} from '../common/constants/catalog';
import { TtlValue } from '../common/utils/ttl-cache';
import {
  PLACEHOLDER_IMAGE_MARKERS,
  withoutPlaceholderImages,
} from '../common/utils/product-images';
import { feedDescription, type FeedEntry } from './feed-entry';
import {
  COMPLETE_CARD_RANK,
  type FirstImageRow,
  type SitemapEntry,
  isCompleteCard,
  sitemapImage,
  sitemapLastmod,
  slimDoneAt,
} from './sitemap-entry';

const PRICE_LIST_SOURCES = [
  PRICE_LIST_SOURCE_CODE,
  CUTTERS_SOURCE_CODE,
  OWN_IMPORT_SOURCE_CODE,
];

/** Сколько товаров уходит в товарный фид: больше 384 МБ фронта не разберёт. */
export const FEED_MAX_ITEMS = 5_000;

/** The frontend refreshes its sitemap snapshot hourly; crawlers never come here. */
const SITEMAP_CACHE_MS = 10 * 60_000;
/** Фид перечитывают маркетплейсы, а не посетители: часа свежести достаточно. */
const FEED_CACHE_MS = 60 * 60_000;
/**
 * Сколько товаров сайтмапа читается за раз. Компромисс: при 5 000 это ~26
 * пар запросов на весь каталог (раз в `SITEMAP_CACHE_MS`, то есть не на
 * каждого посетителя), и одновременно в памяти живёт порция, а не каталог.
 */
export const SITEMAP_CHUNK = 5_000;

/**
 * Машиночитаемые выгрузки каталога: сайтмап товаров и товарные фиды
 * (Яндекс.Товары, Google Merchant). Жили в `ProductService`, но с витриной
 * у них общего только таблица: ни фасетов, ни поиска, ни карточек — зато
 * своя память (весь каталог одной строкой) и свои часовые кэши.
 */
@Injectable()
export class ProductFeedService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly categories: CategoriesService,
  ) {}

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
          sourceProducts: {
            where: { source: { code: { in: PRICE_LIST_SOURCES } } },
            select: { id: true },
            take: 1,
          },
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
          ...(row.sourceProducts.length ? { metal: true as const } : {}),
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
      -- ANY(массив), а не IN (…): при порции в 5 000 товаров второе означало
      -- 5 000 отдельных bind-параметров и SQL-строку на десятки килобайт на
      -- каждый из ~26 проходов. Индекс тот же, ProductImage_productId_idx.
      WHERE pi."productId" = ANY(${ids}::text[])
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

  private readonly feedJson = new TtlValue<string>(FEED_CACHE_MS);

  /** Готовый фид на час, одной сборкой на всех, кто спросил. */
  getFeedJson(): Promise<string> {
    return this.feedJson.get(async () =>
      JSON.stringify(await this.getFeedEntries()),
    );
  }

  private readonly sitemapJson = new TtlValue<string>(SITEMAP_CACHE_MS);

  /**
   * The sitemap list as ready JSON (~12 MB for 126k products), built once per
   * `SITEMAP_CACHE_MS` and shared by concurrent callers. Two or three parallel
   * builds — the rows, the mapped objects and the serialised string each —
   * ran the API out of memory (audit 2026-10-30); the frontend asks hourly.
   *
   * Собирается по порциям и **сериализуется на лету**: готовый массив из 126k
   * объектов нужен был только затем, чтобы `JSON.stringify` прошёл по нему
   * один раз, и держать его рядом с уже готовой строкой — вторая копия
   * каталога в heap. В `parts` ложится строка на порцию, а не на товар:
   * 26 кусков вместо 126 тысяч.
   */
  getSitemapJson(): Promise<string> {
    return this.sitemapJson.get(async () => {
      const parts: string[] = [];
      for await (const chunk of this.sitemapChunks()) {
        if (chunk.length)
          parts.push(chunk.map((entry) => JSON.stringify(entry)).join(','));
      }
      return `[${parts.join(',')}]`;
    });
  }
}
