# Production Docker Deploy

A normal release never touches the server by hand: merge `master` into `prod`
and push — see «GitHub `prod` deployment» below. The manual command is for the
first install and for a rebuild when GitHub is unavailable.

## One Command (first install, manual rebuild)

After filling `.env.prod`:

```bash
sh deploy-prod.sh
```

The script runs:

```bash
docker compose --env-file .env.prod -f docker-compose.prod.yml up -d --build
```

## First Server Setup

1. Install Docker and Docker Compose plugin.
2. Clone the repository on the server.
3. Create env file:

```bash
cp .env.prod.example .env.prod
```

4. Edit `.env.prod`:

- `DOMAIN`: real domain pointed to the server.
- `PUBLIC_ORIGIN`: `https://<DOMAIN>`.
- `DB_PASSWORD`: long random password.
- `ADMIN_TOKEN`: long random admin token (service header `x-admin-token` only).
- `ADMIN_LOGIN` / `ADMIN_PASSWORD`: the initial admin account the API creates on
  first boot (login `admin` by default). In production there is no default
  password: without `ADMIN_PASSWORD` no account is created.
- Keep `PARSER_CRON_ENABLED=false` for the first deploy; after a parser preview
  switch the sources on in `/admin/parsing` (a value saved there wins over the
  environment).

5. Start:

```bash
sh deploy-prod.sh
```

## What It Runs

- `db`: PostgreSQL 15 with persistent `postgres_data` volume.
- `backend`: NestJS API on internal `backend:8000` (HTTP only).
- `worker`: the same image, `node dist/main.worker` — every cron, the parsers, the
  photo mirror, the AI runner. No port; its health is a heartbeat file.
- `frontend`: Nuxt Nitro node-server on internal `frontend:3000` with ISR/SWR route rules.
- `caddy`: public reverse proxy on ports `80` and `443`, automatic TLS for `DOMAIN`.

- `detector`: the AI-text detector, only with `COMPOSE_PROFILES=detector`.

Every supplier's queue is processed every 30 minutes, prices and stock are
re-read from listings every 4–8 hours; batch sizes, delays and switches are in
`/admin/parsing` (`.claude/rules/parsing.md`). The catalogue page cache
refreshes every 30 seconds, the home page every 60.

Memory ceilings are `*_MEM_LIMIT` / `*_NODE_OPTIONS` in `.env.prod`; the compose
defaults are for a 2 GB box (`.claude/rules/infra.md`).

## Backend DB Schema

On a release `auto-deploy.sh` applies new migrations as a separate step: a
`predeploy` backup, then `prisma migrate deploy` in a one-off container, and only
then the new containers. A failed migration is marked rolled back and the
running release stays. The backend container also applies pending migrations on
boot unless `MIGRATE_ON_BOOT=false` (set when the app runs under `DB_APP_USER`).
Migrations are expand → contract — `.claude/rules/database.md`.

The schema is managed by Prisma migrations in `backend/prisma/migrations`. The history
starts with a squashed baseline migration (`00000000000000_init`). Older March migrations are archived in
`backend/prisma/_migrations_archive_pre_baseline` and must not be applied after the
baseline. New schema changes must be added as migrations and committed.

## Useful Commands

```bash
docker compose --env-file .env.prod -f docker-compose.prod.yml ps
docker compose --env-file .env.prod -f docker-compose.prod.yml logs -f backend
# parsers, crons and AI tasks run in their own container (PROCESS_ROLE=worker)
docker compose --env-file .env.prod -f docker-compose.prod.yml logs -f worker
docker compose --env-file .env.prod -f docker-compose.prod.yml logs -f frontend
docker compose --env-file .env.prod -f docker-compose.prod.yml logs -f caddy
docker compose --env-file .env.prod -f docker-compose.prod.yml down
```

## Smoke Test

After deploy:

```bash
curl -I https://$DOMAIN/
curl -I https://$DOMAIN/catalog/
curl https://$DOMAIN/api/products?limit=1
```

Expected public pages should include `cache-control: s-maxage=... stale-while-revalidate`.

## GitHub `prod` deployment

