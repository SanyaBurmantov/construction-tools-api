// Category cards for a text run, over HTTPS (read-only; public API only — category texts are public).
//   node export.js LIST.txt GSC.json OUT.json
// LIST.txt — «slug<TAB>why» (gsc-top.mjs category …). GSC.json — gsc-top.mjs's gsc.json, for each
// page's figures and queries. OUT.json is the writer's input and the rollback (`old`).
// A hidden category, one with no products (a count of 0 is never listed — a bug, not a text task)
// and one under an advertised branch (content/ads/advertised-categories.txt — the ad clicks land
// there; owner, 2026-12-15) are skipped unless --advertised.
const fs = require('fs'), path = require('path');
const { api, sleep } = require('../../claude-edit-products/scripts/https/lib');
const [LIST, GSC, OUT] = process.argv.slice(2);
const withAdvertised = process.argv.includes('--advertised');
const ADS = path.resolve(__dirname, '../../../../content/ads/advertised-categories.txt');
const advertised = fs.readFileSync(ADS, 'utf8').split('\n').map((l) => l.trim().split('/').pop()).filter(Boolean);
const g = GSC && GSC !== '-' ? JSON.parse(fs.readFileSync(GSC, 'utf8')) : { pages: [], pq: [] };
const slugOf = (u) => (u.match(/\/catalog\/([^/?#]+)$/) || [])[1];
const pageOf = new Map(g.pages.map((r) => [slugOf(r.keys[0]), r]).filter(([s]) => s));
const queriesOf = new Map();
for (const r of g.pq) { const s = slugOf(r.keys[0]); if (s) (queriesOf.get(s) || queriesOf.set(s, []).get(s)).push({ q: r.keys[1], imp: r.impressions, pos: Math.round(r.position * 10) / 10 }); }
const MAX_NAMES = 300;
(async () => {
  const cards = [], skipped = {};
  const skip = (why) => (skipped[why] = (skipped[why] || 0) + 1);
  const rows = fs.readFileSync(LIST, 'utf8').split('\n').map((l) => l.split('\t')).filter(([s]) => s?.trim());
  for (const [rawSlug, why] of rows) {
    const slug = rawSlug.trim();
    const c = await api('GET', `categories/${encodeURIComponent(slug)}`);
    if (!c) { skip('gone'); continue; }
    if (c.isVisible === false) { skip('hidden'); continue; }
    if (!c.productCount) { skip('no products'); continue; }
    const chain = (c.ancestors || []).map((a) => a.slug).concat(c.slug);
    if (!withAdvertised && chain.some((s) => advertised.includes(s))) { skip('advertised'); continue; }
    // What is inside, in the storefront's default order: names are the source of facts.
    const names = [], brands = {};
    for (let page = 1; names.length < MAX_NAMES; page++) {
      const j = await api('GET', `products?categorySlug=${encodeURIComponent(slug)}&limit=100&page=${page}`);
      for (const p of j?.data || []) { names.push(p.name); if (p.brand?.name) brands[p.brand.name] = (brands[p.brand.name] || 0) + 1; }
      if (!j || page >= j.pagination.pages) break;
      await sleep(300);
    }
    const r = pageOf.get(slug);
    cards.push({
      id: c.id, slug, name: c.name, nameShared: c.nameShared,
      path: (c.ancestors || []).map((a) => a.name).concat(c.name).join(' › '),
      productCount: c.productCount,
      children: (c.children || []).filter((k) => k.productCount > 0).map((k) => ({ name: k.name, slug: k.slug, productCount: k.productCount })),
      brands: Object.entries(brands).sort((a, b) => b[1] - a[1]).slice(0, 20).map(([b]) => b),
      productNames: names,
      old: { name: c.name, description: c.description ?? null, seoTitle: c.seoTitle ?? '', seoDescription: c.seoDescription ?? '' },
      why: why?.trim() || null,
      google: r ? { from: g.from, to: g.to, impressions: r.impressions, clicks: r.clicks, position: Math.round(r.position * 10) / 10, queries: queriesOf.get(slug) || [] } : null,
    });
    await sleep(300);
  }
  fs.writeFileSync(OUT, JSON.stringify(cards, null, 1));
  console.error('done', cards.length, 'categories', JSON.stringify(skipped));
})().catch((e) => { console.error(e); process.exit(1); });
