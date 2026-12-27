#!/usr/bin/env bash
set -euo pipefail

BATCH="$1"
MODEL="${2:-sonnet}"
PROFILE="${3:-9934607a-f363-450c-bb48-64e501808606}"

ROOT="/workspace/construction-tools-api"
DIR="$ROOT/ai-pilot/stanochnye-kartochki-2026-12-24-c"
CARDS="$DIR/batches/${BATCH}.json"
OUT="$DIR/claude/out-${BATCH}.json"
SKIP="$DIR/claude/skipped-${BATCH}.json"
LOG="$DIR/claude/log-${BATCH}.txt"

PROMPT="Ты пишешь SEO-тексты для карточек станочного инструмента и оснастки сайта gost.by.
Твоя пачка: $CARDS (35 карточек).
Выходные файлы (менять ТОЛЬКО их):
- $OUT — JSON-массив объектов {\"id\",\"slug\",\"descriptionShort\",\"descriptionFull\",\"seoTitle\",\"seoDescription\"}
- $SKIP — JSON-массив пропущенных {\"id\",\"slug\",\"name\",\"reason\"} (если все написаны — запиши пустой массив [])

КРИТИЧЕСКОЕ ПРАВИЛО ПРОТИВ ШАБЛОНОВ:
- КАТЕГОРИЧЕСКИ ЗАПРЕЩЕНО писать скрипты-генераторы (Python/Node/bash) со склейкой шаблонов, словарей или подстановок! Каждую карточку пиши ЦЕЛИКОМ ВРУЧНУЮ, индивидуально — разная композиция абзацев, разные заходы, разная лексика, без общего «скелета» даже для двух соседних размеров одной серии. Пачки со следами шаблонной генерации бракуются полностью.
- Python можно использовать ТОЛЬКО для валидации JSON/длин, но НЕ для сборки текстов.

УРОКИ ПРОШЛЫХ ВОЛН (ОБЯЗАТЕЛЬНО):
- Никогда не пиши в текстах слова «справочник», «карточка», «партия» (как ссылка на задание/файл), «в нашей статье», «по нашей статье» и никаких служебных реплик/самопоправок. Пиши факты напрямую, без ссылок на внутренние статьи и справочники!
- НЕ занимайся сухой побуквенной расшифровкой обозначения («первая буква… вторая…»). Переводи параметры сразу в практику и пользу: для какой операции и станка, что к нему нужно (оправка, державка, сверло, штревель, ответный конус), на что смотреть при выборе и установке, чем отличается от соседних размеров.
- Не придумывай цифры, покрытия, сплавы, допуски или комплектацию, которых нет в данных товара или наших статьях.

Обязательный порядок работы:
1. Прочитай $DIR/TZ.md, $ROOT/.claude/skills/claude-edit-products/WRITING.md и первые 4 записи образца из $DIR/wave-2/final.json (или $ROOT/ai-pilot/stanochnye-kartochki-2026-12-24/final.json).
2. Посмотри состав $CARDS и прочитай ТОЛЬКО те статьи-справочники из $ROOT/content/articles/, которые относятся к типам товаров в этой пачке (не читай лишние статьи).
3. Напиши ВРУЧНУЮ уникальные, технически точные тексты для каждой карточки в $OUT (сомнительные/противоречивые/недостоверные — в $SKIP).
4. Прогони ВСЕ ТРИ проверки и исправь ВСЕ ошибки до 100% pass:
   a) (cd $ROOT/backend && TS_NODE_COMPILER_OPTIONS='{\"module\":\"commonjs\",\"moduleResolution\":\"node\"}' npx ts-node --transpile-only ../.claude/skills/claude-edit-products/scripts/https/check.ts $CARDS $OUT --brief)
   b) python3 $DIR/check_dups.py $CARDS $OUT $SKIP
   c) python3 $DIR/factcheck.py $BATCH
5. Разбери предупреждения WARN из check.ts и срабатывания factcheck.py: убери любые выдуманные цифры/коды конкретной модели (оставляй только подтверждённые данные товара и справочные цифры из статей).
6. Лично перечитай ВСЕ написанные тексты глазами придирчивого технолога-металлообработчика и исправь грамматику, повторы и огрехи.
На сайт ничего не записывай, apply.js и gost.sh не запускай, git не трогай. В финальном ответе напиши кратко: сколько написано, сколько пропущено, итог check.ts, check_dups.py и factcheck.py."

echo "=== START $BATCH ($MODEL) $(date -u +%FT%TZ) ===" | tee "$LOG"
set +e
/home/claude/.claude/platform-claude.sh "$PROFILE" \
  --model "$MODEL" \
  --dangerously-skip-permissions \
  -p "$PROMPT" >> "$LOG" 2>&1
RC=$?
set -e
echo "=== CLAUDE EXIT $BATCH rc=$RC $(date -u +%FT%TZ) ===" | tee -a "$LOG"

if [ -f "$OUT" ]; then
  echo "--- VERIFY check.ts $BATCH ---" | tee -a "$LOG"
  (cd "$ROOT/backend" && TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node"}' \
    npx ts-node --transpile-only ../.claude/skills/claude-edit-products/scripts/https/check.ts "$CARDS" "$OUT" --brief) 2>&1 | tee -a "$LOG" || true
  echo "--- VERIFY check_dups.py $BATCH ---" | tee -a "$LOG"
  python3 "$DIR/check_dups.py" "$CARDS" "$OUT" "$SKIP" 2>&1 | tee -a "$LOG" || true
  echo "--- VERIFY factcheck.py $BATCH ---" | tee -a "$LOG"
  python3 "$DIR/factcheck.py" "$BATCH" 2>&1 | tee -a "$LOG" || true
else
  echo "NO OUTPUT FILE $OUT" | tee -a "$LOG"
fi

tail -n 35 "$LOG"
exit $RC
