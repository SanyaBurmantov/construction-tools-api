// Shared by the HTTPS scripts: an admin bearer token and polite GET/PATCH/POST against gost.by.
// Credentials from the user's own settings env (GOST_ADMIN_LOGIN / GOST_ADMIN_PASS) — never the
// repo, never a command line. The token is cached in $TMPDIR (mode 600) until it expires.
const fs = require('fs'), os = require('os'), path = require('path');
const BASE = process.env.GOST_BASE || 'https://gost.by';
// One token per server and account: the cache of one must not answer for another.
const WHO = require('crypto').createHash('sha256').update(`${BASE}|${process.env.GOST_ADMIN_LOGIN ?? ''}`).digest('hex').slice(0, 12);
const CACHE = path.join(process.env.TMPDIR || os.tmpdir(), `gost-token-${process.getuid?.() ?? 'u'}-${WHO}.json`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// The site is reached only through the proxy the owner gave (GOST_PROXY, user settings env; owner,
// 2026-12-17): the sandbox's default route stopped reaching gost.by. undici comes from backend/.
// Its own fetch, not Node's: a dispatcher from another undici version is refused.
const undici = process.env.GOST_PROXY && require(path.resolve(__dirname, '../../../../../backend/node_modules/undici'));
const dispatcher = undici && new undici.ProxyAgent(process.env.GOST_PROXY);
const site = (url, init) => (undici ? undici.fetch(url, { ...init, dispatcher }) : fetch(url, init));
let token = null;
async function getToken() {
  if (token) return token;
  try {
    const c = JSON.parse(fs.readFileSync(CACHE, 'utf8'));
    if (c.token && Date.parse(c.expiresAt) > Date.now() + 10 * 60e3) return (token = c.token);
  } catch {}
  const { GOST_ADMIN_LOGIN: login, GOST_ADMIN_PASS: password } = process.env;
  if (!login || !password) throw new Error('set GOST_ADMIN_LOGIN and GOST_ADMIN_PASS (user settings env)');
  const r = await site(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-auth-transport': 'bearer', 'x-requested-with': 'XMLHttpRequest' },
    body: JSON.stringify({ login, password }),
  });
  const b = await r.json().catch(() => ({}));
  if (!b.token) throw new Error(`login ${r.status} ${b.message ?? ''}`);
  fs.writeFileSync(CACHE, JSON.stringify({ token: b.token, expiresAt: b.expiresAt }), { mode: 0o600 });
  return (token = b.token);
}
/** GET/PATCH/POST `/api/<p>`; admin paths carry the token. 429/5xx wait and retry; 404 → null. */
async function api(method, p, body) {
  const admin = p.startsWith('admin/');
  for (let i = 0; i < 6; i++) {
    const r = await site(`${BASE}/api/${p}`, {
      method,
      headers: {
        ...(admin ? { authorization: 'Bearer ' + (await getToken()) } : {}),
        'content-type': 'application/json', 'x-requested-with': 'XMLHttpRequest',
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (r.status === 429 || r.status >= 502) { await sleep(15000); continue; }
    if (r.status === 404 && method === 'GET') return null;
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`${method} ${p} ${r.status} ${JSON.stringify(j).slice(0, 300)}`);
    return j;
  }
  throw new Error(`${method} ${p}: retries exhausted`);
}
const PAPER = new Set(['Штрихкод', 'Производитель', 'Импортер/Продавец', 'Поставщик', 'Код']);
/** The card shape of export.sql, from the admin and public product answers. */
function cardOf(a, pub, extra = {}) {
  const specs = {};
  for (const s of pub.productSpecs || []) if (!PAPER.has(s.name)) specs[s.name] = s.value;
  const chain = (pub.categoryAncestors || []).map((c) => c.slug).concat(pub.category?.slug || []);
  return {
    id: a.id, slug: a.slug, name: a.name, brand: a.brand?.name ?? null, category: a.category?.name ?? null,
    root: chain[0], categoryPath: a.category?.pathKey ?? chain.join('/'), sku: a.sku,
    supplierShort: a.descriptionShort, supplierDescription: (a.descriptionFull || '').slice(0, 3000) || null,
    oldSeoTitle: a.seoTitle, oldSeoDescription: a.seoDescription,
    specs: Object.keys(specs).length ? specs : null,
    // The writer's other two sources: what the item looks like and where the buyer finds it.
    categoryTrail: (pub.categoryAncestors || []).map((c) => c.name).concat(pub.category?.name || []).join(' › '),
    photos: (pub.images || []).slice(0, 3).map((i) => i.url),
    locked: a.lockedFields || [], aiFields: a.aiLockedFields || [], stock: pub.stockStatus, ...extra,
  };
}
/** Free for a rewrite: published, in stock (unless any), descriptions not written by us or an admin, SEO not set by an admin. */
function isFree(a, { anyStock = false } = {}) {
  const lk = [...(a.lockedFields || []), ...(a.aiLockedFields || [])];
  return a.status === 'PUBLISHED' && (anyStock || a.stockStatus === 'in_stock') &&
    !lk.includes('descriptionFull') && !lk.includes('descriptionShort') &&
    !(a.lockedFields || []).some((f) => f === 'seoTitle' || f === 'seoDescription');
}
module.exports = { api, sleep, cardOf, isFree, BASE };
