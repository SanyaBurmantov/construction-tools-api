// Write category texts to prod over HTTPS: PATCH /admin/categories/:id with the changed fields only.
//   node apply.js CARDS.json TEXTS.json [--only=N] [--rollback]
// A category whose live text is no longer the exported one (someone wrote it since the export) is
// skipped, not overwritten. --rollback: TEXTS = rollback.json (`old` of each card), no guard.
// `description: null` in a rollback clears the text. Category has no AI flag (`aiLockedFields`).
const fs = require('fs');
const { api, sleep } = require('../../claude-edit-products/scripts/https/lib');
const [CARDS, TEXTS] = process.argv.slice(2);
const only = Number((process.argv.find((a) => a.startsWith('--only=')) || '').slice(7)) || Infinity;
const rollback = process.argv.includes('--rollback');
const FIELDS = ['description', 'seoTitle', 'seoDescription'];
const cards = new Map(JSON.parse(fs.readFileSync(CARDS, 'utf8')).map((c) => [c.id, c]));
const norm = (s) => (s ?? '').trim();
(async () => {
  let written = 0, skipped = 0, failed = 0;
  for (const t of JSON.parse(fs.readFileSync(TEXTS, 'utf8')).slice(0, only)) {
    const c = cards.get(t.id);
    try {
      const live = await api('GET', `categories/${encodeURIComponent(c.slug)}`);
      if (!rollback && FIELDS.some((f) => norm(live[f]) !== norm(c.old[f]))) { console.log('skip (changed since export)', c.slug); skipped++; continue; }
      const body = {};
      for (const f of FIELDS) if (f in t && (rollback || norm(t[f]) !== norm(c.old[f]))) body[f] = t[f] === null ? null : norm(t[f]);
      if (!Object.keys(body).length) { skipped++; continue; }
      await api('PATCH', `admin/categories/${t.id}`, body);
      written++; console.log('ok', c.slug, Object.keys(body).join(','));
    } catch (e) { failed++; console.log('FAIL', c?.slug ?? t.id, e.message); }
    await sleep(500);
  }
  console.log(JSON.stringify({ written, skipped, failed }));
})();
