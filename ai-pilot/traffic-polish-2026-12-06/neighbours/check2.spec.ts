/* Временная проверка прогона /traffic-polish: тексты соседей пяти карточек
 * входа прогоняются через validateAnswer сайта и правила скилла. */
import * as fs from 'node:fs';
import { validateAnswer } from '../ai/ai-validate';

type Card = {
  slug: string;
  name: string;
  brand: string | null;
  sku: string | null;
  model: string | null;
  category: string | null;
  descriptionShort: string | null;
  descriptionFull: string | null;
  specs: Array<{ name: string; value: string }>;
};

const W = '/tmp/claude-1000/s/313792124842/scratchpad';
const TAIL = 'Доставка по Беларуси, оплата по безналу для организаций.';

const cards: Card[] = JSON.parse(
  fs.readFileSync(`${W}/tp-targets2.json`, 'utf8'),
) as Card[];
const bySlug = new Map(cards.map((c) => [c.slug, c]));
const written = JSON.parse(
  fs.readFileSync(`${W}/tp-out2.json`, 'utf8'),
) as Array<Record<string, string>>;

function sourceOf(c: Card): string {
  return [
    c.name,
    c.brand ?? '',
    c.sku ?? '',
    c.model ?? '',
    c.category ?? '',
    ...c.specs.map((s) => `${s.name}: ${s.value}`),
    c.descriptionShort ?? '',
    c.descriptionFull ?? '',
  ].join('\n');
}

const LIMITS: Record<string, [number, number]> = {
  descriptionShort: [100, 260],
  descriptionFull: [150, 900],
  seoTitle: [15, 70],
  seoDescription: [120, 160],
};
const BANNED =
  /купить|цена|интернет-магазин|прайс|поставщик|уточняйте|официальн|оптом|лучш|самый/i;

describe('/traffic-polish: тексты соседей', () => {
  it('проходят проверки сайта и правила скилла', () => {
    let bad = 0;
    for (const row of written) {
      const card = bySlug.get(row.slug);
      expect(card).toBeTruthy();
      if (!card) continue;
      const values: Record<string, string> = {};
      for (const key of [
        'descriptionShort',
        'descriptionFull',
        'seoTitle',
        'seoDescription',
      ]) {
        if (row[key]) values[key] = row[key];
      }
      const rejected = validateAnswer(
        {
          entity: 'PRODUCT',
          source: sourceOf(card),
          oldName: card.name,
          brand: card.brand,
          thin: !card.descriptionShort && card.specs.length < 3,
        },
        values,
      );
      const own: string[] = [];
      for (const [key, value] of Object.entries(values)) {
        const [min, max] = LIMITS[key];
        if (value.length < min || value.length > max) {
          own.push(`${key} ${value.length} вне ${min}-${max}`);
        }
        const banned = BANNED.exec(value);
        if (banned) own.push(`${key}: слово «${banned[0]}»`);
      }
      if (values.seoDescription && !values.seoDescription.endsWith(TAIL)) {
        own.push('нет обязательного хвоста в seoDescription');
      }
      if (
        values.seoTitle &&
        values.seoTitle.trim().toLowerCase() === card.name.trim().toLowerCase()
      ) {
        own.push('seoTitle повторяет название');
      }
      if (Object.keys(rejected).length || own.length) {
        bad++;
        console.log(`ПЛОХО ${row.slug}`, JSON.stringify({ rejected, own }));
      }
    }
    console.log(`${written.length - bad}/${written.length} прошли`);
    expect(bad).toBe(0);
  });
});
