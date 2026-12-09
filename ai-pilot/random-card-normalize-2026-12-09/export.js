// HTTPS stand-in for claude-edit-products/export.sql (SSH is closed): the same card shape.
// node export.js N SEED OUT.json   (token in ../.tok)
const fs = require('fs'), crypto = require('crypto');
const [N, SEED, OUT] = [Number(process.argv[2]), process.argv[3], process.argv[4]];
const TOK = fs.readFileSync(__dirname + '/../.tok', 'utf8').trim();
const ROOTS = ['osnastka-k-elektroinstrumentu', 'nerzhaveyushchii-krepezh', 'pnevmaticheskoe-i-gidravlicheskoe-oborudovanie'];
const PAPER = new Set(['Штрихкод', 'Производитель', 'Импортер/Продавец', 'Поставщик', 'Код']);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url, auth) {
  for (let i = 0; i < 5; i++) {
    const r = await fetch(url, auth ? { headers: { authorization: 'Bearer ' + TOK } } : {});
    if (r.status === 429) { await sleep(15000); continue; }
    if (!r.ok) throw new Error(r.status + ' ' + url);
    return r.json();
  }
  throw new Error('429 x5 ' + url);
}
(async () => {
  const ids = new Map();
  for (const slug of ROOTS) {
    for (let page = 1; ; page++) {
      const j = await get(`https://gost.by/api/products?categorySlug=${slug}&inStock=true&limit=100&page=${page}`);
      for (const p of j.data) ids.set(p.id, p.slug);
      await sleep(600);
      if (page >= j.pagination.pages) break;
    }
  }
  const order = [...ids].sort((a, b) => {
    const h = (id) => crypto.createHash('md5').update(id + SEED).digest('hex');
    return h(a[0]) < h(b[0]) ? -1 : 1;
  });
  console.error('in stock', order.length);
  const cards = []; let seen = 0, locked = 0;
  for (const [id, slug] of order) {
    if (cards.length >= N) break;
    seen++;
    const a = await get(`https://gost.by/api/admin/products/${id}`, true);
    const lk = [...(a.lockedFields || []), ...(a.aiLockedFields || [])];
    if (a.status !== 'PUBLISHED' || a.stockStatus !== 'in_stock' ||
        lk.includes('descriptionFull') || lk.includes('descriptionShort') ||
        (a.lockedFields || []).some((f) => f === 'seoTitle' || f === 'seoDescription')) { locked++; await sleep(250); continue; }
    const pub = await get(`https://gost.by/api/products/${slug}`);
    const specs = {};
    for (const s of pub.productSpecs || []) if (!PAPER.has(s.name)) specs[s.name] = s.value;
    const path = (pub.categoryAncestors || []).map((c) => c.slug).concat(a.category?.slug || []).join('/');
    cards.push({
      id, slug: a.slug, name: a.name, brand: a.brand?.name ?? null, category: a.category?.name ?? null,
      root: path.split('/')[0], categoryPath: a.category?.pathKey ?? path, sku: a.sku,
      supplierShort: a.descriptionShort, supplierDescription: (a.descriptionFull || '').slice(0, 3000) || null,
      oldSeoTitle: a.seoTitle, oldSeoDescription: a.seoDescription,
      specs: Object.keys(specs).length ? specs : null,
      variantLine: a.variantLine || null, variantLabel: a.variantLabel || null,
    });
    if (cards.length % 50 === 0) console.error(cards.length, 'cards,', seen, 'seen,', locked, 'skipped');
    await sleep(400);
  }
  fs.writeFileSync(OUT, JSON.stringify(cards));
  console.error('done', cards.length, 'cards;', seen, 'seen;', locked, 'skipped as written/locked');
})().catch((e) => { console.error(e); process.exit(1); });
