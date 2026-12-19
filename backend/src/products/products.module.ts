import { CategoriesModule } from '../categories/categories.module';
import { LandingLinksModule } from '../seo/landing-links.module';
import { Module } from '@nestjs/common';
import { ListingRankService } from './listing-rank.service';
import { FacetsWarmupService } from './facets-warmup.service';
import { ProductService } from './products.service';
import { ProductFeedService } from './product-feed.service';
import { ProductController } from './products.controller';
import { CompatibilityRefreshService } from './relations/compatibility-refresh.service';
import {
  CartRecommendationsController,
  RecommendationsController,
} from './relations/recommendations.controller';
import { RecommendationsService } from './relations/recommendations.service';
import { SimilarRefreshService } from './relations/similar-refresh.service';
@Module({
  imports: [CategoriesModule, LandingLinksModule],
  providers: [
    ProductService,
    ProductFeedService,
    ListingRankService,
    FacetsWarmupService,
    CompatibilityRefreshService,
    RecommendationsService,
    SimilarRefreshService,
  ],
  controllers: [
    ProductController,
    RecommendationsController,
    CartRecommendationsController,
  ],
  exports: [ProductService, ProductFeedService],
})
export class ProductsModule {}
