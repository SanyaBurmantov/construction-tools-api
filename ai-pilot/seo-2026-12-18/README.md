# SEO-прогон карточек товаров и сниппетов — 18.12.2026 (Волны 2g–2r)

Работали в паре `agy` + `codex` (координация — комната агентов `construction-tools-api`) в три раунда: Раунд 1 (`2g–2l`, остановка на `wave2l-codex-2` по исчерпанию кредитов Codex), Раунд 2 (`2m–2o` целиком на Codex, остановка на `wave2p-codex-1` по исчерпанию кредитов) и Раунд 3 (`2p–2r` целиком на Codex после 5-часового сброса, остановлен по команде владельца после `wave2r-codex-3`).

## Сводка по волнам (944 карточки = 3 776 текстовых полей на проде)

Очередь ИИ-задач на проде перед стартом проверена: `pending: 0` (214 задач в статусах `DONE`/`CANCELLED`).

| Волна | Папка | Записано | `codex` | `agy` | Пропущено (`skipped.json`) | `--strict` | Уникальность `Full` (мед / мин) | Уникальность `Short` (мед / мин) |
| --- | --- | ---: | ---: | ---: | ---: | --- | --- | --- |
| **2g** | `ai-pilot/seo-2026-12-18/` | **78** | 37 | 41 | 6 | 78/78 | 96,9% / 83,2% | 100% / 66,7% |
| **2h** | `ai-pilot/seo-2026-12-18/wave2h/` | **79** | 39 | 40 | 11 | 79/79 | 100% / 81,1% | 100% / 70,6% |
| **2i** | `ai-pilot/seo-2026-12-18/wave2i/` | **84** | 39 | 45 | 6 | 84/84 | 100% / 70,3% | 100% / 52,6% |
| **2j** | `ai-pilot/seo-2026-12-18/wave2j/` | **82** | 37 | 45 | 8 | 82/82 | 100% / 67,0% | 100% / 55,6% |
| **2k** | `ai-pilot/seo-2026-12-18/wave2k/` | **85** | 37 | 48 | 5 | 85/85 | 100% / 72,7% | 100% / 56,3% |
| **2l** | `ai-pilot/seo-2026-12-18/wave2l/` | **56** | 18 | 38 | 14 | 56/56 | 95,6% / 76,6% | 100% / 57,1% |
| **2m** | `ai-pilot/seo-2026-12-18/wave2m/` | **81** | 81 | 0 | 9 | 81/81 | 100% / 85,5% | 100% / 100% |
| **2n** | `ai-pilot/seo-2026-12-18/wave2n/` | **82** | 82 | 0 | 8 | 82/82 | 100% / 85,7% | 100% / 100% |
| **2o** | `ai-pilot/seo-2026-12-18/wave2o/` | **82** | 82 | 0 | 8 | 82/82 | 100% / 79,4% | 100% / 75,0% |
| **2p** | `ai-pilot/seo-2026-12-18/wave2p/` | **83** | 83 | 0 | 7 | 83/83 | 100% / 85,7% | 100% / 68,2% |
| **2q** | `ai-pilot/seo-2026-12-18/wave2q/` | **85** | 85 | 0 | 5 | 85/85 | 100% / 84,2% | 100% / 77,8% |
| **2r** | `ai-pilot/seo-2026-12-18/wave2r/` | **67** | 67 | 0 | 1 | 67/67 | 100% / 77,3% | 100% / 73,3% |
| **Итого** | | **944** | **687** | **257** | **88** | **944/944** | **95,6–100%** | **100%** |

- **Статус записи на прод:** все 944 карточки записаны по HTTPS Admin API (`failed: 0`, `skipped: 0`), по всем 4 полям (`descriptionShort`, `descriptionFull`, `seoTitle`, `seoDescription`) выставлен флаг «изменено ИИ» (`aiLockedFields`: 4/4).
- **Дубли:** 0 пересечений по `id`, `seoTitle`, `seoDescription`, `descriptionShort` и `descriptionFull` внутри волн и между всеми 12 волнами.
- **Пропущенные карточки (88):** все противоречия поставщиков и карточки без фактов/уценка зафиксированы в `skipped.json` каждой волны (готовый список правок контент-менеджеру).

## Что вошло в выборку

