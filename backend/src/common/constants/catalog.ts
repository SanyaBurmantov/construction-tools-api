/**
 * Slug of the service category parsers fall back to when a product's
 * breadcrumbs can't be resolved.
 *
 * It is created with `isVisible: false` (migration
 * `20261015000000_catalog_quality` hid the existing row), which keeps it out of
 * every storefront listing that respects the flag — the tree, the category
 * facet, search suggestions and a brand's category list. Its products stay
 * published and searchable, and `/catalog/unmapped-supplier-products` and the
 * product URLs keep working, until an admin places them.
 */
export const FALLBACK_CATEGORY_SLUG = 'unmapped-supplier-products';

/**
 * Код источника «прайс Excel», который владелец загружает в админке
 * (`price-list-import/`). Его цены на сайт не выходят («цена по запросу»),
 * поэтому у его предложений `price` пустой — и только у этого источника
 * предложение без цены, но с остатком считается живым (`OffersService`).
 */
export const PRICE_LIST_SOURCE_CODE = 'price-list';
/** Прайс завода на резцы: цена на сайте есть (закупка + наценка). */
export const CUTTERS_SOURCE_CODE = 'price-list-cutters';
/** Свой импорт по шаблону: цена на сайте — как в файле, пустая — по запросу. */
export const OWN_IMPORT_SOURCE_CODE = 'own-import';
/** Источники, чей товар продаётся и без цены — «по запросу». */
export const ON_REQUEST_SOURCE_CODES = [
  PRICE_LIST_SOURCE_CODE,
  OWN_IMPORT_SOURCE_CODE,
];
/** Источники, которые обновляет человек файлом, а не парсер. */
export const UPLOADED_SOURCE_CODES = [
  PRICE_LIST_SOURCE_CODE,
  CUTTERS_SOURCE_CODE,
  OWN_IMPORT_SOURCE_CODE,
];
