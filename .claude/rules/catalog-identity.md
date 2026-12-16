---
paths:
  - "backend/src/parser/**"
  - "backend/src/offers/**"
  - "backend/src/categories/**"
  - "backend/src/brands/**"
  - "backend/src/products/**"
  - "backend/prisma/schema.prisma"
---

# Catalogue data: identity, offers, merges

Product identity is the supplier offer, category identity is pathKey, one product — many offers, who owns a card, merges and splits.

- **Data model**: products are stored in two layers — `Product` (normalized
  storefront card) and `SourceProduct` (raw supplier snapshot, identity
  `@@unique([sourceId, url])`). See `parsing.md`.

- **Product identity is the supplier offer, not `Product.slug`.** Parsers must
  save through `ProductIdentityService.save()` (`parser/product-identity.service.ts`),
  which resolves the product via `SourceProduct(sourceId, url)` and only mints a
  slug for genuinely new products (`-2`, `-3`… when the pretty one is taken).
  The old `product.upsert({ where: { slug } })` had two failure modes seen in
  production: two items whose names slugify the same **silently overwrote each
  other** (queue said DONE, catalogue gained nothing), and — because a nested
  `images: { create }` stops Prisma using `INSERT … ON CONFLICT` — two workers in
  one batch raced and the loser threw `Unique constraint failed … (slug)`. The
  same service wraps the `Brand` and `Specification` upserts, which raced for the
  same reason. Anything creating products from a parse goes through it.
  `upsertBrand()` also refuses values that are not brands (`parser/brand-name.ts`:
  «запчасти…», «без товарного знака», «Измерители», «-»…) — the product gets
  no brand — including measurements and bare numbers («420 литров/мин»: dukon's
  compressors became brands because `findSpecValue(…, 'производитель')`
  matched «Производительность»; dukon now matches the spec *name*,
  `findBrandSpec`). `BrandCleanupService` removes such rows imported earlier
  (on boot, nightly at 04:17 and `POST /admin/parser/clean-brands`); brand identity is the slug, so case
  variants are already one row. A brand an admin **merged** away leaves a
  `BrandAlias(slug → survivor)` that `upsertBrand()` resolves first, or the
  next parse recreated it and pulled its products back.
  **Admin corrections survive the re-parse**: every parser-owned field an admin
  edits (`name`, `categoryId`, `brandId`, descriptions, SEO, sku/model/barcode)
  joins `Product.lockedFields`, which `save()` skips exactly like
  `aiLockedFields` — only a field whose value actually **changed**: the
  product form sends every field on every save, and «sent» used to lock the
  whole card against the supplier the first time someone fixed a price. "Удалить" in the admin **archives** the product
  (`ARCHIVED`, `statusSource: ADMIN`): a hard delete cascaded away customer
  reviews and price history, and the next parse recreated the product anyway.
  A new product and a stub of its `SourceProduct` are created in one
  transaction, so a parse that fails later cannot leave an orphan that the
  retry duplicates as `slug-2`.

- **A product with offers from several suppliers has one owner.**
  `ProductIdentityService.forExistingProduct()`: the oldest offer
  (`SourceProduct.createdAt`, then `id`) rewrites the card; the others only
  fill empty fields, and move the category only out of the hidden fallback —
  otherwise each parser wrote its own name, texts, photos, brand and category
  every day and the card flipped between suppliers. Stock/price are per offer
  as before. Specs are saved under the product's **actual** category
  (`saveSpecifications` reads it), not the supplier's breadcrumb one — a
  locked or owner-kept category used to lose its facets. **A move leaves no
  second copy**: `Specification` is per category, so after a move the old
  category's rows stayed beside the new ones and the page listed «Бренд»,
  «Вес», «Код» twice, the old copy sometimes stale (2068 products,
  2026-11-12). `foldMovedSpecifications()` runs after every
  `saveSpecifications` and nightly in the normalizer (before the spec pass):
  a left-behind row with a twin in the current category (key or canonical
  key) is deleted, one without is moved over (`moved-specs.db.spec.ts`). And when a supplier
  changes what identifies a product (article, short model suffix, SOLO/SET,
  sizes, pack) while our name is locked, the product gets
  `supplierNameChange` and shows in the data-quality panel («Поставщик
  переименовал») until an admin saves it (`parser/name-drift.ts`).

