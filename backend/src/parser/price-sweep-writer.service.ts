import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { OffersService } from '../offers/offers.service';
import {
  SupplierBlockedError,
  SupplierConnectionService,
} from './connection/supplier-connection.service';
import { ParserLogService } from './parser-log.service';
import { queueTable } from './queue-table';
import {
  ListingItem,
  MIN_SEEN_SHARE,
  seenShare,
  sweepAction,
} from './price-sweep';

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
  changes: Array<{ url: string; from: number | null; to: number }>;
  seconds: number;
};

/**
 * The database half of a price sweep, shared by every supplier that has one
 * (`sites/th-tools-price-sweep.service.ts`, `sites/tools-by-price-sweep.service.ts`):
 * the supplier part only fetches listing pages and parses their cards.
 *
 * It writes only an offer's price, stock and `lastSync`, then re-prices the
 * product through `OffersService` — `PricingService` stays the only writer
 * of `Product.priceValue`. What a card cannot settle (`sweepAction`) goes to
 * the full parse by moving the queue row to the front: a live offer
 * **missing from every listing** of a complete pass (listings carry items
 * out of stock too, so a missing one is likely removed), and a priced card
 * whose offer has no price on our side. See `parsing.md`.
 */
@Injectable()
export class PriceSweepWriter {
  private readonly logger = new Logger(PriceSweepWriter.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly offers: OffersService,
    private readonly connection: SupplierConnectionService,
    private readonly parserLog: ParserLogService,
  ) {}

  async begin(code: string, sections: number): Promise<PriceSweepRun> {
    const source = await this.prisma.source.findUnique({
      where: { code },
      select: { id: true },
    });
    if (!source) throw new Error(`${code}: источник ещё ни разу не разбирался`);
    return new PriceSweepRun(code, source.id, sections);
  }

  /**
   * Applies one page's cards: unchanged offers get `lastSync` in one
   * statement, changed ones are written one by one and their products
   * re-priced once each. Cards already seen in this pass are skipped.
   */
  async apply(run: PriceSweepRun, items: ListingItem[]) {
    run.result.pages++;
    const fresh = items.filter((item) => !run.seen.has(item.url));
    fresh.forEach((item) => run.seen.add(item.url));
    if (!fresh.length) return;

    const offers = await this.prisma.sourceProduct.findMany({
      where: {
        sourceId: run.sourceId,
        url: { in: fresh.map((item) => item.url) },
      },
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
    const result = run.result;

    for (const item of fresh) {
      const offer = byUrl.get(item.url);
      if (!offer) {
        run.unknown.push(item.url);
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
        run.recheck.push(item.url);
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
          // `pickBestOffer` reads the snapshot's flags for an offer out of
          // stock (`stockStatus` first, where the parser wrote one); keep
          // both in step with the column.
          await this.prisma.$executeRaw`
            UPDATE "SourceProduct"
            SET "specifications" = jsonb_set(
              jsonb_set("specifications", '{source,inStock}', to_jsonb(${action.stock}::boolean)),
              '{source,stockStatus}',
              to_jsonb(${action.stock ? 'in_stock' : 'out_of_stock'}::text),
              false
            )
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
  async pageFailed(run: PriceSweepRun, pageUrl: string, error: unknown) {
    run.result.failedPages++;
    await this.parserLog.addError(pageUrl, error);
    this.logger.warn(
      `Price sweep page failed ${pageUrl}: ${error instanceof Error ? error.message : String(error)}`,
    );
    const decision = await this.connection.routeFor(run.code);
    if (!decision.usable) {
      throw new SupplierBlockedError(
        `${this.connection.describeBlock(run.code, decision)} Проход цен остановлен: прочитано ${run.result.pages} страниц.`,
        run.code,
      );
    }
    if (run.result.failedPages >= MAX_FAILED_PAGES) {
      throw new Error(
        `Проход цен остановлен: не загрузились ${run.result.failedPages} страниц списков, последняя — ${pageUrl}`,
      );
    }
  }

  /**
   * Closes the pass: requeues what it could not settle, queues unknown URLs,
   * and fails the run when the listings showed under `MIN_SEEN_SHARE` of the
   * live offers (the markup or the page size changed).
   */
  async finish(run: PriceSweepRun, supplier: string) {
    const result = run.result;
    result.cards = run.seen.size;

    // Offers that should have been in a listing: on sale, priced, in stock.
    // URLs only — never the snapshot columns in bulk.
    const live = await this.prisma.sourceProduct.findMany({
      where: {
        sourceId: run.sourceId,
        stock: true,
        price: { not: null },
        product: { status: 'PUBLISHED' },
      },
      select: { url: true },
    });
    const missing = live
      .map((row) => row.url)
      .filter((url) => !run.seen.has(url));
    result.liveOffers = live.length;
    result.liveSeen = live.length - missing.length;
    const share = seenShare(result.liveSeen, result.liveOffers);

    if (result.failedPages === 0 && share >= MIN_SEEN_SHARE) {
      result.missingRequeued = await this.moveToFront(run.code, missing);
    }
    result.recheckRequeued = await this.moveToFront(run.code, run.recheck);
    result.newQueued = await this.enqueue(run.code, run.unknown);
    result.seconds = Math.round((Date.now() - run.startedAt) / 1000);

    this.logger.log(
      `Price sweep ${run.code}: ${result.pages} pages, ${result.cards} cards, ` +
        `${result.priceChanged} prices and ${result.stockChanged} stock flags changed, ` +
        `${result.missingRequeued} missing requeued, ${result.seconds}s`,
    );

    if (share < MIN_SEEN_SHARE) {
      throw new Error(
        `В списках ${supplier} нашлось только ${result.liveSeen} из ${result.liveOffers} ` +
          `товаров в продаже (${Math.round(share * 100)} %) — разметка списков или размер страницы ` +
          `изменились. Цены у найденных обновлены (${result.priceChanged}), пропавшие в очередь не ставились.`,
      );
    }
    return result;
  }

  /**
   * Puts queue rows first in line for a full parse: never-seen URLs (`NULL`)
   * still go before them, every real snapshot after.
   */
  private async moveToFront(code: string, urls: string[]) {
    const queue = queueTable(this.prisma, code)!;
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
  private async enqueue(code: string, urls: string[]) {
    const queue = queueTable(this.prisma, code)!;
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
}

/** The state of one pass. */
export class PriceSweepRun {
  readonly startedAt = Date.now();
  readonly seen = new Set<string>();
  readonly recheck: string[] = [];
  readonly unknown: string[] = [];
  readonly result: PriceSweepResult;

  constructor(
    readonly code: string,
    readonly sourceId: string,
    sections: number,
  ) {
    this.result = {
      sections,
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
  }
}
