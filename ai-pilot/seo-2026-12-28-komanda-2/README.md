# SEO-волна 2, 28.12.2026: Claude, Антигравити, Codex Astra, Sonnet

**Записано на сайт 28.12.2026.** Замер — 18.01.2027 (`ToDo.md` §2).

- `razdely/` (12) и `razdely-2/` (25) — тексты разделов: `cards.json`, `texts.json`, `rollback.json`.
  `vydacha-*.md` — выдача по 15 запросам, `ssylki.md` — куда поставить ссылки из статей.
- `kartochki/itog/` — 310 карточек без описаний: `cards.json`, `final.json`, `rollback.json`. Собирает `sborka.py`.
  Писал Sonnet, проверял Антигравити (`zamechaniya-*.md`), принятое Claude внёс через `pravka.json` и `pravka2.json`.
  Замечания «по каталогу производителя» без ссылки в текст не вписаны, спорное просто убрано.
- `kartinki/` — картинки типов; привязка к товарам только `assign-final.json` (из `assign.json` убраны спорные пары).
  Удаления фото в API нет: откат картинок — только SQL по `applied.json`.
- Пустое поле в `rollback.json` карточек — `""`, не `null`: `apply.js` значение `null` пропускает.
