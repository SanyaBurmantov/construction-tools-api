import type { SizeItem } from './size-page-parts';
import { buildSizePages, familySiblings, sameThread } from './size-pages';

const items = (names: string[]): SizeItem[] =>
  names.map((name, i) => ({ id: `p${i}`, name, stockQuantity: i }));

const TAPS = [
  'Метчик м/р М10х1,5 Р6М5 ГОСТ 3266-81',
  'Метчик м/р М10х1,5 Lh Р6М5',
  'Метчик ручн. М10х1,0 9ХС к-т 2 шт.',
  'Метчик гаечный М10х1,5 Р6М5',
  'Метчик м/р М10х1,25 Р6М5К5',
];

describe('buildSizePages', () => {
  it('метчики М10: шаги, сверло, остальное не примешивается', () => {
    const [page, ...rest] = buildSizePages(
      items([...TAPS, 'Метчик м/р М100х1,5 Р6М5', 'Метчик трубный м/р G1/4']),
    );
    expect(rest).toEqual([]);
    expect(page.slug).toBe('metchiki-m10');
    expect(page.ids).toHaveLength(5);
    // Первым — то, чего на складе больше.
    expect(page.ids[0]).toBe('p4');
    expect(page.table?.rows).toEqual([
      ['М10х1', '9 мм', '1 позиция'],
      ['М10х1,25', '8,8 мм', '1 позиция'],
      ['М10х1,5 — основной шаг', '8,5 мм', '3 позиции'],
    ]);
  });

  it('меньше пяти позиций — страницы нет', () => {
    expect(buildSizePages(items(TAPS.slice(0, 4)))).toEqual([]);
  });

  it('пластины: форма, радиусы, державки', () => {
    const [page] = buildSizePages(
      items(
        ['04', '08', '08', '12', '12'].map(
          (r) => `Пластина твердосплавная CNMG1204${r}-KMA по чугуну`,
        ),
      ),
    );
    expect(page.slug).toBe('plastiny-cnmg-1204');
    expect(page.text.join(' ')).toContain('0,4; 0,8 и 1,2 мм');
    expect(page.table?.rows[1]).toEqual(['0,8 мм', '0,4 мм/об', '2 позиции']);
    expect(page.pair?.prefix).toBe('Державка токарная');
  });

  it('борфрезы: форма по букве, диаметры, насечка', () => {
    const [page, ...rest] = buildSizePages(
      items([
        'Борфреза F061606, сфероконическая, двойная насечка ВК8',
        'Борфреза F102006, сфероконическая, двойная насечка',
        'Борфреза F102008-SC с одинарной насечкой ВК8',
        'Борфреза F162508, хв-8мм, сфероконическая, двойная насечка ВК8',
        'Борфреза F142506, сфероконическая, двойная насечка ВК8',
        'Борфреза G102006, сфероконическая с заостренным концом',
      ]),
    );
    expect(rest).toEqual([]);
    expect(page.slug).toBe('borfrezy-forma-f');
    expect(page.text.join(' ')).toContain('хвостовик 6 и 8 мм');
    expect(page.table?.rows).toEqual([
      ['6 мм', '24 000–32 000 об/мин', '1 позиция'],
      ['10 мм', '15 000–19 000 об/мин', '2 позиции'],
      ['14 мм', '—', '1 позиция'],
      ['16 мм', '9 000–12 000 об/мин', '1 позиция'],
    ]);
  });

  it('BT40 и SK40 — разные страницы', () => {
    const chucks = (cone: string) =>
      Array.from({ length: 5 }, (_, i) => `Патрон цанговый ${cone}-ER32-${i}0`);
    expect(
      buildSizePages(items([...chucks('BT40'), ...chucks('SK40')])).map(
        (page) => page.slug,
      ),
    ).toEqual(['osnastka-bt40', 'osnastka-sk40']);
    const conePages = buildSizePages(
      items([...chucks('BT30'), ...chucks('BT40'), ...chucks('SK40')]),
    );
    expect(familySiblings(conePages, 'osnastka-bt40')).toEqual([
      { slug: 'osnastka-bt30', h1: 'Оснастка BT30: патроны и оправки' },
      { slug: 'osnastka-sk40', h1: 'Оснастка SK40: патроны и оправки' },
    ]);
  });

  it('болты М10: виды и длины, М100 и гайки не примешиваются', () => {
    const pages = buildSizePages(
      items([
        'Болт М10х20 мм шестигр., цинк, кл.пр. 8.8, DIN 933 (20 кг) STARFIX',
        'Болт М10х100 мм шестигр., цинк, кл.пр. 8.8, DIN 933 (5 шт в зип-локе) STARFIX',
        'Болт М10х50 шестигр., нерж.сталь (А2), DIN 933 (50 шт в уп.)',
        'Болт мебельный М10х60 мм с квадратом, DIN 603 (5 кг) STARFIX',
        'Болт М10х70 мм шестигр. с гайкой и шайбами (2 шт в зип-локе) STARFIX',
        'Болт М100х70 мм шестигр., DIN 933',
        'Болт Fischer FCSN FUS 50шт (92961)',
        ...Array.from(
          { length: 5 },
          (_, i) => `Гайка М10 шестигр., цинк, кл.пр. 8, DIN 934 (${i} кг)`,
        ),
      ]),
    );
    expect(pages.map((page) => page.slug)).toEqual(['bolty-m10', 'gaiki-m10']);
    expect(pages[0].table?.rows[0]).toEqual([
      'Шестигранный, DIN 933, класс 8.8',
      '20–100 мм',
      '2 позиции',
    ]);
    expect(pages[0].text.join(' ')).toContain('17 мм по DIN и 16 мм по ISO');
    expect(pages[0].text.join(' ')).toContain('Отверстие под болт — 11 мм');
    expect(
      new RegExp(pages[0].pair!.pattern).test('Гайка М10/13 врезная'),
    ).toBe(true);
    expect(sameThread(pages, 'bolty-m10')).toEqual([
      { slug: 'gaiki-m10', h1: 'Гайки М10' },
    ]);
  });

  it('без остатка порядок — по длине, а не по id', () => {
    const [page] = buildSizePages(
      [100, 20, 50, 30, 8].map((length, i) => ({
        id: `p${i}`,
        name: `Болт М6х${length} мм шестигр., DIN 933`,
        stockQuantity: 0,
      })),
    );
    expect(page.ids).toEqual(['p4', 'p1', 'p3', 'p2', 'p0']);
  });

  it('плашки М10: шаг, стержень, диаметр плашки', () => {
    const [page, ...rest] = buildSizePages(
      items([
        'Плашка метрическая М10,0х1,5 9ХС Гост 9740',
        'Плашка метрическая М10,0х1,5 Р6М5 6g ГОСТ 9740-71',
        'Плашка с кобальтом М10,0х1,5 Р6М5К5/M35 ГОСТ 9740-71',
        'Плашка метрическая М10,0х1,0 9ХС Гост 9740',
        'Плашка метрическая М10,0х1,0 Lh 9ХС Гост 9740',
        'Плашка трубная G 3/4 9ХС Гост 9740-71',
      ]),
    );
    expect(rest).toEqual([]);
    expect(page.slug).toBe('plashki-m10');
    expect(page.table?.rows).toEqual([
      ['М10х1', '9,9 мм', '2 позиции'],
      ['М10х1,5 — основной шаг', '9,85 мм', '3 позиции'],
    ]);
    expect(page.text.join(' ')).toContain('30 мм');
    const pattern = new RegExp(page.pair!.pattern);
    expect(pattern.test('Метчик м/р М10х1,5 Р6М5')).toBe(true);
    expect(pattern.test('Метчик м/р М10х1,25 Р6М5')).toBe(false);
  });

  it('коронки: диаметр, а не код модели', () => {
    const [page, ...rest] = buildSizePages(
      items([
        'Коронка алмазная d 68мм железобетон GEPARD (GP2079-68)',
        'Алмазная коронка 68мм BOSCH Best for Universal',
        'Коронка Milwaukee SDS+ TCT 68x50 (4932399099)',
        'Коронка биметаллическая BI-M MAKITA 68мм',
        'Коронка алмазная d 68мм керамогранит GEPARD (GP2077-68)',
        'Алмазная коронка Makita 80мм D-44568',
        'Набор коронок Milwaukee 68мм',
      ]),
    );
    expect(rest).toEqual([]);
    expect(page.slug).toBe('koronki-68mm');
    expect(page.ids).toHaveLength(5);
  });

  it('компрессоры: объём из названия или характеристики, 220 В — отдельно', () => {
    const rows: Array<[string, Record<string, string>?]> = [
      ['Компрессор поршневой GTE MK050200B (220 В, 200 л/мин, ресивер-50 л)'],
      ['Поршневой компрессор REMEZA AIRCAST СБ4/С-50.LB30А'],
      [
        'Компрессор ECO AE-501-4 коаксиальный',
        { 'Объём ресивера': '50 литров', 'Напряжение питания': '220' },
      ],
      ['Компрессор поршневой Forsage F-V30/50 с прямым приводом'],
      ['NORDBERG Компрессор NCE50/410V 220В, ресивер 50л, 410л/мин ECO'],
      // Поставщик ошибся в характеристике: верим названию.
      [
        'Компрессор поршневой, объем 200 л NORDBERG ECO NCE200/520',
        { 'Объём ресивера': '50 литров' },
      ],
      ['Компрессор поршневой NCP200/580, 580 л/мин, 200 л/бак, 380В'],
      ['Компрессор винтовой NORDBERG NCF5R (220 В, ресивер 50 л)'],
      ['Компрессор ECO AE-10-OF1 безмасляный', { Напряжение: '220 В' }],
      ['Компрессор TEH TAC24L', { Напряжение: '220 В' }],
    ];
    const pages = buildSizePages(
      rows.map(([name, specs], i) => ({
        id: `p${i}`,
        name,
        specs,
        stockQuantity: 0,
      })),
    );
    expect(pages.map((page) => page.slug).sort()).toEqual([
      'kompressory-220v',
      'kompressory-50-litrov',
    ]);
    const liters = pages.find((page) => page.slug.endsWith('litrov'))!;
    expect([...liters.ids].sort()).toEqual(['p0', 'p1', 'p2', 'p3', 'p4']);
    expect(liters.table?.rows).toEqual([
      ['220 В', '200–410 л/мин', '3 позиции'],
      ['Уточните в карточке', '—', '2 позиции'],
    ]);
    expect(liters.text.join(' ')).toContain('около 100 л воздуха');
  });

  const slugsOf = (names: string[]) => {
    // По пять копий: страница открывается с пяти позиций.
    const found = buildSizePages(
      items(names.flatMap((name) => Array<string>(5).fill(name))),
    );
    return found.map((page) => page.slug).sort();
  };

  it.each([
    [
      'Торцовочная пила WORTEX MS 2116 LMO в коробке 1700 Вт, 210 мм, глубина до 65 мм, ширина до 340 мм, лазер',
      ['torcovochnye-pily-210-mm', 'torcovochnye-pily-s-protyazhkoi'],
    ],
    [
      'Торцовочная пила WORTEX MS 2516 LO в коробке 1500 Вт, 255 мм, глубина до 80 мм, ширина до 115 мм, лазер',
      ['torcovochnye-pily-255-mm'],
    ],
    [
      'Одноручная углошлифмашина MAKITA GA 5030 R в коробке',
      ['bolgarki-125-mm'],
    ],
    ['Двуручная углошлифмашина MAKITA GA 9020 в коробке', ['bolgarki-230-mm']],
    [
      'Аккумуляторная дрель-шуруповерт MAKITA LXT DDF 482 Z в коробке',
      ['shurupoverty-18v', 'shurupoverty-bez-akkumulyatora'],
    ],
    // «1500 Н*м» и «18 В» — не квадрат 1".
    [
      'Аккумуляторный ударный гайковерт BULL SC 1801 в коробке XLTpro SOLO бесщеточный, 18 В, 1000 Н*м, 3/4"',
      ['gaikoverty-besshchetochnye', 'gaikoverty-elektricheskie-3-4'],
    ],
    [
      'Домкрат подкатной гидравлический 2.5т низкопрофильный (h min 89мм, h max 359мм)',
      ['domkraty-podkatnye-2-5-tonny', 'domkraty-podkatnye-nizkoprofilnye'],
    ],
    [
      'Подъёмник двухстоечный LAUNCH TLT240SB, 380V, 4 тонны',
      ['podemniki-dvuhstoechnye-4-tonny'],
    ],
    // Запчасти, оснастка и соседние виды инструмента не примешиваются.
    ['Кнопка к гайковерту ударному электрическому F-03071', []],
    [
      'Аккумуляторная угловая дрель-шуруповерт MAKITA LXT DDA 450 ZK в кейсе',
      [],
    ],
    ['Двухстоечный подъёмник LAUNCH TLT245ATL, 380V, 4.5 тонны', []],
    [
      'Аккумуляторная циркулярная пила по металлу MAKITA LXT DCS 552 Z, 165 мм',
      [],
    ],
  ])('инструмент по параметру: %s', (name, slugs) => {
    expect(slugsOf([name])).toEqual([...slugs].sort());
  });

  it('инструмент: таблица по маркам, длина SEO-полей', () => {
    const [page] = buildSizePages(
      ['Wortex', 'BULL', 'BULL', 'BULL', 'Wortex', 'BULL'].map((brand, i) => ({
        id: `g${i}`,
        name: `Одноручная углошлифмашина ${brand} ${i} в коробке, 125 мм`,
        stockQuantity: 0,
        brand,
      })),
    );
    expect(page.table?.rows).toEqual([
      ['BULL', '4 позиции'],
      ['Wortex', '2 позиции'],
    ]);
    expect(page.seoTitle.length).toBeLessThanOrEqual(65);
    expect(page.seoDescription.length).toBeLessThanOrEqual(160);
  });
});
