import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ProductIdentityService } from '../parser/product-identity.service';
import { specLock } from '../parser/spec-lock';
import { generateSlug } from '../common/utils/generate-slug';
import { AdminAddProductImageDto } from './dto/admin-add-product-image.dto';
import { AdminAddProductSpecsDto } from './dto/admin-add-product-specs.dto';

/**
 * Фото и характеристики, которых нет у поставщика, — по документам
 * производителя (владелец, 21.12). Оба только дополняют карточку и
 * переживают перепарсинг: парсер пишет `images` лишь когда принёс свои фото,
 * а характеристики — построчным upsert, не удаляя те, что не принёс.
 */
@Injectable()
export class ProductGapFillService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly identity: ProductIdentityService,
  ) {}

  /** В конец ряда; `url = sourceUrl` — по нему зеркало копирует фото в S3. */
  async addImage(id: string, dto: AdminAddProductImageDto) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      select: {
        name: true,
        images: { select: { sourceUrl: true, order: true } },
      },
    });
    if (!product) throw new NotFoundException('Товар не найден');
    if (product.images.some((image) => image.sourceUrl === dto.url)) {
      return { added: false };
    }
    const order = Math.max(-1, ...product.images.map((i) => i.order)) + 1;
    await this.prisma.productImage.create({
      data: {
        productId: id,
        url: dto.url,
        sourceUrl: dto.url,
        alt: dto.alt?.trim() || product.name,
        order,
      },
    });
    return { added: true, order };
  }

  /**
   * По умолчанию только новые: значение, которое уже есть у карточки (от
   * поставщика или админа), не переписывается. С `replace` — исправление
   * ошибки поставщика: значения заменяются и закрепляются (`specLock`).
   */
  async addSpecs(id: string, dto: AdminAddProductSpecsDto) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      select: {
        categoryId: true,
        lockedFields: true,
        productSpecs: { select: { specification: { select: { key: true } } } },
      },
    });
    if (!product) throw new NotFoundException('Товар не найден');
    const have = new Set(
      dto.replace
        ? []
        : product.productSpecs.map((spec) => spec.specification.key),
    );
    const added: Array<{ name: string; value: string }> = [];
    const skipped: string[] = [];
    for (const spec of dto.specs) {
      const name = spec.name.trim();
      const value = spec.value.trim();
      const key = generateSlug(name);
      if (!key || !value || have.has(key)) {
        skipped.push(name);
        continue;
      }
      have.add(key);
      added.push({ name, value });
    }
    if (added.length) {
      await this.identity.saveSpecifications(added, id, product.categoryId, {
        overwriteLocked: dto.replace,
      });
    }
    if (dto.replace && added.length) {
      const locks = added.map((spec) => specLock(generateSlug(spec.name)));
      await this.prisma.product.update({
        where: { id },
        data: {
          lockedFields: [...new Set([...product.lockedFields, ...locks])],
        },
      });
    }
    return { added: added.map((spec) => spec.name), skipped };
  }
}
