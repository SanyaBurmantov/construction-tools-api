// The site's own validateAnswer on each category text plus the brief's own
// checks (first paragraph 150–260, SEO ≤160 with the tail, stop-words).
// Locally: node check.js <dist>/ai/ai-validate.js cards.json final.json
const fs = require('fs');
const { validateAnswer } = require(require('path').resolve(process.argv[2]));
const cards = new Map(JSON.parse(fs.readFileSync(process.argv[3], 'utf8')).map((c) => [c.slug, c]));
const texts = JSON.parse(fs.readFileSync(process.argv[4], 'utf8'));
const TAIL = 'Доставка по Беларуси, оплата по безналу для организаций.';
const STOP = /предназначен|обеспечива|позволя|идеальн|отлично подход|незаменим|широк(ий|ого) (спектр|ассортимент|выбор|диапазон)|высок(ое|ого) качеств|надёжн|надежн|долговечн|удобств|эффективн|оптимальн|благодаря|является|данн(ый|ая|ое)|лучш|в нашем каталоге|вы найдёте|мы предлагаем|не только/i;
let bad = 0;
for (const t of texts) {
  const c = cards.get(t.slug);
  const source = [c.name, c.path, ...(c.subcategories || []), ...(c.sampleProducts || []), ...(c.brands || []),
    ...(c.commonSpecs || []).flatMap((s) => [s.spec, ...s.values])].filter(Boolean).join('\n');
  const rejected = validateAnswer({ entity: 'CATEGORY', oldName: c.name, thin: false, source },
    { description: t.description, seoDescription: t.seoDescription });
  const first = t.description.split('\n\n')[0];
  const own = [];
  if (first.length < 150 || first.length > 260) own.push(`первый абзац ${first.length}`);
  if (t.seoDescription.length > 160) own.push(`seo ${t.seoDescription.length}`);
  if (!t.seoDescription.endsWith(TAIL)) own.push('seo без хвоста');
  const stop = (t.description + ' ' + t.seoDescription).match(STOP);
  if (stop) own.push(`штамп «${stop[0]}»`);
  const ok = !Object.keys(rejected).length && !own.length;
  if (!ok) bad++;
  console.log(ok ? 'OK ' : 'BAD', t.slug, t.description.length, t.seoDescription.length, ok ? '' : JSON.stringify({ rejected, own }));
}
console.log(`${texts.length - bad}/${texts.length} pass`);
