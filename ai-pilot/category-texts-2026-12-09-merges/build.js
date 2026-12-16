// Builds final.json: the full rewrites plus one-sentence fixes of brand lists
// the merge made false. node build.js <text-cards.json>
const fs = require('fs');
const cards = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const bySlug = new Map(cards.map((c) => [c.slug, c]));
const rewrites = require('./rewrites');
const FIX = {
  'sharnirno-gubcevyi-instrument': [['Шарнирно-губцевый инструмент профессиональных марок JONNESWAY, King Tony, JTC, Licota и WORKPRO:', 'Шарнирно-губцевый инструмент JONNESWAY, King Tony, TOPTUL, Licota, WORKPRO и других марок:']],
  'rezbonareznoi-instrument': [['Марки раздела — Thorvik и GARWIN INDUSTRIAL.', 'Из марок здесь Thorvik, GARWIN INDUSTRIAL, VOLKEL и Forsage.']],
  treshchotki: [['Марки раздела — Ombra, King Tony и JONNESWAY.', 'Из марок здесь JONNESWAY, King Tony, TOPTUL, Ombra и Forsage.']],
  'udliniteli-dlya-treshchotok-i-golovok': [['Марки раздела — Ombra, JONNESWAY и Thorvik.', 'Из марок здесь King Tony, JONNESWAY, Thorvik, Ombra и Forsage.']],
  'dinamometricheskie-klyuchi': [['Марки раздела — Force и GARWIN INDUSTRIAL.', 'Из марок здесь GARWIN INDUSTRIAL, TOPTUL, Licota, King Tony и Thorvik.']],
  'trubnye-klyuchi': [['В разделе — GARWIN INDUSTRIAL, King Tony, Licota, JONNESWAY и WORKPRO.', 'Из марок здесь King Tony, TOPTUL, WORKPRO, GARWIN INDUSTRIAL и JONNESWAY.']],
  'razvodnye-klyuchi': [['В разделе — Licota, JONNESWAY, King Tony, TOLSEN и WORKPRO.', 'Из марок здесь JONNESWAY, King Tony, STARTUL, WORKPRO и Licota.']],
  'radiusnye-klyuchi': [['В разделе — King Tony, JONNESWAY и Thorvik.', 'Из марок здесь King Tony, JONNESWAY, Thorvik и FORCEKRAFT.']],
  'sharniry-kardannye-dlya-udarnogo-instrumenta': [['В разделе — Thorvik, JONNESWAY, King Tony, AFFIX, TOLSEN и JTC.', 'Из марок здесь Thorvik, JONNESWAY, King Tony, TOLSEN и JTC.']],
  'semniki-semniki-gidravlicheskie': [['В разделе — Car-tool, iCartool, ROSSVIK, GARWIN PRO, AE&T и «ОДА Сервис».', 'Из марок здесь Car-tool, iCartool, GARWIN PRO, Forsage и «ОДА Сервис».']],
  'sharnirno-gubcevyi-instrument-zaklepochniki': [['В разделе — Thorvik и JONNESWAY.', 'Из марок здесь Thorvik, JONNESWAY, King Tony и JTC.']],
  passatizhi: [['В разделе — TOLSEN, King Tony и WORKPRO.', 'Из марок здесь King Tony, STARTUL, JONNESWAY, TOLSEN и WORKPRO.']],
  'mebel-hranenie-instrumenta-verstaki': [['В разделе — Forsage, RockFORCE, JCB и WMC TOOLS.', 'Из марок здесь Forsage, RockFORCE, Wortex, BULL и WMC TOOLS.']],
  'yashchiki-instrumentalnye-plastmassovye': [['В разделе — ВОЛАТ, BLOCKER, ТРЕК и IDEA.', 'Из марок здесь MAKITA, BULL, ВОЛАТ, BLOCKER и ТРЕК.'], ['Доставка по Беларуси, оплата по безналу.', 'Доставка по Беларуси, оплата по безналу для организаций.']],
  areometry: [['В разделе — JTC, Forsage, RockFORCE, Licota и KING.', 'Из марок здесь JTC, Forsage, Licota, KING и JONNESWAY.']],
  krepezh: [['Крепёж STARFIX для стройки, монтажа и мебели:', 'Крепёж STARFIX и Fischer для стройки, монтажа и мебели:'], ['мебельная фурнитура STARFIX.', 'мебельная фурнитура STARFIX и Fischer.']],
  strubciny: [['Основная часть — STARTUL серий PROFI и MASTER, есть струбцины ВОЛАТ.', 'Из марок здесь STARTUL серий PROFI и MASTER, ВОЛАТ, JONNESWAY и WORKPRO.'], ['STARTUL и ВОЛАТ, ширина до метра.', 'STARTUL, ВОЛАТ, JONNESWAY, ширина до метра.']],
};
const out = [];
for (const [slug, [p1, p2, p3, seo]] of Object.entries(rewrites)) {
  const c = bySlug.get(slug); if (!c) throw new Error('no card ' + slug);
  out.push({ id: c.id, slug, kind: 'rewrite', description: [p1, p2, p3].join('\n\n'), seoDescription: seo });
}
for (const [slug, pairs] of Object.entries(FIX)) {
  const c = bySlug.get(slug); if (!c) throw new Error('no card ' + slug);
  let d = c.old.description, s = c.old.seoDescription;
  for (const [from, to] of pairs) {
    if (d.includes(from)) d = d.replace(from, to); else if (s.includes(from)) s = s.replace(from, to); else throw new Error(`${slug}: «${from}» not found`);
  }
  out.push({ id: c.id, slug, kind: 'brand-fix', description: d, seoDescription: s });
}
fs.writeFileSync(__dirname + '/final.json', JSON.stringify(out, null, 1));
fs.writeFileSync(__dirname + '/rollback.json', JSON.stringify(out.map((t) => ({ id: t.id, slug: t.slug, ...bySlug.get(t.slug).old })), null, 1));
console.log(out.length, 'texts:', out.filter((t) => t.kind === 'rewrite').length, 'rewrites,', out.filter((t) => t.kind === 'brand-fix').length, 'brand fixes');
