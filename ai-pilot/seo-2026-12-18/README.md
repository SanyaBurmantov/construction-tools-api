# SEO-прогон карточек товаров и сниппетов — 18.12.2026 (Волны 2g–2l)

Работали в паре: `agy` + `codex` (координация — комната агентов `construction-tools-api`) до полного исчерпания кредитов workspace Codex (`wave2l-codex-2` остановилась на `Your workspace is out of credits`).

## Сводка по волнам (464 карточки = 1 856 текстовых полей на проде)

Очередь ИИ-задач на проде перед стартом проверена: `pending: 0` (214 задач в статусах `DONE`/`CANCELLED`).

| Волна | Папка | Записано | `codex` | `agy` | Пропущено (`skipped.json`) | `--strict` | Уникальность `Full` (мед / мин) | Уникальность `Short` (мед / мин) |
| --- | --- | ---: | ---: | ---: | ---: | --- | --- | --- |
| **2g** | `ai-pilot/seo-2026-12-18/` | **78** | 37 | 41 | 6 | 78/78 | 96,9% / 83,2% | 100% / 66,7% |
| **2h** | `ai-pilot/seo-2026-12-18/wave2h/` | **79** | 39 | 40 | 11 | 79/79 | 100% / 81,1% | 100% / 70,6% |
| **2i** | `ai-pilot/seo-2026-12-18/wave2i/` | **84** | 39 | 45 | 6 | 84/84 | 100% / 70,3% | 100% / 52,6% |
| **2j** | `ai-pilot/seo-2026-12-18/wave2j/` | **82** | 37 | 45 | 8 | 82/82 | 100% / 67,0% | 100% / 55,6% |
| **2k** | `ai-pilot/seo-2026-12-18/wave2k/` | **85** | 37 | 48 | 5 | 85/85 | 100% / 72,7% | 100% / 56,3% |
| **2l** | `ai-pilot/seo-2026-12-18/wave2l/` | **56** | 18 | 38 | 14 | 56/56 | 95,6% / 76,6% | 100% / 57,1% |
| **Итого** | | **464** | **207** | **257** | **50** | **464/464** | **95,6–100%** | **100%** |

- **Статус записи на прод:** все 464 карточки записаны по HTTPS Admin API (`failed: 0`, `skipped: 0`), по всем 4 полям (`descriptionShort`, `descriptionFull`, `seoTitle`, `seoDescription`) выставлен флаг «изменено ИИ» (`aiLockedFields`: 4/4).
- **Дубли:** 0 пересечений по `id`, `seoTitle`, `seoDescription`, `descriptionShort` и `descriptionFull` внутри волн и между всеми 6 волнами.
- **Пропущенные карточки (50):** все противоречия поставщиков и карточки без фактов/уценка зафиксированы в `skipped.json` каждой волны (для последующей чистки контент-менеджером).

## Что вошло в выборку

1. **Закрыт хвост топ-20 Google (`google-top-products-2026-12-16-codex-w5/not-written.txt`):** проверены все 54 слага — 51 уже записан в предыдущих прогонах, 3 оставшихся свободных закрыты в Wave 2g (`remkomplekt-dlya-klyucha-dinamometricheskogo-jtc-6906-jtc`, `odnoruchnaya-ugloshlifmashina-wortex-lx-ag-1213-5-v-kor-1300-vt-125-mm-5000-11000-ob-min-1335895`, `snegouborshchik-asilak-sbg-756-as2311-1`).
2. **Коммерческие разделы (`inStock=true`, свободные):**
   - **2g–2j:** компрессоры, пневмогайковёрты, верстаки, стеллажи, домкраты, станки, наборы инструментов, специнструмент (ГРМ, ТНВД, ходовая), резьбонарезной и электромонтажный инструмент, мультиметры, фонари, УШМ, инструмент для кузовного ремонта.
   - **2k:** электроинструмент и оснастка — точильные станки, бесщёточные сабельные пилы, полировальные машины Makita/Wortex, отбойные молотки Milwaukee/Hanskonner, лобзики, ударные шуруповёрты Makita LXT/XGT/CXT, двуручные и аккумуляторные УШМ, строительные фены, диски и пилки Bosch.
   - **2l:** сварочное оборудование и материалы — инверторы MMA, полуавтоматы MIG/MAG/FLUX (Asilak, DGM), кузовные споттеры (NORDBERG, AE&T), аргонодуговые горелки TIG и горелки FLUX, предохранительные затворы, газовые горелки/вентили РЕДИУС, электроды (АНО-4, ЛБ-52У, МК-46.00, вольфрам WL-15), магнитные фиксаторы.

