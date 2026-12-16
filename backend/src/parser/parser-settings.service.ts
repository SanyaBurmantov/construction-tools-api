import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  B2BIT_DEFAULT_EXCLUDE_REGEX,
  B2BIT_DEFAULT_INCLUDE_REGEX,
  DUKON_DEFAULT_EXCLUDE_REGEX,
  TH_TOOLS_DEFAULT_EXCLUDE_REGEX,
  TOOLS_BY_DEFAULT_EXCLUDE_REGEX,
} from './parser-defaults';

/** Code-level fallbacks, used when neither a DB row nor an env var is set. */
const DEFAULT_CATEGORY_FILTERS: Record<
  string,
  { include: string; exclude: string }
> = {
  'th-tools': { include: '', exclude: TH_TOOLS_DEFAULT_EXCLUDE_REGEX },
  'tools-by': { include: '', exclude: TOOLS_BY_DEFAULT_EXCLUDE_REGEX },
  dukon: { include: '', exclude: DUKON_DEFAULT_EXCLUDE_REGEX },
  b2bit: {
    include: B2BIT_DEFAULT_INCLUDE_REGEX,
    exclude: B2BIT_DEFAULT_EXCLUDE_REGEX,
  },
};

/**
 * The sources an admin can drive from the UI. `envFlag` keeps the pre-existing
 * deploy-time switch working: a source with no `ParserSetting` row behaves
 * exactly as it did before this module existed.
 *
 * `host` and `queuePrefix` are here so this list is the only place a supplier
 * is registered. `/admin/parsing` used to build its four queue tabs by hand,
 * each with the endpoint prefix its queue lives under — a fifth supplier would
 * have been parsed with no queue on screen, which in the UI looks exactly like
 * "очередь не появилась". The prefix is what goes between `/admin/queue` and
 * the action: `''` for the first source, `/<something>` for the rest.
 */
