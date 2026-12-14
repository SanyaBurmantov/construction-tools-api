# Три карточки по ссылкам владельца · 14 декабря 2026

Первый прогон через `export.js list` (заданные slug'и, уже написанные карточки не пропускаются)
с «оставленными» полями. Опубликовано на gost.by 14.12.2026, флаг «изменено ИИ» на записанных полях.

| Карточка | Записано | Оставлено | Полное, знаков |
| --- | --- | --- | ---: |
| [ТехСтенд РС1100](https://gost.by/product/ustanovka-dlya-promyvki-komponentov-sistemy-ohlazhdeniya-tehstend-rs1100) | все четыре поля | — | 1590 |
| [MIRKA OS343CV](https://gost.by/product/orbitalnaya-ploskoshlifovalnaya-mashinka-mirka-os343cv-75h100mm) | краткое, полное, SEO-заголовок | метаописание (наше, годное) | 1108 |
| [FORCEKRAFT FK-0100-3W](https://gost.by/product/cilindr-gidravlicheskii-dlya-pressa-gidravlicheskogo-20t-v-komplekte-s-nasosom-i-manometrom) | полное | краткое и SEO-пара (наши, годные) | 1063 |

## Производитель

`manufacturer.json`: Mirka OS 343CV — официальная страница https://www.mirka.com/en/p/8991600111/
(орбита 3,0 мм, подошва Grip 33H + Pad Saver, центральный пылеотвод, Abranet 75 мм, 0,72 кг).
FORCEKRAFT FK-0100-3W у производителя не найден; такой же комплект продаётся как JBC-0100-3W —
текст по данным карточки. РС1100 — полные технические данные поставщика.

## Проверки

`check.ts` 3/3 pass против `check-cards.json` (карточки + факты производителя); `cards.json` —
выгрузка для записи и отката. Очередь ИИ: 216 задач, активных нет. На проде все поля совпали.
Откат: `apply.js cards.json rollback.json --rollback`. У Mirka и FORCEKRAFT прежние тексты тоже
были нашими — откат вернёт их, но снимет флаг ИИ с отправленных полей; поставьте его заново через
`POST admin/products/ai-fields`.
