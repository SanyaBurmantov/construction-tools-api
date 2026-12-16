import { ApiProperty } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';

export class ProductFilterDto {
  @ApiProperty({
    required: false,
    description: 'Поиск по названию, артикулу, модели или бренду',
  })
  @IsOptional()
  @IsString()
  // Every variant becomes an ILIKE + trigram scan; nobody types more than this.
  @MaxLength(100)
  search?: string;

  @ApiProperty({
    required: false,
    description: 'ID категории (включая подкатегории)',
  })
  @IsOptional()
  @IsString()
  categoryId?: string;

  @ApiProperty({
    required: false,
    description: 'Slug категории (включая подкатегории)',
  })
  @IsOptional()
  @IsString()
  categorySlug?: string;

  @ApiProperty({
    required: false,
    description: 'ID бренда (несколько — через запятую)',
  })
  @IsOptional()
  @IsString()
  brandId?: string;

  @ApiProperty({
    required: false,
    description:
      'Только профильные разделы (без хозтоваров, косметики, дачи) — для рядов главной',
  })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === '1' || value === true)
  @IsBoolean()
  core?: boolean;

  @ApiProperty({ required: false, description: 'Только товары в наличии' })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === '1' || value === true)
  @IsBoolean()
  inStock?: boolean;

  @ApiProperty({ required: false, description: 'Только товары со скидкой' })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === '1' || value === true)
  @IsBoolean()
  onSale?: boolean;

  @ApiProperty({
    required: false,
    description:
      'Фильтр по характеристикам: "<specId>:<значение>", несколько через ";". ' +
      'Значения одной характеристики перечисляются через запятую и работают ' +
      'как ИЛИ, разные характеристики — как И. ' +
      'Если значение содержит %, запятую или точку с запятой, закодируйте эти ' +
      'символы внутри значений и добавьте ! в начало параметра перед URL-кодированием. ' +
      'Пример: "abc:750 Вт,900 Вт;def:220 В"',
  })
  @IsOptional()
  @IsString()
  specs?: string;

  @ApiProperty({ required: false, description: 'Код источника' })
  @IsOptional()
  @IsString()
  sourceCode?: string;

  @ApiProperty({ required: false, description: 'Минимальная цена' })
  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value === undefined ? undefined : Number(value),
  )
  @IsNumber()
  @Min(0)
  priceMin?: number;

  @ApiProperty({ required: false, description: 'Максимальная цена' })
  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value === undefined ? undefined : Number(value),
  )
  @IsNumber()
  @Min(0)
  priceMax?: number;

  @ApiProperty({
    required: false,
    description: 'Сортировка',
    enum: ['name', 'price', 'rating', 'createdAt', 'updatedAt'],
  })
  @IsOptional()
  @IsIn(['name', 'price', 'rating', 'createdAt', 'updatedAt'])
  @IsString()
  sortBy?: 'name' | 'price' | 'rating' | 'createdAt' | 'updatedAt';

  @ApiProperty({
    required: false,
    description: 'Порядок сортировки',
    enum: ['asc', 'desc'],
  })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  @IsString()
  sortOrder?: 'asc' | 'desc';

  @ApiProperty({ required: false, description: 'Номер страницы', default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10000)
  page?: number;

  @ApiProperty({
    required: false,
    description: 'Количество товаров на странице',
    default: 20,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
