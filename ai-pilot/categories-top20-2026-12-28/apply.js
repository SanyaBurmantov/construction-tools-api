// node apply.js [--write|--rollback] [slug…]   Прежние значения — rollback.json.
const fs = require('fs'), path = require('path');
const { api, sleep } = require('../../.claude/skills/claude-edit-products/scripts/https/lib');
const T = require('./texts'), file = path.join(__dirname, 'rollback.json'), F = ['seoTitle', 'seoDescription', 'description'];
const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
(async () => {
  const saved = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : {};
  for (const slug of only.length ? only : Object.keys(T)) {
    if (process.argv.includes('--rollback')) { const { id, ...old } = saved[slug]; await api('PATCH', `admin/categories/${id}`, old); continue; }
    const c = await api('GET', `categories/${slug}`), t = T[slug];
    saved[slug] ??= { id: c.id, ...Object.fromEntries(F.map((f) => [f, c[f] ?? ''])) };
    const next = { ...(t.seoTitle && { seoTitle: t.seoTitle }), ...(t.seoDescription && { seoDescription: t.seoDescription }), description: `${t.description ?? saved[slug].description}\n\n${t.links}` };
    console.log(slug, '| title', next.seoTitle?.length ?? '=', '| desc', next.seoDescription?.length ?? '=', '| текст', saved[slug].description.length, '→', next.description.length);
    if (!process.argv.includes('--write')) continue;
    fs.writeFileSync(file, JSON.stringify(saved, null, 1));
    const u = await api('PATCH', `admin/categories/${c.id}`, next);
    if (u.slug !== slug) console.log('АДРЕС ИЗМЕНИЛСЯ', slug);
    await sleep(300);
  }
})().catch((e) => { console.error(e.message); process.exit(1); });
