import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { InternalAwareThrottlerGuard } from './common/guards/internal-aware-throttler.guard';
import { AppController } from './app.controller';
import { PrismaModule } from './prisma/prisma.module';
import { ProductsModule } from './products/products.module';
import { CategoriesModule } from './categories/categories.module';
import { StorefrontModule } from './storefront/storefront.module';
import { FeaturesModule } from './features/features.module';
import { PerfModule } from './perf/perf.module';
import { SearchLogModule } from './search-log/search-log.module';
import { TrafficModule } from './traffic/traffic.module';
import { MailboxModule } from './mailbox/mailbox.module';
import { PlansModule } from './plans/plans.module';
import { ArticlesModule } from './articles/articles.module';
import { BrandsModule } from './brands/brands.module';
import { SourcesModule } from './sources/sources.module';
import { ParserModule } from './parser/parser.module';
import { SupplierConnectionModule } from './parser/connection/supplier-connection.module';
import { ScheduleModule } from '@nestjs/schedule';
import { AdminModule } from './admin/admin.module';
import { AuthModule } from './auth/auth.module';
import { AccountModule } from './account/account.module';
import { ListsModule } from './lists/lists.module';
import { AuditModule } from './audit/audit.module';
import { ErrorsModule } from './errors/errors.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { AdminActionLogInterceptor } from './audit/admin-action-log.interceptor';
import { OrdersModule } from './orders/orders.module';
import { CartModule } from './cart/cart.module';
import { PricingModule } from './pricing/pricing.module';
import { OffersModule } from './offers/offers.module';
import { BannersModule } from './banners/banners.module';
import { ReviewsModule } from './reviews/reviews.module';
import { PromoModule } from './promo/promo.module';
import { CatalogNormalizerModule } from './catalog-normalizer/catalog-normalizer.module';
import { AiModule } from './ai/ai.module';
import { B2bModule } from './b2b/b2b.module';
import { RequisitesModule } from './requisites/requisites.module';
import { MediaModule } from './media/media.module';
import { PriceListImportModule } from './price-list-import/price-list-import.module';
import { AiDetectorModule } from './ai-detector/ai-detector.module';
import { ParserRuntimeStatusService } from './parser/parser-runtime-status.service';
import { runsBackgroundJobs } from './common/utils/process-role';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    // Crons, intervals and the worker's request poller fire only where the
    // scheduler is loaded: the worker, or a single dev process — never the
    // API (PROCESS_ROLE=api). ConfigModule above has loaded .env by now.
    ...(runsBackgroundJobs() ? [ScheduleModule.forRoot()] : []),
    ThrottlerModule.forRoot([
      {
        ttl: Number(process.env.THROTTLE_TTL ?? 60000),
        limit: Number(process.env.THROTTLE_LIMIT ?? 120),
      },
    ]),
    PrismaModule,
    RequisitesModule,
    B2bModule,
    AuthModule,
    AccountModule,
    ListsModule,
    AuditModule,
    ErrorsModule,
    ProductsModule,
    CategoriesModule,
    StorefrontModule,
    FeaturesModule,
    PerfModule,
    SearchLogModule,
    TrafficModule,
    MailboxModule,
    PlansModule,
    ArticlesModule,
    BrandsModule,
    SourcesModule,
    SupplierConnectionModule,
    ParserModule,
    OrdersModule,
    CartModule,
    PricingModule,
    OffersModule,
    BannersModule,
    ReviewsModule,
    PromoModule,
    AdminModule,
    CatalogNormalizerModule,
    AiModule,
    AiDetectorModule,
    MediaModule,
    PriceListImportModule,
  ],
  controllers: [AppController],
  providers: [
    ParserRuntimeStatusService,
    { provide: APP_GUARD, useClass: InternalAwareThrottlerGuard },
    // Global because admin routes live in six controllers across four modules;
    // it logs only mutating calls in admin scope, so the cost on the public
    // storefront is one Set lookup per request.
    { provide: APP_INTERCEPTOR, useClass: AdminActionLogInterceptor },
    // Registered here rather than with `useGlobalFilters(new …)` in main.ts so
    // it can be given the error log through DI. The response it sends is
    // unchanged; it now also keeps a copy of what went wrong.
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
  ],
})
export class AppModule {}
