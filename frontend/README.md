# Frontend

Витрина и админка gost.by: Nuxt 4 (Vue 3), SSR, SCSS, без UI-библиотек. Общие
правила — [../CLAUDE.md](../CLAUDE.md); подробности: рендер, кэш и адреса —
`../.claude/rules/frontend-rendering.md`, дизайн-система — `frontend-ui.md`,
админка — `admin.md`, каталог — `catalog-storefront.md`.

## Команды

```bash
npm ci
npm run dev      # http://localhost:3000, нужен бэкенд на :8000
npm run lint
npm test
npm run build
```

Node ≥ 22.12: на Node < 22 сборка падает с
`crypto.hash is not a function`.

## Как фронт ходит в API

- браузер — на `NUXT_PUBLIC_API_BASE` (в проде `/api`), сервер при SSR — на
  `API_BASE_SERVER` (в проде `http://backend:8000`);
- `/api/*` проксирует `server/api/[...path].ts` во время работы. Не заменяй его
  прокси в `routeRules`: он вшивает `localhost:8000` в сборку;
- кука сессии — `Path=/api`, SSR её не видит. Ничего личного в общий HTML не
  рендерим: он лежит в кэше страниц и отдаётся всем.

## Где что

- `app/pages/` — страницы; `catalog/`, `catalog/[category]` и
  `catalog/[category]/[brand]` рисует один `components/catalog/CatalogView.vue`;
- `app/pages/admin/` — админка, `layouts/admin.vue` — вход и меню;
- `app/components/ui/` — примитивы `Ui*`, `assets/scss/tokens.scss` — токены: это
  вся дизайн-система;
- `app/composables/`, `app/utils/`, `app/types/api.ts` — общая логика и типы;
- `server/routes/` — sitemap, robots, ленты товаров; `server/middleware/` —
  канонические и старые адреса, ключ кэша, защита `/_ipx`;
- `server/storage/bounded-*.ts` — ограниченный кэш страниц.

Сроки кэша страниц — `routeRules` в `nuxt.config.ts`, что в кэш не попадает —
`server/utils/page-cache-skip.ts`.
