// The site's validateAnswer on every written field, the source = the card's own data.
// Plus: seoTitle ≤ 70, seoDescription 120–160 with the tail, stock phrases, duplicates.
import * as fs from 'fs';
import { validateAnswer } from '../../backend/src/ai/ai-validate';
const dir = process.argv[2];
const cards = new Map<string, any>(fs.readdirSync(dir).map((f) => { const c = JSON.parse(fs.readFileSync(dir + '/' + f, 'utf8')); return [c.id, c]; }));
const patches = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
const TAIL = 'Доставка по Беларуси, оплата по безналу для организаций.';
const STOP = /предназначен|обеспечива|позволя|идеальн|незаменим|высок(ое|ого) качеств|надёжн|надежн|долговечн|удобств|эффективн|оптимальн|благодаря|(?<![а-яё])являет|(?<![а-яё])данн(ый|ая|ое|ые)|лучш|поставщик|уточняйте|не только/i;
let bad = 0; const seen = new Map<string, string>();
for (const p of patches) {
  const c = cards.get(p.id);
  const src = [c.name, c.sku, c.barcode, c.brand?.name, c.category?.name, c.descriptionShort, c.descriptionFull,
    ...c.sourceProducts.flatMap((s: any) => [s.name, s.description, JSON.stringify((s.specifications || {}).attributes || {})])].filter(Boolean).join('\n');
  const rej = validateAnswer({ entity: 'PRODUCT', source: src, oldName: c.name, brand: c.brand?.name } as any, p.fields);
  const own: string[] = [];
  const f = p.fields;
  if (f.seoTitle && f.seoTitle.length > 70) own.push('title ' + f.seoTitle.length);
  if (f.seoDescription && (f.seoDescription.length > 160 || f.seoDescription.length < 120 || !f.seoDescription.endsWith(TAIL))) own.push('seoDesc ' + f.seoDescription.length);
  if (f.descriptionShort && f.descriptionShort.length > 260) own.push('short ' + f.descriptionShort.length);
  for (const [k, v] of Object.entries(f) as [string, string][]) {
    const m = v.match(STOP); if (m) own.push(`${k}: «${m[0]}»`);
    if (k !== 'name') { const prev = seen.get(k + v); if (prev) own.push(`${k} = ${prev}`); seen.set(k + v, p.slug); }
  }
  if (Object.keys(rej).length || own.length) { bad++; console.log('BAD', p.slug.slice(0, 60), JSON.stringify(rej), own.join('; ')); }
}
console.log(`${patches.length - bad}/${patches.length} pass`);
