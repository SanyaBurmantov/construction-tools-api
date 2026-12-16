// The site's validateAnswer + the brief's checks (as in category-texts-2026-12-02-parents/check.js).
// npx ts-node --transpile-only check.ts <cards.json> <texts.json>
import * as fs from 'fs';
import { validateAnswer } from '../../backend/src/ai/ai-validate';
const cards = new Map<string, any>(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')).map((c: any) => [c.slug, c]));
const texts = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
const TAIL = 'Доставка по Беларуси, оплата по безналу для организаций.';
const STOP = /предназначен|обеспечива|позволя|идеальн|отлично подход|незаменим|широк(ий|ого|ом) (спектр|ассортимент|выбор|диапазон)|высок(ое|ого) качеств|надёжн|надежн|долговечн|удобств|эффективн|оптимальн|благодаря|(?<![а-яё])являет|(?<![а-яё])данн(ый|ая|ое|ые)|лучш|в нашем каталоге|вы найдёте|мы предлагаем|не только|купить в минске/i;
let bad = 0;
for (const t of texts) {
  const c = cards.get(t.slug);
  if (!c) { bad++; console.log('BAD', t.slug, 'unknown slug'); continue; }
  const source = [c.path, ...c.children.map((k: any) => k.name), ...c.brands, ...c.sample].join('\n');
  const rejected = validateAnswer({ entity: 'CATEGORY', oldName: c.name, thin: false, source } as any, { description: t.description, seoDescription: t.seoDescription });
  const first = t.description.split('\n\n')[0];
  const own: string[] = [];
  if (t.id !== c.id) own.push('id');
  // A brand fix changes one sentence of a text already on the site: its length is the old text's.
  if (t.kind !== 'brand-fix' && (first.length < 150 || first.length > 260)) own.push(`первый абзац ${first.length}`);
  if (t.seoDescription.length > 160) own.push(`seo ${t.seoDescription.length}`);
  if (!t.seoDescription.endsWith(TAIL)) own.push('seo без хвоста');
  const stop = (t.description + ' ' + t.seoDescription).match(STOP);
  if (stop) own.push(`штамп «${stop[0]}»`);
  if (Object.keys(rejected).length || own.length) { bad++; console.log('BAD', t.slug, JSON.stringify({ rejected, own })); }
}
console.log(`${texts.length - bad}/${texts.length} pass`);
