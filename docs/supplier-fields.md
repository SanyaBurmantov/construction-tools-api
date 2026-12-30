# Supplier Parser Development Guide

## Цель

Этот проект должен постоянно забирать товары от поставщиков, приводить их к единому каталожному виду и сохранять максимум исходных данных для последующей проверки, сопоставления и улучшения карточек.

Новый поставщик должен сохранять данные в два слоя:

- `Product`: нормализованная карточка витрины в общем формате проекта.
- `SourceProduct`: snapshot товара поставщика с исходными значениями, ссылкой, характеристиками, изображениями и метаданными.

Этот файл — про **поля**: откуда их брать и как приводить к общему виду. Шаги
подключения поставщика — `.claude/skills/add-parser/SKILL.md`, устройство очереди,
настроек и защиты от банов — `.claude/rules/parsing.md`, правила «какая карточка
чья» — `.claude/rules/catalog-identity.md`.

## Общая Модель Данных

### `Source`

Один поставщик/источник.

Обязательные поля:

- `name`: человекочитаемое имя, например `Dukon`.
- `code`: стабильный код, например `dukon`. Используется в фильтрах, cron и source matching.
- `url`: базовый сайт поставщика.

### `SourceCategory`

Категории поставщика. Нужны, чтобы не терять дерево поставщика и позже вручную сопоставлять его с внутренними категориями.

Правило:

- Всегда сохраняй supplier category path, если сайт дает breadcrumbs или дерево категорий.
- Если у `SourceCategory.mappedCategoryId` есть ручное сопоставление, товар должен использовать эту внутреннюю категорию.
- Если mapping нет, ветку по breadcrumbs строит `CategoryTreeService.upsertBranch()` — только через него.

### `Product`

Нормализованная карточка витрины.

Заполняй максимум полей, которые даёт поставщик:

- `name`
- `slug`
- `sku`
- `barcode`
- `model`
- `brandId`
- `categoryId`
- `priceCurrency`
- `stockStatus`
- `descriptionShort`
- `descriptionFull`
- `seoTitle`
- `seoDescription`
- `images`
- `productSpecs`

**Не пиши** `priceValue`, `oldPrice`, `costPrice` и `status`: цену считает
`PricingService` по предложениям, карточка создаётся `DRAFT` и публикуется сама,
когда у неё есть цена. Поля, закреплённые админом или ИИ (`lockedFields`,
`aiLockedFields`), `ProductIdentityService.save()` не перезапишет.

### `SourceProduct`

Источник истины по конкретному URL поставщика.

Обязательное правило идентичности:

```ts
where: { sourceId_url: { sourceId, url } }
```

Snapshot должен хранить:

- `sourceId`
- `externalId`: URL или внешний ID поставщика.
- `url`
- `name`
- `sku`
- `price`
- `currency`
- `stock`
- `images`
- `description`
- `specifications`
- `productId`
- `sourceCategoryId`
- `lastSync`

В `specifications` можно хранить расширенный JSON. Рекомендуемый формат:

```ts
{
  attributes: {
    "Артикул": "ABC-123",
    "Производитель": "Brand"
  },
  source: {
    code: "supplier-code",
    url: "https://supplier.example/product",
    canonicalUrl: "https://supplier.example/product",
    breadcrumbs: ["Каталог", "Раздел"],
    metaTitle: "...",
    metaDescription: "...",
    jsonLd: { ... },
    parsedAt: "2026-05-06T00:00:00.000Z"
  }
}
```

## Что пишет парсер, а что — нет

Парсер наследует `SupplierQueueParser` и даёт ему `refreshSitemaps()`,
`parseProductUrl(url)`, `previewProductUrl(url)` (тот же разбор без записи),
`canonicalUrl(url)` и `isSkippedError(error)`. Очередь, повторы, пачки, статусы
и снятие с продажи по 404 — в базовом классе. Все запросы — через
`fetchSupplier()`.

## Нормализация Полей

### Название

Приоритет:

1. `h1`
2. JSON-LD `Product.name`
3. `meta[property="og:title"]`

Название обязательно. Если его нет, URL должен стать `FAILED`.

### Slug

Базовый slug — `generateSlug` от имени и артикула; занятый адрес `ProductIdentityService.save()` разводит сам. Карточку определяет **предложение поставщика** (`sourceId` + `url`), а не slug.

