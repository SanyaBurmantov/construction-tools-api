import { rankBrandShowcase, ShowcaseCategory } from './brand-showcase';

const cat = (
  id: string,
  parentId: string | null,
  name: string,
  isVisible = true,
): ShowcaseCategory => ({ id, parentId, name, slug: id, isVisible });

// Shapes of production (2026-12-03).
const categories = [
  cat('hand', null, 'Ручной инструмент'),
  cat('keys', 'hand', 'Ключи'),
  cat('keys-ring', 'keys', 'Ключи накидные'),
  cat('heads', 'hand', 'Головки торцовые'),
  cat('metal', 'hand', 'Металлообработка'),
  cat('fix', null, 'Крепеж'),
  cat('screws', 'fix', 'Саморезы и шурупы'),
  cat('car', null, 'Аксессуары'),
  cat('salon', 'car', 'Внутрисалонные'),
  cat('clips', 'car', 'Запчасти, крепёж'),
  cat('home', null, 'Товары для дома'),
  cat('pots', 'home', 'Кастрюли'),
  cat('off', null, 'Скрытый раздел', false),
  cat('off-leaf', 'off', 'Что-то'),
];

describe('rankBrandShowcase', () => {
  const counts = [
    // KING: car accessories only — the raw leader, out of the core row.
    { brandId: 'king', categoryId: 'salon', count: 2600 },
    // «Forsage клипса»: body clips, also car accessories.
    { brandId: 'clips', categoryId: 'clips', count: 2300 },
    // Forsage: tools, a few car clips that must not count.
    { brandId: 'forsage', categoryId: 'keys-ring', count: 900 },
    { brandId: 'forsage', categoryId: 'heads', count: 800 },
    { brandId: 'forsage', categoryId: 'metal', count: 1200 },
    { brandId: 'forsage', categoryId: 'clips', count: 500 },
    // STARFIX: fasteners, plus products in a hidden branch.
    { brandId: 'starfix', categoryId: 'screws', count: 2000 },
    { brandId: 'starfix', categoryId: 'off-leaf', count: 5000 },
    // Pots only.
    { brandId: 'pans', categoryId: 'pots', count: 3000 },
    { brandId: null, categoryId: 'keys', count: 9999 },
  ];

  it('ranks by the core catalogue only', () => {
    const ranked = rankBrandShowcase(categories, counts, 10);
    expect(ranked.map((entry) => [entry.brandId, entry.count])).toEqual([
      ['forsage', 2900],
      ['starfix', 2000],
    ]);
  });

  it('names the biggest sections one level below the root', () => {
    const [forsage] = rankBrandShowcase(categories, counts, 1);
    expect(forsage.sections).toEqual([
      { name: 'Металлообработка', slug: 'metal' },
      { name: 'Ключи', slug: 'keys' },
      { name: 'Головки торцовые', slug: 'heads' },
    ]);
  });

  it('uses the root itself when products sit on it', () => {
    const [entry] = rankBrandShowcase(
      categories,
      [{ brandId: 'b', categoryId: 'fix', count: 3 }],
      1,
    );
    expect(entry.sections).toEqual([{ name: 'Крепеж', slug: 'fix' }]);
  });

  it('respects the limit', () => {
    expect(rankBrandShowcase(categories, counts, 1)).toHaveLength(1);
  });
});
