// HTTPS stand-in for claude-edit-products apply.js + mark-ai.js (SSH closed).
// node apply-https.js CARDS.json FINAL.json [--only=N] [--rollback]
// Guard: a card whose live description is no longer the exported supplier text
// (someone wrote it since the export) is skipped, not overwritten.
const fs = require('fs');
const [CARDS, FINAL] = process.argv.slice(2);
const only = Number((process.argv.find((a) => a.startsWith('--only=')) || '').slice(7)) || Infinity;
const rollback = process.argv.includes('--rollback');
const TOK = fs.readFileSync(__dirname + '/../.tok', 'utf8').trim();
const FIELDS = ['descriptionShort', 'descriptionFull', 'seoTitle', 'seoDescription'];
const cards = new Map(JSON.parse(fs.readFileSync(CARDS, 'utf8')).map((c) => [c.id, c]));
const items = JSON.parse(fs.readFileSync(FINAL, 'utf8')).slice(0, only);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function call(method, path, body) {
  for (let i = 0; i < 6; i++) {
    const r = await fetch('https://gost.by/api/' + path, {
      method, headers: { authorization: 'Bearer ' + TOK, 'content-type': 'application/json', 'x-requested-with': 'XMLHttpRequest' },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (r.status === 429 || r.status >= 502) { await sleep(15000); continue; }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`${method} ${path} ${r.status} ${JSON.stringify(j).slice(0, 300)}`);
    return j;
  }
  throw new Error('retries exhausted ' + path);
}
const norm = (s) => (s ?? '').trim();
(async () => {
  const done = {}; let skipped = 0, failed = 0;
  for (const t of items) {
    const c = cards.get(t.id);
    try {
      const live = await call('GET', `admin/products/${t.id}`);
      if (!rollback && (norm(live.descriptionShort) !== norm(c.supplierShort) || norm(live.descriptionFull).slice(0, 2900) !== norm(c.supplierDescription).slice(0, 2900))) {
        console.log('skip (changed since export)', c.slug); skipped++; continue;
      }
      const body = {};
      for (const f of FIELDS) if (typeof t[f] === 'string' && t[f] !== live[f]) body[f] = t[f];
      if (!Object.keys(body).length) continue;
      await call('PATCH', `admin/products/${t.id}`, body);
      const key = Object.keys(body).sort().join(',');
      (done[key] ||= []).push(t.id);
    } catch (e) { console.log('FAIL', c?.slug, e.message); failed++; }
    await sleep(350);
  }
  let written = 0;
  for (const [key, ids] of Object.entries(done)) {
    written += ids.length;
    for (let i = 0; i < ids.length; i += 100)
      await call('POST', 'admin/products/ai-fields', { ids: ids.slice(i, i + 100), fields: key.split(','), ...(rollback ? { remove: true } : {}) });
  }
  fs.writeFileSync(FINAL + '.applied.json', JSON.stringify(done));
  console.log(JSON.stringify({ written, skipped, failed, groups: Object.fromEntries(Object.entries(done).map(([k, v]) => [k, v.length])) }));
})().catch((e) => { console.error(e); process.exit(1); });
