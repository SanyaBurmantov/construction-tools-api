import {
  isLabelOnlyName,
  normalizeProductName,
  pickProductName,
  repairHomoglyphs,
} from './product-name';

describe('isLabelOnlyName', () => {
  it('calls a line of sizes a label', () => {
    expect(isLabelOnlyName('(1/2", 24 мм, L=38 мм)')).toBe(true);
    expect(isLabelOnlyName('(1/2", 8 мм, L=38 мм)')).toBe(true);
    expect(isLabelOnlyName('(к-т 10шт.)')).toBe(true);
    expect(isLabelOnlyName('')).toBe(true);
  });

  it('does not call a name a label', () => {
    expect(isLabelOnlyName('Головка 10мм (6гр.), 3/8"')).toBe(false);
    expect(isLabelOnlyName('(к-т 10шт.)Головка 10мм (6гр.)')).toBe(false);
    expect(isLabelOnlyName('(б/з, 6А, 250В) Вилка белая')).toBe(false);
    expect(isLabelOnlyName('Набор ключей WorkPro WP222004')).toBe(false);
  });
});

describe('normalizeProductName', () => {
  it('moves a glued label behind the name', () => {
    expect(normalizeProductName("(к-т 10шт.)Головка 10мм (6гр.), 3/8''")).toBe(
      "Головка 10мм (6гр.), 3/8'' (к-т 10шт.)",
    );
    expect(
      normalizeProductName(
        '(К-Т 6)Съемник внутрених стопорных колец изогнутый 90грд.',
      ),
    ).toBe('Съемник внутрених стопорных колец изогнутый 90грд. (К-Т 6)');
  });

  it('moves a label that is separated by a space too', () => {
    expect(normalizeProductName('(к-т 10шт.) Головка 10мм')).toBe(
      'Головка 10мм (к-т 10шт.)',
    );
  });

  it('builds a name for a label-only one from the category and brand', () => {
    expect(
      normalizeProductName('(1/2", 24 мм, L=38 мм)', {
        categoryName: 'Торцевые головки',
        brandName: 'JTC',
      }),
    ).toBe('Торцевые головки 1/2", 24 мм, L=38 мм JTC');
  });

  it('does not repeat a brand the label already names', () => {
    expect(
      normalizeProductName('(1/2", 24 мм, JTC)', {
        categoryName: 'Торцевые головки',
        brandName: 'JTC',
      }),
    ).toBe('Торцевые головки 1/2", 24 мм, JTC');
  });

  it('leaves a label-only name alone without a category to build from', () => {
    expect(normalizeProductName('(1/2", 24 мм, L=38 мм)')).toBe(
      '(1/2", 24 мм, L=38 мм)',
    );
  });

  it('leaves an ordinary name as it is', () => {
    const names = [
      'Головка торцевая 1/2" 24мм 12-ти гранная L=38мм JTC',
      'Бита-головка 1/4" магнитная для шуруповерта 10мм JTC',
      'Ключ радиусный шарнирный 120-180 мм, для цилиндрического крепежа KING TONY 3641-I0',
      'Пленка полиэтилен. п/рукав 3 м, 1 м.пог., 100 мкм (первич.)',
    ];
    for (const name of names) {
      expect(normalizeProductName(name, { categoryName: 'Что-то' })).toBe(name);
    }
  });

  it('collapses the whitespace a supplier left', () => {
    expect(normalizeProductName('  Головка   10мм  ')).toBe('Головка 10мм');
  });
});

describe('pickProductName', () => {
  it('skips a candidate that is only a label', () => {
    expect(
      pickProductName([
        '(1/2", 24 мм, L=38 мм)',
        'Головка торцевая 1/2" 24мм L=38мм JTC',
      ]),
    ).toBe('Головка торцевая 1/2" 24мм L=38мм JTC');
  });

  it('keeps the label when nothing better was parsed', () => {
    expect(pickProductName(['(1/2", 24 мм)', '', null])).toBe('(1/2", 24 мм)');
  });

  it('takes the first candidate when it names the product', () => {
    expect(pickProductName(['Головка 24мм', 'Головка 24мм купить'])).toBe(
      'Головка 24мм',
    );
  });
});

describe('repairHomoglyphs', () => {
  it('turns a Latin look-alike inside a Cyrillic word back', () => {
    // Both seen on prod, 2026-12-05, on cards people had clicked.
    expect(repairHomoglyphs('Cоединитель труб с кольцом, хром STARFIX')).toBe(
      'Соединитель труб с кольцом, хром STARFIX',
    );
    expect(repairHomoglyphs('Бoек к пневмостеплеру F-03F0033')).toBe(
      'Боек к пневмостеплеру F-03F0033',
    );
  });

  it('leaves a Latin word, a code and a size alone', () => {
    for (const name of [
      'Бур SDS-plus 12х200 мм MAKITA',
      'Шуруп-шпилька М8х80 мм STARFIX',
      'Гайковерт NBTW-80L аккумуляторный NORGAU 057003180',
      'Бита PH2 25 мм',
    ]) {
      expect(repairHomoglyphs(name)).toBe(name);
    }
  });

  it('is applied by normalizeProductName to an ordinary name', () => {
    expect(normalizeProductName('Cоединитель труб STARFIX')).toBe(
      'Соединитель труб STARFIX',
    );
  });
});
