// Имена и SEO-заголовки разделов головок, кругов и пильных дисков словами спроса (Вордстат 28.12.2026).
// Меняются только name и seoTitle: slug и pathKey прежние.
//   node apply.js [--write|--rollback]
const fs = require('fs'), path = require('path');
const { api, sleep } = require('../../.claude/skills/claude-edit-products/scripts/https/lib');
const CHANGES = {}; // slug: { name, seoTitle? }
for (const [inch, slug] of [['1/2"', '1-2'], ['3/4"', '3-4'], ['1"', '1']]) {
  CHANGES[`golovki-torcovye-${slug}-udarnye-korotkie`] = { name: `Ударные головки ${inch} короткие`, seoTitle: `Ударные головки ${inch} для гайковёрта, короткие — купить` };
  CHANGES[`golovki-torcovye-${slug}-udarnye-glubokie`] = { name: `Ударные головки ${inch} глубокие`, seoTitle: `Ударные головки ${inch} глубокие (удлинённые) — купить` };
}
for (const [inch, slug] of [['1/4"', '1-4'], ['3/8"', '3-8'], ['1/2"', '1-2'], ['3/4"', '3-4'], ['1"', '1']]) {
  CHANGES[`golovki-torcovye-${slug}-korotkie`] = { name: `Торцевые головки ${inch} короткие` };
  if (slug !== '3-4' && slug !== '1') CHANGES[`golovki-torcovye-${slug}-glubokie`] = { name: `Торцевые головки ${inch} глубокие`, seoTitle: `Торцевые головки ${inch} глубокие (удлинённые) — купить` };
}
Object.assign(CHANGES, {
  'golovki-torcovye-e-profil': { name: 'Головки Е-профиль (внешний TORX)' },
  'golovki-torcovye-kolesnye': { name: 'Головки для колёсных гаек и болтов' },
  'golovki-torcovye-svechnye': { name: 'Свечные головки' },
  'golovki-torcovye-derzhateli-planki': { name: 'Держатели и планки для головок' },
  'golovki-torcovye-dlya-futorki': { name: 'Головки для футорки' },
});
for (const d of [115, 125, 180, 230]) CHANGES[`metalloobrabotka-krugi-otreznye-${d}mm`] = { name: `Круги отрезные ${d} мм`, seoTitle: `Круги отрезные ${d} мм по металлу для болгарки — купить` };
for (const d of [115, 125, 150, 180, 230]) CHANGES[`krugi-otreznye-i-obdirochnye-f-${d}-mm`] = { name: `Отрезные и обдирочные круги ${d} мм` };
for (const [slug, mm] of [['130mm', '130'], ['160-165mm', '160–165'], ['170-190mm', '170–190'], ['200mm', '200'], ['210-i-216mm', '210 и 216'], ['230-240mm', '230–240'], ['250mm', '250'], ['254-260mm', '254–260'], ['300-315mm', '300–315'], ['350-360mm', '350–360']])
  CHANGES[`pilnye-diski-dlya-cirkulyarnyh-pil-f${slug}`] = { name: `Пильные диски ${mm} мм` };
CHANGES['pilnye-diski-dlya-cirkulyarnyh-pil-f170-190mm'].seoTitle = 'Пильные диски 190 мм (170–190) для циркулярной пилы — купить';

const file = path.join(__dirname, 'rollback.json');
(async () => {
  if (process.argv.includes('--rollback')) {
    for (const r of JSON.parse(fs.readFileSync(file))) { await api('PATCH', `admin/categories/${r.id}`, { name: r.name, seoTitle: r.seoTitle }); console.log('назад', r.name); }
    return;
  }
  const flat = (l) => l.flatMap((c) => [c, ...flat(c.children || [])]);
  const rows = flat(await api('GET', 'categories/tree')).filter((c) => CHANGES[c.slug]);
  const lost = Object.keys(CHANGES).filter((s) => !rows.some((r) => r.slug === s));
  if (lost.length) throw new Error('нет разделов: ' + lost);
  if (!process.argv.includes('--write')) return rows.forEach((r) => console.log(r.name, '→', CHANGES[r.slug].name, '|', CHANGES[r.slug].seoTitle ?? ''));
  if (!fs.existsSync(file)) {
    const old = [];
    for (const { id, slug, name } of rows) { const c = await api('GET', `categories/${slug}`); old.push({ id, slug, name, seoTitle: c.seoTitle ?? '' }); await sleep(200); }
    fs.writeFileSync(file, JSON.stringify(old, null, 1));
  }
  for (const r of rows) {
    const u = await api('PATCH', `admin/categories/${r.id}`, CHANGES[r.slug]);
    console.log(u.slug === r.slug ? 'ok' : 'АДРЕС ИЗМЕНИЛСЯ', r.name, '→', u.name);
    await sleep(200);
  }
})().catch((e) => { console.error(e.message); process.exit(1); });
