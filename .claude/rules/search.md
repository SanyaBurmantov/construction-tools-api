---
paths:
  - "backend/src/products/search*"
  - "backend/src/products/gost-din*"
  - "backend/src/search-log/**"
  - "frontend/app/composables/useSearchLog.ts"
  - "frontend/app/pages/search.vue"
  - "frontend/app/pages/admin/search.vue"
---

# Search

Russian full-text search beside trigrams, synonyms, the search journal.

- **Search understands Russian word forms** (`products/search-fts.ts`, 04.11).
  `rankedMatchIds` has a full-text `UNION` branch beside the trigram ones:
  every word of the term must match in some form (`russian` Snowball
  config, prefix per word, AND), so «компрессоры» (0 → 678), «пилы
  циркулярные» (0 → 73), «ключи гаечные» (1 → 455) find products. The
  document is an **expression** (name + sku + model, first two words of
  the name weighted A — the product's kind ranks first), indexed by
  `Product_search_fts_idx`; the planner uses it only while
  `FTS_DOCUMENT_SQL` is byte-identical to the migration (tested) — change
  it only together with a new index. `SEARCH_SYNONYMS` holds trade words
  and fleeting-vowel stems (болгарка/УШМ, диск/круг, уровень/уровни); add
  a group when /admin/search shows people missing one. Only letters and
  digits reach `to_tsquery`, so a term is never a syntax error.

- **An article typed with other separators is found** (17.12): for a
  code-like term `normalizeCode()` drops spaces, `-`, `/` and `.`, and the
  query compares it with the same expression over `sku` and `model` —
  «HR 2470», «HR-2470» and «HR2470» are one code. Rank 92: under an exact
  article (100) and model (95), above every prefix. The expression in
  `products.service.ts` must stay identical to the one in the indexes
  `Product_sku_normalized_idx` / `Product_model_normalized_idx` (migration
  `20261217195000_product_normalized_codes`), or each search is a full scan.

- **ГОСТ на крепёж ищется как DIN** (`products/gost-din.ts`, 24.12). The
  suppliers name fasteners by DIN, buyers type ГОСТ: «шайба гост 11371-78»
  gave 0, «гост 5915» 300 strangers through the fuzzy branch. `gostToDinTerms`
  adds the DIN wording as extra full-text queries (7798 → 933 and 931) and
  reads the old designation («С.12.38» → М12); for such a term the fuzzy
  branch is off — a neighbouring standard number is a different part. The map
  is the one published in `content/articles/sootvetstvie-gost-din-iso-krepezh.md`:
  change both together.

- **A forgotten keyboard layout is retried** (`common/utils/keyboard-layout.ts`,
  24.12): «jndthnrf» → «отвертка». Only after the term itself found nothing, so
  a Latin brand or model is never reinterpreted.

- **Search journal** (`search-log/`, `SearchEvent`, `/admin/search` «Поиск»).
  The browser reports each search it showed (`POST /search/events`,
  `useSearchLog()`: the catalogue's first page with its result count) and each
  product picked from results (catalogue card/row link or header dropdown,
  with its position). Sent from the client on purpose — script-less crawlers
  stay out, and a page served from Nitro's cache still counts. Terms are
  normalised (lower case, ё→е, spaces, ≤120); no account, the IP only as the
  reviews' salted hash, used to count the same search from the same visitor
  within 10 min once. The report: totals, «ничего не найдено» (what the
  catalogue is missing), frequent searches with click rate, latest events.
  `SEARCH_LOG_TTL_DAYS` (365), purged nightly by the worker. It is the input
  for the next search work (vectors only if the zero-result list turns out to
  be «смысловые» queries).

- **Размер — одно слово** (24.12): «8,5» и «8.5» ищутся как `8.5` или `8 <-> 5`,
  а не как «8» и «5» по отдельности; число ищется и со знаком минус, потому что
  Postgres читает «ER32-10» как `er32` и `-10`. «Кобальт» — синоним Р6М5К5.

- **Порядок выдачи — по товару и размеру** (`products/search-rank.ts`, 30.12;
  чистый модуль, тесты на настоящих названиях). SQL находит кандидатов и даёт
  балл за слова, `rankByFit` читает название: первое существительное — это сам
  товар («Сверло», а не «бур (сверло)» и не «Патрон для дрели»), число — то
  самое («3 т» — не 30 т и не 3 м). Балл от 50 (`ALL_WORDS_SCORE`) значит
  «нашлись все слова», ниже — только похожее: оно и чужие размеры выбрасываются,
  как только хороших ответов хотя бы три. «болт м12х60 8.8» давал 542 товара,
  стало 4. Нечёткий балл не должен доходить до 50.
- **Размер ищется внутри названия** (`splitSizes`): для полнотекстового поиска
  «CNMG120408-BR» и «М8х10х100» — одно слово, и «пластина cnmg 120408» находила
  крепёжные пластины. `normalizeSizes` убирает единицы («8 мм» в названии
  бывает «8.0мм») и склеивает «м12 60» в «м12х60». Ничего не нашлось по всем
  словам — ищем «товар + размер» (`withoutDetails`).
- **Слова покупателя** — `BUYER_WORDS` (в одну сторону: «наждачка» → бумага и
  шлифлисты) и `SEARCH_SYNONYMS` (лерка/плашка, нержав/нерж, марки по-русски).
- **Менять поиск — только с прогоном по каталогу**: весь каталог с ценами лежит
  в `https://gost.by/api/price-list.xlsx`; грузится в PGlite с `pg_trgm`, и на нём
  запускается настоящий `rankedMatchIds` на 40–80 запросах из журнала.
