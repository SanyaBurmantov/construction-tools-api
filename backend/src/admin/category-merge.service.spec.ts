import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  CategoryMergeService,
  isNumberedCopyOf,
} from './category-merge.service';
import { PrismaService } from '../prisma/prisma.service';

type Row = {
  id: string;
  name: string;
  parentId: string | null;
  slug: string;
  pathKey: string;
  level: number;
  path: string[];
};

// дерево: root ─ child ─ grandchild; other — отдельный корень
const categories = [
  {
    id: 'root',
    name: 'Root',
    parentId: null,
    slug: 'root',
    level: 0,
    path: ['root'],
  },
  {
    id: 'child',
    name: 'Child',
    parentId: 'root',
    slug: 'child',
    level: 1,
    path: ['root', 'child'],
  },
  {
    id: 'grandchild',
    name: 'Grandchild',
    parentId: 'child',
    slug: 'grandchild',
    level: 2,
    path: ['root', 'child', 'grandchild'],
  },
  {
    id: 'other',
    name: 'Other',
    parentId: null,
    slug: 'other',
    level: 0,
    path: ['other'],
  },
];

function buildService(input: Array<Omit<Row, 'pathKey'>> = categories) {
  // Parser identity starts out as the slug chain, as the parsers write it.
  const rows: Row[] = input.map((row) => ({
    ...row,
    pathKey: row.path.join('/'),
  }));
  const tx = {
    categoryPathAlias: {
      deleteMany: jest.fn(() => Promise.resolve({ count: 0 })),
      updateMany: jest.fn(() => Promise.resolve({ count: 0 })),
      upsert: jest.fn(() => Promise.resolve({})),
    },
    product: { updateMany: jest.fn(() => Promise.resolve({ count: 7 })) },
    sourceCategory: {
      updateMany: jest.fn(() => Promise.resolve({ count: 0 })),
    },
    pricingRule: { updateMany: jest.fn(() => Promise.resolve({ count: 1 })) },
    categoryRedirect: {
      updateMany: jest.fn(() => Promise.resolve({ count: 2 })),
      upsert: jest.fn(() => Promise.resolve({})),
      deleteMany: jest.fn(() => Promise.resolve({ count: 1 })),
    },
    specification: {
      findMany: jest.fn(() => Promise.resolve([])),
      findUnique: jest.fn(() => Promise.resolve(null)),
      update: jest.fn(() => Promise.resolve({})),
      delete: jest.fn(() => Promise.resolve({})),
    },
    productSpecification: {
      findMany: jest.fn(() => Promise.resolve([])),
      deleteMany: jest.fn(() => Promise.resolve({ count: 0 })),
      updateMany: jest.fn(() => Promise.resolve({ count: 0 })),
    },
    category: {
      findUnique: jest.fn(() => Promise.resolve(null)),
      update: jest.fn(() => Promise.resolve({})),
      delete: jest.fn(() => Promise.resolve({})),
    },
  };
  const prisma = {
    category: {
      // A fresh copy per call: the merge updates its in-memory index.
      findMany: jest.fn(() =>
        Promise.resolve(rows.map((row) => ({ ...row, path: [...row.path] }))),
      ),
    },
    $transaction: jest.fn((fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
  } as unknown as PrismaService;
  return { service: new CategoryMergeService(prisma), tx };
}

describe('CategoryMergeService.merge', () => {
  it('rejects merging a category into itself', async () => {
    const { service } = buildService();
    await expect(service.merge('root', 'root')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('rejects merging into its own descendant', async () => {
    const { service } = buildService();
    await expect(service.merge('root', 'grandchild')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('rejects unknown categories', async () => {
    const { service } = buildService();
    await expect(service.merge('ghost', 'other')).rejects.toThrow(
      NotFoundException,
    );
    await expect(service.merge('root', 'ghost')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('moves products and mappings, re-parents children with rebuilt paths, deletes the source', async () => {
    const { service, tx } = buildService();
    const result = await service.merge('child', 'other');

    expect(tx.product.updateMany).toHaveBeenCalledWith({
      where: { categoryId: 'child' },
      data: { categoryId: 'other' },
    });
    expect(tx.sourceCategory.updateMany).toHaveBeenCalledWith({
      where: { mappedCategoryId: 'child' },
      data: { mappedCategoryId: 'other' },
    });
    // grandchild moves under 'other' with recomputed level/path, and pathKey
    // follows — otherwise the next parse would recreate it at the old place.
    expect(tx.category.update).toHaveBeenCalledWith({
      where: { id: 'grandchild' },
      data: {
        parentId: 'other',
        path: ['other', 'grandchild'],
        level: 1,
        pathKey: 'other/grandchild',
      },
    });
    expect(tx.pricingRule.updateMany).toHaveBeenCalledWith({
      where: { categoryId: 'child' },
      data: { categoryId: 'other' },
    });
    expect(tx.categoryRedirect.updateMany).toHaveBeenCalledWith({
      where: { categoryId: 'child' },
      data: { categoryId: 'other' },
    });
    expect(tx.categoryRedirect.upsert).toHaveBeenCalledWith({
      where: { slug: 'child' },
      create: { slug: 'child', categoryId: 'other' },
      update: { categoryId: 'other' },
    });
    expect(tx.category.delete).toHaveBeenCalledWith({ where: { id: 'child' } });
    expect(result).toEqual({
      ok: true,
      movedProducts: 7,
      movedChildren: 1,
      mergedChildren: 0,
    });
  });
});

// The nightly root merge, as it happened in prod: the supplier root and the
// canonical one both have «Двигатель»; the supplier's one also has «Свечи».
const rootsWithTwins = [
  {
    id: 'canon',
    name: 'Наборы инструментов',
    parentId: null,
    slug: 'nabory',
    level: 0,
    path: ['nabory'],
  },
  {
    id: 'canon-engine',
    name: 'Двигатель',
    parentId: 'canon',
    slug: 'dvigatel',
    level: 1,
    path: ['nabory', 'dvigatel'],
  },
  {
    id: 'supplier',
    name: 'Специальный инструмент',
    parentId: null,
    slug: 'specialnyi-instrument',
    level: 0,
    path: ['specialnyi-instrument'],
  },
  {
    id: 'supplier-engine',
    name: 'двигатель',
    parentId: 'supplier',
    slug: 'specialnyi-instrument-dvigatel',
    level: 1,
    path: ['specialnyi-instrument', 'specialnyi-instrument-dvigatel'],
  },
  {
    id: 'supplier-plugs',
    name: 'Свечи',
    parentId: 'supplier-engine',
    slug: 'svechi',
    level: 2,
    path: ['specialnyi-instrument', 'specialnyi-instrument-dvigatel', 'svechi'],
  },
];

describe('CategoryMergeService deep merge', () => {
  it('folds a same-named child into the target’s child instead of placing it beside it', async () => {
    const { service, tx } = buildService(rootsWithTwins);
    const result = await service.merge('supplier', 'canon');

    // The supplier «Двигатель» goes into the canonical «Двигатель»…
    expect(tx.product.updateMany).toHaveBeenCalledWith({
      where: { categoryId: 'supplier-engine' },
      data: { categoryId: 'canon-engine' },
    });
    expect(tx.categoryRedirect.upsert).toHaveBeenCalledWith({
      where: { slug: 'specialnyi-instrument-dvigatel' },
      create: {
        slug: 'specialnyi-instrument-dvigatel',
        categoryId: 'canon-engine',
      },
      update: { categoryId: 'canon-engine' },
    });
    // …its own child moves under the canonical «Двигатель»…
    expect(tx.category.update).toHaveBeenCalledWith({
      where: { id: 'supplier-plugs' },
      data: {
        parentId: 'canon-engine',
        path: ['nabory', 'dvigatel', 'svechi'],
        level: 2,
        pathKey: 'nabory/dvigatel/svechi',
      },
    });
    // …and no «Двигатель» is re-parented under the canonical root.
    expect(tx.category.update).not.toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'supplier-engine' } }),
    );
    expect(tx.category.delete).toHaveBeenCalledWith({
      where: { id: 'supplier-engine' },
    });
    // The supplier's breadcrumb chains keep resolving after the merge.
    expect(tx.categoryPathAlias.upsert).toHaveBeenCalledWith({
      where: {
        pathKey: 'specialnyi-instrument/specialnyi-instrument-dvigatel',
      },
      create: {
        pathKey: 'specialnyi-instrument/specialnyi-instrument-dvigatel',
        categoryId: 'canon-engine',
      },
      update: { categoryId: 'canon-engine' },
    });
    expect(tx.categoryPathAlias.upsert).toHaveBeenCalledWith({
      where: {
        pathKey: 'specialnyi-instrument/specialnyi-instrument-dvigatel/svechi',
      },
      create: {
        pathKey: 'specialnyi-instrument/specialnyi-instrument-dvigatel/svechi',
        categoryId: 'supplier-plugs',
      },
      update: { categoryId: 'supplier-plugs' },
    });
    expect(tx.category.delete).toHaveBeenCalledWith({
      where: { id: 'supplier' },
    });
    expect(result).toMatchObject({ movedChildren: 0, mergedChildren: 1 });
  });
});

describe('CategoryMergeService.mergeDuplicates', () => {
  const siblings = [
    ...categories,
    {
      id: 'child-2',
      name: '  child ',
      parentId: 'root',
      slug: 'child-2',
      level: 1,
      path: ['root', 'child-2'],
    },
  ];

  it('merges each same-named sibling into the target', async () => {
    const { service, tx } = buildService(siblings);
    const result = await service.mergeDuplicates('child', ['child-2']);
    expect(tx.category.delete).toHaveBeenCalledWith({
      where: { id: 'child-2' },
    });
    expect(result).toMatchObject({ ok: true, merged: 1 });
  });

  it('refuses anything that is not a same-named sibling', async () => {
    const { service } = buildService(siblings);
    await expect(service.mergeDuplicates('child', ['other'])).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.mergeDuplicates('child', ['child'])).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.mergeDuplicates('ghost', ['child'])).rejects.toThrow(
      NotFoundException,
    );
  });
});

describe('isNumberedCopyOf', () => {
  it('knows a collision number from a number in the name', () => {
    expect(isNumberedCopyOf('elektroinstrument-2', 'elektroinstrument')).toBe(
      true,
    );
    expect(isNumberedCopyOf('kompressory-12', 'kompressory')).toBe(true);
    expect(isNumberedCopyOf('elektroinstrument', 'elektroinstrument')).toBe(
      false,
    );
    expect(isNumberedCopyOf('elektroinstrument-pro', 'elektroinstrument')).toBe(
      false,
    );
    expect(isNumberedCopyOf('shurup-din-7981', 'shurup')).toBe(false);
  });
});

describe('CategoryMergeService: the survivor keeps the clean address', () => {
  const copies = [
    ...categories,
    {
      id: 'child-2',
      name: 'Child',
      parentId: 'root',
      slug: 'child-2',
      level: 1,
      path: ['root', 'child-2'],
    },
  ];

  it('gives a numbered survivor the merged category’s clean slug', async () => {
    const { service, tx } = buildService(copies);
    await service.merge('child', 'child-2');
    expect(tx.categoryRedirect.deleteMany).toHaveBeenCalledWith({
      where: { slug: 'child' },
    });
    expect(tx.category.update).toHaveBeenCalledWith({
      where: { id: 'child-2' },
      data: { slug: 'child' },
    });
    expect(tx.categoryRedirect.upsert).toHaveBeenCalledWith({
      where: { slug: 'child-2' },
      create: { slug: 'child-2', categoryId: 'child-2' },
      update: { categoryId: 'child-2' },
    });
  });

  it('leaves a clean survivor alone', async () => {
    const { service, tx } = buildService(copies);
    await service.merge('child-2', 'child');
    expect(tx.category.update).not.toHaveBeenCalledWith(
      expect.objectContaining({ data: { slug: expect.any(String) } }),
    );
  });
});

describe('CategoryMergeService.moveUnder', () => {
  it('re-parents the subtree and keeps the category, its products and its address', async () => {
    const { service, tx } = buildService();
    const result = await service.moveUnder('child', 'other');

    expect(tx.category.update).toHaveBeenCalledWith({
      where: { id: 'child' },
      data: {
        parentId: 'other',
        path: ['other', 'child'],
        level: 1,
        pathKey: 'other/child',
      },
    });
    expect(tx.category.update).toHaveBeenCalledWith({
      where: { id: 'grandchild' },
      data: {
        path: ['other', 'child', 'grandchild'],
        level: 2,
        pathKey: 'other/child/grandchild',
      },
    });
    // The old keys stay resolvable for the supplier's breadcrumbs.
    expect(tx.categoryPathAlias.upsert).toHaveBeenCalledWith({
      where: { pathKey: 'root/child' },
      create: { pathKey: 'root/child', categoryId: 'child' },
      update: { categoryId: 'child' },
    });
    expect(tx.product.updateMany).not.toHaveBeenCalled();
    expect(tx.category.delete).not.toHaveBeenCalled();
    expect(tx.categoryRedirect.upsert).not.toHaveBeenCalled();
    expect(result).toEqual({ ok: true, moved: true, merged: false });
  });

  it('does nothing when the category is already there', async () => {
    const { service, tx } = buildService();
    expect(await service.moveUnder('child', 'root')).toEqual({
      ok: true,
      moved: false,
      merged: false,
    });
    expect(tx.category.update).not.toHaveBeenCalled();
  });

  it('merges into a same-named child of the new parent instead of placing a twin beside it', async () => {
    const { service, tx } = buildService(rootsWithTwins);
    const result = await service.moveUnder('supplier-engine', 'canon');

    expect(result).toEqual({ ok: true, moved: false, merged: true });
    expect(tx.product.updateMany).toHaveBeenCalledWith({
      where: { categoryId: 'supplier-engine' },
      data: { categoryId: 'canon-engine' },
    });
    expect(tx.category.delete).toHaveBeenCalledWith({
      where: { id: 'supplier-engine' },
    });
  });

  it('refuses a move under itself or its own subtree', async () => {
    const { service } = buildService();
    await expect(service.moveUnder('root', 'root')).rejects.toThrow(
      BadRequestException,
    );
    await expect(service.moveUnder('root', 'grandchild')).rejects.toThrow(
      BadRequestException,
    );
  });
});