The server checks the GitHub `prod` branch every two minutes with
`construction-tools-deploy.timer`. Work goes straight to `master`; a release is a
merge of `master` into `prod`. GitHub Actions (`ci.yml`) runs lint, tests and
both builds and, for `prod`, pushes the images to `ghcr.io`; the server waits
for that check, pulls the images, backs up and migrates, starts the
containers and checks the public site. CI failed → nothing is deployed and
Telegram says so. Health checks failed → the previous images come back in
seconds and the commit goes to `/opt/construction-tools/failed.sha`. No answer
from CI for 30 minutes → the images are built on the server; while CI is still
running, the release waits.

The server only deploys `prod`. Its checkout is `/opt/construction-tools/app`; secrets
are in the untracked, root-readable `.env.prod` file there.

```bash
systemctl status construction-tools-deploy.timer
journalctl -u construction-tools-deploy.service -n 100 --no-pager
systemctl start construction-tools-deploy.service # check immediately
cat /opt/construction-tools/deployed.sha
```

Daily compressed PostgreSQL backups are made by
`construction-tools-backup.timer` into `/opt/construction-tools/backups`. They
are kept three days while S3 is not confirmed; after a verified upload only
the newest stays on disk (the older ones are in S3). Restore a backup into an empty database with
`gunzip -c <backup>.sql.gz | docker compose --env-file .env.prod -f
docker-compose.prod.yml exec -T db psql -U postgres -d construction_tools`.
Each dump is also uploaded off-site to S3 (hoster.by MinIO, `S3_ENDPOINT`,
`S3_ACCESS_KEY`, `S3_SECRET_KEY` and `S3_BACKUP_BUCKET` in `.env.prod`): `daily/` kept 14 days, and the first dump of
each month copied to `monthly/` and kept 180 days — the script creates the
bucket and (re)applies that expiry rule on every run. An upload failure leaves
the local backup and the run successful (a pre-migration backup must not block
a release on an S3 outage); the watchdog alerts when the last verified upload
is older than 26 h. Restore from S3:

```bash
curl --aws-sigv4 "aws:amz:us-east-1:s3" --user "${S3_BACKUP_ACCESS_KEY:-$S3_ACCESS_KEY}:${S3_BACKUP_SECRET_KEY:-$S3_SECRET_KEY}" \
  "${S3_BACKUP_ENDPOINT:-$S3_ENDPOINT}/$S3_BACKUP_BUCKET?list-type=2&prefix=daily/"      # list
curl --aws-sigv4 "aws:amz:us-east-1:s3" --user "${S3_BACKUP_ACCESS_KEY:-$S3_ACCESS_KEY}:${S3_BACKUP_SECRET_KEY:-$S3_SECRET_KEY}" \
  -o backup.sql.gz "${S3_BACKUP_ENDPOINT:-$S3_ENDPOINT}/$S3_BACKUP_BUCKET/daily/<name>.sql.gz"
```

then restore `backup.sql.gz` as above. (`S3_BACKUP_ENDPOINT` / `_ACCESS_KEY` /
`_SECRET_KEY` are optional: unset, the script uses the common `S3_*` ones.)

**Restores are rehearsed**: `construction-tools-backup-drill.timer` (Sundays 05:10)
restores the newest dump into a throwaway database and checks it; the watchdog
alerts when no drill has passed for 8 days (`.claude/rules/database.md`).

Next to every dump goes `daily/config-<time>.tar.gz`: `.env.prod` and Caddy's
`/data` volume (as `_data/`, the TLS certificates). On a new server: put
`.env.prod` into `/opt/construction-tools/app`, start the stack once so the
`caddy_data` volume exists, stop Caddy, copy `_data/*` into that volume's
mount point (`docker volume inspect app_caddy_data`) and start it again.

Product photos are in the public-read bucket `S3_MEDIA_BUCKET`
(`gost-by-media`); the worker fills it by itself and nothing about it needs
restoring — `ImageMirror` in the database maps supplier URLs to objects.

## Host watchdog (502s, OOM restarts)

`construction-tools-watchdog.timer` runs `deploy/watchdog.sh` every two
minutes. It checks `https://$DOMAIN/` and `https://$DOMAIN/api/health/ready`
(expects 200) and, via `docker inspect`, each container's `State.Health`,
`RestartCount` and `State.OOMKilled`. It sends to the same Telegram bot/chat as
the backend (`TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID` from `.env.prod`) when
the site or API fails two checks in a row, a container's `RestartCount` grew
(saying whether it was OOM-killed by its `mem_limit`, with `docker stats`
memory for frontend/backend), or a container is unhealthy/not running for two
checks — once per incident, plus a "recovered" message. State lives in
`/var/lib/construction-tools/watchdog.state`. Runs are skipped while
`auto-deploy.sh` holds its lock, and a recreated container (new id) is
re-baselined rather than reported as a restart. Without the Telegram variables
it only logs to the journal.