export const PARSER_SOURCES = [
  {
    code: 'th-tools',
    name: 'TH-Tools (th-tool.by)',
    host: 'th-tool.by',
    queuePrefix: '',
    envFlag: 'TH_TOOLS_CRON_ENABLED',
    envBatchLimit: 'TH_TOOLS_CRON_BATCH_LIMIT',
    envRequestDelay: 'TH_TOOLS_REQUEST_DELAY_MS',
    envCategoryInclude: 'TH_TOOLS_CATEGORY_INCLUDE_REGEX',
    envCategoryExclude: 'TH_TOOLS_CATEGORY_EXCLUDE_REGEX',
    envMaxPages: 'TH_TOOLS_CATEGORY_MAX_PAGES',
    envCategoryBatchLimit: 'TH_TOOLS_CATEGORY_BATCH_LIMIT',
    defaultRequestDelayMs: 1500,
    defaultMaxPages: 100,
    /**
     * Categories crawled per run. Was a literal 5 at the call site, which
     * against 591 pending categories at one run an hour is five days per
     * sweep — long enough that a new department reaches the shop next week.
     */
    defaultCategoryBatchLimit: 20,
    /**
     * Hours between price-and-stock sweeps over the listings
     * (`th-tools-price-sweep.service.ts`); 0 = off. Only a source with a
     * sweep has the setting.
     */
    envPriceSweepHours: 'TH_TOOLS_PRICE_SWEEP_HOURS',
    defaultPriceSweepHours: 4,
    /** Sources without a category crawler only show the products queue. */
    hasCategoryQueue: true,
    defaultEnabled: true,
  },
  {
    code: 'tools-by',
    name: 'Tools.by',
    host: 'tools.by',
    queuePrefix: '/tools-by',
    envFlag: 'TOOLS_BY_CRON_ENABLED',
    envBatchLimit: 'TOOLS_BY_CRON_BATCH_LIMIT',
    envRequestDelay: 'TOOLS_BY_REQUEST_DELAY_MS',
    envCategoryInclude: 'TOOLS_BY_CATEGORY_INCLUDE_REGEX',
    envCategoryExclude: 'TOOLS_BY_CATEGORY_EXCLUDE_REGEX',
    envMaxPages: 'TOOLS_BY_DISCOVERY_MAX_PAGES',
    defaultRequestDelayMs: 2000,
    defaultMaxPages: 2000,
    defaultBatchLimit: 300,
    /** Hours between price-and-stock sweeps over the listings; 0 = off. */
    envPriceSweepHours: 'TOOLS_BY_PRICE_SWEEP_HOURS',
    defaultPriceSweepHours: 4,
    hasCategoryQueue: false,
    defaultEnabled: true,
  },
  {
    code: 'dukon',
    name: 'Dukon (dukon.by)',
    host: 'dukon.by',
    queuePrefix: '/dukon',
    envFlag: 'DUKON_CRON_ENABLED',
    envBatchLimit: 'DUKON_CRON_BATCH_LIMIT',
    envRequestDelay: 'DUKON_REQUEST_DELAY_MS',
    envCategoryInclude: 'DUKON_CATEGORY_INCLUDE_REGEX',
    envCategoryExclude: 'DUKON_CATEGORY_EXCLUDE_REGEX',
    envMaxPages: 'DUKON_DISCOVERY_MAX_PAGES',
    defaultRequestDelayMs: 3000,
    defaultMaxPages: 5000,
    /**
     * The catalogue is ~100k products across ~10k listing pages, so the old
     * default of 30 every half hour (1440/day) meant a first import took
     * months — and a brand with 200 pages showed a handful of products while
     * the queue was still crawling through the alphabet. 300 at a 3 s
     * politeness delay is ~17 min per batch and fits two slots an hour.
     */
    defaultBatchLimit: 300,
    /**
     * Hours between price-and-stock sweeps over the listings
     * (`dukon-price-sweep.service.ts`); 0 = off. 8, not th-tool's 4: a pass
     * is thousands of 24-card pages behind the 3 s delay, and it holds the
     * source's lock, so the full parse waits while it runs.
     */
    envPriceSweepHours: 'DUKON_PRICE_SWEEP_HOURS',
    defaultPriceSweepHours: 8,
    hasCategoryQueue: false,
    defaultEnabled: true,
  },
  {
    code: 'b2bit',
    name: 'B2BIT (b2bit.by)',
    // api.b2bit.by is matched as a subdomain: the API is what we fetch.
    host: 'b2bit.by',
    queuePrefix: '/b2bit',
    envFlag: 'B2BIT_CRON_ENABLED',
    envBatchLimit: 'B2BIT_CRON_BATCH_LIMIT',
    envRequestDelay: 'B2BIT_REQUEST_DELAY_MS',
    envCategoryInclude: 'B2BIT_CATEGORY_INCLUDE_REGEX',
    envCategoryExclude: 'B2BIT_CATEGORY_EXCLUDE_REGEX',
    envMaxPages: 'B2BIT_DISCOVERY_MAX_PAGES',
    defaultRequestDelayMs: 3000,
    /** ~95 leaf categories, ~4.8k products at 100 a page: ~150 listing pages. */
    defaultMaxPages: 500,
    /** 4.8k products: a first pass in ~16 batches, a day's re-read the same. */
    defaultBatchLimit: 300,
    hasCategoryQueue: false,
    /** Off until the login is in `.env.prod` and a preview looked right. */
    defaultEnabled: false,
  },
] as const;

export type ParserSourceCode = (typeof PARSER_SOURCES)[number]['code'];

export function getParserSource(code: string) {
  return PARSER_SOURCES.find((source) => source.code === code);
}

const GLOBAL_ENABLED_KEY = 'cron.enabled';
const sourceEnabledKey = (code: string) => `cron.${code}.enabled`;
const sourceBatchLimitKey = (code: string) => `cron.${code}.batchLimit`;
const sourceDelayKey = (code: string) => `parser.${code}.requestDelayMs`;
const sourceIncludeKey = (code: string) => `parser.${code}.categoryInclude`;
const sourceExcludeKey = (code: string) => `parser.${code}.categoryExclude`;
const sourceMaxPagesKey = (code: string) => `parser.${code}.maxPages`;
const sourceCategoryBatchKey = (code: string) =>
  `cron.${code}.categoryBatchLimit`;
