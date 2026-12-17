# SEO-прогон 17.12.2026 — скиллы, техфиксы, коммерческие title категорий, дубли, карточки и посадочные

Работали в паре: `agy` + `codex` (обсуждение и координация — комната агентов `construction-tools-api`, реплики `#22`–`#33`).

## 1. Улучшения скиллов и валидаторов

- **Исправлен критический баг в `google-top-categories/scripts/check.ts` и `SKILL.md`:** ранее валидатор запрещал «купить» в `seoTitle` категорий со ссылкой на шаблон, хотя `CatalogView.vue` подставляет `«купить в Беларуси — цены»` только при пустом `seoTitle`. В итоге 579 видимых категорий (включая все 32 из топ-20 Google и все крупнейшие разделы каталога) потеряли коммерческий интент в `<title>`. Добавлено предупреждение при отсутствии коммерческого маркера, запрет «в Минске», исправлен `process.exitCode = 1` при ошибках.
- **Синхронизированы правила в `traffic-polish/SKILL.md`, `WRITING.md` и `claude-edit-products/scripts/https/check.ts`:** единый строгий валидатор `check.ts` для всех батчей (включая Codex), дедупликация слагов до раздачи батчей, защита от `Gost.by` / «в Минске» и совпадения `seoDescription == descriptionShort`.

## 2. Технические SEO-правки в коде (готовы к деплою)

- **`POST /admin/ai/assist/landings`** (`ai-assist.controller.ts`, `ai-assist.service.ts` + тесты): ручная/агентская публикация посадочных «категория × бренд» (`/catalog/<cat>/<brand>`) с подсчётом товаров и пингом IndexNow.
- **Очистка `купить в Минске/Беларуси` в названиях товаров (`SUPPLIER_TEXT_RULE_VERSION = 7`):** `product-name.ts` + `supplier-text.ts` + тесты.
- **Внутренняя перелинковка:** ссылки `/spravochnik` и `/stati` вынесены в верхнюю полосу и мобильное меню (`header.vue`).
- **Разметка и мета:** `deliveryTime` в `Offer.shippingDetails` и `ogTitle` из `seoTitle` (`product/[slug].vue`), `<link rel="prev/next">` в `<head>` (`CatalogView.vue`).
- **Статьи:** подрезаны переразмеренные `seoTitle` (≤65) и `seoDescription` (≤160) в 35 файлах `content/articles/*.md` (0 превышений из 68).

## 3. Записано на прод (17.12.2026)

- **372 категории — возвращены коммерческие `seoTitle`** (`plan-top32-titles.json`, `plan-agy-100.json`, `plan-codex-120.json`, `plan-codex2-120.json`; откаты в `rollback-*.json`). Покрыты все 32 категории топ-20 Google и крупнейшие разделы (8 207 .. 27 товаров).
- **Слито 6 пар дублей BULL** на первом экране «Электроинструмента» (`AK 1101`, `AK 2001`, `AK 4004`, `AK 6002`, `AK 6003`, `AK 8001` — подтверждён HTTP 301 со старых `-2` слагов).
- **Слито 3 пары дублей брендов:** `baumauto → baum-auto` (47 товаров), `jetapro → jeta-pro` (17), `smartopen → smart-open` (11) — подтверждён HTTP 301.
- **Обновлены метатеги всех 58 опубликованных статей на проде** (`PATCH /admin/articles/:id`, только `seoTitle`/`seoDescription`).
- **Волна 2 — 24 карточки с первых экранов** «Электроинструмента», «Перфораторов» (Makita HR / BULL) и «Компрессоров» (NORDBERG / Русский Мастер): 12 `agy` (`texts-wave2-agy-12.json`) + 12 `codex` (`texts-wave2-codex-12.json`), проверены штатным `check.ts`, записаны через `apply.js` с флагом «изменено ИИ» и откатом.

## 4. Подготовлено под публикацию сразу после деплоя

- **Волна 3 — 30 посадочных «категория × бренд»** (`plan-landings-30.json`: 15 `agy` + 15 `codex`, 0 ошибок кросс-валидации) + скрипт публикации `apply-landings.js`. После выката `POST /admin/ai/assist/landings` на прод запускается одной командой:
  `NODE_USE_ENV_PROXY=1 node ai-pilot/seo-2026-12-17/apply-landings.js ai-pilot/seo-2026-12-17/plan-landings-30.json`

## 5. Перезамер

**2027-01-07**: `/seo-measure` (GSC + `gost.sh signals`) по 372 категориям, 24 карточкам и 58 статьям.
