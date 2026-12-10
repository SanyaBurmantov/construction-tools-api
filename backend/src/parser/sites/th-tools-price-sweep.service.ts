import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { OffersService } from '../../offers/offers.service';
import {
  SupplierBlockedError,
  SupplierConnectionService,
} from '../connection/supplier-connection.service';
import { ParserHttpError } from '../parser-http.error';
import { ParserLogService } from '../parser-log.service';
import { ParserSettingsService } from '../parser-settings.service';
import { queueTable } from '../queue-table';
import { TH_TOOLS_BASE_URL } from './th-tools-category.crawler';
import {
  ThToolsListingItem,
  TH_TOOLS_LISTING_COOKIE,
  parseThToolsListing,
  thToolsListingPageUrl,
  thToolsTopSectionUrls,
} from './th-tools-listing.parse';
import { MIN_SEEN_SHARE, seenShare, sweepAction } from './th-tools-price-sweep';

const SOURCE_CODE = 'th-tools';

/** Ruchnoy-instrument, the biggest section, is 93 pages of 200 (2026-12-10). */
const MAX_PAGES_PER_SECTION = 500;

/** Pages that may fail in one pass before it gives up. */
const MAX_FAILED_PAGES = 10;

const QUEUE_CHUNK = 1000;

/** Price changes listed in the run result, for a look in `/admin/parsing`. */
const SAMPLE_CHANGES = 10;

export type PriceSweepResult = {
  sections: number;
  pages: number;
  failedPages: number;
  /** Distinct product cards read. */
  cards: number;
  /** Cards whose URL is one of our offers. */
  matched: number;
  confirmed: number;
  priceChanged: number;
  stockChanged: number;
  /** Products re-priced through `OffersService` after a change. */
  repriced: number;
  /** Not on sale or no price on our side — left to the full parse. */
  ignored: number;
  /** Live offers (on sale, priced, in stock) and how many the pass saw. */
  liveOffers: number;
  liveSeen: number;
  /** Queue rows moved to the front for a full read. */
  missingRequeued: number;
  recheckRequeued: number;
  /** Listing URLs that were not in the queue yet. */
  newQueued: number;
  changes: Array<{ url: string; from: number | null; to: number | null }>;
  seconds: number;
};

/**
 * Keeps th-tool.by **prices and stock** current between full parses.
 *
 * The full parse reads one product page at a time — 150 per half hour behind
 * the 3 s politeness delay, so a lap of the ~40k catalogue is 5–7 days, and
 * a price on our card was up to a week old. A listing page carries 200 cards
 * with price and availability (`th-tools-listing.parse.ts`), so this pass
 * reads the whole catalogue in ~200 requests (~20 min, ~240 MB through the
 * paid proxy instead of ~15 GB for 40k product pages) and runs every few
 * hours (`cron.th-tools.priceSweepHours`). Same politeness: one request at a
 * time, the source's delay, the source's lock, the source's route.
 *
 * It writes only an offer's price, stock and `lastSync`, then re-prices the
 * product through `OffersService` — `PricingService` stays the only writer
 * of `Product.priceValue`. Texts, photos, specs and new products stay with
 * the full parse; what the sweep cannot judge it hands over to it by moving
 * the queue row to the front:
 * - a live offer **missing from every listing** of a complete pass — the
 *   shop leaves items it cannot sell out of its listings, so that is how
 *   «sold out» or «removed» shows here;
 * - a priced card whose offer has no price on our side (`sweepAction`).
 */
@Injectable()
export class ThToolsPriceSweepService {
  private readonly logger = new Logger(ThToolsPriceSweepService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly connection: SupplierConnectionService,
    private readonly offers: OffersService,
    private readonly settings: ParserSettingsService,
    private readonly parserLog: ParserLogService,
  ) {}