const sourcePriceSweepKey = (code: string) => `cron.${code}.priceSweepHours`;

const MIN_REQUEST_DELAY_MS = 200;
const MAX_REQUEST_DELAY_MS = 60_000;
const MAX_PAGES_CEILING = 100_000;

const DEFAULT_BATCH_LIMIT = 30;
const MAX_BATCH_LIMIT = 2000;

/**
 * A category crawl walks every page of the category with the politeness delay
 * between requests, so a batch is minutes of work rather than seconds. The
 * ceiling keeps one run from spilling far past the next hour's slot — the job
 * lock would make that harmless, but it would also stall discovery.
 */
const DEFAULT_CATEGORY_BATCH_LIMIT = 5;
const MAX_CATEGORY_BATCH_LIMIT = 200;

/** A sweep at most once an hour, at least once a day — or off (0). */
const MAX_PRICE_SWEEP_HOURS = 24;

/**
 * Settings are read on every cron tick and on every admin request, so they are
 * cached briefly. The TTL is short enough that flipping a switch in the admin
 * takes effect on the next tick, and long enough that a batch of 500 products
 * does not mean 500 round-trips.
 */
const CACHE_TTL_MS = 5000;

/**
 * Why a filter pattern is unsafe to run on every product, or null. The filters
 * run synchronously in the API process, so a catastrophically backtracking
 * pattern — a quantified group that itself contains a quantifier, `(a+)+$` —
 * freezes every request, not just the parser. Syntax checking alone let one
 * through.
 */
export function regexRisk(pattern: string): string | null {
  if (pattern.length > 2000) return 'выражение длиннее 2000 символов';
  // A group whose body contains + * or {n,} and is itself quantified.
  const nested =
    /\((?:[^()\\]|\\.)*(?:[+*]|\{\d*,\d*\})(?:[^()\\]|\\.)*\)\s*(?:[+*]|\{\d*,\d*\})/;
  if (nested.test(pattern)) {
    return 'вложенные квантификаторы вида (a+)+ могут подвесить сервер — перепишите без них';
  }
  if (/\\[1-9]/.test(pattern)) {
    return 'обратные ссылки (\\1) не поддерживаются в фильтрах';
  }
  return null;
}

@Injectable()
export class ParserSettingsService {
  private readonly logger = new Logger(ParserSettingsService.name);
  private cache: { values: Map<string, string>; expiresAt: number } | null =
    null;

  constructor(private readonly prisma: PrismaService) {}

  /* --------------------------------------------------------- reading ---- */

  /** Global kill switch. DB row wins; otherwise `PARSER_CRON_ENABLED`. */
  async isCronEnabled() {
    return this.readBoolean(
      GLOBAL_ENABLED_KEY,
      process.env.PARSER_CRON_ENABLED === 'true',
    );
  }

  /**
   * A source runs only when the global switch AND its own switch are on —
   * same two-key gate the env flags always had.
   */
  async isSourceCronEnabled(code: string) {
    if (!(await this.isCronEnabled())) return false;
    return this.isSourceFlagEnabled(code);
  }

  async getBatchLimit(code: string) {
    const source = getParserSource(code);
    const envValue = source ? Number(process.env[source.envBatchLimit]) : NaN;
    const fallback =
      Number.isFinite(envValue) && envValue > 0
        ? envValue
        : source && 'defaultBatchLimit' in source
          ? source.defaultBatchLimit
          : DEFAULT_BATCH_LIMIT;
    const stored = Number(await this.read(sourceBatchLimitKey(code)));

    return this.clampBatchLimit(
      Number.isFinite(stored) && stored > 0 ? stored : fallback,
    );
  }

