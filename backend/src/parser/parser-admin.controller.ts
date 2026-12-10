import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AdminGuard } from '../admin/admin.guard';
import {
  PARSER_SOURCES,
  ParserSettingsService,
  getParserSource,
} from './parser-settings.service';
import { ParserRuntimeStatusService } from './parser-runtime-status.service';
import { CategoryQueueService } from './categories/category-queue.service';
import { ParserJobsService } from './parser-jobs.service';
import { ParserJobRequestService } from './parser-job-request.service';
import { ThToolsParserService } from './sites/th-tools-source.parser';
import { DukonParserService } from './sites/dukon.parser';
import { ToolsByParserService } from './sites/tools-by-source.parser';
import { B2bitParserService } from './sites/b2bit-source.parser';
import { ProductTextCleanupService } from './product-text-cleanup.service';
import { BrandCleanupService } from './brand-cleanup.service';
import {
  CategoryQueueProcessDto,
  CategoryQueueQueryDto,
  CategoryQueueToggleDto,
  ParserCronDto,
  ParserProxyCreateDto,
  ParserProxySettingsDto,
  ParserProxyUpdateDto,
  ParserSourceSettingsDto,
} from './dto/parser-admin.dto';
import { SupplierConnectionService } from './connection/supplier-connection.service';

/**
 * The control panel behind `/admin/parsing`: is the cron on, is anything
 * actually running, and the two queues (products, categories) per source.
 * Kept out of AdminController, which is already 500 lines of unrelated CRUD.
 */
@UseGuards(AdminGuard)
@Controller('admin/parser')
export class ParserAdminController {
  constructor(
    private readonly settings: ParserSettingsService,
    private readonly runtimeStatus: ParserRuntimeStatusService,
    private readonly categoryQueue: CategoryQueueService,
    private readonly jobs: ParserJobsService,
    private readonly requests: ParserJobRequestService,
    private readonly thTools: ThToolsParserService,
    private readonly dukon: DukonParserService,
    private readonly toolsBy: ToolsByParserService,
    private readonly b2bit: B2bitParserService,
    private readonly textCleanup: ProductTextCleanupService,
    private readonly brandCleanup: BrandCleanupService,
    private readonly connection: SupplierConnectionService,
  ) {}

  /* -------------------------------------------------------- overview ---- */

  @Get('overview')
  async getOverview() {
    const [settings, health, connection] = await Promise.all([
      this.settings.getOverview(),
      this.runtimeStatus.getHealth(),
      this.connection.overview(),
    ]);

    const sources = await Promise.all(
      settings.sources.map(async (source) => ({
        ...source,
        products: await this.productQueueStats(source.code),
        categories: source.hasCategoryQueue
          ? await this.categoryQueue.getStats(source.code)
          : null,
        jobs: health.jobs.filter((job) =>
          job.key.startsWith(`${source.code}-`),
        ),
        // Direct / proxy, and whether the supplier lets us in (connection/).
        connection: connection.sources[source.code] ?? null,
      })),
    );

    const anyRunning = health.jobs.some((job) => job.isRunning);
    return {
      cronEnabled: settings.cronEnabled,
      envCronEnabled: settings.envCronEnabled,
      globalOverriddenInDb: settings.globalOverriddenInDb,
      // What the admin banner reads: "работает" needs both a switch that is on
      // and at least one source doing something (or a recent success).
      isRunning: anyRunning,
      health: { ok: health.ok, maxAgeHours: health.maxAgeHours },
      // Every job runs in the worker; the screen warns when it is silent.
      worker: health.worker,
      // Proxies as they may be shown: the password never leaves the server.
      proxies: connection.proxies,
      proxyImages: connection.images,
      proxyModes: connection.modes,
      sources,
    };
  }

  /* -------------------------------------------------------- settings ---- */

  @Patch('cron')
  setCronEnabled(@Body() dto: ParserCronDto) {
    return this.settings.setCronEnabled(dto.enabled);
  }

