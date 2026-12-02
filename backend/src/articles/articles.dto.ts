import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import { ArticleSection } from '@prisma/client';
import { ARTICLE_SLUG_RE } from './article-rules';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/**
 * Create and update share one shape: on update every field is optional and
 * only the sent ones change; create checks the required ones itself.
 */
export class ArticleDto {
  @IsOptional()
  @IsString()
  @Transform(trim)
  @MaxLength(120)
  @Matches(ARTICLE_SLUG_RE, {
    message: 'Адрес — латиница в нижнем регистре, цифры и дефисы',
  })
  slug?: string;

  @IsOptional()
  @IsEnum(ArticleSection)
  section?: ArticleSection;

  @IsOptional()
  @IsString()
  @Transform(trim)
  @Length(1, 200)
  title?: string;

  @IsOptional()
  @IsString()
  @Transform(trim)
  @Length(1, 200)
  seoTitle?: string;

  @IsOptional()
  @IsString()
  @Transform(trim)
  @Length(1, 400)
  seoDescription?: string;

  @IsOptional()
  @IsString()
  @Transform(trim)
  @Length(1, 600)
  lead?: string;

  /** ~10× the longest article planned; a page is not a book. */
  @IsOptional()
  @IsString()
  @MaxLength(100_000)
  body?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsUUID('all', { each: true })
  categoryIds?: string[];

  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;
}

export class ArticleListQueryDto {
  @IsOptional()
  @IsIn(['reference', 'guide'])
  section?: 'reference' | 'guide';

  /** Articles about this category or one of its ancestors. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  category?: string;
}
