import {
  expandAbbreviations,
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

describe('expandAbbreviations', () => {
  // Real names of the catalogue, 2026-12-15.
  it('spells out the price-list abbreviations of a name', () => {
    expect(
      expandAbbreviations(
        'Аккум. дрель-шуруповерт BULL SR 1203 в чем. БЕСЩЕТ., 12 В, 37 Н*м, 2*2 А*ч акб, БЗП 10 мм',
      ),
    ).toBe(
      'Аккумуляторная дрель-шуруповерт BULL SR 1203 в чемодане бесщеточная, 12 В, 37 Н*м, 2*2 А*ч акб, БЗП 10 мм',
    );
    expect(expandAbbreviations('Перфоратор MAKITA HR 4501 C в чем.')).toBe(
      'Перфоратор MAKITA HR 4501 C в чемодане',
    );
    expect(
      expandAbbreviations(
        'Одноручная углошлифмашина BULL WS 1207 в кор. 125 мм, 1400 Вт, плав. пуск., рег. об, конст. эл.',
      ),
    ).toBe(
      'Одноручная углошлифмашина BULL WS 1207 в коробке 125 мм, 1400 Вт, плавный пуск, регулировка оборотов, константная электроника',
    );
    expect(
      expandAbbreviations(
        'Триммер аккум. WORTEX TB 3018 ALL1 XLT SET 18В, 1 акк., 2 Ач, шир.скаш.300 мм, полуавт.головка',
      ),
    ).toBe(
      'Триммер аккумуляторный WORTEX TB 3018 ALL1 XLT SET 18В, 1 аккумулятор, 2 Ач, ширина скашивания 300 мм, полуавтоматическая головка',
    );
  });

  it('reads a box glued to the next word or ending the name', () => {
    expect(
      expandAbbreviations(
        'Верстак складной WORTEX WB 1560 в кор.МДФ, 605x640x800 мм',
      ),
    ).toBe('Верстак складной WORTEX WB 1560 в коробке МДФ, 605x640x800 мм');
    expect(
      expandAbbreviations('Аккум. термовоздуходувка MAKITA XGT AS 001 GZ кор.'),
    ).toBe('Аккумуляторная термовоздуходувка MAKITA XGT AS 001 GZ в коробке');
    const fitting = 'Колено ПП 1/2" вн.-нар. кор., AV Engineering';
    expect(expandAbbreviations(fitting)).toBe(fitting);
  });

  it('makes «Аккум.» agree with the noun', () => {
    const cases: Array<[string, string]> = [
      ['Аккум. перфоратор MAKITA LXT DHR 242 RFE', 'Аккумуляторный перфоратор'],
      ['Аккум. пила цепная MAKITA XGT UC004GM101', 'Аккумуляторная пила'],
      ['Аккум. мини-пила WORTEX CEC 2518', 'Аккумуляторная мини-пила'],
      ['Аккум. ножницы MAKITA LXT DJS 161 Z', 'Аккумуляторные ножницы'],
      ['Аккум. радио MAKITA DMR 115', 'Аккумуляторное радио'],
      ['Аккум. фонарь MAKITA DML 801', 'Аккумуляторный фонарь'],
      ['Аккум. ударный гайковерт BULL SC 1807', 'Аккумуляторный ударный'],
      ['Пылесос аккум. XGT BL 40В', 'Пылесос аккумуляторный XGT'],
      [
        'Газонокосилка аккум. WORTEX CLM 4536-4 в кор. XLT SET БЕСЩЁТ.ДВИГ., САМОХОД., 18В+18В',
        'Газонокосилка аккумуляторная WORTEX CLM 4536-4 в коробке XLT SET бесщеточный двигатель, самоходная, 18В+18В',
      ],
      ['б/у Аккум. заклепочный пистолет BULL CRG 1018', 'б/у Аккумуляторный'],
      [
        'Набор электроинструмента WORTEX одноручная ушм + аккум. дрель-шуруповерт',
        '+ аккумуляторная дрель-шуруповерт',
      ],
    ];
    for (const [name, expected] of cases)
      expect(expandAbbreviations(name)).toContain(expected);
  });

  it('names the battery before its capacity', () => {
    expect(
      expandAbbreviations(
        'Фонарь налобный аккумуляторный (7 режимов раб, аккум. 500мАч, 250Лм)',
      ),
    ).toBe(
      'Фонарь налобный аккумуляторный (7 режимов раб, аккумулятор 500мАч, 250Лм)',
    );
  });

  it('agrees a count with its noun', () => {
    expect(
      expandAbbreviations('Перфоратор BULL BH 4002 3 реж. + 1 сверло'),
    ).toBe('Перфоратор BULL BH 4002 3 режима + 1 сверло');
    expect(
      expandAbbreviations('Дрель BULL PCD 1520 D, 2 скор., микроуд.'),
    ).toBe('Дрель BULL PCD 1520 D, 2 скорости, микроудар');
    expect(
      expandAbbreviations(
        'Дрель ударная WORTEX DS 1306-2, 1 скор, 25 мм в дер.',
      ),
    ).toBe('Дрель ударная WORTEX DS 1306-2, 1 скорость, 25 мм в дереве');
    expect(expandAbbreviations('Триммер WORTEX TB 3018, 2 акк., 2 Ач')).toBe(
      'Триммер WORTEX TB 3018, 2 аккумулятора, 2 Ач',
    );
    // «с двумя аккумуляторами» — a case the rule does not build.
    expect(expandAbbreviations('Минимашинка, в комплекте с 2 аккум.')).toBe(
      'Минимашинка, в комплекте с 2 аккум.',
    );
  });

  it('keeps what it cannot tell or what is a common short form', () => {
    for (const name of [
      // The gender of an abbreviation is not in its ending.
      'Аккум. УШМ MAKITA LXT DGA 504 Z',
      // The battery itself, not «cordless».
      'Гайковерт аккумуляторный 1/2" 20В 300 Нм с 4A акк. и зар. уст-вом 4A NORDBERG NE803K',
      'Гвозди реечные 2,87х50 мм гладкие BULL (2000 шт. в уп.) гальванизированные',
      'Клапан обратный 1" вн. кор., AV Engineering',
      'Сопло №513 для BULL BAS 2223 0,013" 50 град.',
      'Аккумуляторная дрель-шуруповерт MAKITA LXT DHP 485 Z, 2800 об. мин.',
    ])
      expect(expandAbbreviations(name)).toBe(name);
  });

  it('is applied by normalizeProductName', () => {
    expect(normalizeProductName('Перфоратор  MAKITA HR 2810 в чем.')).toBe(
      'Перфоратор MAKITA HR 2810 в чемодане',
    );
  });

  it('strips supplier sales boilerplate from product names', () => {
    expect(
      normalizeProductName('Торцевые головки купить в Минске, JTC 1/2" 27 мм'),
    ).toBe('Торцевые головки, JTC 1/2" 27 мм');
    expect(
      normalizeProductName('Перфоратор Bosch GBH 2-26 купить в Беларуси'),
    ).toBe('Перфоратор Bosch GBH 2-26');
  });
});
