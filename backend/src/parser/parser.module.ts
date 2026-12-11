import { Module } from '@nestjs/common';
import { SitemapsService } from './sitemaps/sitemaps.service';
import { SitemapsModule } from './sitemaps/sitemaps.module';
import { ThToolsCron } from './sites/th-tools.cron';
import { ThToolsParserService } from './sites/th-tools-source.parser';
import { ThToolsPriceSweepService } from './sites/th-tools-price-sweep.service';
import { ToolsByPriceSweepService } from './sites/tools-by-price-sweep.service';
import { PriceSweepWriter } from './price-sweep-writer.service';
import { DukonPriceSweepService } from './sites/dukon-price-sweep.service';
import { DukonParserService } from './sites/dukon.parser';
import { DukonCron } from './sites/dukon.cron';
import { ToolsByParserService } from './sites/tools-by-source.parser';
import { ToolsByCron } from './sites/tools-by.cron';
import { B2bitParserService } from './sites/b2bit-source.parser';
import { B2bitCron } from './sites/b2bit.cron';
import { ParserAdminController } from './parser-admin.controller';
import { ParserLogService } from './parser-log.service';
import { ParserRuntimeStatusService } from './parser-runtime-status.service';
import { ParserSettingsService } from './parser-settings.service';
import { ProductIdentityService } from './product-identity.service';
import { CategoryQueueService } from './categories/category-queue.service';
import { CategoryTreeService } from './categories/category-tree.service';
import { ProductCategoryFitService } from './categories/product-category-fit.service';
import { QueueRecoveryService } from './queue-recovery.service';
import { ParserJobsService } from './parser-jobs.service';
import { ParserJobRequestService } from './parser-job-request.service';
import { WorkerHeartbeatService } from './worker-heartbeat.service';
import { ParserWatchdogCron } from './parser-watchdog.cron';
import { ProductTextCleanupService } from './product-text-cleanup.service';
import { BrandCleanupService } from './brand-cleanup.service';
import { NotificationsModule } from '../notifications/notifications.module';
import { AdminGuard } from '../admin/admin.guard';
import { OffersModule } from '../offers/offers.module';

@Module({
  providers: [
    SitemapsService,
    ThToolsParserService,
    ThToolsPriceSweepService,
    ToolsByPriceSweepService,
    DukonPriceSweepService,
    PriceSweepWriter,
    DukonParserService,
    ToolsByParserService,
    ToolsByCron,
    B2bitParserService,
    B2bitCron,
    ThToolsCron,
    DukonCron,
    ParserLogService,
    ParserRuntimeStatusService,
    ParserSettingsService,
    ProductIdentityService,
    QueueRecoveryService,
    ParserJobsService,
    ParserJobRequestService,
    WorkerHeartbeatService,
    ParserWatchdogCron,
    ProductTextCleanupService,
    BrandCleanupService,
    CategoryQueueService,
    CategoryTreeService,
    ProductCategoryFitService,
    AdminGuard,
  ],
  imports: [SitemapsModule, OffersModule, NotificationsModule],
  controllers: [ParserAdminController],
  // AdminModule consumes these instead of re-providing them: a parser service
  // constructed in two modules means every new dependency has to be registered
  // twice, and forgetting one only shows up as a DI error at boot.
  exports: [
    SitemapsService,
    ThToolsParserService,
    ThToolsPriceSweepService,
    ToolsByPriceSweepService,
    DukonPriceSweepService,
    PriceSweepWriter,
    DukonParserService,
    ToolsByParserService,
    B2bitParserService,
    ParserLogService,
    ParserRuntimeStatusService,
    ParserSettingsService,
    ProductIdentityService,
    QueueRecoveryService,
    ParserJobsService,
    ParserJobRequestService,
    CategoryQueueService,
    CategoryTreeService,
    ProductCategoryFitService,
  ],
})
export class ParserModule {}