Install the units (same layout as the deploy and backup timers):

```bash
cd /opt/construction-tools/app
install -m 755 deploy/auto-deploy.sh /usr/local/sbin/construction-tools-auto-deploy
install -m 755 deploy/backup-db.sh   /usr/local/sbin/construction-tools-backup
install -m 755 deploy/watchdog.sh    /usr/local/sbin/construction-tools-watchdog
install -m 755 deploy/backup-drill.sh /usr/local/sbin/construction-tools-backup-drill
install -m 644 deploy/construction-tools-*.service deploy/construction-tools-*.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now construction-tools-deploy.timer construction-tools-backup.timer construction-tools-watchdog.timer construction-tools-backup-drill.timer

systemctl start construction-tools-watchdog.service   # one run now
journalctl -u construction-tools-watchdog.service -n 50 --no-pager
cat /var/lib/construction-tools/watchdog.state
```

The units run the copies in `/usr/local/sbin`. After a successful release
auto-deploy refreshes those copies itself (and installs the backup-drill
units), so the `install` lines are for the first setup only; a changed deploy,
backup or watchdog **unit** file still has to be installed by hand.

The watchdog cannot report the host itself being down (or out of network):
`.github/workflows/uptime.yml` checks the site from outside every 5 minutes, and
`synthetic.yml` walks it as a buyer every hour.

## Парсеры на проде: что делать руками

Обычно — ничего: кроны, повторы, прокси и сторож работают сами. Этот раздел — для
проверки и для случаев, когда источник встал. Как всё устроено —
`.claude/rules/parsing.md`; команды с примерами — `.claude/skills/parser-ops/SKILL.md`;
новый поставщик — `.claude/skills/add-parser/SKILL.md`.

Источники: `th-tools`, `tools-by`, `dukon`, `b2bit`. `7745.by` поставщиком не был и не
нужен.

### Посмотреть

- `/admin/parsing` — всё сразу: включён ли источник, прямой доступ или прокси,
  «блокирует» ли поставщик, очередь, свежесть цен, запуски, ошибки.
- `GET /api/health/parser` — то же для машины (сессия админа или `x-admin-token`).
- Telegram: сторож пишет о проблеме один раз и ещё раз — когда прошло.

Как выглядит норма: десятки тысяч `PENDING` — это круг полного разбора (1–2
недели), а не затор. Цены и наличие обновляют обходы списков (`<код>-prices`):
th-tools и tools-by раз в 4 часа, dukon раз в 8 часов и сам обход идёт больше
4 часов. Доля предложений старше 48 часов — доли процента.

### Если источник встал

1. **Выключен** — общий переключатель или сам источник в `/admin/parsing`.
2. **Поставщик нас не пускает** («блокирует»). Пачки не запускаются, чтобы не
   жечь попытки. Режим `auto` уходит на прокси сам; th-tool.by с ноября работает
   только через белорусский прокси (`always`). Умер прокси — добавить другой там
   же, в `/admin/parsing`.
3. **Каждая пачка падает** — `GET /api/admin/queue/errors`. Обычно сайт сменил
   вёрстку: проверить разбор без записи через
   `POST /api/admin/source-products/preview` (`sourceId`, `url`), починить селектор,
   добавить страницу в `fixtures/`.
4. **Воркер молчит** (503 «Воркер парсеров не отвечает») — контейнер
   `construction-tools-worker`: `docker ps`, логи.

После починки: «Повторить проблемные» возвращает `FAILED` и `SKIPPED` в очередь.
«Перечитать всё» ставит в очередь весь источник — это круг на неделю или две, для
одной только цены не нужно.

### Правила, которые нельзя нарушать

- Пачка — не больше 150 для th-tools, tools-by и dukon, один запрос за раз,
  пауза 2–3 с (владелец, 23.11.2026). Быстрее — это бан.
- Не ослаблять пороги свежести, чтобы экран стал зелёным.
- Новый источник или категория — сначала preview, потом пачка в 5 адресов, и
  только потом крон.
- Схема базы меняется только миграциями, никогда `prisma db push`.
