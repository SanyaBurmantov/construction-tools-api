import { Injectable } from '@nestjs/common';
import { SupplierConnectionService } from '../connection/supplier-connection.service';
import { ParserHttpError } from '../parser-http.error';
import { ParserSettingsService } from '../parser-settings.service';
import {
  PriceSweepResult,
  PriceSweepWriter,
} from '../price-sweep-writer.service';
import { TH_TOOLS_BASE_URL } from './th-tools-category.crawler';
import {
  TH_TOOLS_LISTING_COOKIE,
  parseThToolsListing,
  thToolsListingPageUrl,
  thToolsTopSectionUrls,
} from './th-tools-listing.parse';

const SOURCE_CODE = 'th-tools';

/** Ruchnoy-instrument, the biggest section, is 93 pages of 200 (2026-12-10). */
const MAX_PAGES_PER_SECTION = 500;

/**
 * Keeps th-tool.by **prices and stock** current between full parses.
 *
 * The full parse reads one product page at a time — 150 per half hour behind
 * the 3 s politeness delay, so a lap of the ~40k catalogue is 5–7 days. A
 * listing page carries 200 cards with price and availability
 * (`th-tools-listing.parse.ts`): the whole catalogue is ~200 requests (a test
 * pass on 2026-12-10: 204 pages, 39 650 cards, 16 min, 260 MB — through the
 * paid proxy, against ~15 GB for 40k product pages), run every
 * `cron.th-tools.priceSweepHours` hours. Same politeness: one request at a
 * time, the source's delay, lock and route. What is written, and what is
 * handed to the full parse, is `PriceSweepWriter`'s.
 */
@Injectable()
export class ThToolsPriceSweepService {
  constructor(
    private readonly connection: SupplierConnectionService,
    private readonly settings: ParserSettingsService,
    private readonly writer: PriceSweepWriter,
  ) {}

  async run(): Promise<PriceSweepResult> {
    await this.connection.assertUsable(SOURCE_CODE);
    const delayMs = await this.settings.getRequestDelayMs(SOURCE_CODE);

    const sections = thToolsTopSectionUrls(
      await this.fetchText(`${TH_TOOLS_BASE_URL}/`),
    );
    if (!sections.length) {
      throw new Error(
        'На главной th-tool.by не нашлось разделов каталога — разметка меню изменилась',
      );
    }
    const run = await this.writer.begin(SOURCE_CODE, sections.length);

    for (const section of sections) {
      let lastPage = 1;
      for (let page = 1; page <= MAX_PAGES_PER_SECTION; page++) {
        await this.sleep(delayMs);
        const pageUrl = thToolsListingPageUrl(section, page);
        let items;
        try {
          const parsed = parseThToolsListing(
            await this.fetchText(pageUrl),
            pageUrl,
          );
          items = parsed.items;
          lastPage = Math.max(lastPage, parsed.maxLinkedPage);
        } catch (error) {
          await this.writer.pageFailed(run, pageUrl, error);
          continue;
        }
        await this.writer.apply(run, items);
        if (!items.length || page >= lastPage) break;
      }
    }

    return this.writer.finish(run, 'th-tool.by');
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
