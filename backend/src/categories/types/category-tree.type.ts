export type CategoryTreeNode = {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
  level: number;
  image: string | null;
  /** Admin ordering; lower first. See `Category.sortOrder`. */
  sortOrder: number;
  /** Admin flag: hidden branches are pruned from every storefront listing. */
  isVisible: boolean;
  /** Admin flag: pinned into the home page category grid. */
  isFeatured: boolean;
  /** Published products in this category and all of its descendants. */
  productCount: number;
  children: CategoryTreeNode[];
};

export type CategoryPage = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  image: string | null;
  level: number;
  seoTitle: string;
  seoDescription: string;
  /**
   * False for a branch hidden from navigation (including the parsers'
   * unsorted category). The URL still answers; the storefront should mark
   * such a page `noindex, follow`.
   */
  isVisible: boolean;
  /**
   * False when hidden itself, under a hidden ancestor, the parser fallback
   * category, or empty: the storefront marks the page `noindex, follow`.
   */
  isListable: boolean;
  productCount: number;
  /**
   * Another listable category carries the same name («Дрели» ×5, «Разное»
   * ×7 in Dec 2026). The storefront then adds the parent to the page title,
   * or Google sees several pages titled «Дрели купить в Беларуси» and picks
   * one at random (SEO audit, 14.12).
   */
  nameShared: boolean;
  ancestors: Array<{ id: string; name: string; slug: string }>;
  children: Array<{
    id: string;
    name: string;
    slug: string;
    image: string | null;
    productCount: number;
  }>;
};
