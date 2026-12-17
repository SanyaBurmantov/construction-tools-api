# Нормализация 50 карточек (core-каталог) — 2026-12-17

Выборка: `export.js core 55 2026-12-17` — свободные опубликованные карточки в наличии из ядра каталога (≤ 3 на категорию, без уже переписанных/закреплённых). Очередь ИИ-задач на проде перед записью пуста (`0` pending/running из 216).

## Итоги

- **Записано:** 50 карточек (`final.json`), все 4 текстовых поля (`descriptionShort`, `descriptionFull`, `seoTitle`, `seoDescription`) + флаг «изменено ИИ» (`aiLockedFields`).
- **Проверка `check.ts --brief`:** **50/50 pass** (0 fail, 0 дублей внутри партии).
- **Уникальность против текста поставщика:**
  - `descriptionFull`: медиана **96,5%**, минимум **73,2%** (порог 50%);
  - `descriptionShort`: медиана **100%**, минимум **80%**.

## Пропущенные карточки (3, `skipped.json`)

1. `kolco-rezinovoe` («Кольцо резиновое», SKU `PL-2900-245`) — отсутствуют бренд, фото, описание, размеры, материал резины и модель оборудования.
2. `vstavka-k-pnevmostepleru-f18-35mc` («Вставка к пневмостеплеру F18/35MC», SKU `FB2902`) — нет бренда, фото, описания, размеров и назначения детали.
3. `press-gidravlicheskii-s-manometrom-napolnyi-forsage-f-30002-30t` («Пресс гидравлический… Forsage F-30002 (30т)») — прямое противоречие в данных поставщика (ход штока 1500 мм при максимальной высоте 975 мм).

## Оставленные WARN (6 — проверены, все — общие знания о типе инструмента)

- `akkum-drel-shurupovert-makita-cxt-df-333-dwye-v-chem-nabor-bit-df333dyx14`: «число 18» — сравнение 12 В модели с классом 18 В инструмента.
- `golovka-udarnaya-glubokaya-36mm-12gr-1-2-f-4488536`: «число 6» — сравнение 12-гранного и 6-гранного профиля крепежа.
- `licota-alh-a6355s-vorotok-g-obraznyi-3-4-355-mm-cr-mo-usilennyi`: «число 1» — упоминание смежных квадратов `1/2"` и `1"` при выборе привода `3/4"`.
- `krug-lepestkovyi-torcevoi-125h22mm-p120-melkii-shag-f-fd5120h`: «число 40» — сравнение тонкого зерна P120 с обдирочными кругами `P40–P60`.
- `shestigrannik-g-obraznyi-5-32-dyuimovyi-king-tony-112505s`: «число 4» — сопоставление дюймового `5/32"` с ближайшим метрическим `4 мм`.
- `nabor-dlya-obsluzhivaniya-posadochnyh-mest-dizelnyh-forsunok-toptul-jgai0704`: «Common» — общепринятое написание `Common Rail` вместо «Коммон-рейл».

## Исправленные/отсеянные артефакты поставщиков

- Отсеяна мусорная характеристика «Размеры ключей, мм: 110» (Licota/JTC), «Гарантия: 2000 лет» (МАСТАК/King Tony), битые габариты у выключателей BYLECTRICA (`530,2 мм`, `970,3×470,3 мм`) и бухты рукава СЗРТ (`30×30×10 см`), упаковочная длина коронки Bosch 75 мм (`110 мм`).
- У круга Forsage `F-FD5120H` исключено противоречие абразива (в тексте поставщика одновременно «алюминиевый» и «циркониевый» электрокорунд).
- У отрезного диска `Thorvik ACD23030` убрано ошибочное упоминание шлифования — только резка торцевой кромкой.
- У набора `TOPTUL JGAI0704` исправлены опечатки `Ranult` → `Renault` и `М BENZ` → `Mercedes-Benz`.

## Три карточки для просмотра на витрине

- `https://gost.by/product/kraskopult-pnevmaticheskii-sagola-3300-gto-new-hvlp`
- `https://gost.by/product/akkum-drel-shurupovert-makita-cxt-df-333-dwye-v-chem-nabor-bit-df333dyx14`
- `https://gost.by/product/uglovaya-shlifmashina-dewalt-dwe4237-qs`

## Откат

```sh
node .claude/skills/claude-edit-products/scripts/https/apply.js \
  ai-pilot/random-card-normalize-2026-12-17/cards.json \
  ai-pilot/random-card-normalize-2026-12-17/rollback.json --rollback
```
