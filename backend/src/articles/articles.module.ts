import { LandingLinksModule } from '../seo/landing-links.module';
import { Module } from '@nestjs/common';
import { CategoriesModule } from '../categories/categories.module';
import { SeoModule } from '../seo/seo.module';
import {
  ArticlesAdminController,
  ArticlesController,
} from './articles.controller';
import { ArticlesService } from './articles.service';

/** «Справочник» and «Статьи» (`/spravochnik`, `/stati`, `/admin/articles`). */
@Module({
  imports: [LandingLinksModule, CategoriesModule, SeoModule],
  controllers: [ArticlesController, ArticlesAdminController],
  providers: [ArticlesService],
})
export class ArticlesModule {}
