# Нормализация 50 карточек (core-каталог, волна B) — 2026-12-17

Выборка: `export.js core` (`seed: 2026-12-17-b` + 8 запасных `2026-12-17-b-spare`) — свободные опубликованные карточки в наличии из ядра каталога (≤ 3 на категорию, 0 пересечений с первой партией `random-card-normalize-2026-12-17`). Очередь ИИ-задач на проде пуста.

## Итоги

- **Записано:** 50 карточек (`final.json`), все 4 текстовых поля (`descriptionShort`, `descriptionFull`, `seoTitle`, `seoDescription`) + флаг «изменено ИИ» (`aiLockedFields`).
- **Проверка `check.ts --brief`:** **50/50 pass** (0 fail, 0 дублей внутри партии).
- **Уникальность против текста поставщика:**
  - `descriptionFull`: медиана **100%**, минимум **65,9%** (порог 50%);
  - `descriptionShort`: медиана **100%**, минимум **72,2%**.

## Пропущенные карточки (4, `skipped.json`)

1. `remkomplekt-king-tony-34323-2dk1-dlya-dinamometricheskogo-klyucha-34323-2a` — нет описания и состава ремкомплекта.
2. `lenta-svetodiodnaya-pls-5050-30-7-2-vt-m-360-450-lm-m-6500k-ip65-12v-zelenyi-5m-v-up-jazzway-327590` — прямое противоречие в названии (`6500К` холодный белый и «зелёный» одновременно).
3. `nabor-manometrov-i-adapterov-dlya-sinhronizacii-karbyuratora-jbc-919g2` — противоречие комплектации (`23пр` в названии против 32 предметов в описании поставщика).
4. `bur-po-betonu-p-i-t-amas01-1045` — отсутствуют диаметр и тип хвостовика (SDS-plus/SDS-max), описания пустые.

## Оставленные WARN (10 — проверены, все корректны)

- `kartridzh-dlya-udaleniya-zheleza-10-standart-av-engineering-ave122g1010a1` (`Big`) — разграничение форматов колб Slim Line 10" vs Big Blue.
- `golovka-27mm-12gr-1-2-f-54927` (`6`) — совместимость 12-гранного профиля с 12- и 6-гранным крепежом.
- `golovka-torcevaya-standartnaya-shestigrannaya-1-2-8-mm-affix-af00040008` (`4`) — пояснение выбора 8 мм под `1/2"` против привычного `1/4"`.
- `kabel-vitaya-para-f-utp-cat5e-4h2h24awg-0-51mm-305m-cca-vnutr-pvh-yupiter-jp3012` (`PoE`) — предупреждение об ограничениях CCA-жил на длинных трассах PoE.
- `nasadka-rozhkovaya-jtc-514121-dlya-dinamometricheskogo-klyucha-jtc-6835-21-mm-14h18-mm` (`9`) — сверка гнезда `14×18 мм` против `9×12 мм`.
- `nabor-golovok-s-treshchotkoi-i-udlinitelem-12pr-1-2-6gr-8-10-12-15-17-19-21-24mm-v-plast-4` (`11`) — честное указание пропусков в размерном ряду (11, 16, 18, 22 мм).
- `s11s22130-golovka-torcevaya-glubokaya-12-grannaya1-4-dr-13-mm` (`8`) — соответствие гайки 13 мм резьбе М8.
- `klyuch-g-obraznyi-torx-t40-jcb-76640` (`Tamper`) — отличие обычного TORX T40 от антивандального Tamper Resistant.
- `otvertki-v-komplekte-s-bitami-nabor-61pr` (`Torx`) — латинское написание `Torx` вместо «Торкс».
- `akkum-cirkulyarnaya-pila-wortex-ccs-1814-v-chem-all1-xlt-set-besshchet-18-v-do-45-mm-1h4-a-ch-z-u-0329269` (`OSB`) — пример листового материала при раскрое по дереву.

## Исправленные/отсеянные артефакты поставщиков

- `Bosch S 1213 AWP (2.608.635.528)`: по каталогу `bosch-professional.com` подтверждено назначение (волнообразная кромка без зубьев для резки мягких утеплителей — минваты и стекловаты, не для дерева/металла).
- `JBC-TAP4x0,7`: убрано ошибочное утверждение «мелкий шаг» (0,7 мм — основной шаг для М4).
- `GARAGE LM-02`: убрана опечатка «Диаметр шланга: 1/4 мм»; `Forsage F-54927`: убран шаблон «Стандартная / глубокая (нужное указать)».
- Отсеяны мусорные поля «Размеры ключей, мм: 110» (JTC, Licota), «Гарантия: 2000 лет» (МАСТАК), битые/упаковочные габариты у розеток BYLECTRICA (`РС16-0636`, `РС16-525гр`).

## Три карточки для просмотра на витрине

- `https://gost.by/product/verstak-slf-181-37-2-1fr`
- `https://gost.by/product/licota-paw-04048-gaikovert-pnevmaticheskii-udarnyi-1-2-1085-nm-113-kgm-kompozitnyi`
- `https://gost.by/product/akkum-cirkulyarnaya-pila-wortex-ccs-1814-v-chem-all1-xlt-set-besshchet-18-v-do-45-mm-1h4-a-ch-z-u-0329269`

## Откат

```sh
node .claude/skills/claude-edit-products/scripts/https/apply.js \
  ai-pilot/random-card-normalize-2026-12-17-b/cards.json \
  ai-pilot/random-card-normalize-2026-12-17-b/rollback.json --rollback
```
