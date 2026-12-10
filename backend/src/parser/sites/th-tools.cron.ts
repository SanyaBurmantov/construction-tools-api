import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ParserSettingsService } from '../parser-settings.service';
import { ParserJobsService } from '../parser-jobs.service';
import { isPriceSweepHour } from './th-tools-price-sweep';

const SOURCE_CODE = 'th-tools';

/** Scheduled and manual runs share the same job lock and monitoring. */
@Injectable()
export class ThToolsCron {
  constructor(
    private readonly settings: ParserSettingsService,
    private readonly jobs: ParserJobsService,
  ) {}

  @Cron('0 0,30 * * * *')
  async processPendingQueue() {
    if (!(await this.settings.isSourceCronEnabled(SOURCE_CODE))) return;
    this.jobs.runFromCron(SOURCE_CODE, 'process');
  }

  @Cron('0 40 6 * * *')
  async refreshSitemap() {
    if (!(await this.settings.isSourceCronEnabled(SOURCE_CODE))) return;
    // The 06:30 batch can still hold the source at 06:40; wait instead of
    // skipping the daily sitemap refresh.
    this.jobs.runFromCron(SOURCE_CODE, 'refresh', { waitForLock: true });
  }

  @Cron('0 5 * * * *')
  async processCategoryQueue() {
    if (!(await this.settings.isSourceCronEnabled(SOURCE_CODE))) return;
    // The :00 product batch takes ~6.5 min, so at :05 it nearly always held
    // the source and this slot was skipped — the category crawl ran a couple
    // of times a day. Queue behind it instead; it starts at ~:07.
    this.jobs.runFromCron(SOURCE_CODE, 'categories', { waitForLock: true });
  }

  /**
   * Prices and stock from the listings (`ThToolsPriceSweepService`), every
   * `cron.th-tools.priceSweepHours` hours (UTC, from midnight). At :15 the
   * :00 batch is usually done; the pass (~20 min) then holds the source and
   * the :30 batch slot is skipped — one batch of 48 a day per sweep.
   */
  @Cron('0 15 * * * *')
  async sweepPrices() {
    if (!(await this.settings.isSourceCronEnabled(SOURCE_CODE))) return;
    const hours = await this.settings.getPriceSweepHours(SOURCE_CODE);
    if (!isPriceSweepHour(new Date(), hours)) return;
    this.jobs.runFromCron(SOURCE_CODE, 'prices', { waitForLock: true });
  }
}
