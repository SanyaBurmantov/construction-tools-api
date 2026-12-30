---
paths:
  - "frontend/app/components/**"
  - "frontend/app/assets/**"
  - "frontend/app/utils/**"
  - "frontend/app/types/**"
  - "frontend/app/pages/**"
  - "frontend/app/layouts/**"
---

# Frontend: design system and shared vocabulary

Tokens and Ui* primitives (the only UI layer), shared utils, date formatting, API types.

- **Frontend design system**: tokens in `app/assets/scss/tokens.scss` (semantic
  layer; light only — the never-enabled dark theme was removed); primitives in `app/components/ui/*` (`UiButton`, `UiInput`,
  `UiModal`, `UiTable`, `UiPrice`, `UiRating`, …). Components read tokens, never
  raw hex. **It is the only UI layer** — Vuetify, Nuxt UI and Tailwind were all
  installed and all unused (zero `<v-…>`, one `<UApp>` wrapper, no utility
  classes) once these primitives took over (27 today); removing the three cut the build
  from 247 s to 140 s and the client bundle from 7.5 MB to 1.3 MB. Don't add a
  component library back — add a primitive here. `app/assets/scss/main.scss` keeps aliases for the pre-token variable
  names. Toasts: `useAppToast()` + the single `<UiToaster>` in the layout.
  Icons: `<UiIcon name>` (one path map) — don't paste inline `<svg>`.
  `UiInput type="password"` renders its own show/hide toggle.
  Shared vocabulary lives in `app/utils/` — `order-labels.ts` (order status /
  delivery / payment / customer type labels, `nextOrderStatuses`),
  `product-status.ts`, `slugify.ts` (same transliteration as the backend),
  `safe-storage.ts` (storage that never throws), `form-values.ts`
  (`numOrNull`/`textOrNull`: on an update send `null` for a cleared field —
  `undefined` is dropped from the JSON and the backend reads it as "no
  change"; `toLocalInput`/`fromLocalInput` for `datetime-local`),
  `category-options.ts` (tree-ordered selects). `useSite()` gives `siteUrl` /
  `apiBase`, `usePageSeo()` the title/og/canonical set.

- **Dates are formatted in one place**, `app/utils/format-datetime.ts`
  (`formatDate`, `formatDay`, `formatDateTime`, `…WithYear`, `…WithSeconds`).
  Six screens each built their own `Intl.DateTimeFormat('ru-BY', …)`. A screen
  that needs the year or seconds imports that variant under the local name
  `formatDateTime`; everything else takes the default from auto-import.

- **API shapes are declared once**, in `app/types/api.ts` (`Brand`/`AdminBrand`,
  `Banner`/`AdminBanner`, `Order`/`AdminOrder`, `OrderItem`, `OrderStatus`,
  `Paginated<T>`, `ProductsResponse`) and `app/types/parsing.ts` for the
  admin parsing screens. They used to be re-declared in every page that fetched
  them — five copies of `Brand` — so a new field had to be added in five files
  and missing one was invisible to the linter and the build. Add the field
  here; pages import it. `CatalogProduct` and `CategoryNode` stay in their
  composables on purpose: they live next to the logic that consumes them.

## Схема вместо фото

У прайсов завода и импортёра фото нет, чужие снимки не берём. `utils/product-scheme.ts` по началу названия выбирает `public/schemes/*.svg` (рисует `scripts/draw-schemes.py`; SVG руками не править). Фото всегда важнее схемы. Не узнали вид — остаётся заглушка: чужая схема хуже пустого места. Шаблоны проверять на всём прайсе, а не на трёх названиях.

На схеме — размеры этого товара, а не буквы «L» и «D» (владелец, 24.12.2026). Рисунок общий и без размеров; места под них — `utils/scheme-dims.ts` (создаёт тот же скрипт), числа из названия читает `utils/scheme-sizes.ts`, рисует `<ProductScheme>`. Размера в названии нет — нет и размерной линии.

## Ширина страниц

Поля и ширину даёт `.container` в `layouts/default.vue`. Своих `width: calc(100% - 32px)` на странице не ставим: статьи и текстовые страницы из-за этого были узкими, а на телефоне — с двойными полями (30.12.2026). Содержание статьи — боковая колонка с 1024px.

## «Мастерская» (`/masterskaya`)

Бесплатные инструменты для цеха и учёбы (владелец, 30.12.2026): польза и закладки, а не продажа. Всё считается в браузере, серверного кода и ручной работы нет. Под результатом — тихая строка «есть в наличии» и «В заявку», без всплывающих окон. Калькуляторы из `/podbor` адресов не меняют, раздел на них ссылается.

- `kalibr` (`utils/screen-gauge.ts`): масштаб экрана задаёт банковская карта; сменился `devicePixelRatio` — калибровка сбрасывается. Резьба ищется по диапазону наружного диаметра (болт М10 меряется как 9,7–10), а не по номиналу.
- `shtangencirkul` (`utils/vernier.ts`): шкалы считаются в целых делениях, иначе «совпавшая» риска не совпадёт. `?nabor=` читает только браузер (страница в общем кэше); генератор набора не менять — розданные ссылки дадут другие размеры.
- `markirovka` (`utils/part-marking.ts`): незнакомая буква — «не расшифровано», не догадка. Кнопка каталога ищет `search`, а не саму надпись: «8.8» находит свёрла 8,8 мм, «A2-70» — шлифовальные полоски.
- `lineika`: линейка видна сразу, но с пометкой «масштаб приблизительный», пока экран не настроен. Масштаб общий с калибром (`useScreenScale`, `MasterskayaScreenCalibration`): настроил один раз — работает в обоих.
- `boks-podemnik` (`utils/lift-bay.ts`): неизвестный размер товара — «уточнить», никогда «проходит»; типовые размеры только на рисунке, в отборе не участвуют. Низкий потолок модель не исключает: машину поднимают не до конца.
- `profili` (`utils/drive-profiles.ts`): контур 1:1 — только у профилей с таблицей в стандарте; у Ribe, PH и PZ её нет.
- `moment` (`utils/torque.ts`): модели — где момент выше 20 % предела шкалы.
- `birki`: QR ведёт на `/zayavka#b=<артикул>*<сколько><буква единицы>` (`utils/request-link.ts`). Формат не менять: бирки уже наклеены на ящики.
- Таблицы шага, ключей и свёрл живут в `/spravochnik`; инструменты на них ссылаются, вторую страницу под тот же запрос не заводим.
- Новый инструмент: страница, строка в `masterskaya/index.vue`, адрес в `server/utils/sitemap.ts`.