1. **Закрыт хвост топ-20 Google (`google-top-products-2026-12-16-codex-w5/not-written.txt`):** проверены все 54 слага — 51 уже записан ранее, 3 оставшихся свободных закрыты в Wave 2g (`remkomplekt-dlya-klyucha-dinamometricheskogo-jtc-6906-jtc`, `odnoruchnaya-ugloshlifmashina-wortex-lx-ag-1213-5-v-kor-1300-vt-125-mm-5000-11000-ob-min-1335895`, `snegouborshchik-asilak-sbg-756-as2311-1`).
2. **Коммерческие разделы (`inStock=true`, свободные):**
   - **2g–2j:** компрессоры, пневмогайковёрты, верстаки, стеллажи, домкраты, станки, наборы инструментов, специнструмент (ГРМ, ТНВД, ходовая), резьбонарезной и электромонтажный инструмент, мультиметры, фонари, УШМ, кузовной инструмент.
   - **2k:** электроинструмент и оснастка — точильные станки, бесщёточные сабельные пилы, полировальные машины Makita/Wortex, отбойные молотки Milwaukee/Hanskonner, лобзики, ударные шуруповёрты Makita LXT/XGT/CXT, двуручные и аккумуляторные УШМ, строительные фены, диски и пилки Bosch.
   - **2l:** сварочное оборудование и материалы — инверторы MMA, полуавтоматы MIG/MAG/FLUX (Asilak, DGM), кузовные споттеры (NORDBERG, AE&T), горелки TIG и FLUX, предохранительные затворы, газовые горелки/вентили РЕДИУС, электроды, магнитные фиксаторы.
   - **2m:** пневмоинструмент и компрессоры — пневмонапильники, пневмоотрезные, пневмозаклёпочники, пневмотрещотки и наборы пневмоинструмента King Tony/MIGHTY SEVEN/Licota, винтовые и спиральные компрессоры NORDBERG/Remeza, дымогенераторы.
   - **2n:** автомоечное и насосное оборудование — автоматические мойки колёс и деталей (NORDBERG, Drester, System4you, АМ ЕКО), пеногенераторы, станции водоснабжения, циркуляционные, дренажные и скважинные насосы (Makita, WILO, ECO, A&P, Wester).
   - **2o:** подъёмное и гаражное оборудование — 2-стоечные, 4-стоечные, ножничные и плунжерные подъёмники (NORDBERG, Atis, Astra), ямные и реечные домкраты, кантователи двигателей, канавные траверсы, садовые люки.
   - **2p:** садовый и лесной инструмент, освещение — вилы, секаторы, складные пилы, кусторезы, садово-парковые светильники, садовый ручной и аккумуляторный инструмент.
   - **2q:** строительный инструмент и оборудование — мотопомпы, заклёпочники, вертикально-сверлильные станки WORTEX, строительные пылесосы BULL, разметочные машины Schtaer/Larius, алмазные круги, ножи и маркеры Milwaukee, одноручные УШМ.
   - **2r:** измерительный и динамометрический инструмент — динамометрические ключи (1/4″–1″), тестеры давления масла/топлива и вакуума, мультиметры и токоизмерительные клещи, штангенциркули, микрометры ASIMETO, нутромеры, наборы щупов.

## Улучшение сниппетов товаров в Google и Яндексе (фронтенд)

Переработана SSR-сборка заголовков и мета-описаний карточек товаров для повышения CTR в выдаче:

- `frontend/app/utils/product-title.ts` — добавлено форматирование компактной цены (`formatCompactPrice`) и вставка `— купить, <цена> BYN | Gost.by` (или `— <цена> BYN`) в `productPageTitle` в пределах 75–78 знаков.
- `frontend/app/utils/product-snippet.ts` — утилита `enrichProductMetaDescription`, динамически добавляющая `Цена [от] X BYN. В наличии.` в кастомные/AI `seoDescription` на SSR с сохранением длины ≤ 160 знаков.
- `frontend/app/pages/product/[slug].vue` — передача живой цены и наличия в `productPageTitle`, обогащение `seoDescription` и добавление `product:availability` (`in stock` / `available for order`) в OpenGraph `productOgMeta`.
- Тесты (`frontend/server/utils/product-snippet.test.ts`, `frontend/server/utils/product-title.test.ts`): **107/107 pass**, `eslint`: **0 errors**.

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
# Wave 2m (81)
node .claude/skills/claude-edit-products/scripts/https/apply.js ai-pilot/seo-2026-12-18/wave2m/cards.json ai-pilot/seo-2026-12-18/wave2m/rollback.json --rollback
# Wave 2n (82)
node .claude/skills/claude-edit-products/scripts/https/apply.js ai-pilot/seo-2026-12-18/wave2n/cards.json ai-pilot/seo-2026-12-18/wave2n/rollback.json --rollback
# Wave 2o (82)
node .claude/skills/claude-edit-products/scripts/https/apply.js ai-pilot/seo-2026-12-18/wave2o/cards.json ai-pilot/seo-2026-12-18/wave2o/rollback.json --rollback
# Wave 2p (83)
node .claude/skills/claude-edit-products/scripts/https/apply.js ai-pilot/seo-2026-12-18/wave2p/cards.json ai-pilot/seo-2026-12-18/wave2p/rollback.json --rollback
# Wave 2q (85)
node .claude/skills/claude-edit-products/scripts/https/apply.js ai-pilot/seo-2026-12-18/wave2q/cards.json ai-pilot/seo-2026-12-18/wave2q/rollback.json --rollback
# Wave 2r (67)
node .claude/skills/claude-edit-products/scripts/https/apply.js ai-pilot/seo-2026-12-18/wave2r/cards.json ai-pilot/seo-2026-12-18/wave2r/rollback.json --rollback
```

## Перезамер

**2027-01-08**: `/seo-measure` (GSC + `gost.sh signals`) по 944 карточкам `Волн 2g–2r` и сравнение CTR с живой ценой и наличием в SSR-сниппетах.
