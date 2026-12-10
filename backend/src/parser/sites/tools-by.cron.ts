import { Cron } from '@nestjs/schedule';
import { Injectable } from '@nestjs/common';
import { ParserSettingsService } from '../parser-settings.service';
import { ParserJobsService } from '../parser-jobs.service';
import { isPriceSweepHour } from '../price-sweep';

const SOURCE_CODE = 'tools-by';

/**
 * Schedules only. The work, the runtime status and the "is it already running"
 * guard all live in ParserJobsService, so a scheduled run and a button press in
 * /admin/parsing can never process the same queue at once.
 */
@Injectable()
export class ToolsByCron {
  constructor(
    private readonly settings: ParserSettingsService,
    private readonly jobs: ParserJobsService,
  ) {}

  /** Slot :10/:40 — see the note in th-tools.cron.ts. */
  @Cron('0 10,40 * * * *')
  async processPendingQueue() {
    if (!(await this.isEnabled())) return;
    this.jobs.runFromCron(SOURCE_CODE, 'process');
  }

  /**
   * tools.by publishes no sitemap.xml, so "refresh" is a catalog crawl — it is
   * both the category discovery and the only way new products reach the queue.
   * Scheduled away from the other sources' slots: on a small box the crawl and
   * a product batch competing for the single core is what makes runs drag.
   */
  @Cron('0 20 5 * * *')
  async refreshCatalog() {
    if (!(await this.isEnabled())) return;
    // The :10 batch runs for ~15 minutes, so the crawl used to collide with
    // it and be skipped. Wait for the source instead.
    this.jobs.runFromCron(SOURCE_CODE, 'refresh', { waitForLock: true });
  }

  /** Periodically refresh prices even when discovery finds no new URLs. */
  @Cron('0 30 12 1 * *')
  async revalidateMonthly() {
    if (!(await this.isEnabled())) return;
    this.jobs.runFromCron(SOURCE_CODE, 'revalidate');
  }

  /**
   * Prices and stock from the listings (`ToolsByPriceSweepService`), every
   * `cron.tools-by.priceSweepHours` hours (UTC, from midnight). At :25 the
   * :10 batch is usually done; the :40 slot is skipped while the pass runs.
   */
  @Cron('0 25 * * * *')
  async sweepPrices() {
    if (!(await this.isEnabled())) return;
    const hours = await this.settings.getPriceSweepHours(SOURCE_CODE);
    if (!isPriceSweepHour(new Date(), hours)) return;
    this.jobs.runFromCron(SOURCE_CODE, 'prices', { waitForLock: true });
  }

  private isEnabled() {
    return this.settings.isSourceCronEnabled(SOURCE_CODE);
  }
}
