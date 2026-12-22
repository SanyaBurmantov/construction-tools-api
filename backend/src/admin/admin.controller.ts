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
  Query,
  Req,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/auth-request';
import { isSeoRequest, productForSeo, SeoAccess } from './seo-access';
import { AdminGuard } from './admin.guard';
import { AdminService } from './admin.service';
import { AdminCreateBrandDto } from './dto/admin-create-brand.dto';
import { AdminCreateCategoryDto } from './dto/admin-create-category.dto';
import { AdminCreateProductDto } from './dto/admin-create-product.dto';
import { AdminUpdateProductDto } from './dto/admin-update-product.dto';
import { AdminAiFieldsDto } from './dto/admin-ai-fields.dto';
import { AdminAddProductImageDto } from './dto/admin-add-product-image.dto';
import { AdminAddProductSpecsDto } from './dto/admin-add-product-specs.dto';
import { ProductGapFillService } from './product-gap-fill.service';
import { AdminProductQueryDto } from './dto/admin-product-query.dto';
import { AdminProductSourcesDto } from './dto/admin-product-sources.dto';
import { AdminUpdateBrandDto } from './dto/admin-update-brand.dto';
import { AdminUpdateCategoryDto } from './dto/admin-update-category.dto';
import { AdminSitemapQueryDto } from './dto/admin-sitemap-query.dto';
import { AdminMergeBrandDto } from './dto/admin-merge-brand.dto';
import { AdminMergeCategoryDto } from './dto/admin-merge-category.dto';
import { AdminMergeDuplicateCategoriesDto } from './dto/admin-merge-duplicate-categories.dto';
import { AdminCategoryOrderDto } from './dto/admin-category-order.dto';
import { DataQualityService, GAP_KINDS, GapKind } from './data-quality.service';
import { CategoryMergeService } from './category-merge.service';
import { AdminImportSourceProductDto } from './dto/admin-import-source-product.dto';
import { AdminMapSourceCategoryDto } from './dto/admin-map-source-category.dto';
import { OrdersService } from '../orders/orders.service';
import {
  AdminOrderQueryDto,
  AdminUpdateOrderStatusDto,
} from '../orders/dto/admin-order-query.dto';
import { ReviewsService } from '../reviews/reviews.service';
import {
  AdminReviewQueryDto,
  AdminUpdateReviewStatusDto,
} from '../reviews/dto/review-query.dto';
import { PricingService } from '../pricing/pricing.service';
import { PricingRulesService } from '../pricing/pricing-rules.service';
import {
  AdminCreatePricingRuleDto,
  AdminUpdatePricingRuleDto,
  PricingPreviewDto,
  PricingRecalculateDto,
  PricingReviewDto,
} from '../pricing/dto/pricing.dto';
import { OffersService } from '../offers/offers.service';
import { ProductMergeService } from '../offers/product-merge.service';
import {
  AdminMergeProductsDto,
  AdminResolveConflictDto,
} from '../offers/dto/merge-products.dto';
import { MergeConflictsService } from '../offers/merge-conflicts.service';
import { actorLabel } from '../common/admin-scope';
import { SpecificationsAdminService } from './specifications-admin.service';
import { BannersService } from '../banners/banners.service';
import {
  AdminCreateBannerDto,
  AdminUpdateBannerDto,
} from '../banners/dto/banner.dto';
import { PromoService } from '../promo/promo.service';
import {
  AdminCreatePromoCodeDto,
  AdminUpdatePromoCodeDto,
} from '../promo/dto/promo-code.dto';
import { UsersAdminService } from '../auth/users-admin.service';
import {
  AdminCreateUserDto,
  AdminUpdateUserDto,
  AdminUserQueryDto,
} from '../auth/dto/admin-user.dto';
import {
  ActingAdminId,
  CurrentSessionId,
} from '../auth/current-user.decorator';
import { AdminActionLogService } from '../audit/admin-action-log.service';
import { AuditQueryDto } from '../audit/dto/audit-query.dto';
import { ErrorLogService } from '../errors/error-log.service';
import { ErrorLogQueryDto } from '../errors/dto/error-log-query.dto';