  async run(): Promise<PriceSweepResult> {
    const startedAt = Date.now();
    await this.connection.assertUsable(SOURCE_CODE);
    const source = await this.prisma.source.findUnique({
      where: { code: SOURCE_CODE },
      select: { id: true },
    });
    if (!source) throw new Error('th-tool.by ещё ни разу не разбирался');
    const delayMs = await this.settings.getRequestDelayMs(SOURCE_CODE);

    const sections = thToolsTopSectionUrls(
      await this.fetchText(`${TH_TOOLS_BASE_URL}/`),
    );
    if (!sections.length) {
      throw new Error(
        'На главной th-tool.by не нашлось разделов каталога — разметка меню изменилась',
      );
    }

    const result: PriceSweepResult = {
      sections: sections.length,
      pages: 0,
      failedPages: 0,
      cards: 0,
      matched: 0,
      confirmed: 0,
      priceChanged: 0,
      stockChanged: 0,
      repriced: 0,
      ignored: 0,
      liveOffers: 0,
      liveSeen: 0,
      missingRequeued: 0,
      recheckRequeued: 0,
      newQueued: 0,
      changes: [],
      seconds: 0,
    };
    const seen = new Set<string>();
    const recheck: string[] = [];
    const unknown: string[] = [];

    for (const section of sections) {
      let lastPage = 1;
      for (let page = 1; page <= MAX_PAGES_PER_SECTION; page++) {
        await this.sleep(delayMs);
        const pageUrl = thToolsListingPageUrl(section, page);
        let items: ThToolsListingItem[];
        try {
          const parsed = parseThToolsListing(
            await this.fetchText(pageUrl),
            pageUrl,
          );
          items = parsed.items;
          lastPage = Math.max(lastPage, parsed.maxLinkedPage);
        } catch (error) {
          await this.onPageFailure(pageUrl, error, result);
          continue;
        }
        result.pages++;

        const fresh = items.filter((item) => !seen.has(item.url));
        fresh.forEach((item) => seen.add(item.url));
        await this.applyPage(source.id, fresh, result, recheck, unknown);

        if (!items.length || page >= lastPage) break;
      }
    }
    result.cards = seen.size;

    // Offers that should have been in a listing: on sale, priced, in stock.
    // Ids and URLs only — never the snapshot columns in bulk.
    const live = await this.prisma.sourceProduct.findMany({
      where: {
        sourceId: source.id,
        stock: true,
        price: { not: null },
        product: { status: 'PUBLISHED' },
      },
      select: { url: true },
    });
    const missing = live.map((row) => row.url).filter((url) => !seen.has(url));
    result.liveOffers = live.length;
    result.liveSeen = live.length - missing.length;
    const share = seenShare(result.liveSeen, result.liveOffers);
    const complete = result.failedPages === 0;

    if (complete && share >= MIN_SEEN_SHARE) {
      result.missingRequeued = await this.moveToFront(missing);
    }
    result.recheckRequeued = await this.moveToFront(recheck);
    result.newQueued = await this.enqueue(unknown);
    result.seconds = Math.round((Date.now() - startedAt) / 1000);

    this.logger.log(
      `Price sweep: ${result.pages} pages, ${result.cards} cards, ` +
        `${result.priceChanged} prices and ${result.stockChanged} stock flags changed, ` +
        `${result.missingRequeued} missing requeued, ${result.seconds}s`,
    );

    if (share < MIN_SEEN_SHARE) {
      throw new Error(
        `В списках th-tool.by нашлось только ${result.liveSeen} из ${result.liveOffers} ` +
          `товаров в продаже (${Math.round(share * 100)} %) — разметка списков или размер страницы ` +
          `изменились. Цены у найденных обновлены (${result.priceChanged}), пропавшие в очередь не ставились.`,
      );
    }
    return result;
  }

