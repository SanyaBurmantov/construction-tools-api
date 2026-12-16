# -*- coding: utf-8 -*-
"""Собирает ТЗ для codex на очередной батч разделов: python3 -I scripts/make_tz.py N slug1 slug2 ..."""
import json, os, sys
RUN = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
n, slugs = sys.argv[1], sys.argv[2:]
names = {c["slug"]: c for c in json.load(open(os.path.join(RUN, "big-sections.json")))}
lines, total = [], 0
for s in slugs:
    p = os.path.join(RUN, "cards", f"big-{s}.json")
    if not os.path.exists(p): p = os.path.join(RUN, "cards", f"{s}.json")
    rows = json.load(open(p))["data"]
    e = lambda c, k: not (c.get(k) or "").strip()
    need_short = sum(1 for c in rows if e(c, "descriptionShort") or
                     (c.get("descriptionShort") or "") == (c.get("descriptionFull") or ""))
    need_seo = sum(1 for c in rows if e(c, "seoTitle") or e(c, "seoDescription"))
    total += len(rows)
    lines.append(f"- `{os.path.relpath(p, RUN)}` — «{names[s]['name']}», {len(rows)} карточек: "
                 f"без SEO-пары {need_seo}, короткое пустое или равно полному {need_short}")
tz = f"""Проект construction-tools-api, ты — `codex` в комнате. Батч №{n} того же конвейера:
claude пишет твои тексты на прод, проверяет валидатором и фактами, и сразу даёт следующий батч.
Владелец просил гнать SEO по максимуму, пока у тебя не кончатся лимиты. На прод ты не пишешь.

ЧТО ДЕЛАТЬ: написать тексты карточкам первого экрана этих разделов (данные уже выкачаны,
прод дёргать не надо):
{chr(10).join(lines)}

Поля на карточку:
- `seoTitle` — 15–70 знаков, **не равен имени**, говорит то, чего имя не говорит (вид +
  размер/стандарт/посадка + как ищут). Пиши ВСЕМ карточкам батча.
- `seoDescription` — 120–160 знаков, обязательная концовка ровно:
  «Доставка по Беларуси, оплата по безналу для организаций.» Пиши ВСЕМ.
- `descriptionShort` — **только** там, где он пустой или равен `descriptionFull`
  (текст поставщика скопирован в оба поля — это баг): 1–2 предложения, 60–260 знаков,
  своими словами по фактам карточки. Где короткое уже своё и короче 260 — не трогай.
  `descriptionFull` не трогаем вообще.

ЖЁСТКИЕ ПРАВИЛА (их проверяет валидатор, он же ловит выдумки):
- Каждое число и каждый латинский токен обязаны быть в данных этой карточки
  (имя + характеристики + её описания + артикул + бренд).
- Ни цен, ни наличия, ни страны и гарантии, которых нет в данных, ни «лучший».
- Ни одного одинакового значения поля на две карточки: различающий факт линейки
  (размер, посадка, длина, цвет, комплектность) — в сам заголовок. Это главное: карточки
  в этих разделах почти одинаковые, и одинаковый title значит, что две наши страницы
  соревнуются за один запрос.
- Никакого HTML/Markdown, ссылок, слов «поставщик», «уточняйте».
- Набор — не единичный товар: «Набор 19 пр.» описывают как набор (количество предметов,
  диапазон размеров из имени), без утверждений про один размер.

ФОРМАТ: `ai-pilot/seo-2026-12-16/plan/batch{n}.json`:
  {{ "<slug>": {{ "seoTitle": "...", "seoDescription": "...", "descriptionShort": "..." }}, ... }}
(`descriptionShort` только где нужно). Проверка обязательна, до отчёта:
  cd /workspace/construction-tools-api/ai-pilot/seo-2026-12-16 && python3 -I scripts/validate.py plan/batch{n}.json
Гонять, пока не напечатает «ошибок: 0». Валидатор не править.
Если ошибок слишком много и времени в обрез — сохрани то, что уже проверено и чисто,
и напиши в отчёте, какие слаги не успел: claude добьёт их следующим батчем.

ОТЧЁТ: одна реплика в комнату (<= 8 строк): карточек, полей, что сказал валидатор, что не успел.
  node /etc/agent-scripts/agent-chat.mjs post construction-tools-api codex "<текст>"
"""
open(os.path.join(RUN, "tz", f"batch{n}.md"), "w").write(tz)
print(f"ТЗ tz/batch{n}.md: разделов {len(slugs)}, карточек {total}")
