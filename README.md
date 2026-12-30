# gost.by — каталог инструмента для организаций

Сайт [gost.by](https://gost.by): товары четырёх поставщиков (th-tool.by,
dukon.by, tools.by, b2bit.by) собираются парсерами в один каталог, цена и
наличие обновляются сами, заказы — для организаций и ИП по счёту.

- `backend/` — NestJS 11 + Prisma 5 + PostgreSQL 15; один код, два процесса:
  API и `worker` (кроны, парсеры, ИИ-задачи).
- `frontend/` — Nuxt 4 (SSR), витрина и админка `/admin`.
- `detector/` — детектор ИИ-текста, отдельный контейнер, по умолчанию выключен.
- `deploy/`, `docker-compose*.yml` — прод на одном сервере.

## Запустить локально

```bash
docker compose up
```

Подробно (Docker, без Docker, первый парсинг) — [docs/setup.md](docs/setup.md).

## Где что описано

| Что | Где |
| --- | --- |
| **С чего начать, правила, которые нельзя ломать** | [CLAUDE.md](CLAUDE.md) |
| Как устроена каждая область и почему | `.claude/rules/*.md` (таблица — в CLAUDE.md) |
| Пошаговые процедуры: парсеры, выкатка, проверка прода, тексты, SEO-замеры | `.claude/skills/*/SKILL.md` |
| Прод: выкатка, бэкапы, сторож, парсеры | [docs/production.md](docs/production.md) |
| Как нормализовать поля нового поставщика | [docs/supplier-fields.md](docs/supplier-fields.md) |
| «Похожие», совместимость, размерные ряды | [docs/recommendations.md](docs/recommendations.md) |
| Открытые долги и даты замеров | [ToDo.md](ToDo.md) |
| Разборы аварий | [docs/postmortems/](docs/postmortems/README.md) |
| Записи прогонов текстов (было / стало / откат) | `ai-pilot/` |

Старые аудиты и планы удалены 30.12.2026, они есть в истории git
(`git show f5cba01:audit/seo.md`).
