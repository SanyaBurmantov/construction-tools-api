# SEO-прогон 17.12.2026 — скиллы, техфиксы, коммерческие title категорий, дубли, карточки и посадочные

Работали в паре: `agy` + `codex` (обсуждение и координация — комната агентов `construction-tools-api`, реплики `#22`–`#67`).

## 1. Улучшения скиллов и валидаторов

- **Исправлен критический баг в `google-top-categories/scripts/check.ts` и `SKILL.md`:** ранее валидатор запрещал «купить» в `seoTitle` категорий со ссылкой на шаблон, хотя `CatalogView.vue` подставляет `«купить в Беларуси — цены»` только при пустом `seoTitle`. В итоге 579 видимых категорий (включая все 32 из топ-20 Google и все крупнейшие разделы каталога) потеряли коммерческий интент в `<title>`. Добавлено предупреждение при отсутствии коммерческого маркера, запрет «в Минске», исправлен `process.exitCode = 1` при ошибках.
- **Синхронизированы правила в `traffic-polish/SKILL.md`, `WRITING.md` и `claude-edit-products/scripts/https/check.ts`:** единый строгий валидатор `check.ts` для всех батчей (включая Codex), дедупликация слагов до раздачи батчей, защита от `Gost.by` / «в Минске» и совпадения `seoDescription == descriptionShort`.

## 2. Технические SEO-правки в коде (готовы к деплою)

- **`POST /admin/ai/assist/landings`** (`ai-assist.controller.ts`, `ai-assist.service.ts` + тесты): ручная/агентская публикация посадочных «категория × бренд» (`/catalog/<cat>/<brand>`) с подсчётом товаров и пингом IndexNow.
- **Очистка `купить в Минске/Беларуси` в названиях товаров (`SUPPLIER_TEXT_RULE_VERSION = 7`):** `product-name.ts` + `supplier-text.ts` + тесты.
- **Внутренняя перелинковка:** ссылки `/spravochnik` и `/stati` вынесены в верхнюю полосу и мобильное меню (`header.vue`).
- **Разметка и мета:** `deliveryTime` в `Offer.shippingDetails` и `ogTitle` из `seoTitle` (`product/[slug].vue`), `<link rel="prev/next">` в `<head>` (`CatalogView.vue`), и фикс заглушки `seoTitle === name` / `seoDescription === name` на страницах брендов (`brand/[slug].vue`).
- **Статьи:** подрезаны переразмеренные `seoTitle` (≤65) и `seoDescription` (≤160) в 35 файлах `content/articles/*.md` (0 превышений из 68).

## 3. Записано на прод (17.12.2026)

- **585 категорий — возвращены коммерческие `seoTitle` (100% закрыто, осталось 0 видимых категорий с некоммерческим custom `seoTitle`):**
  - `plan-top32-titles.json` (32 категории топ-20 Google), `plan-agy-100.json` + `plan-codex-120.json` (220), `plan-codex2-120.json` (120), `plan-agy-rem-100.json` (100), `plan-rem-113.json` (107 `codex` + 6 хвост `agy`). Откаты в `rollback-top32-titles.json`, `rollback-cats-220.json`, `rollback-cats-codex2-120.json`, `rollback-cats-agy-rem-100.json`, `rollback-cats-rem-113.json`.
- **Слито 6 пар дублей BULL** на первом экране «Электроинструмента» (`AK 1101`, `AK 2001`, `AK 4004`, `AK 6002`, `AK 6003`, `AK 8001` — подтверждён HTTP 301 со старых `-2` слагов).
- **Слито 3 пары дублей брендов:** `baumauto → baum-auto` (47 товаров), `jetapro → jeta-pro` (17), `smartopen → smart-open` (11) — подтверждён HTTP 301.
- **Обновлены метатеги всех 58 опубликованных статей на проде** (`PATCH /admin/articles/:id`, только `seoTitle`/`seoDescription`).
- **Волна 2 — 24 карточки с первых экранов** «Электроинструмента», «Перфораторов» (Makita HR / BULL) и «Компрессоров» (NORDBERG / Русский Мастер): 12 `agy` (`texts-wave2-agy-12.json`) + 12 `codex` (`texts-wave2-codex-12.json`), проверены штатным `check.ts` (`24/24 pass`), записаны через `apply.js` с флагом «изменено ИИ» и откатами.
- **Волна 2b — 30 карточек с первых экранов** «Компрессоров» (автомобильные, Remeza винтовые) и «Аккумуляторных УШМ» (Makita DGA): 15 `agy` (`texts-wave2b-agy-15.json`) + 15 `codex` (`texts-wave2b-codex-15.json`), кросс-валидация `check.ts` (`30/30 pass`), записаны через `apply.js` с откатами (`rollback-wave2b-agy-15.json`, `rollback-wave2b-codex-15.json`).
- **Раунд 2 — все 413 страниц брендов-заглушек (`/brand/<slug>`) закрыты на 100% (осталось 0 заглушек из 644 брендов):**
  - Топ-48 брендов с ≥20 товарами (`Yato`, `Sturm!`, `Jasic`, `Dynabrade`, `Meclube`, `Shtapler`, `LIHTAR`, `ZKTeco`, `HILBERG`, `GTV`, `MAXXT`, `3TON`, `Master Wax` и др.): 24 `agy` + 24 `codex` (`round2/plan-brands-48.json`), полные коммерческие `seoTitle` + `seoDescription` + 2-абзацные `description` по реальному ассортименту, откат `round2/rollback-brands-top48.json`.
  - 365 остальных брендов-заглушек (<20 товаров): убраны пустые заглушки `seoTitle == name` / `seoDescription == name`, проставлены коммерческие метатеги с числом позиций (`round2/rollback-brands-clear-365.json`).