@UseGuards(AdminGuard)
@Controller('admin')
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly ordersService: OrdersService,
    private readonly dataQualityService: DataQualityService,
    private readonly categoryMergeService: CategoryMergeService,
    private readonly reviewsService: ReviewsService,
    private readonly promoService: PromoService,
    private readonly pricingService: PricingService,
    private readonly pricingRulesService: PricingRulesService,
    private readonly offersService: OffersService,
    private readonly mergeConflicts: MergeConflictsService,
    private readonly productMergeService: ProductMergeService,
    private readonly bannersService: BannersService,
    private readonly specsAdminService: SpecificationsAdminService,
    private readonly gapFill: ProductGapFillService,
    private readonly usersAdminService: UsersAdminService,
    private readonly adminActionLog: AdminActionLogService,
    private readonly errorLog: ErrorLogService,
  ) {}

  @Get('stats')
  getStats() {
    return this.adminService.getStats();
  }

  /**
   * What an open admin tab polls (every ~15 s): new orders and leads and the
   * newest of each. Four small queries — `/stats` is the heaviest request in
   * the admin and must not be polled.
   */
  @Get('inbox')
  getInbox() {
    return this.adminService.getInbox();
  }

  @Get('data-quality')
  getDataQuality() {
    return this.dataQualityService.getReport();
  }

  /** `?kind=images|specs|descriptions&stock=in_stock` — ids, names, slugs. */
  @Get('data-quality/gaps')
  getDataGaps(@Query('kind') kind: string, @Query('stock') stock?: string) {
    if (!GAP_KINDS.includes(kind as GapKind)) {
      throw new BadRequestException(`kind: ${GAP_KINDS.join(' | ')}`);
    }
    return this.dataQualityService.listGaps(
      kind as GapKind,
      stock === 'in_stock',
    );
  }

  @Get('products')
  @SeoAccess()
  async getProducts(
    @Query() query: AdminProductQueryDto,
    @Req() req: AuthenticatedRequest,
  ) {
    const result = await this.adminService.getProducts(query);
    if (!isSeoRequest(req)) return result;
    return { ...result, data: result.data.map((p) => productForSeo(p)) };
  }

  /**
   * Supplier origin for a batch of products: "откуда спаршен", rendered on the
   * admin screens (products list, order items, the storefront product page
   * when an admin is signed in). Admin-only — supplier URLs and our costs
   * never reach the storefront for anyone else.
   */
  @Get('products/sources')
  getProductSources(@Query() query: AdminProductSourcesDto) {
    return this.offersService.adminSourcesFor(query.ids);
  }

  @Get('products/:id')
  @SeoAccess()
  async getProduct(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthenticatedRequest,
  ) {
    const product = await this.adminService.getProduct(id);
    return isSeoRequest(req) ? productForSeo(product) : product;
  }

  @Post('products')
  createProduct(@Body() dto: AdminCreateProductDto) {
    return this.adminService.createProduct(dto);
  }

  @Patch('products/:id')
  @SeoAccess()
  async updateProduct(
    @Param('id') id: string,
    @Body() dto: AdminUpdateProductDto,
    @Req() req: AuthenticatedRequest,
  ) {
    if (!isSeoRequest(req)) return this.adminService.updateProduct(id, dto);
    await this.adminService.assertSeoEdit('product', id, dto);
    return productForSeo(await this.adminService.updateProduct(id, dto));
  }

  /**
   * «Изменено ИИ» for text an agent wrote through this API (ADMIN only, not
   * the SEO role: the mark takes a field out of every AI task).
   */
  @Post('products/ai-fields')
  markAiFields(@Body() dto: AdminAiFieldsDto) {
    return this.adminService.markAiFields(dto);
  }

  /** Фото по ссылке (ADMIN, не SEO); в S3 его копирует зеркало в worker. */
  @Post('products/:id/images')
  addProductImage(
    @Param('id') id: string,
    @Body() dto: AdminAddProductImageDto,
  ) {
    return this.gapFill.addImage(id, dto);
  }

  /** Характеристики производителя (ADMIN, не SEO); имеющиеся — только с `replace`. */
  @Post('products/:id/specifications')
  addProductSpecs(
    @Param('id') id: string,
    @Body() dto: AdminAddProductSpecsDto,
  ) {
    return this.gapFill.addSpecs(id, dto);
  }

  @Delete('products/:id')
  deleteProduct(@Param('id') id: string) {
    return this.adminService.deleteProduct(id);
  }

  @Get('brands')
  @SeoAccess()
  getBrands() {
    return this.adminService.getBrands();
  }

  @Post('brands')
  createBrand(@Body() dto: AdminCreateBrandDto) {
    return this.adminService.createBrand(dto);
  }

  @Patch('brands/:id')
  @SeoAccess()
  async updateBrand(
    @Param('id') id: string,
    @Body() dto: AdminUpdateBrandDto,
    @Req() req: AuthenticatedRequest,
  ) {
    if (isSeoRequest(req))
      await this.adminService.assertSeoEdit('brand', id, dto);
    return this.adminService.updateBrand(id, dto);
  }

  @Post('brands/:id/merge')
  mergeBrand(@Param('id') id: string, @Body() dto: AdminMergeBrandDto) {
    return this.adminService.mergeBrand(id, dto.targetBrandId);
  }

  @Delete('brands/:id')
  deleteBrand(@Param('id') id: string) {
    return this.adminService.deleteBrand(id);
  }

  @Get('categories')
  @SeoAccess()
  getCategories() {
    return this.adminService.getCategories();
  }

  @Get('source-categories')
  getSourceCategories(@Query('sourceId') sourceId?: string) {
    return this.adminService.getSourceCategories(sourceId);
  }

  @Patch('source-categories/:id/mapping')
  mapSourceCategory(
    @Param('id') id: string,
    @Body() dto: AdminMapSourceCategoryDto,
  ) {
    return this.adminService.mapSourceCategory(id, dto.categoryId);
  }

  @Get('sources')
  getSources() {
    return this.adminService.getSources();
  }

  @Post('source-products/import')
  importSourceProduct(@Body() dto: AdminImportSourceProductDto) {
    return this.adminService.importSourceProduct(dto);
  }

  @Post('source-products/preview')
  previewSourceProduct(@Body() dto: AdminImportSourceProductDto) {
    return this.adminService.previewSourceProduct(dto);
  }

  @Get('queue')
  getQueueStats() {
    return this.adminService.queueStats('th-tools');
  }

  @Get('queue/dukon')
  getDukonQueueStats() {
    return this.adminService.queueStats('dukon');
  }

  @Get('queue/dukon/sitemaps')
  getDukonSitemaps(@Query() query: AdminSitemapQueryDto) {
    return this.adminService.queueRows('dukon', query);
  }

  @Get('queue/tools-by')
  getToolsByQueueStats() {
    return this.adminService.queueStats('tools-by');
  }

  @Get('queue/tools-by/sitemaps')
  getToolsBySitemaps(@Query() query: AdminSitemapQueryDto) {
    return this.adminService.queueRows('tools-by', query);
  }

  @Get('queue/b2bit')
  getB2bitQueueStats() {
    return this.adminService.queueStats('b2bit');
  }

  @Get('queue/b2bit/sitemaps')
  getB2bitSitemaps(@Query() query: AdminSitemapQueryDto) {
    return this.adminService.queueRows('b2bit', query);
  }

  @Get('queue/sitemaps')
  getSitemaps(@Query() query: AdminSitemapQueryDto) {
    return this.adminService.queueRows('th-tools', query);
  }

  @Get('queue/errors')
  getParserErrors() {
    return this.adminService.getParserErrors();
  }

  @Get('queue/runtime-status')
  getParserRuntimeStatus() {
    return this.adminService.getParserRuntimeStatus();
  }

  @Get('queue/health')
  getParserHealth() {
    return this.adminService.getParserHealth();
  }

  @Get('queue/runs')
  getParserRuns(@Query('key') key?: string, @Query('limit') limit?: string) {
    const parsedLimit = limit ? Number(limit) : undefined;
    return this.adminService.getParserRuns(
      key,
      Number.isFinite(parsedLimit) ? parsedLimit : undefined,
    );
  }

  @Get('queue/supplier-summary')
  getSupplierCatalogSummary() {
    return this.adminService.getSupplierCatalogSummary();
  }

  @Delete('queue/errors')
  clearParserErrors() {
    return this.adminService.clearParserErrors();
  }

  @Post('queue/refresh-sitemaps')
  refreshSitemaps() {
    return this.adminService.refreshQueue('th-tools');
  }

  @Post('queue/process')
  processQueuedProducts(@Body('limit') limit?: unknown) {
    return this.adminService.processQueue('th-tools', limit);
  }

  @Post('queue/sitemaps/retry-problems')
  retryProblemSitemaps() {
    return this.adminService.retryQueueProblems('th-tools');
  }

  @Post('queue/sitemaps/:id/retry')
  retrySitemap(@Param('id') id: string) {
    return this.adminService.retryQueueRow('th-tools', id);
  }

  @Post('queue/dukon/refresh-sitemaps')
  refreshDukonSitemaps() {
    return this.adminService.refreshQueue('dukon');
  }

  @Post('queue/dukon/process')
  processDukonQueuedProducts(@Body('limit') limit?: unknown) {
    return this.adminService.processQueue('dukon', limit);
  }

  @Post('queue/dukon/sitemaps/retry-problems')
  retryProblemDukonSitemaps() {
    return this.adminService.retryQueueProblems('dukon');
  }

  @Post('queue/dukon/sitemaps/:id/retry')
  retryDukonSitemap(@Param('id') id: string) {
    return this.adminService.retryQueueRow('dukon', id);
  }

  @Post('queue/tools-by/refresh-sitemaps')
  refreshToolsBySitemaps() {
    return this.adminService.refreshQueue('tools-by');
  }

  @Post('queue/tools-by/process')
  processToolsByQueuedProducts(@Body('limit') limit?: unknown) {
    return this.adminService.processQueue('tools-by', limit);
  }

  @Post('queue/tools-by/sitemaps/retry-problems')
  retryProblemToolsBySitemaps() {
    return this.adminService.retryQueueProblems('tools-by');
  }

  @Post('queue/tools-by/sitemaps/:id/retry')
  retryToolsBySitemap(@Param('id') id: string) {
    return this.adminService.retryQueueRow('tools-by', id);
  }

  @Post('queue/b2bit/refresh-sitemaps')
  refreshB2bitSitemaps() {
    return this.adminService.refreshQueue('b2bit');
  }

  @Post('queue/b2bit/process')
  processB2bitQueuedProducts(@Body('limit') limit?: unknown) {
    return this.adminService.processQueue('b2bit', limit);
  }

  @Post('queue/b2bit/sitemaps/retry-problems')
  retryProblemB2bitSitemaps() {
    return this.adminService.retryQueueProblems('b2bit');
  }

  @Post('queue/b2bit/sitemaps/:id/retry')
  retryB2bitSitemap(@Param('id') id: string) {
    return this.adminService.retryQueueRow('b2bit', id);
  }

  @Post('categories')
  createCategory(@Body() dto: AdminCreateCategoryDto) {
    return this.adminService.createCategory(dto);
  }

  // Must precede 'categories/:id' or the literal path is matched as an id.
  @Patch('categories/order')
  reorderCategories(@Body() dto: AdminCategoryOrderDto) {
    return this.adminService.reorderCategories(dto.ids);
  }

  @Patch('categories/:id')
  @SeoAccess()
  async updateCategory(
    @Param('id') id: string,
    @Body() dto: AdminUpdateCategoryDto,
    @Req() req: AuthenticatedRequest,
  ) {
    if (isSeoRequest(req)) {
      await this.adminService.assertSeoEdit('category', id, dto);
    }
    return this.adminService.updateCategory(id, dto);
  }

  /** Same-named siblings left in the tree (`category-duplicates.ts`). */
  @Get('categories/duplicates')
  getDuplicateCategories() {
    return this.categoryMergeService.findDuplicates();
  }

  // Must precede 'categories/:id/merge', which would read "duplicates" as an id.
  @Post('categories/duplicates/merge')
  mergeDuplicateCategories(@Body() dto: AdminMergeDuplicateCategoriesDto) {
    return this.categoryMergeService.mergeDuplicates(
      dto.targetId,
      dto.sourceIds,
    );
  }

  @Post('categories/:id/merge')
  mergeCategory(@Param('id') id: string, @Body() dto: AdminMergeCategoryDto) {
    return this.categoryMergeService.merge(id, dto.targetCategoryId);
  }

  @Delete('categories/:id')
  deleteCategory(@Param('id') id: string) {
    return this.adminService.deleteCategory(id);
  }

  @Get('orders')
  getOrders(@Query() query: AdminOrderQueryDto) {
    return this.ordersService.getOrders(query);
  }

  @Get('orders/:id')
  getOrder(@Param('id') id: string) {
    return this.ordersService.getOrder(id);
  }

  @Patch('orders/:id/status')
  updateOrderStatus(
    @Param('id') id: string,
    @Body() dto: AdminUpdateOrderStatusDto,
  ) {
    return this.ordersService.updateStatus(id, dto);
  }

  @Get('reviews')
  getReviews(@Query() query: AdminReviewQueryDto) {
    return this.reviewsService.adminList(query);
  }

  @Patch('reviews/:id/status')
  updateReviewStatus(
    @Param('id') id: string,
    @Body() dto: AdminUpdateReviewStatusDto,
  ) {
    return this.reviewsService.setStatus(id, dto.status);
  }

  @Delete('reviews/:id')
  deleteReview(@Param('id') id: string) {
    return this.reviewsService.remove(id);
  }

  @Get('promo-codes')
  getPromoCodes() {
    return this.promoService.adminList();
  }

  @Post('promo-codes')
  createPromoCode(@Body() dto: AdminCreatePromoCodeDto) {
    return this.promoService.create(dto);
  }

  @Patch('promo-codes/:id')
  updatePromoCode(
    @Param('id') id: string,
    @Body() dto: AdminUpdatePromoCodeDto,
  ) {
    return this.promoService.update(id, dto);
  }

  @Delete('promo-codes/:id')
  deletePromoCode(@Param('id') id: string) {
    return this.promoService.remove(id);
  }

  @Get('pricing/rules')
  getPricingRules() {
    return this.pricingRulesService.list();
  }

  @Post('pricing/rules')
  createPricingRule(@Body() dto: AdminCreatePricingRuleDto) {
    return this.pricingRulesService.create(dto);
  }

  @Patch('pricing/rules/:id')
  updatePricingRule(
    @Param('id') id: string,
    @Body() dto: AdminUpdatePricingRuleDto,
  ) {
    return this.pricingRulesService.update(id, dto);
  }

  @Delete('pricing/rules/:id')
  deletePricingRule(@Param('id') id: string) {
    return this.pricingRulesService.remove(id);
  }

  /** Simulator: what would this cost be priced at, and by which rule. */
  @Post('pricing/preview')
  @HttpCode(200)
  previewPricing(@Body() dto: PricingPreviewDto) {
    return this.pricingService.preview(dto);
  }

  @Post('pricing/recalculate')
  recalculatePricing(@Body() dto: PricingRecalculateDto) {
    return this.pricingService.recalculateAll(dto);
  }

  /** One-off adoption step: treat existing storefront prices as supplier cost. */
  @Post('pricing/backfill-cost')
  backfillPricingCost() {
    return this.pricingService.backfillCostFromPrice();
  }

  @Get('pricing/review-queue')
  getPricingReviewQueue() {
    return this.pricingService.reviewQueue();
  }

  @Post('pricing/review/:productId')
  @HttpCode(200)
  resolvePricingReview(
    @Param('productId') productId: string,
    @Body() dto: PricingReviewDto,
  ) {
    return this.pricingService.confirmReviewed(productId, dto.accept);
  }

  @Get('offers/duplicates')
  getDuplicateGroups() {
    return this.offersService.findDuplicates();
  }

  /** Merges only barcode / brand+sku groups; weaker matches stay manual. */
  @Post('offers/auto-merge')
  autoMergeDuplicates() {
    return this.offersService.autoMerge();
  }

  @Post('offers/rebuild-keys')
  rebuildMatchKeys() {
    return this.productMergeService.rebuildAllMatchKeys();
  }

  @Get('offers/product/:productId')
  getProductOffers(@Param('productId') productId: string) {
    return this.offersService.adminOffers(productId);
  }

  @Get('offers/suggestions/:productId')
  getMergeSuggestions(@Param('productId') productId: string) {
    return this.offersService.suggestionsFor(productId);
  }

  @Post('offers/merge')
  @HttpCode(200)
  mergeProducts(@Body() dto: AdminMergeProductsDto) {
    return this.offersService.mergeAndReprice(dto.targetId, dto.duplicateId);
  }

  /**
   * Groups the auto-merge left for a human: one article, but titles of
   * different kinds of item or prices > 3× apart (`MergeConflict`).
   */
  @Get('offers/conflicts')
  getMergeConflicts() {
    return this.mergeConflicts.list();
  }

  /** «Один товар» — merge the group now. */
  @Post('offers/conflicts/:id/merge')
  @HttpCode(200)
  mergeConflict(@Param('id') id: string, @Body() dto: AdminResolveConflictDto) {
    return this.mergeConflicts.merge(id, dto.targetId);
  }

  /** «Разные товары» — keep them apart for good. */
  @Post('offers/conflicts/:id/dismiss')
  @HttpCode(200)
  dismissMergeConflict(
    @Param('id') id: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.mergeConflicts.dismiss(id, actorLabel(req));
  }

  @Get('specifications')
  getSpecifications(@Query('categoryId') categoryId?: string) {
    return this.specsAdminService.list(categoryId);
  }

  @Patch('specifications/:id/filterable')
  setSpecificationFilterable(
    @Param('id') id: string,
    @Body('filterable') filterable: unknown,
  ) {
    // `Boolean("false")` is true: accept a real boolean or its string form,
    // nothing else.
    if (filterable !== true && filterable !== false) {
      if (filterable === 'true' || filterable === 'false') {
        filterable = filterable === 'true';
      } else {
        throw new BadRequestException('filterable должен быть true или false');
      }
    }
    return this.specsAdminService.setFilterable(id, filterable as boolean);
  }

  /** Enables every specification matching the "useful filter" heuristic. */
  @Post('specifications/auto-select')
  autoSelectSpecifications(@Body('categoryId') categoryId?: string) {
    return this.specsAdminService.autoSelect(categoryId);
  }

  @Post('specifications/disable-all')
  disableAllSpecifications(@Body('categoryId') categoryId?: string) {
    return this.specsAdminService.disableAll(categoryId);
  }

  @Get('banners')
  getBanners() {
    return this.bannersService.adminList();
  }

  @Post('banners')
  createBanner(@Body() dto: AdminCreateBannerDto) {
    return this.bannersService.create(dto);
  }

  @Patch('banners/:id')
  updateBanner(@Param('id') id: string, @Body() dto: AdminUpdateBannerDto) {
    return this.bannersService.update(id, dto);
  }

  @Delete('banners/:id')
  deleteBanner(@Param('id') id: string) {
    return this.bannersService.remove(id);
  }

  @Get('pricing/history/:productId')
  getPriceHistory(@Param('productId') productId: string) {
    return this.pricingService.getHistory(productId);
  }

  /**
   * Who changed what. Only mutating calls are recorded — a GET-heavy log would
   * be mostly this page refreshing itself.
   */
  @Get('audit')
  getAuditLog(@Query() query: AuditQueryDto) {
    return this.adminActionLog.list(query);
  }

  /**
   * What broke. Every 5xx, plus the client errors an admin screen was answered
   * with — the container log has the same lines, but it scrolls away and is not
   * reachable from the panel, which is where someone notices.
   */
  @Get('errors')
  getErrorLog(@Query() query: ErrorLogQueryDto) {
    return this.errorLog.list(query);
  }

  /** Empties the log once an incident has been dealt with. */
  @Delete('errors')
  clearErrorLog() {
    return this.errorLog.clear();
  }

  /* ---- Accounts -------------------------------------------------------- */

  @Get('users')
  getUsers(@Query() query: AdminUserQueryDto) {
    return this.usersAdminService.list(query);
  }

  /** One account with its figures and full order history. */
  @Get('users/:id')
  getUser(@Param('id') id: string) {
    return this.usersAdminService.getOne(id);
  }

  /**
   * The only way an ADMIN account is created — registration always produces a
   * CUSTOMER.
   */
  @Post('users')
  createUser(@Body() dto: AdminCreateUserDto) {
    return this.usersAdminService.create(dto);
  }

  /**
   * `ActingAdminId` is undefined for `x-admin-token` calls; with an account it
   * is what stops an admin from demoting or disabling themselves.
   */
  @Patch('users/:id')
  updateUser(
    @Param('id') id: string,
    @Body() dto: AdminUpdateUserDto,
    @ActingAdminId() actorId?: string,
    @CurrentSessionId() sessionId?: string,
  ) {
    return this.usersAdminService.update(id, dto, actorId, sessionId);
  }

  @Delete('users/:id')
  deleteUser(@Param('id') id: string, @ActingAdminId() actorId?: string) {
    return this.usersAdminService.remove(id, actorId);
  }

  /**
   * A lost phone or a locked account: switches the second factor off and
   * lifts the sign-in lock. Not on yourself through a session — that would
   * let a stolen session drop the code; the x-admin-token path can.
   */
  @HttpCode(200)
  @Post('users/:id/unlock-sign-in')
  unlockSignIn(@Param('id') id: string, @ActingAdminId() actorId?: string) {
    return this.usersAdminService.unlockSignIn(id, actorId);
  }
}
