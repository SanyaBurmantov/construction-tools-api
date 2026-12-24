import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

/** Строк за запрос: страница присылает длинный список частями, с прогрессом. */
export const MATCH_LIST_MAX_LINES = 10;

export class MatchListLineDto {
  @ApiProperty({ required: false, description: 'Артикул из колонки таблицы' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  code?: string;

  @ApiProperty({ description: 'Название или вся строка заявки' })
  @IsString()
  @MaxLength(200)
  name!: string;
}

export class MatchListDto {
  @ApiProperty({ type: [MatchListLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MATCH_LIST_MAX_LINES)
  @ValidateNested({ each: true })
  @Type(() => MatchListLineDto)
  lines!: MatchListLineDto[];
}