  /**
   * Pause between HTTP requests to the supplier. Politeness knob: parsers used
   * to read this from a module-level env const, which meant a restart to change
   * it and no way to slow a parser down while it was hammering a supplier.
   */
  async getRequestDelayMs(code: string) {
    const source = getParserSource(code);
    const fallback = this.envNumber(
      source?.envRequestDelay,
      source?.defaultRequestDelayMs ?? 1500,
    );
    const stored = Number(await this.read(sourceDelayKey(code)));
    const value = Number.isFinite(stored) && stored > 0 ? stored : fallback;

    return Math.min(
      Math.max(Math.round(value), MIN_REQUEST_DELAY_MS),
      MAX_REQUEST_DELAY_MS,
    );
  }

  /** Page cap for a catalog crawl (or a category's pagination). */
  async getMaxPages(code: string) {
    const source = getParserSource(code);
    const fallback = this.envNumber(
      source?.envMaxPages,
      source?.defaultMaxPages ?? 500,
    );
    const stored = Number(await this.read(sourceMaxPagesKey(code)));
    const value = Number.isFinite(stored) && stored > 0 ? stored : fallback;

    return Math.min(Math.max(Math.round(value), 1), MAX_PAGES_CEILING);
  }

  /**
   * Category filters as raw regex source. An empty string is a real value
   * ("no filter"), which is why a stored empty row still wins over the env var.
   */
  /**
   * Categories crawled per run of the category job.
   *
   * Resolved like every other knob — DB row, then env var, then code default —
   * because it used to be a literal `5` at the call site, which is exactly the
   * kind of setting CLAUDE.md says must not need a deploy to change.
   */
  async getCategoryBatchLimit(code: string) {
    const source = getParserSource(code);
    const fallback = this.envNumber(
      source && 'envCategoryBatchLimit' in source
        ? source.envCategoryBatchLimit
        : undefined,
      source && 'defaultCategoryBatchLimit' in source
        ? source.defaultCategoryBatchLimit
        : DEFAULT_CATEGORY_BATCH_LIMIT,
    );
    const stored = Number(await this.read(sourceCategoryBatchKey(code)));
    const value = Number.isFinite(stored) && stored > 0 ? stored : fallback;

    return Math.min(Math.max(Math.round(value), 1), MAX_CATEGORY_BATCH_LIMIT);
  }

  /** Whether this source has a price sweep (and so the setting). */
  hasPriceSweep(code: string) {
    const source = getParserSource(code);
    return !!source && 'defaultPriceSweepHours' in source;
  }

  /**
   * Hours between price sweeps; `0` = off. Zero is a real value here, so a
   * stored "0" wins over the env var and the default.
   */
  async getPriceSweepHours(code: string) {
    const source = getParserSource(code);
    if (!source || !('defaultPriceSweepHours' in source)) return 0;
    const stored = await this.read(sourcePriceSweepKey(code));
    const fromDb = stored === undefined || stored === '' ? NaN : Number(stored);
    const fromEnv = Number(process.env[source.envPriceSweepHours] ?? '');
    const value = Number.isFinite(fromDb)
      ? fromDb
      : process.env[source.envPriceSweepHours]?.trim() &&
          Number.isFinite(fromEnv)
        ? fromEnv
        : source.defaultPriceSweepHours;

    return Math.min(Math.max(Math.round(value), 0), MAX_PRICE_SWEEP_HOURS);
  }

  async getCategoryFilters(code: string) {
    const source = getParserSource(code);
    const defaults = DEFAULT_CATEGORY_FILTERS[code] ?? {
      include: '',
      exclude: '',
    };

    const storedInclude = await this.read(sourceIncludeKey(code));
    const storedExclude = await this.read(sourceExcludeKey(code));

    return {
      include:
        storedInclude ??
        this.envString(source?.envCategoryInclude) ??
        defaults.include,
      exclude:
        storedExclude ??
        this.envString(source?.envCategoryExclude) ??
        defaults.exclude,
    };
  }

