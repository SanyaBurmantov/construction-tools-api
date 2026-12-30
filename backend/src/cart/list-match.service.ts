import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ProductService } from '../products/products.service';
import { type Pack, parsePack } from '../products/relations/packs';
import { withoutPlaceholderImages } from '../common/utils/product-images';
import { mapWithConcurrency } from '../common/utils/run-with-concurrency';
import type { MatchListDto } from './dto/match-list.dto';
import { missingParts } from './forgotten-parts';
import { listCodes } from './list-codes';

/** Сколько вариантов показать, когда артикул не дал один товар. */
const CANDIDATES = 5;
/** Подсказок «не забыли?» на заявку: длинный перечень никто не читает. */
const MAX_HINTS = 4;
/** Фасовок одной гайки бывает восемь: от пакетика до коробки. */
const HINT_CANDIDATES = 8;

export type MatchedProduct = {
  id: string;
  slug: string;
  name: string;
  sku: string | null;
  price: number | null;
  currency: string;
  inStock: boolean;
  image: string | null;
  /** Цена и количество — за упаковку, а в заявке обычно штуки. */
  pack: Pick<Pack, 'quantity' | 'unit'> | null;
};

export type MatchedLine = {
  /** exact — нашёлся ровно один товар с этим артикулом; choose — выбирает человек. */
  status: 'exact' | 'choose' | 'none';
  products: MatchedProduct[];
};

function packOf(name: string): MatchedProduct['pack'] {
  const pack = parsePack(name);
  if (!pack || (pack.unit === 'шт' && pack.quantity <= 1)) return null;
  return { quantity: pack.quantity, unit: pack.unit };
}

/** «Заявка списком»: строки снабженца → товары каталога. Ничего не пишет. */
@Injectable()
export class ListMatchService {
  constructor(
    private prisma: PrismaService,
    private products: ProductService,
  ) {}

  async match(dto: MatchListDto): Promise<MatchedLine[]> {
    const lines = dto.lines.map((line) => ({
      term: (line.name.trim() || line.code?.trim() || '').slice(0, 200),
      codes: listCodes(line.code, line.name),
    }));
    const byCode = await this.idsByCode(lines.flatMap((line) => line.codes));

    // Поиск по каталогу — самый дорогой запрос сайта: не больше двух разом.
    const found = await mapWithConcurrency(lines, 2, async (line) => {
      const ids = [
        ...new Set(line.codes.flatMap((code) => byCode.get(code) ?? [])),
      ];
      if (ids.length) return { ids, exact: ids.length === 1, bySku: true };
      if (line.term.length < 2) return { ids: [], exact: false, bySku: false };
      const ranked = await this.products.rankedMatchIds(line.term);
      return {
        ids: (ranked ?? []).slice(0, CANDIDATES),
        exact: false,
        bySku: false,
      };
    });

    const cards = await this.cards(found.flatMap((line) => line.ids));
    return found.map(({ ids, exact, bySku }, index) => {
      const products = ids
        .map((id) => cards.get(id))
        .filter((card): card is MatchedProduct => Boolean(card))
        .slice(0, CANDIDATES);
      if (!products.length) return { status: 'none', products };
      // «Державка MCLNR2525M12»: артикул поставщика другой, а обозначение
      // стоит в названии — снабженец пишет именно его.
      const { codes } = lines[index];
      const named = products.filter((product) =>
        listCodes(undefined, product.name).some((code) => codes.includes(code)),
      );
      // Один артикул у двух товаров — выбирает человек, даже если в названии
      // он стоит только у одного.
      if (!bySku && named.length)
        return {
          status: named.length === 1 ? 'exact' : 'choose',
          products: named,
        };
      return { status: exact ? 'exact' : 'choose', products };
    });
  }

  /** Чего к товарам заявки не хватает; нет в наличии — не предлагаем. */
  async forgotten(ids: string[]) {
    const chosen = await this.prisma.product.findMany({
      where: { id: { in: ids }, status: 'PUBLISHED' },
      select: { id: true, name: true },
    });
    const byId = new Map(chosen.map((product) => [product.id, product.name]));
    const names = ids.flatMap((id) => byId.get(id) ?? []);
    const hints = await mapWithConcurrency(
      missingParts(names).slice(0, MAX_HINTS),
      2,
      async (part) => {
        const rows = await this.prisma.$queryRaw<{ id: string }[]>`
          SELECT "id" FROM "Product"
          WHERE "name" LIKE ${`${part.prefix}%`} AND "name" ~ ${part.pattern}
            AND "status" = 'PUBLISHED' AND "stockStatus" = 'in_stock'
          ORDER BY "priceValue" NULLS LAST, "stockQuantity" DESC NULLS LAST, "id"
          LIMIT ${HINT_CANDIDATES}`;
        const cards = await this.cards(rows.map((row) => row.id));
        return {
          title: part.title,
          for: part.for,
          products: rows.flatMap((row) => cards.get(row.id) ?? []),
        };
      },
    );
    return hints.filter((hint) => hint.products.length);
  }

  /** Выражение совпадает с индексом Product_sku_normalized_idx (search.md). */
  private async idsByCode(codes: string[]): Promise<Map<string, string[]>> {
    const unique = [...new Set(codes.filter(Boolean))];
    const byCode = new Map<string, string[]>();
    if (!unique.length) return byCode;
    const rows = await this.prisma.$queryRaw<{ id: string; code: string }[]>`
      SELECT "id", regexp_replace(lower("sku"), '[-[:space:]/.]', '', 'g') AS code
      FROM "Product"
      WHERE regexp_replace(lower("sku"), '[-[:space:]/.]', '', 'g') IN (${Prisma.join(unique)})
        AND "status" = 'PUBLISHED'
      ORDER BY "listingRank" DESC
    `;
    for (const { id, code } of rows) {
      byCode.set(code, [...(byCode.get(code) ?? []), id]);
    }
    return byCode;
  }

  private async cards(ids: string[]): Promise<Map<string, MatchedProduct>> {
    const rows = await this.prisma.product.findMany({
      where: { id: { in: [...new Set(ids)] }, status: 'PUBLISHED' },
      select: {
        id: true,
        slug: true,
        name: true,
        sku: true,
        priceValue: true,
        priceCurrency: true,
        stockStatus: true,
        images: { orderBy: { order: 'asc' }, select: { url: true } },
      },
    });
    return new Map(
      rows.map((row) => [
        row.id,
        {
          id: row.id,
          slug: row.slug,
          name: row.name,
          sku: row.sku,
          price: row.priceValue,
          currency: row.priceCurrency ?? 'BYN',
          inStock: row.stockStatus === 'in_stock',
          image: withoutPlaceholderImages(row.images)[0]?.url ?? null,
          pack: packOf(row.name),
        },
      ]),
    );
  }
}