  @Patch('sources/:code')
  async setSourceSettings(
    @Param('code') code: string,
    @Body() dto: ParserSourceSettingsDto,
  ) {
    this.ensureKnownSource(code);

    if (dto.cronEnabled !== undefined) {
      await this.settings.setSourceCronEnabled(code, dto.cronEnabled);
    }
    if (dto.batchLimit !== undefined) {
      await this.settings.setBatchLimit(code, dto.batchLimit);
    }
    if (dto.requestDelayMs !== undefined) {
      await this.settings.setRequestDelayMs(code, dto.requestDelayMs);
    }
    if (dto.maxPages !== undefined) {
      await this.settings.setMaxPages(code, dto.maxPages);
    }
    if (dto.categoryBatchLimit !== undefined) {
      await this.settings.setCategoryBatchLimit(code, dto.categoryBatchLimit);
    }
    if (dto.priceSweepHours !== undefined) {
      await this.settings.setPriceSweepHours(code, dto.priceSweepHours);
    }
    if (dto.proxyMode !== undefined) {
      await this.connection.setProxyMode(code, dto.proxyMode);
    }
    if (dto.proxyId !== undefined) {
      await this.connection.setProxyChoice(code, dto.proxyId || null);
    }
    if (
      dto.categoryIncludeRegex !== undefined ||
      dto.categoryExcludeRegex !== undefined
    ) {
      await this.settings.setCategoryFilters(code, {
        include: dto.categoryIncludeRegex,
        exclude: dto.categoryExcludeRegex,
      });
    }

    return this.getOverview();
  }

  /* --------------------------------------------------------- proxies ---- */

  /** Each source picks one of these (`proxyId`) and when to use it (`proxyMode`). */
  @Post('proxies')
  async addProxy(@Body() dto: ParserProxyCreateDto) {
    await this.connection.addProxy(dto.name, dto.proxyUrl);
    return this.getOverview();
  }

  /** A new address resets its sources' «через прокси» record. */
  @Patch('proxies/:id')
  async updateProxy(
    @Param('id') id: string,
    @Body() dto: ParserProxyUpdateDto,
  ) {
    await this.connection.updateProxy(id, {
      name: dto.name,
      url: dto.proxyUrl,
    });
    return this.getOverview();
  }

  /** The sources that used it are left without a proxy. */
  @Delete('proxies/:id')
  async deleteProxy(@Param('id') id: string) {
    await this.connection.deleteProxy(id);
    return this.getOverview();
  }

  @Put('proxy-settings')
  async setProxySettings(@Body() dto: ParserProxySettingsDto) {
    if (dto.images !== undefined) {
      await this.connection.setProxyImages(dto.images);
    }
    return this.getOverview();
  }

  /**
   * Knocks on the supplier's home page now, directly and through the proxy,
   * from this server — the same check the worker makes every 10 minutes.
   */
  @Post('sources/:code/connection/check')
  @HttpCode(200)
  async checkConnection(@Param('code') code: string) {
    this.ensureKnownSource(code);
    const results = await this.connection.probe(code);
    return { results, overview: await this.getOverview() };
  }

  /* ------------------------------------------------------------ jobs ---- */

  /** What can be launched by hand for this source, and what it is doing now. */
  @Get('sources/:code/jobs')
  async listJobs(@Param('code') code: string) {
    this.ensureKnownSource(code);
    const health = await this.runtimeStatus.getHealth();
    const jobs = this.jobs.jobsFor(code).filter((job) => !job.hidden);
    // The lock lives in the worker; what the API can see is the waiting mark
    // it writes and the requests it has not finished.
    const requested = await Promise.all(
      jobs.map((job) => this.requests.hasOpenRequest(code, job.name)),
    );

    return jobs.map((job, index) => {
      const key = `${code}-${job.name}`;
      const status = health.jobs.find((item) => item.key === key) ?? null;

      return {
        name: job.name,
        key,
        label: job.label,
        description: job.description,
        isRunning: this.jobs.isRunning(key) || (status?.isRunning ?? false),
        // Queued behind the source lock: not started, but not idle either.
        isWaiting:
          this.jobs.isWaiting(key) ||
          Boolean(status?.waitingSince) ||
          (requested[index] && !status?.isRunning),
        health: status?.health ?? null,
        lastSuccessAt: status?.lastSuccessAt ?? null,
        lastError: status?.lastError ?? null,
        lastResult: status?.lastResult ?? null,
      };
    });
  }

