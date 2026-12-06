import { readFileSync, readdirSync } from 'node:fs';
import { validateAnswer } from '../ai/ai-validate';

const W = '/tmp/claude-1000/s/313792124842/scratchpad';
const TAIL = 'Доставка по Беларуси, оплата по безналу для организаций.';
const STOP =
  /предназначен|обеспечива|позволя|идеальн|отлично подход|незаменим|широк(ий|ого) (спектр|ассортимент|выбор|диапазон)|высок(ое|ого) качеств|надёжн|надежн|долговечн|удобств|эффективн|оптимальн|благодаря|является|данн(ый|ая|ое)|лучш|в нашем каталоге|вы найдёте|мы предлагаем|не только/i;

it('тексты категорий проходят проверки сайта', () => {
  const cards = new Map(
    (JSON.parse(readFileSync(`${W}/cat50b-cards.json`, 'utf8')) as any[]).map((c) => [c.slug, c]),
  );
  const files = readdirSync(W).filter((f) => /^catb-out-\d+\.json$/.test(f)).sort();
  let bad = 0;
  let total = 0;
  for (const file of files) {
    for (const t of JSON.parse(readFileSync(`${W}/${file}`, 'utf8')) as any[]) {
      total++;
      const c = cards.get(t.slug);
      if (!c) {
        console.log('НЕТ КАРТОЧКИ', t.slug);
        bad++;
        continue;
      }
      const source = [
        c.name, c.path, ...(c.subcategories ?? []), ...(c.sampleProducts ?? []), ...(c.brands ?? []),
        ...((c.commonSpecs ?? []) as any[]).flatMap((s) => [s.spec, ...(s.values ?? [])]),
      ].filter(Boolean).join('\n');
      const rejected = validateAnswer(
        { entity: 'CATEGORY', oldName: c.name, thin: false, source } as any,
        { description: t.description, seoDescription: t.seoDescription } as any,
      );
      const first = t.description.split('\n\n')[0];
      const own: string[] = [];
      if (first.length < 150 || first.length > 260) own.push(`первый абзац ${first.length}`);
      if (t.seoDescription.length > 160) own.push(`seo ${t.seoDescription.length}`);
      if (!t.seoDescription.endsWith(TAIL)) own.push('seo без хвоста');
      const stop = `${t.description} ${t.seoDescription}`.match(STOP);
      if (stop) own.push(`штамп «${stop[0]}»`);
      const ok = !Object.keys(rejected).length && own.length === 0;
      if (!ok) {
        bad++;
        console.log('ПЛОХО', t.slug, JSON.stringify({ rejected, own }, null, 0));
      }
    }
  }
  console.log(`${total - bad}/${total} прошли`);
  expect(bad).toBe(0);
});
