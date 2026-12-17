// The site's checks on category texts, run locally from backend/src:
//   cd backend && TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node"}' \
//     npx ts-node --transpile-only ../.claude/skills/google-top-categories/scripts/check.ts CARDS.json TEXTS.json
// TEXTS.json — [{id, description, seoDescription, seoTitle?}]. A field equal to the card's `old` value
// is «kept»: not checked and not sent by apply.js. Hard: validateAnswer (a number or a Latin word not
// in the category's names is a WARN on the description — general knowledge of the kind is fine, a
// figure of a product is not), stock phrases, markup and links, lengths, the SEO tail, duplicates.
import * as fs from 'fs';
import { validateAnswer } from '../../../../backend/src/ai/ai-validate';
const TAIL = /(?:Доставка по Беларуси, оплата|Оплата) по безналу для организаций\.$/;
const STOCK = /(?<![\p{L}])(?:предназначен|обеспечива|позволя|идеальн|отлично подход|незаменим|широк(?:ий|ого|ом) (?:спектр|ассортимент|выбор|диапазон)|высок(?:ое|ого) качеств|надёжн|надежн|долговечн|удобств|эффективн|оптимальн|благодаря|являет|данн(?:ый|ая|ое|ые)(?![\p{L}])|лучш|в нашем каталоге|вы найдёте|мы предлагаем|купить в минске|поставщик|уточняйте)/iu;
const MARKUP = /<[a-z/][^>]*>|\*\*|^#|\]\(|https?:\/\/|www\./im;
const cards = new Map<string, any>(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')).map((c: any) => [c.id, c]));
const texts = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
const seen = new Map<string, string>();
let pass = 0;
for (const t of texts) {
  const c = cards.get(t.id);
  if (!c) { console.log('FAIL', t.id, 'unknown id'); continue; }
  const fail: Record<string, string> = {}, warn: Record<string, string> = {};
  const add = (f: string, why: string) => (fail[f] = fail[f] ? `${fail[f]}; ${why}` : why);
  const fields: Record<string, string> = {};
  for (const f of ['description', 'seoDescription', 'seoTitle'] as const)
    if (typeof t[f] === 'string' && t[f].trim() !== (c.old[f] ?? '').trim()) fields[f] = t[f].trim();
  const source = [c.path, ...c.children.map((k: any) => k.name), ...c.brands, ...c.productNames].join('\n');
  const rejected = validateAnswer({ entity: 'CATEGORY', oldName: c.name, thin: false, source } as any, fields as any) as Record<string, string>;
  for (const [f, why] of Object.entries(rejected))
    if (f === 'description' && /нет в данных|не из данных/.test(why)) warn[f] = why;
    else add(f, why);
  const d = fields.description;
  if (d !== undefined) {
    const paras = d.split(/\n\s*\n/);
    if (d.length < 500 || d.length > 1500) add('description', `длина ${d.length} (500–1500)`);
    else if (paras.length < 2 || paras.length > 4) add('description', `абзацев ${paras.length} (2–4)`);
    else if (paras[0].length < 150 || paras[0].length > 260) add('description', `первый абзац ${paras[0].length} (150–260)`);
  }
  const s = fields.seoDescription;
  if (s !== undefined && (s.length < 120 || s.length > 160)) add('seoDescription', `длина ${s.length} (120–160)`);
  else if (s !== undefined && !TAIL.test(s)) add('seoDescription', 'без «…оплата по безналу для организаций.»');
  const title = fields.seoTitle;
  if (title !== undefined && (title.length < 15 || title.length > 70)) add('seoTitle', `длина ${title.length} (15–70)`);
  if (title !== undefined && /gost\.by/i.test(title)) add('seoTitle', '«| Gost.by» добавляет шаблон');
  if (title !== undefined && /в\s+минске/i.test(title)) add('seoTitle', 'не сужать гео до Минска (магазин работает по всей Беларуси)');
  if (title !== undefined && !/купить|цен[аы]|беларус|опт|безнал/i.test(title)) {
    warn.seoTitle = 'нет коммерческого маркера (шаблон «купить в Беларуси — цены» НЕ подставляется при заданном seoTitle)';
  }
  for (const [f, v] of Object.entries(fields)) {
    const stock = v.match(STOCK); if (stock) add(f, `штамп «${stock[0]}»`);
    if (MARKUP.test(v)) add(f, 'разметка или ссылка');
    const key = `${f}:${v.toLowerCase()}`; if (seen.has(key)) add(f, `как у ${seen.get(key)}`); seen.set(key, c.slug);
  }
  if (Object.keys(fail).length) console.log('FAIL', c.slug, JSON.stringify(fail));
  else pass++;
  if (Object.keys(warn).length) console.log('WARN', c.slug, JSON.stringify(warn));
}
console.log(`${pass}/${texts.length} pass`);
if (pass < texts.length) process.exitCode = 1;
