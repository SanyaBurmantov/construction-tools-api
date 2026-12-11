import { Injectable } from '@nestjs/common';
import * as cheerio from 'cheerio';
import { SupplierConnectionService } from '../connection/supplier-connection.service';
import { ParserHttpError } from '../parser-http.error';
import { ParserSettingsService } from '../parser-settings.service';
import {
  PriceSweepResult,
  PriceSweepWriter,
} from '../price-sweep-writer.service';
import { dukonTopSectionUrls, parseDukonListing } from './dukon-listing.parse';
import { DUKON_BASE_URL, parseCatalogPaginationUrls } from './dukon.parse';

const SOURCE_CODE = 'dukon';

/** A bound, not a size: 24 cards a page, the biggest section far below it. */
const MAX_PAGES_PER_SECTION = 3000;

/**
 * Keeps dukon.by **prices and stock** current between full parses — the
 * same pass as th-tool.by's and tools.by's, over dukon's catalogue listings.
 *
 * The full parse reads one product page at a time, 150 per half hour behind
 * the 3 s delay: a lap of the ~51k queue is about a week, and every dukon
 * offer used to read «в наличии» whatever the page said (2026-12-11). A
 * listing page carries 24 cards with price and stock
 * (`dukon-listing.parse.ts`), and a top section's listing holds every
 * product below it, so the top sections cover the catalogue once. Same
 * politeness and the same lock as the full parse — a pass takes the
 * source's time slots, it adds no parallel requests. Runs every
 * `cron.dukon.priceSweepHours` hours; what is written, requeued and
 * queued as new is `PriceSweepWriter`'s.
 */
@Injectable()
export class DukonPriceSweepService {
  constructor(
    private readonly connection: SupplierConnectionService,
    private readonly settings: ParserSettingsService,
    private readonly writer: PriceSweepWriter,
  ) {}

  async run(): Promise<PriceSweepResult> {
    await this.connection.assertUsable(SOURCE_CODE);
    const delayMs = await this.settings.getRequestDelayMs(SOURCE_CODE);

    const sections = dukonTopSectionUrls(
      await this.fetchText(`${DUKON_BASE_URL}/catalog/`),
    );
    if (!sections.length) {
      throw new Error(
        'На странице каталога dukon.by не нашлось разделов — разметка изменилась',
      );
    }
    const run = await this.writer.begin(SOURCE_CODE, sections.length);

    for (const section of sections) {
      const pages = [section];
      const queued = new Set(pages);
      for (let i = 0; i < pages.length && i < MAX_PAGES_PER_SECTION; i++) {
        const pageUrl = pages[i];
        await this.sleep(delayMs);
        let html: string;
        try {
          html = await this.fetchText(pageUrl);
        } catch (error) {
          await this.writer.pageFailed(run, pageUrl, error);
          continue;
        }
        const items = parseDukonListing(html);
        await this.writer.apply(run, items);
        if (!items.length) break;
        for (const next of parseCatalogPaginationUrls(
          cheerio.load(html),
          pageUrl,
        )) {
          if (!queued.has(next)) {
            queued.add(next);
            pages.push(next);
          }
        }
      }
    }

    return this.writer.finish(run, 'dukon.by');
  }

  private async fetchText(url: string) {
    const res = await this.connection.fetch(url, {
      headers: { 'user-agent': 'Mozilla/5.0' },
    });
    if (!res.ok) throw new ParserHttpError(res.status, url);
    return res.text();
  }

  private sleep(ms: number) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
