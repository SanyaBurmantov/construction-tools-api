// Cards Google shows but nobody clicks: ≥2 impressions, 0 clicks (or CTR < 10% at ≥5),
// average position ≤ 20, most impressions first; not yet written by us, in stock.
// node export-gsc.js N OUT.json
const fs = require('fs');
const [N, OUT] = [Number(process.argv[2]), process.argv[3]];
const TOK = fs.readFileSync(__dirname + '/../../.tok', 'utf8').trim();
const PAPER = new Set(['Штрихкод', 'Производитель', 'Импортер/Продавец', 'Поставщик', 'Код']);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url, auth) {
  for (let i = 0; i < 6; i++) {
    const r = await fetch(url, auth ? { headers: { authorization: 'Bearer ' + TOK } } : {});
    if (r.status === 429) { await sleep(20000); continue; }
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(r.status + ' ' + url);
    return r.json();
  }
  throw new Error('429 x6 ' + url);
}
const g = JSON.parse(fs.readFileSync(__dirname + '/pages.json', 'utf8'));
const queries = new Map();
for (const r of g.pq) { const s = decodeURIComponent(r.keys[0].split('/product/')[1] || ''); (queries.get(s) || queries.set(s, []).get(s)).push({ q: r.keys[1], imp: r.impressions, pos: Math.round(r.position * 10) / 10 }); }
const pool = JSON.parse(fs.readFileSync(__dirname + '/slugs.json', 'utf8'))
  .filter((r) => r.pos <= 20 && ((r.imp >= 2 && r.cl === 0) || (r.imp >= 5 && r.cl / r.imp < 0.1)))
  .sort((a, b) => b.imp - a.imp || a.pos - b.pos);
(async () => {
  const cards = []; const why = {};
  const skip = (k) => { why[k] = (why[k] || 0) + 1; };
  for (const r of pool) {
    if (cards.length >= N) break;
    const pub = await get(`https://gost.by/api/products/${encodeURIComponent(r.slug)}`);
    await sleep(300);
    if (!pub || pub.redirectTo || pub.locationTo || pub.searchTo) { skip('gone/redirect'); continue; }
    if (pub.unavailable || pub.stockStatus !== 'in_stock') { skip('not in stock'); continue; }
    const a = await get(`https://gost.by/api/admin/products/${pub.id}`, true);
    const lk = [...(a.lockedFields || []), ...(a.aiLockedFields || [])];
    if (a.status !== 'PUBLISHED') { skip('not published'); continue; }
    if (lk.includes('descriptionFull') || lk.includes('descriptionShort') || (a.lockedFields || []).some((f) => f === 'seoTitle' || f === 'seoDescription')) { skip('already written'); await sleep(250); continue; }
    const specs = {};
    for (const s of pub.productSpecs || []) if (!PAPER.has(s.name)) specs[s.name] = s.value;
    const chain = (pub.categoryAncestors || []).map((c) => c.slug).concat(pub.category?.slug || []);
    cards.push({
      id: pub.id, slug: a.slug, name: a.name, brand: a.brand?.name ?? null, category: a.category?.name ?? null,
      root: chain[0], categoryPath: a.category?.pathKey ?? chain.join('/'), sku: a.sku,
      supplierShort: a.descriptionShort, supplierDescription: (a.descriptionFull || '').slice(0, 3000) || null,
      oldSeoTitle: a.seoTitle, oldSeoDescription: a.seoDescription,
      specs: Object.keys(specs).length ? specs : null,
      google: { impressions: r.imp, clicks: r.cl, position: Math.round(r.pos * 10) / 10, queries: queries.get(r.slug) || [] },
    });
    if (cards.length % 25 === 0) { console.error(cards.length, 'cards', JSON.stringify(why)); fs.writeFileSync(OUT, JSON.stringify(cards)); }
    await sleep(300);
  }
  fs.writeFileSync(OUT, JSON.stringify(cards));
  console.error('done', cards.length, 'cards of', pool.length, 'in the pool', JSON.stringify(why));
})().catch((e) => { console.error(e); process.exit(1); });
