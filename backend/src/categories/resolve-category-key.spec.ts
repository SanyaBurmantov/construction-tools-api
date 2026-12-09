import {
  type CategoryKeyReader,
  type KeyedCategory,
  matchesSegment,
  resolveCategoryKey,
} from './resolve-category-key';

const row = (
  id: string,
  name: string,
  slug: string,
  pathKey: string,
  parentId: string | null,
): KeyedCategory => ({ id, name, slug, pathKey, parentId });

// Shapes seen on prod, 2026-12-09: a root and a section the parser created
// (name chain), and a section a merge re-parented (slug chain, with the
// parent's prefix in the slug).
const rows = [
  row(
    'el',
    'Электроинструмент',
    'elektroinstrument',
    'elektroinstrument',
    null,
  ),
  row(
    'cords',
    'Удлинители',
    'elektroinstrument-udliniteli',
    'elektroinstrument/elektroinstrument-udliniteli',
    'el',
  ),
  row('lights', 'Фонари', 'fonari', 'elektroinstrument/fonari', 'el'),
  row('o', 'Оснастка', 'osnastka', 'osnastka', null),
  row('a1', 'Коронки', 'osnastka-koronki', 'osnastka/osnastka-koronki', 'o'),
  row('a2', 'Коронки', 'koronki-2', 'osnastka/koronki-2', 'o'),
];

function reader(aliases: Record<string, string> = {}): CategoryKeyReader {
  return {
    category: {
      findUnique: ({ where }) =>
        Promise.resolve(
          rows.find((r) =>
            'pathKey' in where
              ? r.pathKey === where.pathKey
              : r.id === where.id,
          ) ?? null,
        ),
      findMany: ({ where }) =>
        Promise.resolve(rows.filter((r) => r.parentId === where.parentId)),
    },
    categoryPathAlias: {
      findUnique: ({ where }) =>
        Promise.resolve(
          aliases[where.pathKey]
            ? { categoryId: aliases[where.pathKey] }
            : null,
        ),
    },
  };
}

describe('resolveCategoryKey', () => {
  it('takes the exact pathKey first', async () => {
    expect(
      (await resolveCategoryKey(reader(), 'elektroinstrument/fonari'))?.id,
    ).toBe('lights');
  });

  it('finds a re-parented section by the name chain the storefront shows', async () => {
    expect(
      (await resolveCategoryKey(reader(), 'elektroinstrument/udliniteli'))?.id,
    ).toBe('cords');
  });

  it('follows an alias to where a merge moved the section', async () => {
    const db = reader({ 'old-root/udliniteli': 'cords' });
    expect((await resolveCategoryKey(db, 'old-root/udliniteli'))?.id).toBe(
      'cords',
    );
  });

  it('resolves an ambiguous segment to nothing rather than a guess', async () => {
    expect(await resolveCategoryKey(reader(), 'osnastka/koronki')).toBeNull();
  });

  it('resolves a key that is not in the tree to nothing', async () => {
    expect(
      await resolveCategoryKey(reader(), 'elektroinstrument/net'),
    ).toBeNull();
  });
});

describe('matchesSegment', () => {
  it('matches by the slug without the parent prefix and by the name', () => {
    const cords = rows[1];
    expect(matchesSegment(cords, 'udliniteli', 'elektroinstrument')).toBe(true);
    expect(matchesSegment(cords, 'udliniteli', null)).toBe(true);
    expect(matchesSegment(cords, 'fonari', 'elektroinstrument')).toBe(false);
  });
});