  /** Everything the admin overview needs, in one round-trip per source. */
  async getOverview() {
    const globalEnabled = await this.isCronEnabled();

    const sources = await Promise.all(
      PARSER_SOURCES.map(async (source) => {
        const sourceEnabled = await this.isSourceFlagEnabled(source.code);
        return {
          code: source.code,
          name: source.name,
          host: source.host,
          /** Where this source's queue endpoints live under `/admin/queue`. */
          queuePrefix: source.queuePrefix,
          hasCategoryQueue: source.hasCategoryQueue,
          cronEnabled: sourceEnabled,
          /** What actually decides whether the cron does anything. */
          effectiveEnabled: globalEnabled && sourceEnabled,
          batchLimit: await this.getBatchLimit(source.code),
          requestDelayMs: await this.getRequestDelayMs(source.code),
          maxPages: await this.getMaxPages(source.code),
          ...(source.hasCategoryQueue
            ? {
                categoryBatchLimit: await this.getCategoryBatchLimit(
                  source.code,
                ),
              }
            : {}),
          ...('defaultPriceSweepHours' in source
            ? { priceSweepHours: await this.getPriceSweepHours(source.code) }
            : {}),
          categoryFilters: await this.getCategoryFilters(source.code),
          envFlag: source.envFlag,
          envFlagValue: process.env[source.envFlag] ?? null,
          overriddenInDb: {
            cronEnabled:
              (await this.read(sourceEnabledKey(source.code))) !== undefined,
            batchLimit:
              (await this.read(sourceBatchLimitKey(source.code))) !== undefined,
          },
        };
      }),
    );

    return {
      cronEnabled: globalEnabled,
      envCronEnabled: process.env.PARSER_CRON_ENABLED ?? null,
      globalOverriddenInDb: (await this.read(GLOBAL_ENABLED_KEY)) !== undefined,
      sources,
    };
  }

  /* --------------------------------------------------------- writing ---- */

  async setCronEnabled(enabled: boolean) {
    await this.write(GLOBAL_ENABLED_KEY, String(enabled));
    this.logger.log(`Parser cron globally ${enabled ? 'enabled' : 'disabled'}`);
    return this.getOverview();
  }

  async setSourceCronEnabled(code: string, enabled: boolean) {
    this.ensureKnownSource(code);
    await this.write(sourceEnabledKey(code), String(enabled));
    this.logger.log(`Parser cron for ${code} ${enabled ? 'on' : 'off'}`);
    return this.getOverview();
  }

  async setBatchLimit(code: string, limit: number) {
    this.ensureKnownSource(code);
    await this.write(
      sourceBatchLimitKey(code),
      String(this.clampBatchLimit(limit)),
    );
    return this.getOverview();
  }

  async setCategoryBatchLimit(code: string, limit: number) {
    this.ensureKnownSource(code);
    await this.write(
      sourceCategoryBatchKey(code),
      String(
        Math.min(Math.max(Math.round(limit), 1), MAX_CATEGORY_BATCH_LIMIT),
      ),
    );
    return this.getOverview();
  }

  async setPriceSweepHours(code: string, hours: number) {
    this.ensureKnownSource(code);
    if (!this.hasPriceSweep(code)) {
      throw new BadRequestException(`${code}: прохода цен по спискам нет`);
    }
    await this.write(
      sourcePriceSweepKey(code),
      String(Math.min(Math.max(Math.round(hours), 0), MAX_PRICE_SWEEP_HOURS)),
    );
    return this.getOverview();
  }

  async setRequestDelayMs(code: string, delayMs: number) {
    this.ensureKnownSource(code);
    await this.write(sourceDelayKey(code), String(Math.round(delayMs)));
    return this.getOverview();
  }

  async setMaxPages(code: string, maxPages: number) {
    this.ensureKnownSource(code);
    await this.write(sourceMaxPagesKey(code), String(Math.round(maxPages)));
    return this.getOverview();
  }

