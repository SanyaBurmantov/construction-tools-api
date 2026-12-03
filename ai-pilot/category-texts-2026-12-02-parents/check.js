// The site's validateAnswer + the brief's checks for parent-category texts.
// node check.js <dist>/ai/ai-validate.js cards.json out-NN.json [...]
const fs = require('fs');
const { validateAnswer } = require(require('path').resolve(process.argv[2]));
const cards = new Map(JSON.parse(fs.readFileSync(process.argv[3], 'utf8')).map((c) => [c.slug, c]));
const TAIL = 'Доставка по Беларуси, оплата по безналу для организаций.';
const STOP = /предназначен|обеспечива|позволя|идеальн|отлично подход|незаменим|широк(ий|ого|ом) (спектр|ассортимент|выбор|диапазон)|высок(ое|ого) качеств|надёжн|надежн|долговечн|удобств|эффективн|оптимальн|благодаря|(?<![а-яё])являет|данн(ый|ая|ое|ые)|лучш|в нашем каталоге|вы найдёте|мы предлагаем|не только|купить в минске/i;
// The source of facts: every product name and subcategory of the subtree
// (built from the prod export; kept out of git — it is the catalogue).
const FULL = process.env.SOURCE ? JSON.parse(fs.readFileSync(process.env.SOURCE, 'utf8')) : {};
let bad = 0, total = 0;
for (const file of process.argv.slice(4)) for (const t of JSON.parse(fs.readFileSync(file, 'utf8'))) {
  total++;
  const c = cards.get(t.slug);
  if (!c) { bad++; console.log('BAD', t.slug, 'unknown slug'); continue; }
  const source = [c.path, ...c.children.map((k) => k.name), ...c.brands, FULL[t.slug] || ''].join('\n');
  const rejected = validateAnswer({ entity: 'CATEGORY', oldName: c.name, thin: false, source },
    { description: t.description, seoDescription: t.seoDescription });
  const first = t.description.split('\n\n')[0];
  const own = [];
  if (first.length < 150 || first.length > 260) own.push(`первый абзац ${first.length}`);
  if (t.seoDescription.length > 160) own.push(`seo ${t.seoDescription.length}`);
  if (!t.seoDescription.endsWith(TAIL)) own.push('seo без хвоста');
  const stop = (t.description + ' ' + t.seoDescription).match(STOP);
  if (stop) own.push(`штамп «${stop[0]}»`);
  if (Object.keys(rejected).length || own.length) { bad++; console.log('BAD', t.slug, JSON.stringify({ rejected, own })); }
}
console.log(`${total - bad}/${total} pass`);