  /**
   * Starts a job in the background. Answers immediately — a tools.by catalog
   * crawl runs for a quarter of an hour, so the caller polls the job list
   * instead of holding a request open.
   */
  @Post('sources/:code/jobs/:job/run')
  @HttpCode(202)
  async runJob(@Param('code') code: string, @Param('job') jobName: string) {
    this.ensureKnownSource(code);
    // Handed to the worker (or run in place in a single dev process).
    const result = await this.requests.start(code, jobName);

    if (!result.started && result.reason === 'unknown-job') {
      throw new BadRequestException(
        `Unknown job "${jobName}" for source "${code}"`,
      );
    }

    return result;
  }

  /**
   * Resumes the worker's pass that brings stored product text up to the
   * current supplier-text rules (their phone, «купить в Минске», a text
   * repeated per trade offer). Runs once per rule version: when the pass is
   * done this reads one setting and returns `alreadyDone`.
   */
  @Post('clean-product-texts')
  @HttpCode(200)
  cleanProductTexts() {
    return this.textCleanup.run();
  }

  /**
   * Re-runs the boot-time pass that removes `Brand` rows which are not brands
   * («запчасти», «без товарного знака», «Измерители»…), detaching their
   * products first. Idempotent.
   */
  @Post('clean-brands')
  @HttpCode(200)
  cleanBrands() {
    return this.brandCleanup.run();
  }

  /* -------------------------------------------------- category queue ---- */

  @Get('categories')
  listCategories(@Query() query: CategoryQueueQueryDto) {
    this.ensureKnownSource(query.source);
    return this.categoryQueue.list({ ...query, sourceCode: query.source });
  }

  @Patch('categories/:id')
  toggleCategory(@Param('id') id: string, @Body() dto: CategoryQueueToggleDto) {
    return this.categoryQueue.setEnabled(id, dto.isEnabled);
  }

  @Post('categories/:id/retry')
  @HttpCode(200)
  retryCategory(@Param('id') id: string) {
    return this.categoryQueue.retry(id);
  }

  @Post('sources/:code/categories/refresh')
  @HttpCode(200)
  refreshCategories(@Param('code') code: string) {
    this.ensureKnownSource(code);
    // Supplier HTTP belongs to the worker, under the source lock.
    return this.requests.runAndWait(code, 'categories-refresh');
  }

  @Post('sources/:code/categories/process')
  @HttpCode(200)
  processCategories(
    @Param('code') code: string,
    @Body() dto: CategoryQueueProcessDto,
  ) {
    this.ensureKnownSource(code);
    return this.requests.runAndWait(code, 'categories', {
      limit: dto.limit ?? 3,
    });
  }

  @Post('sources/:code/categories/retry-problems')
  @HttpCode(200)
  retryProblemCategories(@Param('code') code: string) {
    this.ensureKnownSource(code);
    return this.categoryQueue.retryProblems(code);
  }

  @Post('sources/:code/categories/reset')
  @HttpCode(200)
  resetCategories(@Param('code') code: string) {
    this.ensureKnownSource(code);
    return this.categoryQueue.resetAll(code);
  }

  /* ----------------------------------------------------------- utils ---- */

  private productQueueStats(code: string) {
    switch (code) {
      case 'th-tools':
        return this.thTools.getQueueStats();
      case 'tools-by':
        return this.toolsBy.getQueueStats();
      case 'dukon':
        return this.dukon.getQueueStats();
      case 'b2bit':
        return this.b2bit.getQueueStats();
      default:
        throw new BadRequestException(`Unknown parser source: ${code}`);
    }
  }

  private ensureKnownSource(code: string) {
    if (!getParserSource(code)) {
      throw new BadRequestException(
        `Unknown parser source: ${code}. Known: ${PARSER_SOURCES.map((source) => source.code).join(', ')}`,
      );
    }
  }
}
