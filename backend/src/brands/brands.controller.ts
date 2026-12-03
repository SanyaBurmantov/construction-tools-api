import { Controller, Get, Param } from '@nestjs/common';
import { BrandsService } from './brands.service';

@Controller('brands')
export class BrandsController {
  constructor(private service: BrandsService) {}

  @Get()
  getAll() {
    return this.service.findAll();
  }

  /** The home page's brand row: core-catalogue ranking and sections. */
  @Get('showcase')
  getShowcase() {
    return this.service.showcase();
  }

  @Get(':slug/categories')
  getCategories(@Param('slug') slug: string) {
    return this.service.getCategories(slug);
  }
}
