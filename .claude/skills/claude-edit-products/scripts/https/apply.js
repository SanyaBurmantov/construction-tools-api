// Write texts to prod over HTTPS and flag them «изменено ИИ» (the admin PATCH + POST admin/products/ai-fields).
//   node apply.js CARDS.json TEXTS.json [--only=N] [--rollback]
// A card whose live description is no longer the exported supplier text (written since the export)
// is skipped, not overwritten. --rollback: TEXTS = rollback.json, no guard, the AI flag is removed.
// Only the fields that differ are sent: the PATCH locks exactly those (lockedFields). A field equal to
// its exported value is «kept» (check.ts) and not sent — the export cuts a description at 3 000 characters,
// so sending it back would cut the live one.
const fs = require('fs');
const { api, sleep } = require('./lib');
const [CARDS, TEXTS] = process.argv.slice(2);
const only = Number((process.argv.find((a) => a.startsWith('--only=')) || '').slice(7)) || Infinity;
const rollback = process.argv.includes('--rollback');
const FIELDS = ['descriptionShort', 'descriptionFull', 'seoTitle', 'seoDescription'];
const cards = new Map(JSON.parse(fs.readFileSync(CARDS, 'utf8')).map((c) => [c.id, c]));
const items = JSON.parse(fs.readFileSync(TEXTS, 'utf8')).slice(0, only);
const norm = (s) => (s ?? '').trim();
(async () => {
  const done = {}; let skipped = 0, failed = 0;
  for (const t of items) {
    const c = cards.get(t.id);
    try {
      const live = await api('GET', `admin/products/${t.id}`);
      if (!rollback && (norm(live.descriptionShort) !== norm(c.supplierShort) ||
          norm(live.descriptionFull).slice(0, 2900) !== norm(c.supplierDescription).slice(0, 2900))) {
        console.log('skip (changed since export)', c.slug); skipped++; continue;
      }
      const exported = { descriptionShort: c.supplierShort, descriptionFull: c.supplierDescription, seoTitle: c.oldSeoTitle, seoDescription: c.oldSeoDescription };
      const body = {};
      for (const f of FIELDS) {
        if (typeof t[f] !== 'string' || t[f] === live[f]) continue;
        if (!rollback && norm(t[f]) === norm(exported[f])) continue;
        body[f] = t[f];
      }
      if (!Object.keys(body).length) continue;
      await api('PATCH', `admin/products/${t.id}`, body);
      (done[Object.keys(body).sort().join(',')] ||= []).push(t.id);
    } catch (e) { console.log('FAIL', c?.slug, e.message); failed++; }
    await sleep(350);
  }
  let written = 0;
  for (const [key, ids] of Object.entries(done)) {
    written += ids.length;
    for (let i = 0; i < ids.length; i += 100)
      await api('POST', 'admin/products/ai-fields', { ids: ids.slice(i, i + 100), fields: key.split(','), ...(rollback ? { remove: true } : {}) });
  }
  console.log(JSON.stringify({ written, skipped, failed, groups: Object.fromEntries(Object.entries(done).map(([k, v]) => [k, v.length])) }));
})().catch((e) => { console.error(e); process.exit(1); });
