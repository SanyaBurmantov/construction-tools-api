// Pick cards for a rewrite over HTTPS (when SSH to prod is closed). Read-only.
// Same card shape as ../export.sql; skips cards whose descriptions we or an admin already wrote.
//
//   node export.js sections N SEED OUT.json SLUG[,SLUG…]   random in-stock cards under these category slugs
//   node export.js core     N SEED OUT.json [EXCLUDE_SLUGS] random in-stock cards of the core catalogue
//                                                         (≤3 per category), outside EXCLUDE_SLUGS
//   node export.js gsc      N GSC.json OUT.json [MAXPOS]  pages Google shows but nobody clicks (gsc-pages.mjs
//                                                         output): avg position ≤ MAXPOS (20), ≥2 impressions
//                                                         and 0 clicks or ≥5 at CTR<10%, most impressions first
//   node export.js list     LIST.txt GSC.json|- OUT.json  these cards, in this order (/traffic-polish): one line
//                                                         «slug<TAB>why»; Google figures from GSC.json if given;
//                                                         cards we or an admin wrote stay in, with their locks —
//                                                         the run reviews their text too
const fs = require('fs'), crypto = require('crypto');
const { api, sleep, cardOf, isFree } = require('./lib');
const [mode, nArg, arg3, OUT, arg5] = process.argv.slice(2);
const N = Number(nArg);
const md5 = (s) => crypto.createHash('md5').update(s).digest('hex');
const why = {}; const skip = (k) => { why[k] = (why[k] || 0) + 1; };
const cards = [];
/** gsc-pages.mjs output → the product slug's Google figures and queries. */
function gscOf(file) {
  const g = JSON.parse(fs.readFileSync(file, 'utf8'));
  const slug = (u) => decodeURIComponent(u.split('/product/')[1] || '').replace(/[?#].*$/, '');
  const queries = new Map();
  for (const r of g.pq || []) { const s = slug(r.keys[0]); (queries.get(s) || queries.set(s, []).get(s)).push({ q: r.keys[1], imp: r.impressions, pos: Math.round(r.position * 10) / 10 }); }
  const pages = g.pages.map((r) => ({ slug: slug(r.keys[0]), imp: r.impressions, cl: r.clicks, pos: r.position }));
  const google = (r) => ({ from: g.from, to: g.to, impressions: r.imp, clicks: r.cl, position: Math.round(r.pos * 10) / 10, queries: queries.get(r.slug) || [] });
  return { g, pages, google };
}
const save = () => fs.writeFileSync(OUT, JSON.stringify(cards));
async function take(id, slug, extra, pubKnown, { anyCard = false } = {}) {
  const pub = pubKnown || (await api('GET', `products/${encodeURIComponent(slug)}`));
  if (!pub || pub.redirectTo || pub.locationTo || pub.searchTo) return skip('gone/redirect'), null;
  if (!anyCard && (pub.unavailable || pub.stockStatus !== 'in_stock')) return skip('not in stock'), null;
  const a = await api('GET', `admin/products/${id || pub.id}`);
  if (!a || (anyCard ? a.status !== 'PUBLISHED' : !isFree(a))) return skip('already written / not published'), null;
  const c = cardOf(a, pub, extra);
  cards.push(c);
  if (cards.length % 25 === 0) { console.error(cards.length, 'cards', JSON.stringify(why)); save(); }
  return c;
}
(async () => {
  if (mode === 'sections') {
    const ids = new Map();
    for (const slug of arg5.split(',')) {
      for (let page = 1; ; page++) {
        const j = await api('GET', `products?categorySlug=${slug}&inStock=true&limit=100&page=${page}`);
        for (const p of j.data) ids.set(p.id, p.slug);
        await sleep(600);
        if (page >= j.pagination.pages) break;
      }
    }
    const order = [...ids].sort((x, y) => (md5(x[0] + arg3) < md5(y[0] + arg3) ? -1 : 1));
    console.error('in stock under', arg5, order.length);
    for (const [id, slug] of order) { if (cards.length >= N) break; await take(id, slug); await sleep(400); }
  } else if (mode === 'core') {
    const exclude = (arg5 || '').split(',').filter(Boolean);
    const total = (await api('GET', 'products?inStock=true&core=1&limit=1')).pagination.total;
    const pages = Math.ceil(total / 24); const seen = new Set(); const perCat = new Map();
    const h = (s) => parseInt(md5(s).slice(0, 8), 16);
    for (let k = 0; cards.length < N && k < 20 * N; k++) {
      const j = await api('GET', `products?inStock=true&core=1&limit=24&page=${1 + (h(arg3 + ':' + k) % pages)}`);
      await sleep(500);
      const list = j.data.filter((p) => !seen.has(p.id)); const p = list[h(arg3 + 'p' + k) % Math.max(1, list.length)];
      if (!p) continue; seen.add(p.id);
      const pub = await api('GET', `products/${p.slug}`);
      const chain = (pub?.categoryAncestors || []).map((c) => c.slug).concat(pub?.category?.slug || []);
      if (chain.some((s) => exclude.includes(s))) { skip('excluded section'); continue; }
      if ((perCat.get(pub?.category?.id) || 0) >= 3) { skip('3 per category'); continue; }
      if (await take(p.id, p.slug, {}, pub)) perCat.set(pub.category.id, (perCat.get(pub.category.id) || 0) + 1);
      await sleep(400);
    }
  } else if (mode === 'gsc') {
    const { g, pages, google } = gscOf(arg3); const maxPos = Number(arg5) || 20;
    const pool = pages.filter((r) => r.pos <= maxPos && ((r.imp >= 2 && r.cl === 0) || (r.imp >= 5 && r.cl / r.imp < 0.1)))
      .sort((x, y) => y.imp - x.imp || x.pos - y.pos);
    console.error('pool', pool.length, 'pages', g.from, '…', g.to);
    for (const r of pool) {
      if (cards.length >= N) break;
      await take(null, r.slug, { google: google(r) });
      await sleep(300);
    }
  } else if (mode === 'list') {
    const gsc = arg3 && arg3 !== '-' ? gscOf(arg3) : null;   // nArg is the list here
    const bySlug = new Map((gsc?.pages || []).map((r) => [r.slug, r]));
    const rows = fs.readFileSync(nArg, 'utf8').split('\n').map((l) => l.split('\t')).filter(([s]) => s?.trim());
    for (const [slug, reason] of rows) {
      const r = bySlug.get(slug.trim());
      await take(null, slug.trim(), { why: reason?.trim() || null, ...(r ? { google: gsc.google(r) } : {}) }, null, { anyCard: true });
      await sleep(400);
    }
  } else { console.error(fs.readFileSync(__filename, 'utf8').split('\n').slice(0, 16).join('\n')); process.exit(1); }
  save();
  console.error('done', cards.length, 'cards', JSON.stringify(why));
})().catch((e) => { console.error(e); process.exit(1); });