  /**
   * Applies one page's cards: unchanged offers get `lastSync` in one
   * statement, changed ones are written one by one and their products
   * re-priced once each.
   */
  private async applyPage(
    sourceId: string,
    items: ThToolsListingItem[],
    result: PriceSweepResult,
    recheck: string[],
    unknown: string[],
  ) {
    if (!items.length) return;
    const offers = await this.prisma.sourceProduct.findMany({
      where: { sourceId, url: { in: items.map((item) => item.url) } },
      select: {
        id: true,
        url: true,
        price: true,
        stock: true,
        productId: true,
        product: { select: { status: true } },
      },
    });
    const byUrl = new Map(offers.map((offer) => [offer.url, offer]));
    const now = new Date();
    const confirmed: string[] = [];
    const touched = new Set<string>();

    for (const item of items) {
      const offer = byUrl.get(item.url);
      if (!offer) {
        unknown.push(item.url);
        continue;
      }
      result.matched++;
      const action = sweepAction(
        {
          price: offer.price,
          stock: offer.stock,
          productStatus: offer.product?.status ?? null,
        },
        item,
      );

      if (action.kind === 'ignore') {
        result.ignored++;
      } else if (action.kind === 'recheck') {
        recheck.push(item.url);
      } else if (action.kind === 'confirm') {
        confirmed.push(offer.id);
      } else {
        await this.prisma.sourceProduct.update({
          where: { id: offer.id },
          data: {
            ...(action.price !== undefined ? { price: action.price } : {}),
            stock: action.stock,
            lastSync: now,
          },
        });
        if (action.stock !== offer.stock) {
          result.stockChanged++;
          // `pickBestOffer` reads the snapshot's flag for an offer out of
          // stock; keep it in step with the column.
          await this.prisma.$executeRaw`
            UPDATE "SourceProduct"
            SET "specifications" = jsonb_set("specifications", '{source,inStock}', to_jsonb(${action.stock}::boolean))
            WHERE "id" = ${offer.id}
              AND jsonb_typeof("specifications"->'source') = 'object'
          `;
        }
        if (action.price !== undefined) {
          result.priceChanged++;
          if (result.changes.length < SAMPLE_CHANGES) {
            result.changes.push({
              url: item.url,
              from: offer.price,
              to: action.price,
            });
          }
        }
        if (offer.productId) touched.add(offer.productId);
      }
    }

    if (confirmed.length) {
      result.confirmed += confirmed.length;
      await this.prisma.sourceProduct.updateMany({
        where: { id: { in: confirmed } },
        data: { lastSync: now },
      });
    }

    for (const productId of touched) {
      try {
        await this.offers.recomputeFromOffers(productId);
        result.repriced++;
      } catch (error) {
        // One product's pricing must not stop the pass; the full parse
        // re-prices it again.
        this.logger.warn(
          `Re-pricing ${productId} failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
  }

  /**
   * A listing page that did not load. A ban that starts mid-pass stops it
   * (the route has nowhere to go); a few odd pages are skipped — but then
   * the pass is not complete and nobody is requeued as «missing».
   */
  private async onPageFailure(
    pageUrl: string,
    error: unknown,
    result: PriceSweepResult,
  ) {
    result.failedPages++;
    await this.parserLog.addError(pageUrl, error);
    this.logger.warn(
      `Price sweep page failed ${pageUrl}: ${error instanceof Error ? error.message : String(error)}`,
    );
    const decision = await this.connection.routeFor(SOURCE_CODE);
    if (!decision.usable) {
      throw new SupplierBlockedError(
        `${this.connection.describeBlock(SOURCE_CODE, decision)} Проход цен остановлен: прочитано ${result.pages} страниц.`,
        SOURCE_CODE,
      );
    }
    if (result.failedPages >= MAX_FAILED_PAGES) {
      throw new Error(
        `Проход цен остановлен: не загрузились ${result.failedPages} страниц списков, последняя — ${pageUrl}`,
      );
    }
  }

  /**
   * Puts queue rows first in line for a full parse: never-seen URLs (`NULL`)
   * still go before them, every real snapshot after.
   */
  private async moveToFront(urls: string[]) {
    const queue = queueTable(this.prisma, SOURCE_CODE)!;
    let moved = 0;
    for (let i = 0; i < urls.length; i += QUEUE_CHUNK) {
      const chunk = urls.slice(i, i + QUEUE_CHUNK);
      const done = await queue.updateMany({
        where: { url: { in: chunk }, status: 'DONE' },
        data: {
          status: 'PENDING',
          isVisited: false,
          attempts: 0,
          lastError: null,
          lastTriedAt: null,
          visitedAt: new Date(0),
        },
      });
      const waiting = await queue.updateMany({
        where: {
          url: { in: chunk },
          status: 'PENDING',
          visitedAt: { not: null, gt: new Date(0) },
        },
        data: { visitedAt: new Date(0) },
      });
      moved += done.count + waiting.count;
    }
    return moved;
  }

  /** Listing URLs the queue has not seen: new products, first in line. */
  private async enqueue(urls: string[]) {
    const queue = queueTable(this.prisma, SOURCE_CODE)!;
    let added = 0;
    for (let i = 0; i < urls.length; i += QUEUE_CHUNK) {
      const created = await queue.createMany({
        data: urls
          .slice(i, i + QUEUE_CHUNK)
          .map((url) => ({ url, isVisited: false, status: 'PENDING' })),
        skipDuplicates: true,
      });
      added += created.count;
    }
    return added;
  }

  private async fetchText(url: string) {
    const res = await this.connection.fetch(url, {
      headers: {
        'user-agent':
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
        accept:
          'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'accept-language': 'ru-RU,ru;q=0.9,en;q=0.8',
        referer: TH_TOOLS_BASE_URL,
        cookie: TH_TOOLS_LISTING_COOKIE,
      },
    });
    if (!res.ok) throw new ParserHttpError(res.status, url);
    return res.text();
  }

  private sleep(ms: number) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
