# API

Отдельного описания API нет: оно расходилось с кодом. Где смотреть:

- **Swagger** — `http://localhost:8000/api` при локальном запуске (вне
  production включён всегда, на проде — только с `SWAGGER_ENABLED=true`);
- **контроллеры** — `backend/src/**/*.controller.ts`, входные данные — DTO рядом;
- **кто что может вызвать** — `.claude/rules/auth.md`: всё, что меняет данные,
  кроме `/auth` и `/account`, закрыто `AdminGuard`.

На проде API живёт под `/api` (`https://gost.by/api/products?limit=1`).
