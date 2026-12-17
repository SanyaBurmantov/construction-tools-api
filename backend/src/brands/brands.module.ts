import { CategoriesModule } from '../categories/categories.module';
import { LandingLinksModule } from '../seo/landing-links.module';
import { Module } from '@nestjs/common';
import { BrandsService } from './brands.service';
import { BrandsController } from './brands.controller';

@Module({
  imports: [CategoriesModule, LandingLinksModule],
  providers: [BrandsService],
  controllers: [BrandsController],
})
export class BrandsModule {}
