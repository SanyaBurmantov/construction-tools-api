// Факты производителя → карточка: недостающие характеристики и фото (21.12).
//   node apply-manufacturer.js MANUFACTURER.json
// MANUFACTURER.json: [{id, url, specs?: {name: value}, photo?: "https://…"}]. Сервер сам
// пропускает уже имеющиеся характеристики и то же фото (admin/product-gap-fill.service.ts).
const fs = require('fs');
const { api, sleep } = require('./lib');
const { fetch: uFetch, ProxyAgent } = require(require.resolve('undici', { paths: [__dirname + '/../../../../../backend'] }));
const rows = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
/** Ссылка, которая не отдаёт картинку, дала бы битое фото: зеркало её не скопирует. */
async function isImage(url) {
  try {
    const r = await uFetch(url, { method: 'GET', headers: { range: 'bytes=0-1023', 'user-agent': 'Mozilla/5.0' },
      ...(proxy ? { dispatcher: new ProxyAgent(proxy) } : {}), signal: AbortSignal.timeout(20000) });
    await r.body?.cancel();
    return r.ok && /^image\//.test(r.headers.get('content-type') || '');
  } catch { return false; }
}
(async () => {
  const sum = { specs: 0, photos: 0, failed: 0 };
  for (const m of rows) {
    try {
      const specs = Object.entries(m.specs || {}).map(([name, value]) => ({ name, value: String(value) }));
      if (specs.length) sum.specs += (await api('POST', `admin/products/${m.id}/specifications`, { specs })).added.length;
      if (m.photo && !(await isImage(m.photo))) { sum.badPhoto = (sum.badPhoto || 0) + 1; console.error('not an image', m.id, m.photo); }
      else if (m.photo) sum.photos += (await api('POST', `admin/products/${m.id}/images`, { url: m.photo })).added ? 1 : 0;
    } catch (e) {
      sum.failed++;
      console.error('fail', m.id, String(e.message || e).slice(0, 200));
    }
    await sleep(300);
  }
  console.log(JSON.stringify(sum));
})();