- **Category identity is `Category.pathKey`, not `slug`.** `pathKey` is the full
  slug chain (`aksessuary/avtolampy/narva`); `slug` is only the public URL.
  Parsers must build the tree through `CategoryTreeService.upsertBranch()`
  (`parser/categories/`), never with `category.upsert({ where: { slug } })` —
  that keyed on the leaf name, so every branch ending in "Прочее" collapsed into
  one category and the first branch to parse won the parent. The slug still
  prefers the bare leaf (existing URLs don't move) and only falls back to
  `parent-leaf` → full chain → numbered when another branch already holds it.
  Anything that re-parents, re-slugs or merges a category must go through
  `categories/category-path-alias.ts` (`rekeyCategory`, `moveCategoryAliases`):
  the new `pathKey` is written and the **old one is kept in
  `CategoryPathAlias`**, which `upsertBranch()` checks first — the supplier
  still spells the old breadcrumb chain, and without the alias the next parse
  recreated the branch at its old position and pulled its products back (the
  root cause of the «Двигатель» duplicates). An alias hit is never "repaired"
  back to the supplier's parent.
  **Same-named siblings are one category.** The nightly root merge re-keys moved
  children, so the parser kept re-creating the supplier branch and the next
  merge parked it beside the canonical one — prod grew six «Двигатель» under one
  parent (`…-dvigatel-2` … `-6`). Two guards now: `upsertBranch()` reuses an
  existing same-named child of the parent (at the root, after resolving the
  `taxonomy.ts` synonym) before creating anything, and `merge()` is **deep** —
  a child the target already has by name is merged into it, not re-parented.
  What was already duplicated is listed at `GET /admin/categories/duplicates`
  and folded per group (`POST …/duplicates/merge`, «Дубли» view in
  `/admin/categories`) — and, since the owner asked for it, **every night**
  by `CategoryDuplicatesCron` (04:47, ≤100 groups, same deep merge with
  aliases and 301s; a group whose copies differ in visibility is left for an
  admin). Not every `-N` slug is a duplicate: «DIN 7981» is a standard's
  number. **A merge keeps the clean address**: the duplicates' survivor is
  the biggest subtree, often the parser-filled `…-2` copy, so `mergeInto`
  gives a survivor that is a numbered copy of the merged category
  (`isNumberedCopyOf`) the clean slug and leaves the `-2` as a redirect —
  eight roots (Электроинструмент, Сантехника…) had ended up on `-2` with the
  clean slug redirecting to them (fixed by hand 2026-11-05).
  The parsers' fallback «Неразобранные товары поставщиков»
  (`FALLBACK_CATEGORY_SLUG`) is created `isVisible: false`, so it is in no
  storefront listing; its URL and its products' URLs still work.
  **It empties itself every night** (2026-12-14,
  `products/fallback-placement.ts` + `catalog-normalizer/fallback-placement.service.ts`,
  a step of the nightly normalizer after the category-fit repair): 671
  products sat there, 73 added in December, and only an admin moved them. Each
  goes to the category its closest **published** namesakes live in — ten
  nearest by trigram `similarity` (`%`, `Product_name_idx`, ≥ 0.3); only a
  neighbour of the same kind votes (head noun, `offers/item-kind.ts`); the
  winner needs ≥ 3 votes and ≥ 70 % of them. Two guards from the measurement
  on all 671 against the 124 752 published names (265 placed, the rest stay
  hidden): a name of under three words («Прокладка (к-т)», «Втулка Б» voted
  with spare parts into «Гайковерты») is left alone, and a category naming a
  square-drive size the product does not have («Вороток 3/4''» → «1/2"
  Воротки») is refused. ≤ 300 moves a night, `lockedFields: categoryId`
  skipped. **The fallback never overrides a real category on re-parse**
  (`forExistingProduct`): the supplier still files the item nowhere, and
  without the guard every parse would hide it again until the next night.

- **A product goes where its own name says, not where the supplier filed it**
  (2026-12-04, `products/category-fit.ts` + `parser/categories/product-category-fit.service.ts`).
  We import every supplier category, so a wrong breadcrumb is not filtered —
  it is visible in the shop: tools.by returned «Садовая техника … /
  Подметальные машины» for a WORTEX lawnmower and «… / Опрыскиватели
  аккумуляторные» for a MAKITA cordless hedge trimmer, and 100 «уцененный»
  cards sat in 36 categories, 18 of them unrelated. The rule compares the
  **kinds** a category name claims («Секаторы, кусторезы, ножницы, ножи» names
  four, «Оснастка к электроинструменту» none we can judge by) with the
  product's own head noun (`offers/item-kind.ts`), and is deliberately
  one-sided: it moves a product only into a **sibling** of the supplier's
  category whose name holds the title's own head noun (a synonym is enough to
  leave a product alone, never to move it), and a title that repeats a
  distinctive word of its category («Пассатижи переставные» in «Клещи
  переставные», «Мойка высокого давления» in «Аппараты высокого давления»)
  corroborates the breadcrumb — a power-source word («аккумуляторный»,
  «электрический») does not. A misfit with nowhere better to go stays and is
  only counted. Measured on 2 146 real cards of 80 categories before it
  shipped: 11 moves, no wrong one; the first draft moved 103 and several were
  wrong (that is what the two guards are for). It runs **inside
  `ProductIdentityService.save()`** — that is the fix for the cause, so a
  re-parse of the same breadcrumb keeps the product in place without locking
  the field (an admin's own move still wins through `lockedFields`) — and
  again over the stored catalogue in `ProductCategoryRepairService`, a step of
  the nightly normalizer (once per `CATEGORY_FIT_RULE_VERSION`, resumable
  cursor, ≤300 moves a night, `lockedFields: categoryId` skipped) — every
  source does re-parse (th-tool.by through its Belarusian proxy, owner
  2026-12-05), but a full cycle is the 5–7 day queue, and a delisted offer is
  never parsed again. It runs before `foldMovedSpecifications`, so a moved
  product's characteristics follow it the same night.

- **Parallel sections are merged from a written list**
  (`parser/categories/taxonomy-merges.ts`, 2026-12-04). `taxonomy.ts` unifies
  roots by synonym and `CategoryDuplicatesCron` folds same-named siblings;
  neither sees two suppliers describing one department in different words in
  different places — «Торцевые головки» (4 324) beside «Головки торцовые»
  (3 307 in 20 subcategories), «Съёмники» in four places, bottle and trolley
  jacks twice, multimeters twice, «Отвёртки» three times. Two pages competed
  for one query with half the range each. The list is **38** judgement calls
  with the prod counts and the reason for each survivor (the searched name, the
  cleaner URL, the better home in the tree, then size) — 21 from 2026-12-04 and
  17 more on 2026-12-05, found by grouping the whole tree by name (69 pairs of
  ≥40 products): fittings 710+291, tool trolleys in three departments, calipers
  in four places, compressors in three, hammers, ratchets, breaker bars,
  ladders, extractors, blow guns, rotary hammers. **A name alone never decides
  a merge**: «Гайковерты» (1 075), «Трещотки» (184) and «Дрели» (133) under
  «Запчасти для пневмоинструмента» are spare parts for those tools, not the
  tools, and «1/2"» under «Биты» is not the «1/2"» under «Головки» — those
  stayed apart. `taxonomyMergeProblems()` `taxonomyMergeProblems()`
  refuses a list that merges a branch into its own subtree, repeats a source or
  chains two rules, and the spec runs it. `CategoryNormalizerService.mergeParallelSections()`
  applies them nightly through `CategoryMergeService.merge()`, after the root
  merges and before the pruning. It is idempotent for the only reason that
  matters: the merge leaves the old `pathKey` as a `CategoryPathAlias`, so the
  next parse of the supplier's own breadcrumb lands in the survivor instead of
  rebuilding the branch.
  **Three more on 2026-12-06**, found while writing the category texts — the
  same department in the car-accessories tree and in the household one:
  padlocks («Дача / Разное / Замки» 43 → «Хозтовары / Замки, защёлки / Замки
  навесные» 46), insulating tape (36 → the core «Изолента, скотч, ленты» 31)
  and «Хомут ленточный» (35 nylon cable ties → «Крепеж / Хомуты /
  Хомут-стяжка» 92, which is what they are called). Applied by hand the same
  day with `POST /admin/categories/:id/merge` and then written into the list:
  the rules are silent from then on (the source `pathKey` is an alias and the
  nightly pass skips it) and exist as the record of the call. **A merged
  survivor's text must be rewritten**, not left as it was: it now covers both
  ranges, and the merged category's own text is deleted with it.
  **Two more the same evening**: worm clamps were in three places — 79 in the
  car-accessories tree, 22 as «Хомуты ленточные» under «Материалы расходные»
  and 46 in «Крепеж / Хомуты» (147 together now) — while «Хомут червячный
  DIN 3017» under «Нержавеющий крепеж» stays apart, because a standard plus a
  material is a department of its own. What a merge cannot fix is a section
  the target has no twin for: «Скотч» (16) was **re-parented** from
  «Аксессуары / Запчасти, крепёж» into «Хозтовары / Изолента, скотч, ленты»
  (its parent's own name says «скотч») and re-slugged `skotch` — merging a
  child into its parent is refused by `taxonomyMergeProblems()`, and rightly.
  Two bicycle locks that had come in with the padlocks moved by hand
  (`PATCH /admin/products/:id` `categoryId`, which locks the field) into the
  «Замки велосипедные» next door, and both texts were rewritten to match.

- **Power-tool accessories live in «Оснастка», sorted by a written list**
  (2026-12-09, owner: «сверла, буры, зенкеры — это разве не оснастка?»).
  One supplier filed ~2 000 accessories under «Электроинструмент» beside the
  machines: «Шлифовальная оснастка» (117), «Аксессуары и запчасти для
  электроинструмента» (254) and a flat heap «Сверла, буры, зенкеры,
  расходники» (1 662, 1 107 Milwaukee) — the advertised «Оснастка» page
  lacked all of it. The first two are merges in `taxonomy-merges.ts`; the
  heap has no twin, so it is merged into «Оснастка / Принадлежности» and
  `products/accessory-routes.ts` sends each product on by what its name
  **starts** with (drills by shank and material, hole saws by kind, discs by
  diameter, bits, sockets, blades, chisels…): 1 582 of 1 927 real names
  routed, the rest (thread dies, drain cables, covers, 300–400 mm cut-off
  discs for chop saws) stay. It runs first in
  `ProductCategoryFitService.verdictFor` — at parse and in the nightly repair
  (`CATEGORY_FIT_RULE_VERSION` 2) — and only for products **directly** in
  the heap or in «Принадлежности». A route's target missing on prod is
  logged once (`Accessory route target … does not exist`) and moves nothing.
  The pathKeys were derived from the names (SSH was refused that day), not
  read off prod: check the normalizer log after the first night. A
  `pathKey` is the chain of `generateSlug(name)` at creation — the URL slug
  may carry a parent prefix (`elektroinstrument-perforatory`), the key does
  not; only a category renamed since keeps an older key.
  **The same day, the rest of «Электроинструмент»** (all 5 467 products
  checked): whole sections merged — drill chucks (50) into «Патроны
  сверлильные», work lights (199) into «Электротехника / Фонари», extension
  cords (60) into «Удлинители для строительных и садовых работ», folding
  workbenches (28 + 8 from a third place) into «Оборудование / Верстаки»,
  MAKPAC / Xcase cases (22) into «Хранение инструмента / Ящики пластмассовые»
  — and single items routed by name **anywhere under `elektroinstrument/`**
  (245): the garden machines of the cordless lines (trimmers, mowers, blowers,
  chainsaws, hedge trimmers, a snow thrower… → «Садовая техника»), router
  bits, bench-grinder wheels, chainsaw chains and bars, socket extensions, a
  thermal camera. A machine's name starts with the machine («Сверлильный
  станок», «Фрезер», «Миксер строительный»), which is why every route is
  anchored and «сверл» must be «сверло/сверла/сверл». Left on purpose:
  batteries and chargers, «Запчасти», site vacuums, grinder and drill stands,
  the lines' own radios.

- **The roots, reviewed one by one** (2026-12-09, owner: «посмотри все
  категории родительские и сделай всё по уму»). 65 roots for 126 k products,
  a third of them a duplicate or a stray section. Duplicate roots fold by name
  in `taxonomy.ts` (`Крепёж, метизы` → `Крепеж`, three welding roots into
  one, two measuring roots, paint booths into «Окрасочное оборудование»,
  heating and ventilation into «Климатическое», «Электрика» into
  «Электротехническая продукция», «Диагностические линии», «Разметочные
  машины», «Двери» → «Хозтовары», «Дача, отдых» → «Товары для дома»…).
  Sections that belong to another root move by `taxonomy-merges.ts`: one
  supplier's catch-all «Оборудование» (2 838) is dissolved section by section
  into the departments we have as roots (fluids, hydraulics, tyre service,
  lifts, body repair, welding, washing, chargers, furniture), and the empty
  root is merged last so its address 301s instead of being pruned into a
  404; generators into «Строительное оборудование / Электростанции»; storage
  into «Хранение инструмента»; garden hand tools into «Садовая техника»;
  driver bits from the specialist-tool root into «Оснастка». Left as they
  are on purpose: «Пневматическое и гидравлическое оборудование» (advertised —
  its URL is in the ads), the roots without sections («Стенды сход-развал»,
  «Программное обеспечение для СТО» — a merge would put their products on a
  root with no section).
  **The same day, «Ручной инструмент» × «Наборы инструментов и
  специнструмент»** (owner: «делай!»): two suppliers had filed the same
  mechanic's tools under both — «Ключи» 4 027 and 3 443, bits twice,
  ratchets and breaker bars three times, pliers four times, torque wrenches,
  vises, thread-cutting, measuring. The generic hand tools now live in
  «Ручной инструмент» (≈35.6 k); «Наборы и специнструмент» keeps what its name
  says — sets and the car specialist tools (≈12.7 k); calipers, micrometers
  and gauges went to «Измерительный инструмент». The survivor of a pair is
  the clean address (`/klyuchi`, `/treshchotki`, `/torcevye-golovki`); kinds
  fold by what they are, not by name (a «Клещи зажимные» is the other
  supplier's «Зажим с фиксатором»; «Ключи комбинированные TOPTUL» is a brand,
  not a kind). **A section under the wrong root is moved, not merged**
  (`asChild: true` in `taxonomy-merges.ts` → `CategoryMergeService.moveUnder`):
  it keeps its URL, subsections and text, its old keys become aliases, and a
  same-named child of the new parent gets it merged in instead (no twin
  siblings). Twins are folded in first, children before their parent, moves
  last; a merge target that is moved afterwards is not a «chain» for
  `taxonomyMergeProblems()`. The whole list was run on a copy of the prod
  tree for two nights, with keys as name chains and as slug chains: 194
  actions the first night, none the second, no key clash. Two rules warn
  «merge skipped … does not exist» every night after they ran (their source
  now resolves, through its alias, to the survivor) — expected, harmless.
  **A key in a written list is resolved, not just looked up**
  (`categories/resolve-category-key.ts`): a parser-created category keeps the
  chain of its *names*, one a merge re-parented gets the chain of its
  *slugs* (with the parent's prefix in the slug), and an exact lookup missed
  12 of 86 keys — silently. Exact `pathKey` → `CategoryPathAlias` → a walk
  down the tree by key segment (pathKey tail, slug, slug minus the parent
  prefix, slugified name); two candidates for a segment resolve to nothing.
  `mergeParallelSections` resolves each rule after the previous ones ran, and
  the accessory routes resolve their targets the same way.

- **One screwdriver department** (2026-12-14, owner: «делай»). ~400
  screwdrivers sat in eight sections; the page Google showed for
  «шуруповерт» (`elektroinstrument-shurupoverty`) held 24, at position 48–62.
  `taxonomy-merges.ts` merges the twin under «Общестроительный инструмент /
  Дрели» and two mixed supplier sections («Электрические
  дрели-шуруповерты», «Шуруповерты, электроотвертки») into it, and moves the
  kinds under it (`asChild`: corded drill-drivers, cordless, impact, collated,
  «Винтоверты») with their URLs. The mixed sections brought 10 plain drills,
  which `products/machine-routes.ts` sends on to «Дрели» / «Дрели ударные» by
  name (`ProductCategoryFitService`, rule v3) — a cordless «Дрель … 60 Нм» is
  a drill-driver and stays. Not merged: pneumatic screwdrivers, spare parts,
  bits, the BULL/WORTEX one-battery lines (their 38 drill-drivers wait for a
  check). Analysis: `seo/obedinenie-razdelov-2026-12-14.md` (drills and
  compressors there too; compressors are already one section — no merge).
  **The same day, three more kinds** (owner: «свёрла плюс УШМ и
  гайковёрты»; Codex's part 2 of the same file ranked them). Metal drills —
  ~1 200 in 11 sections, «сверло по металлу» 135 936 a month — gather in
  «Оснастка / Сверление / Сверла по металлу»: the spiral and stepped
  supplier sections move under it **with their URLs** (articles render
  product blocks of `sverla-spiralnye-po-metallu` and `sverla-stupenchatye`
  by slug — a merge would have emptied them), the hand-tool «Сверла, фрезы»
  is merged in, and `metalDrillRouteFor` (`accessory-routes.ts`, rule v4)
  sends on what a «по металлу» section holds that is not a metal drill: 58
  SDS bits, 15 concrete and wood drills, 62 stepped drills to their section,
  12 reamers and an extractor set to «Металлообработка» — simulated on all
  1 126 names. Angle grinders: the two general sections merge into «Угловые
  шлифмашины (болгарки)», the two cordless twins into «Аккумуляторные УШМ»,
  which becomes its subsection. Impact wrenches: the 7-item twin merges into
  «Электроинструмент / Гайковерты», both cordless sections become
  subsections. **Why it stays fixed** (the cause, not the symptom): a merge
  or a move leaves the supplier's old breadcrumb as a `CategoryPathAlias`,
  so the next parse lands in the survivor; the routes run inside
  `ProductIdentityService.save()`, so a re-parse cannot put a product back.

- **A category named after a supplier's article number is not a category**
  (2026-12-06). «Аксессуары / Брелоки» had 14 children, 12 of them named
  `F0282`, `№838`, `L209`, `№081` … — KING's internal article groups, 90
  products split into heaps of 29, 22, 10, 10, 7, 4, 2, 2, 1, 1, 1, 1, each
  its own page with nothing on it to read. All twelve were merged into the
  thirteenth, «Другие» (50), which was then renamed «Брелоки для ключей»
  (`breloki-dlya-klyuchei`, 140 products); «Чехол для ключей» stayed apart.
  Same day and for the same reason, «Дача, отдых / Шезлонг детский» (53) was
  renamed «Шезлонги» — there was nothing for children in it. **A rename is
  safe and permanent**: `upsertLevel()` never writes `name` on an existing row
  (it repairs only `parentId`/`level`/`path`), and the admin PATCH keeps the
  old `pathKey` as an alias plus a `CategoryRedirect`, so the supplier's own
  breadcrumb still lands in the renamed row and the old URL 301s. There is no
  rule that folds such a section automatically — a new one needs a target
  chosen by hand.

- **One product, many supplier offers** (`offers/`). `Product` is the canonical
  card; `SourceProduct` rows hanging off it are competing supplier offers.
  Matching (`product-matching.ts`, pure and unit-tested) ranks signals
  barcode > brand+sku > brand+model > similar name. An article number only
  identifies together with its brand, and a name match across *different*
  brands is always rejected. **Only barcode and brand+sku auto-merge** — weaker
  signals go to `/admin/duplicates` for a human, because an incorrect merge is
  expensive to unpick.
  `ProductMergeService.merge()` moves offers, images, specs, reviews, price
  history and order lines onto the survivor inside one transaction. Moving
  `Review` and `PriceHistory` is **mandatory, not tidiness**: both cascade on
  delete, so skipping them would silently destroy customer reviews. The merged
  slug becomes a `ProductRedirect`, and the product page turns that into a 301.
  Customers' stored carts, wishlists and comparisons (also cascading) are
  moved too, a duplicate's MANUAL price, field locks and pending review are
  carried over (`mergedState()`), and auto-merge never folds away or into a
  product an admin hid or archived — the survivor is the one on sale with the
  most live offers.
  **Auto-merge runs by itself** (`AutoMergeCron`, worker, hourly at :26,
  ≤ 200 merges a run; the `/admin/duplicates` button runs the same pass). It
  was only a button until 2026-11-23, and b2bit.by sat beside 381 matches
  merged into nothing. The rule is `offers/auto-merge-plan.ts` (pure,
  tested), checked on the real catalogue first: **different suppliers, one
  product each** — a supplier listing two of the group's products under one
  article is a different-products signal (five ABRO air-freshener flavours
  under th-tool's `B311`, Autel MS906 Pro MAX and MS906BT under dukon's
  `AU20039`, a used trimmer beside the new one) and the group stays for a
  human. What is left can still be two things under one article, and that
  is a **conflict**, not a merge: titles naming different kinds of item
  (`offers/item-kind.ts`, head noun + synonyms: «Домкрат» vs «Расширитель»;
  plain token similarity is useless — b2bit names a thing in two words) or
  prices more than 3× apart (JetaPro `5868068`: a 1.64 BYN cup at tools.by,
  230 BYN at dukon). Conflicts go to `MergeConflict` → «Требуют решения» on
  `/admin/duplicates` with a badge on «Дубли»: «Один товар» merges,
  «Разные товары» (`dismissedAt`) keeps the group out for good; a full run
  deletes rows it no longer sees. Calibrated on all 1 901 groups
  (2026-11-23): 40 conflicts, ~1 860 merged. A gap under 3× is a dealer RRP
  against a retail price (WorkPro at b2bit ≈ 1.57× dukon) — merged, and the
  dearer card survives so its URL is the one whose price stands. The key query drops one-supplier groups in SQL, so groups no rule
  will merge never fill the batch.
  **One supplier, two articles = two products.** The old slug-keyed parser
  attached every th-tool.by listing with the same title (Forsage F-…,
  RockForce RF-…) to one card — 7 471 cards, 23 813 offers on 2026-11-02.
  `OfferSplitCron` (worker, `offers/offer-split*.ts`) gives each other
  (supplier, article) its own DRAFT product, queues the URLs first and lets
  the parse fill and publish them; it keeps running, so a card that collapses
  again is taken apart within ten minutes. The same rule keeps auto-merge and
  `/admin/duplicates` off such groups (th-tool.by also reuses one EAN per
  series). Articles of *different* suppliers prove nothing — each `sku` is
  that supplier's own number.
  **A merge is the exception** (2026-12-15, owner: «почини дубли»): a
  supplier does list one item twice under two articles — tools.by UB1103 /
  UB1103-1, dukon GTE-OM3650 / GTE-OMЗ650 with a Cyrillic «З» — and an admin
  merge of such a pair would be split again within ten minutes. `merge()` marks
  the offers it moves `SourceProduct.merged`, and the split neither takes
  them off nor counts their article (`planSplit`, the candidates query).
  **`Product.costPrice` comes from the most expensive offer in stock**
  (`best-offer.ts`; owner, 2026-11-23: «для пользователя показывать тот,
  который самый дорогой» — it was the cheapest until then), never from
  whichever parser ran last; the pool is the in-stock offers when there are
  any — an out-of-stock offer's price is the stalest on the card. The admin
  supplier notes (`AdminProductSourceNote`, every variant) highlight a card
  several suppliers carry and mark the offer the price comes from
  («цена на сайте отсюда», `utils/price-offer.ts` — same rule, change both). Parsers
  call `offers.onProductParsed(productId)` *after* saving their SourceProduct.
  Public API exposes only `offers: { count, inStockCount }`. Supplier URLs and
  our costs must never reach the storefront — they are admin-only
  (`GET /admin/offers/product/:id`).

- **A product no supplier carries keeps its page** (2026-11-06,
  `products/product-page-visibility.ts`): HIDDEN by the system (not an
  admin) and seen at a supplier within 180 days → `GET /products/:slug`
  answers it with `unavailable: true` and no price; the page shows «Нет в
  наличии», a request to the manager and the similar items. Still out of
  listings, search and the sitemap; admin-hidden/archived/draft still 404.
  **Except a section the shop stopped selling** (footwear, 2026-12-03,
  `categories/removed-sections.ts`): an off-sale card whose category chain
  is a removed section answers `locationTo` and the page 301s to «Средства
  индивидуальной защиты и спецодежда» (`/catalog` when that is hidden or
  empty); the section's own category pages do the same
  (`CATEGORY_REMOVED`). Recognised by the chain's names — the parsers'
  pattern — not by slugs, so a re-slugged footwear branch is covered.
