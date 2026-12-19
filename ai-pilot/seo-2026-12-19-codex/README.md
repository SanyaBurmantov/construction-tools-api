# SEO-марафон карточек товаров gost.by — 19.12.2026

Массовая SEO-оптимизация карточек товаров на `gost.by` с параллельным использованием всех доступных лимитов: **Codex (`gpt-6.1-sol`)**, **Claude CLI (`sonnet`)**, встроенного в Antigravity **Claude Sonnet 5.5 (`agy-claude`)** и внутренних субагентов **Gemini Carbon (`agy-gemini`)**. Все волны работали строго по непересекающимся срезам общей приоритетной очереди.

## 1. Итоги публикации

- **Всего переписано и опубликовано на прод:** **1 660 уникальных карточек (6 640 SEO-полей)** — `seoTitle`, `seoDescription`, `descriptionShort`, `descriptionFull`.
- **Глобальная кросс-валидация (`check.ts --brief` по объединённой пачке):** **1660/1660 pass (0 FAIL, 0 WARN, 0 дублей `id`/полей)**.
- **Очередь `admin/ai/tasks?entity=PRODUCT`:** 0 активных задач до и после прогона.
- **Запись на прод (`apply.js`):**
  - Smoke-тест `--only=1`: `written: 1, skipped: 0, failed: 0` (`remkomplekt-k-treshchotke-80722-1-4`).
  - Основной прогон: `written: 1659, skipped: 1 (уже записанный smoke), failed: 0`.
  - Все 4 поля на каждой карточке заблокированы от перезаписи парсером (`lockedFields`) и помечены флагом «изменено ИИ» (`aiLockedFields`).
- **Живая проверка на `gost.by`:** выборочная сверка 6 карточек (по 1 из каждой волны) через `GET /api/products/<slug>`, `GET /api/admin/products/<id>` и SSR HTML `https://gost.by/product/<slug>` — 6/6 точное совпадение всех 4 полей, HTTP 200, обновлённые `<title>` и описания на витрине.

## 2. Разбивка по волнам и движкам

| Волна | Движок / модель | Батчей | Карточек | Статус лимитов |
| --- | --- | ---: | ---: | --- |
| `wave1` | Codex (`gpt-6.1-sol`) | 14 | 280 | Выжат до `Your workspace is out of credits` (~620k токенов); повторные проверки в 16:47, 17:03, 17:35 и 21:22 UTC также вернули `out of credits` (кредитный пул воркспейса требует пополнения) |
| `agy-claude-w1` | AGY Claude Sonnet 5.5 | 5 | 100 | Выжат 5ч лимит (100% → 0%), сброс в 16:45 UTC |
| `agy-claude-w2` | AGY Claude Sonnet 5.5 | 5 | 100 | Выжат остаток недельной квоты `Claude and GPT models` (50% → 0%) |
| `agy-gemini-w1` | AGY Gemini Carbon (субагенты) | 8 | 160 | Прошли `check.ts --strict` (0 FAIL, 0 WARN); остановлен с резервом ~11% недельной квоты для оркестратора |
| `claude-cli-w1` | Claude CLI (`sonnet`, 16:21–17:16 UTC) | 25 | 500 | Выжат 5ч лимит до `resets 9:20pm (UTC)` |
| `claude-cli-w2` | Claude CLI (`sonnet`, 21:21–22:17 UTC) | 26 | 520 | Выжат 5ч лимит до `resets 2:20am (UTC)` |
| **Итого** | **4 движка, 6 волн** | **83** | **1 660** | **1660/1660 pass, 1660/1660 на проде** |

## 3. Состав выборки и медианные длины

- `tier1-gsc-top20-w5`: **18** оставшихся свободных карточек из хвоста Google Top-20 (`not-written.txt`)
- `tier2-traffic`: **27** свободных карточек с живым трафиком из Метрики и собственного счётчика переходов
- `tier3-first-screen`: **355** карточек с первых экранов 40 ключевых коммерческих категорий
- `tier3-page2-3`: **1 260** карточек со 2–3-х экранов 40 ключевых коммерческих категорий
- Медианные длины: `seoTitle` — **56**, `seoDescription` — **148**, `descriptionShort` — **141**, `descriptionFull` — **968** знаков.

## 4. Откат и перезамер

- Откат: `node .claude/skills/claude-edit-products/scripts/https/apply.js ai-pilot/seo-2026-12-19-codex/cards.json ai-pilot/seo-2026-12-19-codex/rollback.json --rollback`
- Дата перезамера (`/seo-measure`, GSC + `gost.sh signals`, +3 недели): **2027-01-09**.