### Артикул / SKU

Приоритет:

1. Характеристики: `Артикул`, `Код`, `SKU`, `Код производителя`.
2. JSON-LD: `sku`, `mpn`.
3. Видимый блок карточки товара.

Сохраняй в оба места:

- `Product.sku`
- `SourceProduct.sku`

### Бренд

Приоритет:

1. Характеристики: `Производитель`, `Бренд`, `Торговая марка`.
2. JSON-LD `brand.name` или `brand`.
3. Видимый блок бренда.

Бренд сохраняй через `ProductIdentityService.upsertBrand()`: он знает варианты написания и слитые бренды.

### Категория

Приоритет:

1. `SourceCategory.mappedCategoryId`, если есть ручной mapping.
2. Внутренняя категория, созданная из breadcrumbs.
3. Fallback `Неразобранные товары поставщиков`.

### Цена

Сохраняй в предложение:

- `SourceProduct.price` — через `offerPrice()` (`parser/offer-price.ts`): «нет цены
  и нет в наличии» — `null`, «цены не нашли, но в наличии» — оставить прежнюю;
- `SourceProduct.currency`.

Цену карточки после этого ставит `OffersService.onProductParsed(productId)`.

Валюта должна быть ISO-кодом, например `BYN`, а не символом `руб.`.

### Наличие

Приводи к `stockStatus`:

- `in_stock`
- `out_of_stock`
- `preorder`
- `unknown`

Для `SourceProduct.stock` используй boolean:

- `true` для `in_stock` и `preorder`.
- `false` для `out_of_stock`.

### Описание

Сохраняй:

- `Product.descriptionFull`: основное описание.
- `Product.descriptionShort`: короткое описание или meta description.
- `Product.seoDescription`: meta description или fallback на описание.
- `SourceProduct.description`: исходное описание поставщика.

Чистка общая — `parser/supplier-text.ts` (SEO-эхо, шапки вкладок, повторы, латиница в русских словах): новое правило — туда, с повышением `SUPPLIER_TEXT_RULE_VERSION`, а не в парсер.

### Изображения

Сохраняй только изображения товара, не логотипы, сертификаты, thumbnails и картинки шаблона.

Правила:

- Используй JSON-LD `image`, `og:image`, галерею товара.
- Игнорируй `/resize_cache/`, `/local/templates/`, `/include/`, сертификаты.
- Дедуплицируй URL.
- Порядок должен соответствовать галерее, главное изображение `order: 0`.

В `ProductImage` пиши адрес поставщика в `url` и `sourceUrl`: воркер сам копирует фото в S3 и подменяет `url` (`.claude/rules/media.md`). Разбор без фото не стирает прежнюю галерею.

### Характеристики

Каждую характеристику сохраняй в:

- `Specification` с unique `[categoryId, key]`.
- `ProductSpecification` с unique `[productId, specificationId]`.
- `SourceProduct.specifications.attributes` как raw snapshot.

Первые две строки делает `ProductIdentityService.saveSpecifications()`; имена и
единицы приводит `parser/spec-canonical.ts`.

Не клади артикул только в характеристики: он должен быть отдельным `sku`.

## Ошибки И Статусы Очереди

- Успешный товар: `DONE`.
- Не товар или отфильтрованная категория: `SKIPPED`, без записи в `ParserError`;
  прежнее предложение по этому адресу снимается с продажи.
- 404/410: `SKIPPED`, предложение снимается.
- Ошибка fetch/parse/save: `FAILED`, запись в `ParserError`; через
  `PARSER_FAILED_RECHECK_DAYS` — ещё попытка.

## Минимальный Checklist Готовности Источника

- `Source` создается автоматически.
- URL попадают в очередь.
- Queue stats видны в админке или через API.
- `parseProductUrl()` сохраняет `Product` и `SourceProduct`.
- SKU, бренд, категория, цена, наличие, описание, изображения и характеристики сохраняются.
- Повторный парсинг обновляет данные, но не трогает статус, поставленный админом.
- Не-товарные URL получают `SKIPPED`.
- Ошибки видны в `/admin/queue/errors`.
- Источник виден в `/admin/parsing` и в `/health/parser`, включается там же.
- Есть fixture test для selectors.
- `npm run lint`, `npm run build` и весь `npm test` проходят.
