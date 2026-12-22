# To do при деплое

Осталось одно — **DKIM для gost.by**.

Почта работает (SMTP hoster.by, письма о заказах и подтверждение e-mail),
SPF и DMARC (`p=none`, отчёты на admin@gost.by) в DNS есть. Записи DKIM на
22.12.2026 по обычным селекторам не видно, а без неё Gmail и Mail.ru чаще
кладут письма в спам.

- [ ] Включить DKIM для gost.by в панели hoster.by (она добавит TXT-запись).
- [ ] Недели через две посмотреть отчёты DMARC; если чужих отправителей нет —
      сменить `p=none` на `p=quarantine`.

Остальное из этого списка сделано: переменные почты — `.env.prod.example`,
`.claude/rules/notifications.md`; ИИ-задачи теперь на DeepSeek —
`.claude/rules/ai-tasks.md`. Прежний текст: `git show 28db338:toDoDeploy.md`.
