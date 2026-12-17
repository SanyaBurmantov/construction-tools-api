import { Module } from '@nestjs/common';
import { CategoriesModule } from '../categories/categories.module';
import { LandingLinksService } from './landing-links.service';
@Module({
  imports: [CategoriesModule],
  providers: [LandingLinksService],
  exports: [LandingLinksService],
})
export class LandingLinksModule {}