  /**
   * A broken regex here would throw inside the parser on every single product,
   * so it is rejected at write time — while the admin is still looking at the
   * form and can fix it, rather than hours later in the error log.
   */
  async setCategoryFilters(
    code: string,
    filters: { include?: string; exclude?: string },
  ) {
    this.ensureKnownSource(code);

    if (filters.include !== undefined) {
      this.ensureValidRegex(filters.include, 'INCLUDE');
      await this.write(sourceIncludeKey(code), filters.include);
    }
    if (filters.exclude !== undefined) {
      this.ensureValidRegex(filters.exclude, 'EXCLUDE');
      await this.write(sourceExcludeKey(code), filters.exclude);
    }

    return this.getOverview();
  }

  private ensureValidRegex(pattern: string, label: string) {
    if (!pattern.trim()) return;
    try {
      new RegExp(pattern, 'i');
    } catch (error) {
      throw new BadRequestException(
        `${label}: некорректное регулярное выражение — ${this.message(error)}`,
      );
    }
    const risk = regexRisk(pattern);
    if (risk) throw new BadRequestException(`${label}: ${risk}`);
  }

  /* ----------------------------------------------------------- store ---- */

  private async isSourceFlagEnabled(code: string) {
    const source = getParserSource(code);
    const envValue = source ? process.env[source.envFlag] : undefined;
    const fallback =
      envValue === undefined
        ? (source?.defaultEnabled ?? false)
        : envValue === 'true';

    return this.readBoolean(sourceEnabledKey(code), fallback);
  }

  private envNumber(name: string | undefined, fallback: number) {
    const value = name ? Number(process.env[name]) : NaN;
    return Number.isFinite(value) && value > 0 ? value : fallback;
  }

  /** Empty env var is a real value ("no filter"); unset falls through. */
  /**
   * A blank variable counts as unset. `docker-compose.prod.yml` passes
   * `*_CATEGORY_*_REGEX: ${…:-}` to the containers, so the empty string
   * arrived on prod and, through `??`, replaced the code default — the
   * footwear filter (2026-12-03) would never have reached production.
   */
  private envString(name: string | undefined) {
    if (!name) return undefined;
    const value = process.env[name];
    return value?.trim() ? value : undefined;
  }

  private async readBoolean(key: string, fallback: boolean) {
    const value = await this.read(key);
    return value === undefined ? fallback : value === 'true';
  }

  private async read(key: string) {
    const values = await this.load();
    return values.get(key);
  }

  private async load() {
    const now = Date.now();
    if (this.cache && this.cache.expiresAt > now) return this.cache.values;

    try {
      const rows = await this.prisma.parserSetting.findMany();
      const values = new Map(rows.map((row) => [row.key, row.value]));
      this.cache = { values, expiresAt: now + CACHE_TTL_MS };
      return values;
    } catch (error) {
      // The crons gate on this read, and a cron handler that throws becomes an
      // unhandled rejection. An unreachable or un-migrated database must
      // therefore degrade to the env defaults, never propagate. Not cached:
      // the next call should retry rather than stay blind for the whole TTL.
      this.logger.warn(
        `Falling back to env parser settings: ${this.message(error)}`,
      );
      return new Map<string, string>();
    }
  }

  private async write(key: string, value: string) {
    await this.prisma.parserSetting.upsert({
      where: { key },
      update: { value },
      create: { key, value },
    });
    // Drop the cache so the very next read (usually the response we are about
    // to build) reflects the change instead of the pre-write snapshot.
    this.cache = null;
  }

  private clampBatchLimit(limit: number) {
    return Math.min(Math.max(Math.round(limit), 1), MAX_BATCH_LIMIT);
  }

  private ensureKnownSource(code: string) {
    if (!getParserSource(code)) {
      throw new Error(`Unknown parser source: ${code}`);
    }
  }

  private message(error: unknown) {
    return error instanceof Error ? error.message : String(error);
  }
}
