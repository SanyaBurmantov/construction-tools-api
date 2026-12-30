import { LandingLinksService } from '../seo/landing-links.service';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ArticleSection, Prisma } from '@prisma/client';
import { CategoriesService } from '../categories/categories.service';
import { PrismaService } from '../prisma/prisma.service';
import { IndexNowService } from '../seo/indexnow.service';
import {
  changedPaths,
  isArticleSlug,
  nearestFirst,
  nextPublishedAt,
  relatedByBranch,
} from './article-rules';
import { ArticleDto } from './articles.dto';

/** What a list shows: never the body (the text column stays out of lists). */
const LIST_SELECT = {
  id: true,
  slug: true,
  section: true,
  title: true,
  lead: true,
  publishedAt: true,
  updatedAt: true,
} satisfies Prisma.ArticleSelect;

const SECTION_BY_QUERY: Record<'reference' | 'guide', ArticleSection> = {
  reference: ArticleSection.REFERENCE,
  guide: ArticleSection.GUIDE,
};

/** «Статьи по теме» on a category page: a short block, not a second list. */
const RELATED_LIMIT = 4;

/**
 * The reference (`/spravochnik`) and the guides (`/stati`). Public reads see
 * published articles only; the admin sees drafts too. A save pings IndexNow
 * with what changed (`changedPaths`).
 */
@Injectable()
export class ArticlesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly categories: CategoriesService,
    private readonly indexNow: IndexNowService,
    private readonly landingLinks: LandingLinksService,
  ) {}

  /**
   * Published articles, newest first. With `category`: the ones about it or
   * an ancestor, **nearest first** — on a «DIN 933» leaf the DIN 933 article
   * must beat the general tables tagged on «Метрический крепеж» — at most
   * `RELATED_LIMIT`.
   */
  async listPublished(query: {
    section?: 'reference' | 'guide';
    category?: string;
  }) {
    const where: Prisma.ArticleWhereInput = { isPublished: true };
    if (query.section) where.section = SECTION_BY_QUERY[query.section];
    const orderBy: Prisma.ArticleOrderByWithRelationInput[] = [
      { publishedAt: 'desc' },
      { title: 'asc' },
    ];
    if (!query.category) {
      return this.prisma.article.findMany({
        where,
        select: LIST_SELECT,
        orderBy,
      });
    }
    const ids = await this.categories.selfAndAncestorIds(query.category);
    if (!ids.length) return [];
    where.categoryIds = { hasSome: ids };
    const rows = await this.prisma.article.findMany({
      where,
      select: { ...LIST_SELECT, categoryIds: true },
      orderBy,
    });
    return nearestFirst(rows, ids)
      .slice(0, RELATED_LIMIT)
      .map(({ categoryIds: _ids, ...row }) => row);
  }

  /**
   * A published article with its categories — only those a storefront link
   * may point at right now (visible, not empty), in the order written.
   */
  async getPublished(slug: string) {
    const article = await this.prisma.article.findFirst({
      where: { slug, isPublished: true },
    });
    if (!article) throw new NotFoundException('Article not found');
    const listable = await this.categories.listableByIds(article.categoryIds);
    const categories = article.categoryIds
      .map((id) => listable.get(id))
      .filter((node) => node !== undefined)
      .map((node) => ({
        slug: node.slug,
        name: node.name,
        productCount: node.productCount,
      }));
    const { categoryIds: _ids, ...rest } = article;
    const related = await this.related(article);
    const landings = (await this.landingLinks.all())
      .filter((row) => article.categoryIds.includes(row.categoryId))
      .slice(0, 6)
      .map((row) => ({
        path: this.landingLinks.path(row),
        h1: row.h1,
        productCount: row.productCount,
      }));
    return { ...rest, categories, related, landings };
  }

  /**
   * «Читайте также»: статьи той же ветки каталога, ближние первыми. Своих нет —
   * блока нет: добор свежими ставил под динамометрический ключ воздуходувку.
   */
  private async related(article: { id: string; categoryIds: string[] }) {
    const [rows, tree] = await Promise.all([
      this.prisma.article.findMany({
        where: { isPublished: true, id: { not: article.id } },
        select: { ...LIST_SELECT, categoryIds: true },
        orderBy: [{ publishedAt: 'desc' }, { id: 'asc' }],
      }),
      this.prisma.category.findMany({
        select: { id: true, parentId: true },
      }),
    ]);
    const parents = new Map(tree.map((row) => [row.id, row.parentId]));
    return relatedByBranch(article.categoryIds, rows, parents)
      .slice(0, RELATED_LIMIT)
      .map(({ categoryIds: _ids, ...row }) => row);
  }

  /** Slugs and dates for the sitemap. */
  sitemap() {
    return this.prisma.article.findMany({
      where: { isPublished: true },
      select: { slug: true, section: true, updatedAt: true },
      orderBy: { slug: 'asc' },
    });
  }

  adminList() {
    return this.prisma.article.findMany({
      select: { ...LIST_SELECT, isPublished: true, categoryIds: true },
      orderBy: [{ section: 'asc' }, { title: 'asc' }],
    });
  }

  async adminGet(id: string) {
    const article = await this.prisma.article.findUnique({ where: { id } });
    if (!article) throw new NotFoundException('Статья не найдена');
    return article;
  }

  async create(dto: ArticleDto) {
    const missing = (
      [
        'slug',
        'section',
        'title',
        'seoTitle',
        'seoDescription',
        'lead',
        'body',
      ] as const
    ).filter((field) => !dto[field]);
    if (missing.length) {
      throw new BadRequestException(`Не заполнено: ${missing.join(', ')}`);
    }
    await this.assertCategories(dto.categoryIds);
    const isPublished = dto.isPublished ?? false;
    const created = await this.saveUnique(() =>
      this.prisma.article.create({
        data: {
          slug: dto.slug!,
          section: dto.section!,
          title: dto.title!,
          seoTitle: dto.seoTitle!,
          seoDescription: dto.seoDescription!,
          lead: dto.lead!,
          body: dto.body!,
          categoryIds: dto.categoryIds ?? [],
          isPublished,
          publishedAt: nextPublishedAt(null, isPublished),
        },
      }),
    );
    await this.indexNow.enqueue(changedPaths(null, created));
    return created;
  }

  async update(id: string, dto: ArticleDto) {
    const before = await this.adminGet(id);
    if (dto.slug !== undefined && !isArticleSlug(dto.slug)) {
      throw new BadRequestException('Неверный адрес');
    }
    await this.assertCategories(dto.categoryIds);
    const isPublished = dto.isPublished ?? before.isPublished;
    const after = await this.saveUnique(() =>
      this.prisma.article.update({
        where: { id },
        data: {
          ...dto,
          publishedAt: nextPublishedAt(before, isPublished),
        },
      }),
    );
    await this.indexNow.enqueue(changedPaths(before, after));
    return after;
  }

  async remove(id: string) {
    const before = await this.adminGet(id);
    await this.prisma.article.delete({ where: { id } });
    await this.indexNow.enqueue(changedPaths(before, null));
    return { ok: true };
  }

  /** A link to a category that does not exist would never render — refuse it. */
  private async assertCategories(ids?: string[]) {
    if (!ids?.length) return;
    const found = await this.prisma.category.count({
      where: { id: { in: ids } },
    });
    if (found !== new Set(ids).size) {
      throw new BadRequestException('Среди категорий есть несуществующие');
    }
  }

  private async saveUnique<T>(save: () => Promise<T>): Promise<T> {
    try {
      return await save();
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Статья с таким адресом уже есть');
      }
      throw error;
    }
  }
}
