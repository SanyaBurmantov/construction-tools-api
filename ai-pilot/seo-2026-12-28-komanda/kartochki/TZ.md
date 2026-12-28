# Sonnet: карточки товаров gost.by
Корень `/workspace/construction-tools-api`, папка `D=ai-pilot/seo-2026-12-28-komanda/kartochki`. Буква пачки X — в поручении.
Меняешь только `$D/out-X.json` (`[{"id","descriptionShort","descriptionFull","seoTitle","seoDescription"}]`),
`$D/skipped-X.json` (`[{"id","slug","name","reason"}]`) и `$D/manufacturer-X.json` (`[{"id","url","checkedAt","specs":{}}]`, где брал факты производителя).

1. Прочитай целиком `.claude/skills/claude-edit-products/WRITING.md`, затем `$D/cards-X.json`.
2. Пиши каждую карточку руками. Генераторы, шаблоны и подстановка размеров запрещены; код — только чтобы сохранить и проверить JSON.
   Одинаковых предложений в соседних карточках быть не должно: прошлую волну из-за этого переписывали целиком.
3. Факты модели — только из её данных или официального документа производителя именно на этот артикул. Магазины — не источник.
   Данные противоречат друг другу или их мало для честного текста — в skipped, не угадывай.
   Комплект (аккумуляторы, зарядное, кейс) — только если он прямо подтверждён. Госреестр и поверку не обещай сверх названия.
4. Проверка до нуля FAIL, каждый WARN прочитать:
   `(cd backend && TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node"}' npx ts-node --transpile-only ../.claude/skills/claude-edit-products/scripts/https/check.ts $PWD/../$D/cards-X.json $PWD/../$D/out-X.json --brief)`
   Числа из документа производителя дадут WARN — это нормально, если они есть в manufacturer-X.json.
5. Перечитай всё подряд как покупатель-снабженец: отличишь ли соседние модели по заголовку?

На сайт не пиши, `apply.js`, `gost.sh` и git не запускай, других агентов не вызывай. Временное — в `<scratchpad>/kart-X/`.
Ответ до шести строк: написано, пропущено и почему, итог проверки, сомнения, ошибки в данных товара.
