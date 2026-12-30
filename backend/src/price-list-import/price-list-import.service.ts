import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { Cron, Interval } from '@nestjs/schedule';
import type { Prisma } from '@prisma/client';
import {
  CUTTERS_SOURCE_CODE,
  OWN_IMPORT_SOURCE_CODE,
  PRICE_LIST_SOURCE_CODE,
} from '../common/constants/catalog';
import { generateSlug } from '../common/utils/generate-slug';
import { runsBackgroundJobs } from '../common/utils/process-role';
import { mapWithConcurrency } from '../common/utils/run-with-concurrency';
import { TelegramService } from '../notifications/telegram.service';
import { OffersService } from '../offers/offers.service';
import { CategoryTreeService } from '../parser/categories/category-tree.service';
import { ProductIdentityService } from '../parser/product-identity.service';
import { readWorkerHeartbeat } from '../parser/worker-heartbeat';
import { PricingService } from '../pricing/pricing.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  planImport,
  type PriceListItem,
  type StoredOffer,
  summarize,
  toItems,
} from './price-list-plan';
import {
  buildTemplate,
  sectionPaths,
  unknownSections,
} from './price-list-template';
import {
  PriceListFormatError,
  type PriceListKind,
  readPriceList,
} from './price-list-workbook';

const BRANDS_KEY = 'priceList.brands';
const POLL_EVERY_MS = 5_000;
const CONCURRENCY = 3;
/** Сколько последних файлов каждого прайса хранить. */
const KEEP_IMPORTS = 3;

const KINDS: Record<PriceListKind, { source: string; title: string }> = {
  tools: { source: PRICE_LIST_SOURCE_CODE, title: 'Станочный инструмент' },
  cutters: { source: CUTTERS_SOURCE_CODE, title: 'Резцы и ножи' },
  own: { source: OWN_IMPORT_SOURCE_CODE, title: 'Свой импорт' },
};
/** Владелец, 2026-12-24: резцы — закупка плюс 30 %. Дальше правится в «Ценах». */
const CUTTERS_MARKUP_PERCENT = 30;
/** Владелец, 2026-12-24: обновлять раз в две недели как минимум. */
const STALE_AFTER_DAYS = 14;
const DAY_MS = 24 * 3_600_000;

/**
 * Поднимать, когда из той же строки прайса получается другая карточка
 * (разбор названия, характеристики, разделы). 2 — характеристики, 24.12.2026.
 */
const PRICE_LIST_RULES_VERSION = 3;
const RULES_KEY = 'priceList.rulesVersion';

const LIST_FIELDS = {
  id: true,
  fileName: true,
  kind: true,
  status: true,
  priceDate: true,
  summary: true,
  result: true,
  error: true,
  createdAt: true,
  finishedAt: true,
} satisfies Prisma.PriceListImportSelect;

/**
 * Прайс Excel, который владелец загружает в админке раз в две недели.
 *
 * API только кладёт файл в базу и меняет статус: чтение файла занимает
 * секунды процессора, а запись — тысячи запросов, и в процессе, который
 * отдаёт витрину, им не место. Всё это делает воркер: UPLOADED → READY
 * (предпросмотр ждёт человека) → APPROVED → RUNNING → DONE.
 */
