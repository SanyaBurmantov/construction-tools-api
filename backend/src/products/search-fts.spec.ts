import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  buildFtsQuery,
  cleanSynonymGroups,
  FTS_DOCUMENT_SQL,
  ftsDocumentSql,
  normalizeSizes,
  splitSizes,
} from './search-fts';

describe('buildFtsQuery', () => {
  it('ANDs every word as a prefix — any form, any order', () => {
    expect(buildFtsQuery('Перфораторы MAKITA')).toBe(
      'перфораторы:* & (makita:* | макит:*)',
    );
  });

  it('expands trade synonyms and fleeting-vowel stems', () => {
    expect(buildFtsQuery('болгарки')).toBe(
      '(болгарки:* | болгарк:* | ушм:* | углошлифовальн:*)',
    );
    expect(buildFtsQuery('уровни лазерные')).toBe(
      '(уровни:* | уровн:* | уровен:*) & лазерные:*',
    );
    expect(buildFtsQuery('диски 125')).toBe(
      "(диски:* | диск:* | круг:*) & (125:* | '-125')",
    );
  });

  it('lets only letters and digits through, so it is never a tsquery syntax error', () => {
    expect(buildFtsQuery("Бита PH2 1/4'' & | ! (x) :*")).toBe(
      "бита:* & ph2:* & (1:* | '-1') & (4:* | '-4')",
    );
    expect(buildFtsQuery('Ёлка')).toBe('елка:*');
    expect(buildFtsQuery('сверло 8,5')).toBe(
      'сверло:* & (8.5:* | (8 <-> 5:*))',
    );
    expect(buildFtsQuery('— ! ?')).toBeNull();
    expect(buildFtsQuery('м')).toBeNull();
  });

  it('keeps sizes and codes whole', () => {
    expect(buildFtsQuery('болт м10х40')).toBe('болт:* & м10х40:*');
    expect(buildFtsQuery('HR2470')).toBe('hr2470:*');
  });
});

describe('слова покупателя и размеры', () => {
  it('«наждачка» — это бумага и шлифлисты, но не наоборот', () => {
    expect(buildFtsQuery('наждачка')).toContain('(шлифовальн:* & бумаг:*)');
    expect(buildFtsQuery('шлифовальная')).not.toContain('бумаг');
  });

  it('единица — не слово для поиска, резьба с длиной — одно', () => {
    expect(normalizeSizes('сверло 8 мм')).toBe('сверло 8');
    expect(normalizeSizes('домкрат 3т')).toBe('домкрат 3');
    expect(normalizeSizes('болт м12 60 8.8')).toBe('болт м12х60 8.8');
    expect(normalizeSizes('метчик м10 1.5')).toBe('метчик м10 1.5');
    expect(normalizeSizes('болт м10х40')).toBe('болт м10х40');
  });

  it('отделяет обозначения от слов', () => {
    const split = splitSizes('пластина cnmg 120408');
    expect(split?.words).toBe('пластина cnmg');
    const anchor = new RegExp(splitSizes('анкер 10x100')!.patterns[0], 'i');
    expect(anchor.test('Анкер с болтом М8х10х100 мм')).toBe(true);
    const grit = new RegExp(splitSizes('наждачка p120')!.patterns[0], 'i');
    expect(grit.test('Шлифлист 125мм круг Р120')).toBe(true);
    expect(splitSizes('cnmg120408')).toBeNull();
    expect(splitSizes('перфоратор')).toBeNull();
  });
});

describe('FTS document', () => {
  // The planner uses the GIN index only for the very expression it was built
  // on: an edit here without a new migration silently turns every search
  // into a scan of the catalogue.
  it('is exactly the indexed expression of the migration', () => {
    const migration = readFileSync(
      join(
        __dirname,
        '../../prisma/migrations/20261104120000_product_search_fts/migration.sql',
      ),
      'utf8',
    );
    expect(migration).toContain(`USING GIN (${FTS_DOCUMENT_SQL});`);
  });

  it('qualifies the columns for a joined query', () => {
    expect(ftsDocumentSql('p')).toContain('p."name"');
    expect(ftsDocumentSql('p')).not.toMatch(/[^.]"sku"/);
  });
});

describe('accepted synonym groups', () => {
  it('extend the code groups', () => {
    expect(buildFtsQuery('шурик', [['шурик', 'шуруповерт']])).toBe(
      '(шурик:* | шуруповерт:*)',
    );
    // Without them the word stands alone.
    expect(buildFtsQuery('шурик')).toBe('шурик:*');
  });

  it('only letters and digits of 3–30 survive, groups of two or more', () => {
    expect(
      cleanSynonymGroups([
        ['Шурик', 'шуруповёрт'],
        ['ok', 'x'],
        ['а:*|', 'перфоратор'],
        'nope',
        [['nested']],
      ]),
    ).toEqual([['шурик', 'шуруповерт']]);
    expect(cleanSynonymGroups(null)).toEqual([]);
  });
});
