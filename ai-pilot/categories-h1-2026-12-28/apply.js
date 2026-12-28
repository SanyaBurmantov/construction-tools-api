// H1 пяти разделов словами спроса (seo/spros-metalloobrabotka-2026-12-28.md). Меняется только name: slug и pathKey прежние.
//   node apply.js [--write|--rollback]
const fs = require('fs'), path = require('path');
const { api } = require('../../.claude/skills/claude-edit-products/scripts/https/lib');
const NAMES = {
  'sverla-s-cilindricheskim-hvostovikom-klass-a1-kobalt': 'Кобальтовые свёрла по металлу Р6М5К5',
  'sverla-s-cilindricheskim-hvostovikom-klass-a1-levye-lh': 'Левые свёрла по металлу',
  'koronki-vk8': 'Твердосплавные коронки по металлу',
  'plastiny-ts-rezbovye': 'Резьбовые пластины',
  'vorotki-dlya-plashek': 'Плашкодержатели',
};
const file = path.join(__dirname, 'rollback.json');
(async () => {
  if (process.argv.includes('--rollback')) {
    for (const r of JSON.parse(fs.readFileSync(file))) { await api('PATCH', `admin/categories/${r.id}`, { name: r.name }); console.log('назад', r.name); }
    return;
  }
  const flat = (l) => l.flatMap((c) => [c, ...flat(c.children || [])]);
  const rows = flat(await api('GET', 'categories/tree')).filter((c) => NAMES[c.slug]);
  if (rows.length !== 5) throw new Error('нашлось разделов: ' + rows.length);
  if (!process.argv.includes('--write')) return rows.forEach((r) => console.log(r.name, '→', NAMES[r.slug]));
  if (!fs.existsSync(file)) fs.writeFileSync(file, JSON.stringify(rows.map(({ id, slug, name }) => ({ id, slug, name })), null, 1));
  for (const r of rows) {
    const u = await api('PATCH', `admin/categories/${r.id}`, { name: NAMES[r.slug] });
    console.log(u.slug === r.slug ? 'ok' : 'АДРЕС ИЗМЕНИЛСЯ', r.name, '→', u.name);
  }
})().catch((e) => { console.error(e.message); process.exit(1); });