@Injectable()
export class PriceListImportService implements OnApplicationBootstrap {
  private readonly logger = new Logger(PriceListImportService.name);
  private working = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly identity: ProductIdentityService,
    private readonly categories: CategoryTreeService,
    private readonly offers: OffersService,
    private readonly pricing: PricingService,
    private readonly telegram: TelegramService,
  ) {}

  /* ------------------------------------------------------------ API ---- */

  async overview() {
    const [imports, brands, worker] = await Promise.all([
      this.prisma.priceListImport.findMany({
        orderBy: { createdAt: 'desc' },
        take: KEEP_IMPORTS * Object.keys(KINDS).length,
        select: LIST_FIELDS,
      }),
      this.extraBrands(),
      readWorkerHeartbeat(this.prisma),
    ]);
    return {
      imports,
      brands,
      workerAlive: worker.alive,
      staleAfterDays: STALE_AFTER_DAYS,
    };
  }

  /** Шаблон своего импорта с актуальным списком разделов. */
  async template() {
    return buildTemplate(await this.sections());
  }

  private async sections() {
    return sectionPaths(
      await this.prisma.category.findMany({
        select: { id: true, name: true, parentId: true },
      }),
    );
  }

  async upload(fileName: string, file: Buffer) {
    await this.assertIdle();
    await this.prisma.priceListImport.deleteMany({
      where: { status: 'FAILED' },
    });
    return this.prisma.priceListImport.create({
      data: { fileName, file },
      select: LIST_FIELDS,
    });
  }

  async approve(id: string) {
    await this.assertIdle();
    const { count } = await this.prisma.priceListImport.updateMany({
      where: { id, status: 'READY' },
      data: { status: 'APPROVED' },
    });
    if (!count)
      throw new NotFoundException('Этот прайс уже загружен или заменён новым');
    return { ok: true };
  }

  /**
   * Бренды сверх списка в коде. Последний прайс перечитывается сразу: ждущий —
   * чтобы обновить предпросмотр, уже загруженный — чтобы убрать бренд с сайта.
   */
  async setBrands(brands: string[]) {
    await this.assertIdle();
    const value = JSON.stringify(
      [...new Set(brands.map((brand) => brand.trim()))].filter(Boolean),
    );
    await this.prisma.siteSetting.upsert({
      where: { key: BRANDS_KEY },
      update: { value },
      create: { key: BRANDS_KEY, value },
    });
    const last = await this.prisma.priceListImport.findFirst({
      // Бренды есть только в прайсе станочного инструмента.
      where: { kind: 'tools', status: { in: ['READY', 'DONE'] } },
      orderBy: { createdAt: 'desc' },
      select: { id: true, status: true },
    });
    if (last)
      await this.prisma.priceListImport.update({
        where: { id: last.id },
        data: { status: last.status === 'DONE' ? 'APPROVED' : 'UPLOADED' },
      });
    return { ok: true };
  }

  private async assertIdle() {
    const busy = await this.prisma.priceListImport.count({
      where: { status: { in: ['APPROVED', 'RUNNING'] } },
    });
    if (busy)
      throw new ConflictException(
        'Прайс сейчас загружается на сайт — дождитесь окончания',
      );
  }

  private async extraBrands(): Promise<string[]> {
    const row = await this.prisma.siteSetting.findUnique({
      where: { key: BRANDS_KEY },
    });
    return row ? (JSON.parse(row.value) as string[]) : [];
  }

  /* --------------------------------------------------------- воркер ---- */

  /**
   * Правила разбора сменились с релизом — последний прайс каждого вида
   * перечитывается сам: файл хранится, загружать его заново не нужно.
   */
  private async rereadAfterRulesChange() {
    const version = String(PRICE_LIST_RULES_VERSION);
    const stored = await this.prisma.siteSetting.findUnique({
      where: { key: RULES_KEY },
    });
    if (stored?.value === version) return;
    for (const kind of Object.keys(KINDS)) {
      const last = await this.prisma.priceListImport.findFirst({
        where: { kind, status: 'DONE' },
        orderBy: { createdAt: 'desc' },
        select: { id: true },
      });
      if (last)
        await this.prisma.priceListImport.update({
          where: { id: last.id },
          data: { status: 'APPROVED' },
        });
    }
    await this.prisma.siteSetting.upsert({
      where: { key: RULES_KEY },
      update: { value: version },
      create: { key: RULES_KEY, value: version },
    });
  }

  /** Загрузку прервал перезапуск воркера — она идёт заново с того же места. */
  async onApplicationBootstrap() {
    if (!runsBackgroundJobs()) return;
    await this.rereadAfterRulesChange();
    await this.prisma.priceListImport.updateMany({
      where: { status: 'RUNNING' },
      data: { status: 'APPROVED' },
    });
  }

  @Interval(POLL_EVERY_MS)
  async poll() {
    if (this.working) return;
    this.working = true;
    try {
      const next = await this.prisma.priceListImport.findFirst({
        where: { status: { in: ['UPLOADED', 'APPROVED'] } },
        orderBy: { createdAt: 'asc' },
        select: { id: true, status: true },
      });
      if (next) await this.process(next.id, next.status === 'APPROVED');
    } catch (error) {
      this.logger.error(`Price list poll failed: ${errorText(error)}`);
    } finally {
      this.working = false;
    }
  }

  /** По понедельникам: прайс старше двух недель — напомнить, раз в неделю. */
  @Cron('0 15 9 * * 1')
  async remindStale() {
    for (const kind of Object.keys(KINDS) as PriceListKind[])
      await this.remindStaleKind(kind);
  }

  private async remindStaleKind(kind: PriceListKind) {
    const last = await this.prisma.priceListImport.findFirst({
      where: { kind, status: 'DONE' },
      orderBy: { createdAt: 'desc' },
      select: { priceDate: true, createdAt: true },
    });
    if (!last) return;
    const date = last.priceDate ?? last.createdAt;
    const days = Math.floor((Date.now() - date.getTime()) / DAY_MS);
    if (days > STALE_AFTER_DAYS)
      await this.telegram.notifyPriceListStale(
        KINDS[kind].title,
        date.toLocaleDateString('ru-RU', { timeZone: 'UTC' }),
        days,
      );
  }

  private async process(id: string, publish: boolean) {
    try {
      const row = await this.prisma.priceListImport.findUniqueOrThrow({
        where: { id },
        select: { file: true },
      });
      const list = readPriceList(Buffer.from(row.file));
      const items = toItems(list.kind, list.rows, await this.extraBrands());
      if (list.kind === 'own') {
        // Опечатка в разделе завела бы на сайте второй такой же раздел.
        const unknown = unknownSections(items, await this.sections());
        if (unknown.length)
          throw new PriceListFormatError(
            `Нет таких разделов: ${unknown.join('; ')}. Скопируйте раздел с листа «Разделы» шаблона`,
          );
      }
      const source = await this.source(list.kind);
      const stored = await this.storedOffers(source.id);
      const plan = planImport(items, stored);

      if (!publish) {
        // Условие на статус: пока файл читался, его могли заменить другим.
        await this.prisma.priceListImport.updateMany({
          where: { id, status: 'UPLOADED' },
          data: {
            status: 'READY',
            kind: list.kind,
            priceDate: list.date,
            summary: summarize(items, plan, stored),
            error: null,
          },
        });
        // Непроведённый прайс того же вида новый заменяет.
        await this.prisma.priceListImport.deleteMany({
          where: { id: { not: id }, kind: list.kind, status: 'READY' },
        });
        return;
      }

      await this.prisma.priceListImport.update({
        where: { id },
        data: { status: 'RUNNING' },
      });
      const failed = await this.apply(
        source.id,
        [...plan.create, ...plan.update],
        plan.withdraw,
      );
      await this.prisma.priceListImport.update({
        where: { id },
        data: {
          status: 'DONE',
          finishedAt: new Date(),
          error: null,
          result: {
            created: plan.create.length,
            updated: plan.update.length,
            withdrawn: plan.withdraw.length,
            failed: failed.length,
            failures: failed.slice(0, 20),
          },
        },
      });
      await this.prune(list.kind);
      this.logger.log(
        `Price list published: ${plan.create.length} new, ${plan.update.length} changed, ${plan.withdraw.length} withdrawn, ${failed.length} failed`,
      );
    } catch (error) {
      this.logger.error(`Price list ${id} failed: ${errorText(error)}`);
      await this.prisma.priceListImport.updateMany({
        where: { id },
        data: { status: 'FAILED', error: errorText(error) },
      });
    }
  }

  /** Возвращает то, что не записалось: одна строка не останавливает прайс. */
  private async apply(
    sourceId: string,
    items: PriceListItem[],
    withdraw: string[],
  ) {
    // Дерево — заранее и по одному: параллельные записи создали бы раздел дважды.
    const categoryIds = new Map<string, string>();
    for (const { branch } of items) {
      const key = branch.join(' > ');
      if (categoryIds.has(key)) continue;
      const category = await this.categories.upsertBranch(branch);
      if (!category) throw new Error(`Раздел «${key}» не создан`);
      categoryIds.set(key, category.id);
    }

    const failed: Array<{ sku: string; error: string }> = [];
    await mapWithConcurrency(items, CONCURRENCY, async (item) => {
      try {
        await this.saveItem(
          sourceId,
          categoryIds.get(item.branch.join(' > '))!,
          item,
        );
      } catch (error) {
        failed.push({ sku: item.sku, error: errorText(error) });
      }
    });
    await mapWithConcurrency(withdraw, CONCURRENCY, async (url) => {
      try {
        await this.offers.delistOffer(sourceId, url);
      } catch (error) {
        failed.push({ sku: url, error: errorText(error) });
      }
    });
    await this.prisma.sourceProduct.updateMany({
      where: { sourceId, stock: true },
      data: { lastSync: new Date() },
    });
    return failed;
  }

  private async saveItem(
    sourceId: string,
    categoryId: string,
    item: PriceListItem,
  ) {
    const fields = {
      name: item.name,
      sku: item.sku,
      categoryId,
      priceCurrency: 'BYN',
      stockStatus: 'in_stock',
      stockQuantity: item.quantity,
      orderNote: item.note,
    };
    // Артикул в адресе: без бренда названия двух производителей совпадают.
    const base = generateSlug(item.name);
    const suffix = generateSlug(item.sku);
    const slug = base.includes(suffix) ? base : `${base}-${suffix}`;
    const product = await this.identity.save({
      sourceId,
      url: item.url,
      baseSlug: slug,
      data: { update: fields, create: { ...fields, slug } },
    });
    await this.identity.saveSpecifications(item.specs, product.id, categoryId);
    const offer = {
      name: item.name,
      sku: item.sku,
      // Цена «по запросу» не попадает туда, откуда её возьмёт
      // PricingService; для менеджера она в `specifications`.
      price: item.cost,
      currency: 'BYN',
      stock: true,
      specifications: item.original,
      productId: product.id,
      lastSync: new Date(),
    };
    await this.prisma.sourceProduct.upsert({
      where: { sourceId_url: { sourceId, url: item.url } },
      update: offer,
      create: { ...offer, sourceId, url: item.url, externalId: item.sku },
    });
    await this.offers.onProductParsed(product.id);
    // Последним: по hash следующий импорт пропускает строку как готовую.
    await this.prisma.sourceProduct.update({
      where: { sourceId_url: { sourceId, url: item.url } },
      data: { specifications: { ...item.original, hash: item.hash } },
    });
  }

  private async source(kind: PriceListKind) {
    const { source: code, title } = KINDS[kind];
    const source = await this.prisma.source.upsert({
      where: { code },
      update: {},
      create: { code, name: `Прайс: ${title}`, url: code },
    });
    if (kind === 'cutters') await this.ensureMarkup(source.id);
    return source;
  }

  /** Наценка — обычное правило цен: его видно и можно менять в админке. */
  private async ensureMarkup(sourceId: string) {
    const rules = await this.prisma.pricingRule.count({ where: { sourceId } });
    if (rules) return;
    await this.prisma.pricingRule.create({
      data: {
        name: `Резцы: закупка +${CUTTERS_MARKUP_PERCENT} %`,
        scope: 'SOURCE',
        sourceId,
        markupPercent: CUTTERS_MARKUP_PERCENT,
        rounding: 'NONE',
      },
    });
    this.pricing.invalidateRulesCache();
  }

  private async storedOffers(sourceId: string): Promise<StoredOffer[]> {
    const offers = await this.prisma.sourceProduct.findMany({
      where: { sourceId },
      select: { url: true, name: true, stock: true, specifications: true },
    });
    return offers.map(({ specifications, ...offer }) => ({
      ...offer,
      hash: (specifications as { hash?: string } | null)?.hash ?? null,
    }));
  }

  private async prune(kind: PriceListKind) {
    const old = await this.prisma.priceListImport.findMany({
      where: { kind, status: 'DONE' },
      orderBy: { createdAt: 'desc' },
      skip: KEEP_IMPORTS,
      select: { id: true },
    });
    await this.prisma.priceListImport.deleteMany({
      where: { id: { in: old.map((row) => row.id) } },
    });
  }
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
