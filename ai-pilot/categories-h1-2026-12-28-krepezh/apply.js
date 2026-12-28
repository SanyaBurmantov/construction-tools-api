// H1 одиннадцати разделов словами спроса (seo/spros-krepezh-osnastka-elektro-2026-12-28.md). Меняется только name: slug и pathKey прежние.
//   node apply.js [--write|--rollback]
const fs = require('fs'), path = require('path');
const { api } = require('../../.claude/skills/claude-edit-products/scripts/https/lib');
const NAMES = {
  frezerovanie: 'Фрезы по дереву и борфрезы',
  'homut-styazhka': 'Хомуты-стяжки',
  'pilki-lobzikovye': 'Пилки для лобзика',
  'shurup-konstrukcionnyi-torx-potai': 'Конструкционные саморезы TORX с потайной головкой',
  'shurup-konstrukcionnyi-torx-s-pressshaiboi': 'Конструкционные саморезы TORX с прессшайбой',
  'sverla-po-betonu-dlya-perforatorov-sds-plus': 'Буры SDS-plus по бетону',
  'sverla-po-betonu-dlya-perforatorov-sds-max': 'Буры SDS-max по бетону',
  'gaika-so-stopornym-kolcom-din-985': 'Гайки самоконтрящиеся DIN 985',
  'osnastka-dlya-sabelnyh-pil': 'Полотна для сабельной пилы',
  'anker-s-gaikoi': 'Анкерный болт с гайкой',
  'koronki-almaznye-dlya-tverdoi-keramiki': 'Алмазные коронки по керамограниту и плитке',
};
const file = path.join(__dirname, 'rollback.json');
(async () => {
  if (process.argv.includes('--rollback')) {
    for (const r of JSON.parse(fs.readFileSync(file))) { await api('PATCH', `admin/categories/${r.id}`, { name: r.name }); console.log('назад', r.name); }
    return;
  }
  const flat = (l) => l.flatMap((c) => [c, ...flat(c.children || [])]);
  const rows = flat(await api('GET', 'categories/tree')).filter((c) => NAMES[c.slug]);
  if (rows.length !== Object.keys(NAMES).length) throw new Error('нашлось разделов: ' + rows.length);
  if (!process.argv.includes('--write')) return rows.forEach((r) => console.log(r.name, '→', NAMES[r.slug]));
  if (!fs.existsSync(file)) fs.writeFileSync(file, JSON.stringify(rows.map(({ id, slug, name }) => ({ id, slug, name })), null, 1));
  for (const r of rows) {
    const u = await api('PATCH', `admin/categories/${r.id}`, { name: NAMES[r.slug] });
    console.log(u.slug === r.slug ? 'ok' : 'АДРЕС ИЗМЕНИЛСЯ', r.name, '→', u.name);
  }
})().catch((e) => { console.error(e.message); process.exit(1); });
