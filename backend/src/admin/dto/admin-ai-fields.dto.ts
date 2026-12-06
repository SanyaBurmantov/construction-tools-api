import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';

/**
 * «Эти тексты написал ИИ» — пометка полей, уже записанных через админский
 * API. Поля называет вызывающий: пометить чужой текст поставщика как наш
 * означало бы, что ИИ-задачи его больше не тронут.
 */
export class AdminAiFieldsDto {
  @ApiProperty({ description: 'ID товаров' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @IsUUID('4', { each: true })
  ids!: string[];

  @ApiProperty({
    description:
      'Текстовые поля, которые написал ИИ: name, descriptionShort, descriptionFull, seoTitle, seoDescription',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @IsString({ each: true })
  fields!: string[];

  @ApiPropertyOptional({ description: 'Снять пометку вместо установки' })
  @IsOptional()
  @IsBoolean()
  remove?: boolean;
}