## Улучшение сниппетов товаров в Google и Яндексе (фронтенд, требует деплоя)

Дополнительно переработана SSR-сборка заголовков и мета-описаний карточек товаров для повышения кликабельности (CTR) в выдаче:

- `frontend/app/utils/product-title.ts` — добавлено форматирование компактной цены (`formatCompactPrice`) и вставка `— купить, <цена> BYN | Gost.by` (или `— <цена> BYN`) в `productPageTitle` при сохранении лимита длины (75–78 знаков); полная обратная совместимость при вызове без `offer`.
- `frontend/app/utils/product-snippet.ts` — новая утилита `enrichProductMetaDescription`, динамически добавляющая `Цена [от] X BYN. В наличии.` в кастомные/AI `seoDescription` на SSR с сохранением длины ≤ 160 знаков.
- `frontend/app/pages/product/[slug].vue` — передача живой цены и наличия в `productPageTitle`, обогащение `seoDescription` и добавление `product:availability` (`in stock` / `available for order`) в OpenGraph `productOgMeta`.
- `frontend/server/utils/product-snippet.test.ts` и `frontend/server/utils/product-title.test.ts` — тесты (`cd frontend && npm test`: **107/107 pass**, `npx eslint`: **0 errors**).
- Политика возврата `hasMerchantReturnPolicy` в JSON-LD осознанно **не добавлена**, так как на странице `garantiya.vue` возврат надлежащего товара для B2B возможен только по согласованию с менеджером.

## Откат по волнам

Для отката любой волны (вернёт тексты поставщика и снимет флаг ИИ):

```sh
# Wave 2g (78)
node .claude/skills/claude-edit-products/scripts/https/apply.js ai-pilot/seo-2026-12-18/cards.json ai-pilot/seo-2026-12-18/rollback.json --rollback
# Wave 2h (79)
node .claude/skills/claude-edit-products/scripts/https/apply.js ai-pilot/seo-2026-12-18/wave2h/cards.json ai-pilot/seo-2026-12-18/wave2h/rollback.json --rollback
# Wave 2i (84)
node .claude/skills/claude-edit-products/scripts/https/apply.js ai-pilot/seo-2026-12-18/wave2i/cards.json ai-pilot/seo-2026-12-18/wave2i/rollback.json --rollback
# Wave 2j (82)
node .claude/skills/claude-edit-products/scripts/https/apply.js ai-pilot/seo-2026-12-18/wave2j/cards.json ai-pilot/seo-2026-12-18/wave2j/rollback.json --rollback
# Wave 2k (85)
node .claude/skills/claude-edit-products/scripts/https/apply.js ai-pilot/seo-2026-12-18/wave2k/cards.json ai-pilot/seo-2026-12-18/wave2k/rollback.json --rollback
# Wave 2l (56)
node .claude/skills/claude-edit-products/scripts/https/apply.js ai-pilot/seo-2026-12-18/wave2l/cards.json ai-pilot/seo-2026-12-18/wave2l/rollback.json --rollback
```

## Перезамер

**2027-01-08**: `/seo-measure` (GSC + `gost.sh signals`) по 464 карточкам `Волн 2g–2l` и сравнение CTR после деплоя фронтовых правок сниппетов (цена + наличие в `<title>` и `<meta name="description">`).
