import {
  Controller,
  DefaultValuePipe,
  Get,
  Param,
  ParseIntPipe,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SizePagesService } from './size-pages.service';

/** Публичные страницы «по размеру» (`/podbor/<slug>` на витрине). */
@ApiTags('Size pages')
@Controller('size-pages')
export class SizePagesController {
  constructor(private readonly pages: SizePagesService) {}

  @Get()
  list(@Query('category') category?: string, @Query('brand') brand?: string) {
    return this.pages.list(category, brand);
  }

  @Get(':slug')
  get(
    @Param('slug') slug: string,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
  ) {
    return this.pages.get(slug, Math.max(1, page));
  }
}