- **Раунд 2 — категории (0 обрезанных `seoDescription > 165` на проде):**
  - Подрезаны все 51 категория с `seoDescription > 165` символов до 110–160 (`round2/plan-cats-trim-51.json`, откат `round2/rollback-cats-trim-51.json`).
  - Дописаны полные `seoTitle`/`seoDescription`/`description` для 4 живых категорий без/с устаревшими описаниями (`round2/plan-cats-4-desc.json`, `4/4 pass` в `check.ts`, откат `round2/rollback-cats-4-desc.json`).
- **Раунд 2 — Волна 2c (40 карточек, 160 полей):** первые экраны «Сварочного оборудования» (20 `agy`, сняты дублирующиеся спам-title «купить в Минске») и «Генераторов» (20 `codex`), кросс-валидация `check.ts` **40/40 pass (0 FAIL, 0 WARN)**, записаны через `apply.js` (`round2/texts-wave2c-40.json`, откаты `round2/rollback-wave2c-*.json`).
- **Раунд 3 — Волна 2d (40 карточек, 160 полей):** первые экраны «Пневмоинструмента» (20 `agy`, сняты битые HTML-сущности `&quot;` в `seoTitle`) + «Отбойных молотков» (8), «УШМ/болгарок» (8) и «Дрелей-шуруповёртов» (4) (`20` `codex`), кросс-валидация `check.ts` **40/40 pass (0 FAIL, 0 WARN)**, записаны через `apply.js` (`round3/texts-wave2d-40.json`, откаты `round3/rollback-wave2d-*.json`).
- **Раунд 3 — Волны 3 + 3b (60 посадочных «категория × бренд» опубликованы на проде):** после деплоя `POST /admin/ai/assist/landings` залиты все 60 посадочных из `plan-landings-60.json` (`ok: 60, failed: 0`, пинг IndexNow прошёл).
- **Раунд 4 — Волна 3c (+40 посадочных → 100 живых посадочных на `gost.by`!):** `20` `agy` + `20` `codex` (`round4/plan-landings-wave3c-40.json`), кросс-валидация всех 100 посадочных (0 ошибок, 0 дублей), залиты через `apply-landings.js` (`ok: 40, failed: 0`, `GET /api/storefront/landings` = `100`). Включая `rezbonareznoi-instrument/volkel` (906 товаров), `torcevye-golovki/licota` (526), `latki-dlya-remonta-shin/rossvik` (388), `sverla-spiralnye-po-metallu/garwin-industrial` (268), `gidravlicheskie-gaikoverty/garwin-industrial` (171) и др.
- **Раунд 4 — Волна 2e (закрыт весь остаток «Соседей страниц входа» из `ToDo.md` §3 — 14 карточек в наличии, 56 полей):** 2 пневмошлифмашинки, 3 очистителя кузова, 2 набора головок и 7 удлинителей «Юпитер» (`round4/texts-wave2e-14.json`, `check.ts` **14/14 pass, 0 FAIL, 0 WARN**, откат `round4/rollback-wave2e-14.json`).
- **Раунд 5 (2× объём) — Волна 3d (+80 посадочных → 180 живых посадочных на `gost.by`!):** `40` `agy` + `40` `codex` (`round5/plan-landings-wave3d-80.json`), кросс-валидация всех 180 посадочных (180 уникальных пар и заголовков, 0 ошибок), залиты через `apply-landings.js` (`ok: 80, failed: 0`, `GET /api/storefront/landings` = `180`).
- **Раунд 5 (2× объём) — Волна 2f (+80 карточек первых экранов, 320 полей → 228 карточек / 912 полей всего):** 11 высокомаржинальных разделов (`domkraty`, `podemnoe-oborudovanie`, `shinomontazhnoe-oborudovanie`, `shlifovalnye-mashinki-dlya-avtomobilei`, `okrasochnye-apparaty`, `gidravlicheskie-telezhki`, `verstaki-slesarnye`, `metallicheskaya-mebel`, `svarochnye-apparaty`, `kompressory`, `pnevmaticheskie-udarnye-gaikoverty`). Вычищены упоминания конкурента «Дюкон плюс», спам-блоки про кредит/рассрочку и шаблонные title «купить в Минске». 60 `agy` + 20 `codex` (`round5/texts-wave2f-80.json`), кросс-валидация штатным `check.ts` **80/80 pass (0 FAIL, 0 WARN)**, записаны через `apply.js` (`written: 80, failed: 0`) с откатами `round5/rollback-wave2f-*.json`.

## 4. Перезамер

**2027-01-07**: `/seo-measure` (GSC + `gost.sh signals`) по 585 категориям, 413 страницам брендов, 228 карточкам, 58 статьям и 180 посадочным.
