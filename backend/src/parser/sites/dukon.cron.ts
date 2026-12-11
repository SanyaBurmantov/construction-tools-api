import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ParserSettingsService } from '../parser-settings.service';
import { ParserJobsService } from '../parser-jobs.service';
import { isPriceSweepHour } from '../price-sweep';

const SOURCE_CODE = 'dukon';

/** Scheduled and manual runs share the same job lock and monitoring. */
@Injectable()
export class DukonCron {
  constructor(
    private readonly settings: ParserSettingsService,
    private readonly jobs: ParserJobsService,
  ) {}

  @Cron('0 20,50 * * * *')
  async processPendingQueue() {
    if (!(await this.settings.isSourceCronEnabled(SOURCE_CODE))) return;
    this.jobs.runFromCron(SOURCE_CODE, 'process');
  }

  @Cron('0 0 6 * * *')
  async refreshSitemap() {
    if (!(await this.settings.isSourceCronEnabled(SOURCE_CODE))) return;
    // The :50 process batch can still be running at :00. Skipping the daily
    // crawl meant discovery never ran; wait for the batch instead.
    this.jobs.runFromCron(SOURCE_CODE, 'refresh', { waitForLock: true });
  }

  /**
   * Prices and stock from the listings (`DukonPriceSweepService`), every
   * `cron.dukon.priceSweepHours` hours (UTC, from midnight). At :35 the :20
   * batch (~11 min) is done; the :50 slot is skipped while the pass runs.
   */
  @Cron('0 35 * * * *')
  async sweepPrices() {
    if (!(await this.settings.isSourceCronEnabled(SOURCE_CODE))) return;
    const hours = await this.settings.getPriceSweepHours(SOURCE_CODE);
    if (!isPriceSweepHour(new Date(), hours)) return;
    this.jobs.runFromCron(SOURCE_CODE, 'prices', { waitForLock: true });
  }

  @Cron('0 0 12 1 * *')
  async revalidateMonthly() {
    if (!(await this.settings.isSourceCronEnabled(SOURCE_CODE))) return;
    this.jobs.runFromCron(SOURCE_CODE, 'revalidate');
  }
}
