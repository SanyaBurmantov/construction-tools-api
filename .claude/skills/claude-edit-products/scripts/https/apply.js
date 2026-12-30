// Write texts to prod over HTTPS and flag them «изменено ИИ» (the admin PATCH + POST admin/products/ai-fields).
//   node apply.js CARDS.json TEXTS.json [--only=N] [--rollback]
// A card changed since the export (a description or a SEO field that is neither the exported text nor
// ours) is skipped, not overwritten. A repeated run finishes what a broken one left: unsent cards and AI flags. --rollback: TEXTS = rollback.json, no guard, the AI flag is removed.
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
      const exported = { descriptionShort: c.supplierShort, descriptionFull: c.supplierDescription, seoTitle: c.oldSeoTitle, seoDescription: c.oldSeoDescription };
      // rollback.json holds null where the supplier gave no text: put the empty field back.
      const want = (f) => (rollback && t[f] === null ? '' : t[f]);
      const ours = (f) => typeof want(f) === 'string' && norm(live[f]) === norm(want(f));
      const same = (f) => exported[f] === undefined || (f === 'descriptionFull'
        ? norm(live[f]).slice(0, 2900) === norm(exported[f]).slice(0, 2900)
        : norm(live[f]) === norm(exported[f]));
      if (!rollback && FIELDS.some((f) => !same(f) && !ours(f))) {
        console.log('skip (changed since export)', c.slug); skipped++; continue;
      }
      const flagged = (f) => (live.aiLockedFields || []).includes(f);
      const unmarked = FIELDS.filter((f) => ours(f) && (rollback ? flagged(f) : !same(f) && !flagged(f)));
      const body = {};
      for (const f of FIELDS) {
        if (typeof want(f) !== 'string' || ours(f)) continue;
        if (!rollback && norm(t[f]) === norm(exported[f])) continue;
        body[f] = want(f);
      }
      const sent = Object.keys(body);
      if (sent.length) await api('PATCH', `admin/products/${t.id}`, body);
      const mark = [...sent, ...unmarked].sort().join(',');
      if (mark) (done[mark] ||= []).push(t.id);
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
