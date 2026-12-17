import { LandingLinksModule } from '../seo/landing-links.module';
import { AiDetectorModule } from '../ai-detector/ai-detector.module';
import { AiRewriteChecksService } from './ai-rewrite-checks.service';
import { Module } from '@nestjs/common';
import { AdminModule } from '../admin/admin.module';
import { AiController } from './ai.controller';
import { AiRunnerCron } from './ai-runner.cron';
import { AiBalanceFloorService } from './ai-balance-floor.service';
import { AiService } from './ai.service';
import { AiTemplateTextsService } from './ai-template-texts.service';
import { AiClient } from './ai.client';
import { SeoModule } from '../seo/seo.module';
import { OffersModule } from '../offers/offers.module';
import { AiAssistService } from './assist/ai-assist.service';
import { AiAssistCron } from './assist/ai-assist.cron';
import {
  AiAssistController,
  LandingsController,
} from './assist/ai-assist.controller';

/**
 * Admin AI tasks and the AI assistant (`assist/`): rewrite text fields of picked products/categories with an
 * DeepSeek / OpenRouter model, on a schedule, with a per-item diff and rollback.
 */
@Module({
  imports: [
    LandingLinksModule,
    AdminModule,
    SeoModule,
    OffersModule,
    AiDetectorModule,
  ],
  controllers: [AiController, AiAssistController, LandingsController],
  providers: [
    AiService,
    AiRewriteChecksService,
    AiClient,
    AiRunnerCron,
    AiBalanceFloorService,
    AiTemplateTextsService,
    AiAssistService,
    AiAssistCron,
  ],
})
export class AiModule {}
