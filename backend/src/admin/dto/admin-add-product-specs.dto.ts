import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';

class SpecDto {
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(500)
  value!: string;
}

/**
 * Характеристики, которых поставщик не дал, — из документа производителя
 * (владелец, 21.12). Пишутся тем же путём, что и у парсера, поэтому попадают
 * в фасеты с теми же ключами и единицами.
 */
export class AdminAddProductSpecsDto {
  @ApiProperty({ description: '[{ name, value }]', type: [SpecDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(60)
  @ValidateNested({ each: true })
  @Type(() => SpecDto)
  specs!: SpecDto[];

  @ApiProperty({
    description: 'Заменить имеющиеся значения и закрепить их от перепарсинга',
    required: false,
  })
  @IsOptional()
  @IsBoolean()
  replace?: boolean;
}
