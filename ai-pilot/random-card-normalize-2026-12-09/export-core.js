// Top-up for /random-card-normalize: random in-stock CORE products outside the advertised roots.
// node export-core.js N SEED OUT.json
const fs = require('fs'), crypto = require('crypto');
const [N, SEED, OUT] = [Number(process.argv[2]), process.argv[3], process.argv[4]];
const TOK = fs.readFileSync(__dirname + '/../.tok', 'utf8').trim();
const ADV = ['osnastka-k-elektroinstrumentu', 'nerzhaveyushchii-krepezh', 'pnevmaticheskoe-i-gidravlicheskoe-oborudovanie'];
const PAPER = new Set(['Штрихкод', 'Производитель', 'Импортер/Продавец', 'Поставщик', 'Код']);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url, auth) {
  for (let i = 0; i < 6; i++) {
    const r = await fetch(url, auth ? { headers: { authorization: 'Bearer ' + TOK } } : {});
    if (r.status === 429) { await sleep(20000); continue; }
    if (!r.ok) throw new Error(r.status + ' ' + url);
    return r.json();
  }
  throw new Error('429 x6 ' + url);
}
const h = (s) => parseInt(crypto.createHash('md5').update(s).digest('hex').slice(0, 8), 16);
(async () => {
  const total = (await get('https://gost.by/api/products?inStock=true&core=1&limit=1')).pagination.total;
  const pages = Math.ceil(total / 24);
  const cards = []; const seenIds = new Set(); let seen = 0, skipped = 0, k = 0;
  const perKind = new Map(); // at most 3 cards per category: variety over one family
  while (cards.length < N && k < 2000) {
    const page = 1 + (h(SEED + ':' + k++) % pages);
    const j = await get(`https://gost.by/api/products?inStock=true&core=1&limit=24&page=${page}`);
    await sleep(500);
    const list = j.data.filter((p) => !seenIds.has(p.id));
    const p = list[h(SEED + 'p' + k) % Math.max(1, list.length)];
    if (!p) continue;
    seenIds.add(p.id); seen++;
    const pub = await get(`https://gost.by/api/products/${p.slug}`);
    const chain = (pub.categoryAncestors || []).map((c) => c.slug).concat(pub.category?.slug || []);
    if (chain.some((s) => ADV.includes(s))) { skipped++; continue; }
    const catId = pub.category?.id; if ((perKind.get(catId) || 0) >= 3) { skipped++; continue; }
    const a = await get(`https://gost.by/api/admin/products/${p.id}`, true);
    const lk = [...(a.lockedFields || []), ...(a.aiLockedFields || [])];
    if (a.status !== 'PUBLISHED' || a.stockStatus !== 'in_stock' || lk.includes('descriptionFull') || lk.includes('descriptionShort') ||
        (a.lockedFields || []).some((f) => f === 'seoTitle' || f === 'seoDescription')) { skipped++; await sleep(300); continue; }
    const specs = {};
    for (const s of pub.productSpecs || []) if (!PAPER.has(s.name)) specs[s.name] = s.value;
    perKind.set(catId, (perKind.get(catId) || 0) + 1);
    cards.push({
      id: p.id, slug: a.slug, name: a.name, brand: a.brand?.name ?? null, category: a.category?.name ?? null,
      root: chain[0], categoryPath: a.category?.pathKey ?? chain.join('/'), sku: a.sku,
      supplierShort: a.descriptionShort, supplierDescription: (a.descriptionFull || '').slice(0, 3000) || null,
      oldSeoTitle: a.seoTitle, oldSeoDescription: a.seoDescription,
      specs: Object.keys(specs).length ? specs : null,
      variantLine: a.variantLine || null, variantLabel: a.variantLabel || null,
    });
    if (cards.length % 25 === 0) { console.error(cards.length, 'cards,', seen, 'seen,', skipped, 'skipped'); fs.writeFileSync(OUT, JSON.stringify(cards)); }
    await sleep(400);
  }
  fs.writeFileSync(OUT, JSON.stringify(cards));
  console.error('done', cards.length, 'cards;', seen, 'seen;', skipped, 'skipped');
})().catch((e) => { console.error(e); process.exit(1); });
