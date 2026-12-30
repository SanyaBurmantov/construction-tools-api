# Backend

NestJS 11 API и парсеры каталога gost.by: Prisma 5, PostgreSQL 15, cheerio и
обычный `fetch`. Общие правила — [../CLAUDE.md](../CLAUDE.md), подробности по
областям — `../.claude/rules/*.md`; здесь только карта кода и команды.

## Команды

```bash
npm ci
npm run start:db-docker   # только Postgres в Docker
npm run start:dev         # API + кроны в одном процессе, http://localhost:8000
npm run build
npm run lint              # правила prettier — ошибки; npm run lint -- --fix
npm test                  # перед пушем — весь набор
npx prisma migrate dev --name <что>   # новая миграция
npx prisma generate
```

Node ≥ 22.12 (`.nvmrc`). Описание API — Swagger, `http://localhost:8000/api`
(на проде только с `SWAGGER_ENABLED=true`, сам API там под `/api`).

## Два процесса

`src/main.ts` — API, `src/main.worker.ts` — всё фоновое: кроны, парсеры, зеркало
фотографий, ИИ-задачи. Роль задаёт `PROCESS_ROLE` (`api` / `worker`; пусто —
локально всё вместе). Кнопка парсера в админке — запись в `ParserJobRequest`,
выполняет её воркер. Новый крон обязан проверять `runsBackgroundJobs()`
(`infra.md`).

## Папки `src/`

| Папка | Что | Правила |
| --- | --- | --- |
| `parser/` | очередь, парсеры поставщиков, их настройки, прокси, чистка текстов | `parsing.md` |
| `catalog-normalizer/`, `offers/` | дерево категорий, предложения поставщиков, слияния | `catalog-identity.md` |
| `pricing/` | единственный владелец цены карточки | `pricing.md` |
| `products/`, `categories/`, `brands/`, `sources/` | публичный каталог, поиск, «Похожие», ленты | `catalog-storefront.md`, `search.md`, `recommendations.md` |
| `storefront/`, `banners/` | витрина главной, баннеры | `catalog-storefront.md` |
| `media/` | фото в S3, загрузки из админки | `media.md` |
| `orders/`, `cart/`, `lists/`, `promo/`, `requisites/`, `b2b/`, `account/` | заказы, корзина, заявки, счёт и КП | `orders.md` |
| `auth/` | аккаунты, сессии, `AdminGuard`, роль SEO | `auth.md` |
| `admin/`, `audit/`, `errors/`, `features/`, `plans/` | админка | `admin.md` |
| `articles/`, `seo/` | справочник, статьи, IndexNow, ссылки на посадочные | `articles.md`, `ai-assist.md` |
| `ai/`, `ai-detector/` | ИИ-тексты, помощник, детектор | `ai-tasks.md`, `ai-assist.md`, `ai-detector.md` |
| `notifications/` | Telegram, почта, outbox | `notifications.md` |
| `reviews/` | отзывы | `reviews.md` |
| `traffic/`, `perf/`, `attribution/`, `search-log/` | счётчик, скорость, источники, журнал поиска | `analytics.md`, `search.md` |
| `common/` | утилиты: `fetch-with-timeout`, `ttl-cache`, `generate-slug`, `run-with-concurrency` | — |

## Как товар попадает на витрину

Парсер сохраняет предложение поставщика (`SourceProduct`) и карточку
(`Product`) через `ProductIdentityService.save()`, цену считает
`PricingService`. Карточка создаётся `DRAFT` и становится `PUBLISHED`, когда у
неё есть цена (`OffersService.publishIfReady`). Статус, который поставил админ
(`statusSource: ADMIN`), парсер не меняет. Публичный API отдаёт только
`PUBLISHED`, а поставщиков, их адреса и закупку — никогда.

## Переменные окружения

Полный список с пояснениями — `../.env.example` и `../.env.prod.example`.
Для локального запуска достаточно `DATABASE_URL`; `ADMIN_TOKEN` нужен для curl в
`/admin/*`, `ADMIN_LOGIN` / `ADMIN_PASSWORD` — чтобы первый админ создался не с
начальным паролем из репозитория. Настройки парсеров — в `/admin/parsing`:
переменные `*_CRON_*` действуют, только пока там ничего не сохранено.
