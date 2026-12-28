// SEO-заголовки разделов, чьё имя без родителя ничего не говорит («10мм длинные», «Силовые»). Список — titles.tsv.
// Меняется только seoTitle; уже написанный вручную не трогаем.   node apply.js [--write|--rollback]
const fs = require('fs'), path = require('path');
const { api, sleep } = require('../../.claude/skills/claude-edit-products/scripts/https/lib');
const file = path.join(__dirname, 'rollback.json');
const titles = fs.readFileSync(path.join(__dirname, 'titles.tsv'), 'utf8').trim().split('\n').map((l) => l.split('\t'));
(async () => {
  if (process.argv.includes('--rollback')) {
    for (const r of JSON.parse(fs.readFileSync(file))) await api('PATCH', `admin/categories/${r.id}`, { seoTitle: r.seoTitle });
    return;
  }
  const rows = await Promise.all([0, 1, 2, 3].map(async (k) => {
    const out = [];
    for (const [slug, seoTitle] of titles.filter((_, i) => i % 4 === k)) {
      const c = await api('GET', `categories/${slug}`);
      const old = (c.seoTitle ?? '').trim();
      if (old && old.toLowerCase() !== c.name.trim().toLowerCase()) console.log('уже написан:', slug, '|', old);
      else out.push({ id: c.id, slug, name: c.name, parent: c.ancestors?.at(-1)?.name, count: c.productCount, seoTitle: c.seoTitle ?? '', next: seoTitle });
      await sleep(100);
    }
    return out;
  })).then((r) => r.flat());
  if (!process.argv.includes('--write')) { rows.forEach((r) => console.log(r.count, r.parent, '/', r.name, '→', r.next)); return console.log('к записи', rows.length); }
  if (!fs.existsSync(file)) fs.writeFileSync(file, JSON.stringify(rows, null, 1));
  let ok = 0;
  for (const r of rows) { const u = await api('PATCH', `admin/categories/${r.id}`, { seoTitle: r.next }); if (u.slug !== r.slug) console.log('АДРЕС ИЗМЕНИЛСЯ', r.slug); ok++; await sleep(150); }
  console.log('записано', ok);
})().catch((e) => { console.error(e.message); process.exit(1); });
