import { createHash } from 'node:crypto';
import { brandRemover, unknownWords } from './price-list-brand';
import { catalogBranch } from './price-list-sections';
import { toolSpecs } from './price-list-specs';
import { cutterFrom } from './price-list-cutters';
import type { PriceListKind, PriceListRow } from './price-list-workbook';

/** Завод пишет цены без НДС, на сайте цена с НДС (владелец, 2026-12-24). */
const VAT = 1.2;

/** Строка прайса, готовая для сайта. */
export type PriceListItem = {
  /** Ключ предложения: `SourceProduct.url`, наружу не выходит. */
  url: string;
  sku: string;
  name: string;
  branch: string[];
  quantity: number;
  /** Цена закупки с НДС, от которой считается цена на сайте; null — по запросу. */
  cost: number | null;
  /** Условие цены, видно покупателю (`Product.orderNote`). */
  note: string | null;
  specs: Array<{ name: string; value: string }>;
  /** Как в файле, с брендом и ценами — только для админки. */
  original: {
    name: string;
    dealerPrice: number | null;
    retailPrice: number | null;
  };
  /** Меняется вместе с любым полем: по нему повторная загрузка узнаёт строку. */
  hash: string;
};

/** Уже загруженное предложение этого прайса. */
export type StoredOffer = {
  url: string;
  name: string;
  stock: boolean;
  hash: string | null;
};

export type PriceListPlan = {
  create: PriceListItem[];
  update: PriceListItem[];
  /** Живые предложения, которых в новом прайсе нет. */
  withdraw: string[];
  unchanged: number;
};

function toolFrom(row: PriceListRow, clean: (text: string) => string) {
  const name = clean(row.name);
  return {
    url: `price-list:${row.sku.toLowerCase()}`,
    sku: row.sku,
    name,
    branch: catalogBranch(row.path.map(clean)),
    cost: null,
    note: null,
    specs: toolSpecs(name),
  };
}

function cutterItem(row: PriceListRow, clean: (text: string) => string) {
  const cutter = cutterFrom(row.path[0], row.name);
  return {
    ...cutter,
    // Артикула в этом прайсе нет — строку узнаём по полному названию.
    url: `price-list-cutters:${cutter.name.toLowerCase()}`,
    name: clean(cutter.name),
    cost: row.dealerPrice && Math.round(row.dealerPrice * VAT * 100) / 100,
  };
}

function ownItem(row: PriceListRow) {
  return {
    url: `own-import:${row.sku.toLowerCase()}`,
    sku: row.sku,
    name: row.name,
    branch: row.path,
    cost: row.retailPrice,
    note: null,
    specs: toolSpecs(row.name),
  };
}

function itemOf(
  kind: PriceListKind,
  row: PriceListRow,
  clean: (text: string) => string,
) {
  if (kind === 'own') return ownItem(row);
  return kind === 'tools' ? toolFrom(row, clean) : cutterItem(row, clean);
}

export function toItems(
  kind: PriceListKind,
  rows: PriceListRow[],
  extraBrands: string[],
): PriceListItem[] {
  const clean = brandRemover(extraBrands);
  return rows
    .filter((row) => row.quantity > 0)
    .map((row) => {
      const item = {
        ...itemOf(kind, row, clean),
        quantity: row.quantity,
        original: {
          name: row.name,
          dealerPrice: row.dealerPrice,
          retailPrice: row.retailPrice,
        },
      };
      const hash = createHash('sha1')
        .update(JSON.stringify(item))
        .digest('hex');
      return { ...item, hash };
    });
}

export function planImport(
  items: PriceListItem[],
  stored: StoredOffer[],
): PriceListPlan {
  const byUrl = new Map(stored.map((offer) => [offer.url, offer]));
  const plan: PriceListPlan = {
    create: [],
    update: [],
    withdraw: [],
    unchanged: 0,
  };
  const listed = new Set<string>();
  for (const item of items) {
    listed.add(item.url);
    const offer = byUrl.get(item.url);
    if (!offer) plan.create.push(item);
    else if (!offer.stock || offer.hash !== item.hash) plan.update.push(item);
    else plan.unchanged++;
  }
  plan.withdraw = stored
    .filter((offer) => offer.stock && !listed.has(offer.url))
    .map((offer) => offer.url);
  return plan;
}

const SAMPLES = 12;

/** Что увидит владелец до публикации. */
export function summarize(
  items: PriceListItem[],
  plan: PriceListPlan,
  stored: StoredOffer[],
) {
  const sections = new Map<string, number>();
  for (const { branch } of items) {
    const key = branch.join(' > ');
    sections.set(key, (sections.get(key) ?? 0) + 1);
  }
  const cleaned = items.filter((item) => item.name !== item.original.name);
  const step = Math.max(1, Math.floor(cleaned.length / SAMPLES));
  return {
    total: items.length,
    created: plan.create.length,
    updated: plan.update.length,
    unchanged: plan.unchanged,
    withdrawn: plan.withdraw.length,
    live: stored.filter((offer) => offer.stock).length,
    // Разделы проверяются вместе с названиями: бренды стоят и там.
    suspicious: unknownWords(
      [
        ...items.map((item) => item.name),
        ...new Set(items.flatMap((item) => item.branch)),
      ],
      stored.map((offer) => offer.name),
    ).slice(0, 50),
    samples: cleaned
      .filter((_, index) => index % step === 0)
      .slice(0, SAMPLES)
      .map((item) => ({ from: item.original.name, to: item.name })),
    sections: [...sections].map(([name, count]) => ({ name, count })),
  };
}

export type PriceListSummary = ReturnType<typeof summarize>;
