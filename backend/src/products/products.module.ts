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
import { SizePagesController } from './size-pages.controller';
import { SizePagesService } from './size-pages.service';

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
    SizePagesService,
  ],
  controllers: [
    ProductController,
    RecommendationsController,
    CartRecommendationsController,
    SizePagesController,
  ],
  exports: [ProductService, ProductFeedService],
})
export class ProductsModule {}
