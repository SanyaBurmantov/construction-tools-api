# ТЗ: тексты карточек станочного инструмента (gost.by — для заводов, цехов, СТО)

Прочитай: `.claude/skills/claude-edit-products/WRITING.md` (главные правила, длины, разметка), образец — `ai-pilot/stanochnye-kartochki-2026-12-24/final.json` (первые 10 записей). Обозначения расшифровывай по статьям `content/articles`: oboznachenie-plastin-iso-1832-cnmg, oboznachenie-tokarnyh-derzhavok-iso, konusy-bt-sk-hsk-nt-cangi-er, metchiki-din-352-371-376-sverla-din-338, korpusnye-sverla-so-smennymi-plastinami, r6m5-r6m5k5-hss-m35-m42-9hs-marki-stali, tablica-sverl-pod-rezbu-i-otverstiy-pod-bolt, tverdosplavnye-koncevye-frezy-kak-vybrat, borfrezy-formy-a-n-oboroty, razvertki-pripusk-h7-sverlo-pod-razvertku, tokarnyi-patron-7100-k11-kak-podobrat.

Для каждой карточки: descriptionShort, descriptionFull, seoTitle, seoDescription. Польза токарю, фрезеровщику, снабженцу: для какой операции, что к нему нужно (пластина, цанга, сверло под резьбу), на что смотреть при выборе, чем отличается от соседних.

- Только факты из названия, характеристик и наших статей. Режимы резания — только из статей и со словом «ориентировочно». Чего не знаешь — «уточните у менеджера», но не чаще одного раза на карточку.
- Производителя и поставщика не называть. Не писать цену, «дёшево», «выгодно», «китайский», сроки, гарантию, остаток.
- Не пересказывать таблицу характеристик. Не копировать абзацы и фразы между карточками и из образца: если два товара похожи, пиши об их разнице.
- ER16 — 0,5–10 мм; у кулачков размеры S и C называй буквами, без расшифровки; типы отрезных фрез: 1 — мелкий зуб, 2 — средний, 3 — крупный.
- О товаре нечего сказать достоверно — не пиши, занеси в skipped с причиной.
- Проверка: `(cd backend && TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node"}' npx ts-node --transpile-only ../.claude/skills/claude-edit-products/scripts/https/check.ts <cards> <texts> --brief)`, пути абсолютные. Исправляй до полного pass, потом перечитай как придирчивый технолог.
- Меняй файлы только в своей папке. На сайт ничего не записывать, apply.js и gost.sh не запускать, git не трогать.
