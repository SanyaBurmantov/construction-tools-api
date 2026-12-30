// Проверка текстов посадочных: проверки сайта (parseLandingAnswer), длины, повторы фраз.
//   cd backend && npx ts-node -T -O '{"module":"commonjs","moduleResolution":"node"}' ../ai-pilot/landings-2026-12-30/check.ts ПАПКА_С_oNN.json good.json items.json
import * as fs from 'fs';
import { parseLandingAnswer } from '../../backend/src/ai/assist/assist-prompts';

const [dir, goodFile, itemsFile] = process.argv.slice(2);
const read = (f: string) => JSON.parse(fs.readFileSync(f, 'utf8'));
const pairs = new Map<string, any>(read(goodFile).map((a: any) => [`${a.c}|${a.b}`, a]));
const items = read(itemsFile);
const texts = fs.readdirSync(dir).filter((f) => /^o\d+\.json$/.test(f)).sort()
  .flatMap((f) => (fs.statSync(`${dir}/${f}`).size ? read(`${dir}/${f}`) : []));
const seen = new Map<string, string>();
const bad: string[] = [];
const say = (id: string, why: string) => bad.push(`${id}: ${why}`);
for (const t of texts) {
  const a = pairs.get(t.id);
  if (!a) { say(t.id, 'нет такой пары'); continue; }
  const description = `${t.p1}\n\n${t.p2}`;
  const input = { id: t.id, brand: a.bn, category: a.cn, path: a.path.join(' > '), productCount: a.total,
    examples: items[t.id].items.map((x: any) => x.n) };
  const res = parseLandingAnswer(JSON.stringify({ items: [{ ...t, description }] }), [input]).get(t.id);
  for (const [f, why] of Object.entries(res?.rejected ?? { all: 'не разобрано' })) say(t.id, `${f} — ${why}`);
  const len = (f: string, lo: number, hi: number) => { const n = t[f].length; if (n < lo || n > hi) say(t.id, `${f} ${n} знаков`); };
  len('h1', 5, 70); len('seoTitle', 35, 70); len('seoDescription', 100, 160); len('p1', 250, 560); len('p2', 250, 560);
  for (const s of description.split(/(?<=[.!?])\s+/).filter((x) => x.length > 45)) {
    if (seen.has(s) && seen.get(s) !== t.id) say(t.id, `фраза как у ${seen.get(s)}: ${s.slice(0, 80)}`);
    seen.set(s, t.id);
  }
}
console.log(`текстов ${texts.length}, пар ${pairs.size}, замечаний ${bad.length}`);
console.log(bad.join('\n'));
