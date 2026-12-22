// The site's checks on written texts, run locally from backend/src (no SSH, no detector):
//   cd backend && TS_NODE_COMPILER_OPTIONS='{"module":"commonjs","moduleResolution":"node"}' \
//     npx ts-node --transpile-only ../.claude/skills/claude-edit-products/scripts/https/check.ts CARDS.json TEXTS.json [--brief] [--strict]
// Hard (fail): validateAnswer on the SEO fields, markup, «поставщик»/«уточняйте», talk about the data
// itself, stock phrases, lengths (descriptionFull 750–2100, spare parts 300–500), duplicates within the file, uniqueness < 50% against the supplier text.
// On the descriptions validateAnswer's «number/code not in the data» is a WARN: Claude writes from
// its own knowledge of the kind of item (owner, 2026-12-10), so each warning is read — a figure of
// THIS card that the data lacks is removed, correct general knowledge stays. --strict makes them
// hard again (the DeepSeek regime).
// A field equal to the card's exported value is «kept», not written: it is not checked, and apply.js
// does not send it — a run that reviews already written cards keeps their good fields so.
import * as fs from 'fs';
import { validateAnswer } from '../../../../../backend/src/ai/ai-validate';
import { uniqueness } from '../../../../../backend/src/ai-detector/uniqueness';
const MIN_UNIQUE = 50;
const STOCK = /(?<![\p{L}])(?:предназначен|обеспечива|позволя|идеально|отлично подход|незаменим|широк(?:ий|ого) (?:спектр|диапазон)|высокое качество|надежн|надёжн|долговечн|удобств|эффективн|оптимальн|благодаря|является|данн(?:ый|ая|ое|ого)(?![\p{L}])|вариант|линейк|поставщик|уточняйте)/iu;
const META = /[^.]*(?:в карточке|в данных|не указ|не расписан|нет данных|не приведен|не сказано|не названы|в описании нет)[^.]*/i;
const PAYMENT = /(?:^|[.!?] |, )оплата по безналу для организаций\.$/i;
const normalize = (text: string) => text.trim().toLowerCase().replace(/\s+/g, ' ');
const FIELDS = ['descriptionShort', 'descriptionFull', 'seoTitle', 'seoDescription'];
const cards = new Map<string, any>(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')).map((c: any) => [c.id, c]));
const texts = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
const brief = process.argv.includes('--brief');
const strict = process.argv.includes('--strict');
const rows: any[] = []; const seen = new Map<string, string>();
for (const t of texts) {
  const c = cards.get(t.id);
  if (!c) { rows.push({ id: t.id, verdict: 'unknown-id', rejected: {} }); continue; }
  const specs = Object.entries(c.specs ?? {}).map(([k, v]) => `${k}: ${v}`);
  const source = [c.name, c.brand, c.category, c.sku, c.supplierShort, c.supplierDescription, ...specs].filter(Boolean).join('\n');
  const answer: Record<string, string> = Object.fromEntries(FIELDS.filter((f) => typeof t[f] === 'string').map((f) => [f, t[f]]));
  const exported: Record<string, string | null> = { descriptionShort: c.supplierShort, descriptionFull: c.supplierDescription,
    seoTitle: c.oldSeoTitle, seoDescription: c.oldSeoDescription };
  const kept = FIELDS.filter((f) => answer[f]?.trim() && answer[f].trim() === (exported[f] ?? '').trim());
  for (const f of kept) delete answer[f];
  const rejected: Record<string, string> = validateAnswer({ entity: 'PRODUCT', oldName: c.name, brand: c.brand, thin: false, source } as any, answer) as any;
  const warn: Record<string, string> = {};
  if (!strict) for (const f of ['descriptionShort', 'descriptionFull']) {
    const reason = rejected[f];
    if (reason && /^(число .+ не из данных товара|«.+» нет в данных товара)$/.test(reason)) {
      warn[f] = reason;
      delete rejected[f];
    }
  }
  const add = (f: string, why: string) => { rejected[f] = rejected[f] ? `${rejected[f]}; ${why}` : why; };
  for (const f of FIELDS) {
    if (kept.includes(f)) continue;
    const v = answer[f]; if (!v?.trim()) { add(f, 'нет поля'); continue; }
    const m = v.match(STOCK); if (m) add(f, `штамп «${m[0]}»`);
    if (/[#*`<>]/.test(v)) add(f, 'разметка');
    const meta = v.match(META); if (meta) add(f, `о самих данных: «${meta[0].trim()}»`);
    const key = f + '\u0000' + normalize(v);
    const prev = seen.get(key); if (prev) add(f, `дубль ${prev}`); seen.set(key, c.slug);
  }
  const ref = [c.supplierShort, c.supplierDescription].filter(Boolean).map((text: string) => ({ text, meta: {} }));
  const u: Record<string, number | null> = {};
  for (const f of ['descriptionShort', 'descriptionFull']) {
    if (!answer[f] || !ref.length) continue;
    u[f] = uniqueness(answer[f], ref).percent;
    if (u[f] != null && (u[f] as number) < MIN_UNIQUE) add(f, `уникальность ${u[f]}%`);
  }
  const s = answer.descriptionShort ?? '', st = answer.seoTitle ?? '', sd = answer.seoDescription ?? '';
  const full = answer.descriptionFull ?? '';
  const paragraphs = full.trim().split(/\n\s*\n/).map(normalize);
  if (full && (paragraphs.length < 2 || paragraphs.length > 4)) add('descriptionFull', 'нужно 2–4 абзаца');
  if (new Set(paragraphs).size !== paragraphs.length) add('descriptionFull', 'абзац повторяется');
  if (s.trim() && normalize(full).includes(normalize(s))) add('descriptionFull', 'повтор краткого описания');
  if (st && normalize(st) === normalize(c.name)) add('seoTitle', 'копия названия');
  if (st && /gost\.by/i.test(st)) add('seoTitle', '«| Gost.by» добавляет шаблон');
  if (st && /в\s+минске/i.test(st)) add('seoTitle', 'не сужать гео до Минска');
  if (s && sd && normalize(s) === normalize(sd)) add('seoDescription', 'копия краткого описания');
  if (s && (s.length < 80 || s.length > 260)) add('descriptionShort', `длина ${s.length}`);
  // Запчасть без данных честно описывается короче (владелец, 2026-12-22): 300–500 знаков, по делу.
  const [minFull, maxFull] = /запчаст/i.test(c.categoryTrail ?? '') ? [300, 500] : [750, 2100]; // owner, 2026-12-14
  if (full && (full.length < minFull || full.length > maxFull)) add('descriptionFull', `длина ${full.length}`);
  if (st && st.length > 70) add('seoTitle', `длина ${st.length}`);
  if (sd && (sd.length < 120 || sd.length > 160)) add('seoDescription', `длина ${sd.length}`);
  if (sd && !PAYMENT.test(sd)) add('seoDescription', 'нет условий безналичной оплаты для организаций');
  rows.push({ id: t.id, slug: c.slug, rejected, warn, kept, uShort: u.descriptionShort ?? null, uFull: u.descriptionFull ?? null,
    hasList: /\n— /.test(answer.descriptionFull ?? ''), verdict: Object.keys(rejected).length ? 'fail' : 'pass' });
}
const bad = rows.filter((r) => r.verdict !== 'pass');
if (brief) {
  for (const r of bad) console.log(r.slug ?? r.id, JSON.stringify(r.rejected));
  for (const r of rows) if (r.warn && Object.keys(r.warn).length) console.log('WARN', r.slug, JSON.stringify(r.warn));
  const keptN = rows.filter((r) => r.kept?.length).length;
  console.log(`${rows.length - bad.length}/${rows.length} pass${keptN ? `, ${keptN} with kept fields` : ''}`);
} else console.log(JSON.stringify({ total: rows.length, pass: rows.length - bad.length, fail: bad.length, rows }));
if (bad.length) process.exitCode = 1;
