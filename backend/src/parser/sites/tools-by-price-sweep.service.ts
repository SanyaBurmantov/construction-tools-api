import { Injectable } from '@nestjs/common';
import { SupplierConnectionService } from '../connection/supplier-connection.service';
import { ParserSettingsService } from '../parser-settings.service';
import {
  PriceSweepResult,
  PriceSweepWriter,
} from '../price-sweep-writer.service';
import {
  parseToolsByListing,
  toolsByTopSectionUrls,
} from './tools-by-listing.parse';
import { ToolsByParserService } from './tools-by-source.parser';

const SOURCE_CODE = 'tools-by';

/**
 * Keeps tools.by **prices and stock** current between full parses — the
 * same pass as th-tool.by's (`th-tools-price-sweep.service.ts`), over
 * tools.by's own listings: the 20 top sections, 25 rows a request (the first
 * page, then Livewire `loadMore`). A row carries the price and a stock icon
 * or count per warehouse (`tools-by-listing.parse.ts`; checked equal to the
 * product pages on 2026-12-10, 37 of 37). Runs every
 * `cron.tools-by.priceSweepHours` hours; what is written is
 * `PriceSweepWriter`'s.
 *
 * A section whose `loadMore` fails mid-way cannot be resumed (the Livewire
 * snapshot is gone), so the rest of it waits for the next pass — and the
 * pass, being incomplete, requeues nobody as «missing».
 */
@Injectable()
export class ToolsByPriceSweepService {
  constructor(
    private readonly connection: SupplierConnectionService,
    private readonly settings: ParserSettingsService,
    private readonly toolsBy: ToolsByParserService,
    private readonly writer: PriceSweepWriter,
  ) {}

  async run(): Promise<PriceSweepResult> {
    await this.connection.assertUsable(SOURCE_CODE);
    const delayMs = await this.settings.getRequestDelayMs(SOURCE_CODE);

    const sections = toolsByTopSectionUrls(
      await this.toolsBy.fetchCatalogHtml('https://tools.by/catalog'),
    );
    if (!sections.length) {
      throw new Error(
        'На странице каталога tools.by не нашлось разделов — разметка изменилась',
      );
    }
    const run = await this.writer.begin(SOURCE_CODE, sections.length);

    for (const section of sections) {
      await this.sleep(delayMs);
      try {
        await this.toolsBy.walkListing(section, delayMs, (html) =>
          this.writer.apply(run, parseToolsByListing(html)),
        );
      } catch (error) {
        await this.writer.pageFailed(run, section, error);
      }
    }

    return this.writer.finish(run, 'tools.by');
  }

  private sleep(ms: number) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
