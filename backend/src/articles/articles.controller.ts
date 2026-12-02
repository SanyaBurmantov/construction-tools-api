import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { AdminGuard } from '../admin/admin.guard';
import { SeoAccess } from '../admin/seo-access';
import { ArticleDto, ArticleListQueryDto } from './articles.dto';
import { ArticlesService } from './articles.service';

/** Public: published articles only. */
@Controller('articles')
export class ArticlesController {
  constructor(private readonly articles: ArticlesService) {}

  @Get()
  list(@Query() query: ArticleListQueryDto) {
    return this.articles.listPublished(query);
  }

  /** Declared before `:slug`, or «sitemap» would be read as a slug. */
  @Get('sitemap')
  sitemap() {
    return this.articles.sitemap();
  }

  @Get(':slug')
  get(@Param('slug') slug: string) {
    return this.articles.getPublished(slug);
  }
}

/** Writing articles is the SEO specialist's work: open to that role. */
@Controller('admin/articles')
@UseGuards(AdminGuard)
@SeoAccess()
export class ArticlesAdminController {
  constructor(private readonly articles: ArticlesService) {}

  @Get()
  list() {
    return this.articles.adminList();
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.articles.adminGet(id);
  }

  @Post()
  create(@Body() dto: ArticleDto) {
    return this.articles.create(dto);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ArticleDto) {
    return this.articles.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.articles.remove(id);
  }
}
