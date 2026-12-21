import { Module } from '@nestjs/common';
import { CategoryDuplicatesCron } from './category-duplicates.cron';
import { AdminController } from './admin.controller';
import { AdminGuard } from './admin.guard';
import { AdminService } from './admin.service';
import { ParserModule } from '../parser/parser.module';
import { OrdersModule } from '../orders/orders.module';
import { ReviewsModule } from '../reviews/reviews.module';
import { PromoModule } from '../promo/promo.module';
import { PricingModule } from '../pricing/pricing.module';
import { OffersModule } from '../offers/offers.module';
import { BannersModule } from '../banners/banners.module';
import { AuditModule } from '../audit/audit.module';
import { DataQualityService } from './data-quality.service';
import { CategoryMergeService } from './category-merge.service';
import { SpecificationsAdminService } from './specifications-admin.service';
import { ProductGapFillService } from './product-gap-fill.service';
import { SeoModule } from '../seo/seo.module';

@Module({
  imports: [
    // Parser services come from ParserModule — see its `exports`.
    ParserModule,
    OrdersModule,
    ReviewsModule,
    PromoModule,
    PricingModule,
    OffersModule,
    BannersModule,
    // Serves GET /admin/audit; the interceptor that fills the log is global.
    AuditModule,
    SeoModule,
  ],
  controllers: [AdminController],
  providers: [
    AdminGuard,
    AdminService,
    DataQualityService,
    CategoryMergeService,
    CategoryDuplicatesCron,
    SpecificationsAdminService,
    ProductGapFillService,
  ],
  // The catalogue normalizer merges categories too, and re-implementing the
  // move of products / supplier mappings / pricing rules / children would be
  // one more place to get a redirect or a cascade wrong.
  exports: [AdminGuard, CategoryMergeService],
})
export class AdminModule {}
