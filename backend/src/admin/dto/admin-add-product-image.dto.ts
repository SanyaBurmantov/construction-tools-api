import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUrl, MaxLength } from 'class-validator';

/**
 * Фото товара по ссылке — для карточек, которым поставщик фото не дал
 * (владелец, 21.12: берём у производителя). Копию в наш S3 делает зеркало
 * (media/image-mirror.service.ts), как для фото поставщика.
 */
export class AdminAddProductImageDto {
  @ApiProperty({ description: 'Прямая https-ссылка на картинку' })
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(2000)
  url!: string;

  @ApiPropertyOptional({ description: 'alt; по умолчанию — название товара' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  alt?: string;
}
