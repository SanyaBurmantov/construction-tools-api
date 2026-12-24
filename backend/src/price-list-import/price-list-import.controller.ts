import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { ArrayMaxSize, IsArray, IsString, MaxLength } from 'class-validator';
import { AdminGuard } from '../admin/admin.guard';
import { PriceListImportService } from './price-list-import.service';

const MAX_FILE_BYTES = 10 * 1024 * 1024;

type UploadedWorkbook = { buffer: Buffer; originalname: string };

export class PriceListBrandsDto {
  @IsArray()
  @ArrayMaxSize(200)
  @IsString({ each: true })
  @MaxLength(60, { each: true })
  brands: string[];
}

/** Файл содержит цены поставщика — только ADMIN, без `@SeoAccess()`. */
@Controller('admin/price-list')
@UseGuards(AdminGuard)
export class PriceListImportController {
  constructor(private readonly imports: PriceListImportService) {}

  @Get()
  overview() {
    return this.imports.overview();
  }

  @Get('template')
  async template() {
    return new StreamableFile(await this.imports.template(), {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: 'attachment; filename="shablon-import.xlsx"',
    });
  }

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: MAX_FILE_BYTES, files: 1 } }),
  )
  upload(@UploadedFile() file: UploadedWorkbook | undefined) {
    if (!file?.buffer) throw new BadRequestException('Файл не передан');
    // multer читает имя файла как latin1.
    const name = Buffer.from(file.originalname, 'latin1').toString('utf8');
    if (!/\.xlsx?$/i.test(name))
      throw new BadRequestException('Нужен файл Excel: .xlsx или .xls');
    return this.imports.upload(name, file.buffer);
  }

  @Post(':id/approve')
  approve(@Param('id', ParseUUIDPipe) id: string) {
    return this.imports.approve(id);
  }

  @Put('brands')
  setBrands(@Body() dto: PriceListBrandsDto) {
    return this.imports.setBrands(dto.brands);
  }
}
