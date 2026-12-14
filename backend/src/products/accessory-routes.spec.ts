import {
  ACCESSORY_ROUTE_SOURCES,
  ACCESSORY_ROUTE_TARGETS,
  accessoryRouteFor,
  METAL_DRILL_SOURCES,
  METAL_DRILL_TARGETS,
  metalDrillRouteFor,
} from './accessory-routes';
import { TAXONOMY_MERGES } from '../parser/categories/taxonomy-merges';

const O = 'osnastka-k-elektroinstrumentu';
const HEAP =
  'elektroinstrument/sverla-bury-zenkery-rashodniki-dlya-instrumenta';
const ACCESSORIES = `${O}/prinadlezhnosti-dlya-elektroinstrumenta`;
const route = (name: string) => accessoryRouteFor(name, ACCESSORIES);

// Real names off the storefront, 2026-12-09.
describe('accessoryRouteFor', () => {
  it.each([
    [
      'Бур Milwaukee SDS+ MX4 14x210 (4932352037)',
      `${O}/sverlenie/sverla-po-betonu-dlya-perforatorov-sds-plus`,
    ],
    [
      'Сверло по металлу Milwaukee HSS-Co 3.3мм 2шт (4932471140)',
      `${O}/sverlenie/sverla-po-metallu`,
    ],
    ['Сверло Milwaukee 12x460мм (4932363690)', `${O}/sverlenie`],
    [
      'Коронка Milwaukee Hole Dozer 43мм (49560097)',
      `${O}/koronki/koronki-bimetallicheskie`,
    ],
    [
      'Коронка Milwaukee Hole Dozer Carbide 38мм (49560713)',
      `${O}/koronki/koronki-tverdosplavnye`,
    ],
    [
      'Набор коронок Milwaukee Hole Dozer 10 шт (49224201)',
      `${O}/koronki/koronki-bimetallicheskie`,
    ],
    [
      'Алмазная коронка Bosch Diamond for Hard Ceramics 22 мм 2.608.580.303',
      `${O}/koronki/koronki-almaznye-dlya-tverdoi-keramiki`,
    ],
    [
      'Отрезной диск Bivol T41-230x2.0x22.2 (BVL4123020)',
      `${O}/osnastka-dlya-uglovyh-shlifmashin/krugi-otreznye-i-obdirochnye-f-230-mm`,
    ],
    [
      'Круг лепестковый торцевой Bivol 125x22.2мм P80 (BVL27125P80)',
      `${O}/osnastka-dlya-uglovyh-shlifmashin/krugi-lepestkovye-f125mm`,
    ],
    [
      'Алмазный диск Bosch 115 Expert for Concrete 2.608.602.555',
      `${O}/almaznaya-rezka-shlifovanie-i-sverlenie/almaznye-krugi`,
    ],
    [
      'Пильное полотно для лобзика Milwaukee T127D 75мм 5шт (4932274315)',
      `${O}/pily-i-pilki/pilki-lobzikovye`,
    ],
    [
      'Набор сабельных полотен Milwaukee 49222229 12шт',
      `${O}/pily-i-pilki/osnastka-dlya-sabelnyh-pil`,
    ],
    [
      'Полотно для мультитула Milwaukee 48906001 35x42мм',
      `${O}/osnastka-dlya-mnogofunkcionalnogo-instrumenta`,
    ],
    [
      'Бита P.I.T. ASDR01-25PZ3',
      `${O}/osnastka-dlya-drelei-shurupovertov/bity-nasadki-krestoobraznye`,
    ],
    [
      'Головка ударная Milwaukee Shockwave 1" 41мм (4932480416)',
      `${ACCESSORIES}/osnastka-dlya-gaikovertov`,
    ],
    [
      'Головка Milwaukee 1/4" 10мм (4932478330)',
      `${O}/osnastka-dlya-drelei-shurupovertov/golovki`,
    ],
    [
      'Долото Milwaukee SDS Max 600x25мм (4932343739)',
      `${O}/razrushenie-kamnya-i-betona/zubila-dlya-perforatorov-i-otboinyh-molotkov`,
    ],
    [
      'Патрон бесключевой Milwaukee 1/2"х20 1-10мм (48661520)',
      `${ACCESSORIES}/patrony-sverlilnye`,
    ],
    [
      'Щетка Makita D 75 мм 0,3 мм X-lock проволочная чашечная (D-73433)',
      `${O}/osnastka-dlya-uglovyh-shlifmashin/shchetki-provolochnye`,
    ],
    [
      'Щетка проволочная Makita 25 мм HEX 1/4" (P-66927)',
      `${O}/osnastka-dlya-drelei-shurupovertov/shchetki-shliftarelki-dlya-drelei`,
    ],
  ])('%s', (name, expected) => {
    expect(route(name)).toBe(expected);
    expect(ACCESSORY_ROUTE_TARGETS).toContain(expected);
  });

  it.each([
    // No section names these: they stay in «Принадлежности».
    'Плашка для резьбонарезного инструмента Milwaukee FPTD 1/2" BSPT HS (4932480233)',
    'Тросик Milwaukee 6 мм х 10.5м (48532671)',
    // A 355 mm disc is for a cut-off saw, not a grinder.
    'Отрезной диск Cutop T41-355х3.2х25.4 (C01032)',
    // Anchored on the start: these only mention a drill or a bit.
    'Выталкиватель сверла коронки Milwaukee SDS Max Vario (4932604214)',
    'Щетка Fischer для прочистки отверстий диаметром 10мм (78178)',
    'Резиновый чехол Milwaukee 49162754 для M18 CIW',
  ])('leaves %s alone', (name) => {
    expect(route(name)).toBeNull();
  });

  it('sorts only the heap and the section it is merged into', () => {
    const name = 'Бур Milwaukee SDS+ MX4 14x210 (4932352037)';
    expect(accessoryRouteFor(name, HEAP)).not.toBeNull();
    expect(accessoryRouteFor(name, `${O}/sverlenie`)).toBeNull();
    expect(accessoryRouteFor(name, null)).toBeNull();
  });

  it('declares each section once', () => {
    expect(new Set(ACCESSORY_ROUTE_TARGETS).size).toBe(
      ACCESSORY_ROUTE_TARGETS.length,
    );
  });

  describe('anywhere in «Электроинструмент»', () => {
    const inSection = (name: string, section: string) =>
      accessoryRouteFor(name, `elektroinstrument/${section}`);

    it.each([
      [
        'Триммер аккум. WORTEX TB 3018 ALL1 XLT SOLO 18В, шир.скаш.300 мм',
        'akkumulyatornaya-tehnika/akkumulyatornyi-instrument-na-1-bataree-wortex-xlt-all-in-one',
        'sadovaya-tehnika-osnastka-i-prinadlezhnosti/motokosy-i-trimmery/trimmery',
      ],
      [
        'Аккум. воздуходувка MAKITA CXT UB100DZ в кор.',
        'akkumulyatornaya-tehnika/drugaya-akkumulyatornaya-tehnika',
        'sadovaya-tehnika-osnastka-i-prinadlezhnosti/vozduhoduvki-akkumulyatornye-i-elektricheskie',
      ],
      [
        'Аккум. пила цепная WORTEX CEC 3018-1 в кор. XLT SOLO БЕСЩЁТ., 18 В, 30 см',
        'akkumulyatornaya-tehnika/akkumulyatornyi-instrument-na-1-bataree-wortex-xlt-all-in-one',
        'sadovaya-tehnika-osnastka-i-prinadlezhnosti/benzopily-i-pily-cepnye-elektricheskie/pily-cepnye-elektricheskie',
      ],
      [
        'Фреза Bosch Expert S8/D10/L31.8 2.608.629.393',
        'frezery',
        `${O}/frezerovanie`,
      ],
      [
        'Круг абразивный для настольного точила 150x20x25.4мм (№60)',
        'tochila',
        `${O}/shlifovanie-i-polirovanie/krugi-zatochnye`,
      ],
      [
        'Удлинитель для головок Milwaukee 1/4" 102мм (4932480920)',
        'udliniteli',
        `${ACCESSORIES}/osnastka-dlya-gaikovertov`,
      ],
      [
        'Удлинитель ударный Milwaukee Shockwave 1/2" 150мм (4932480352)',
        'udliniteli',
        `${ACCESSORIES}/osnastka-dlya-gaikovertov`,
      ],
      [
        'Тепловизор BULL TIC 1290 в коробке, 120x90, 25 Гц',
        'akkumulyatornaya-tehnika/drugaya-akkumulyatornaya-tehnika',
        'izmeritelnyi-instrument/detektory-provodki-pirometry-teplovizory',
      ],
    ])('%s', (name, section, expected) => {
      expect(inSection(name, section)).toBe(expected);
      expect(ACCESSORY_ROUTE_TARGETS).toContain(expected);
    });

    it.each([
      ['Станок сверлильный WORTEX DP 2516', 'sverlilnye-stanki'],
      ['Сверлильный станок BULL SB 1601', 'sverlilnye-stanki'],
      ['Фрезер WORTEX ER 1212 в кор.', 'frezery'],
      [
        'Миксер строительный BULL BM 1408 800 Вт',
        'miksery-dlya-stroitelnyh-smesei',
      ],
      ['Удлинитель сетевой 20м (220В)', 'udliniteli'],
      ['Аккум. термовоздуходувка Makita LXT 18В в кейсе', 'termovozduhoduvki'],
      ['Аккум. ножницы высечные WORTEX CNB 1825 XLT SOLO', 'nozhnicy'],
      ['Щетки угольные Makita CB-419', 'zapchasti'],
    ])('leaves the machine «%s» alone', (name, section) => {
      expect(inSection(name, section)).toBeNull();
    });
  });

  it('sorts what the merge list sends into «Принадлежности»', () => {
    const merged = TAXONOMY_MERGES.filter((m) => m.into === ACCESSORIES);
    expect(merged.map((m) => m.from)).toContain(HEAP);
    expect(ACCESSORY_ROUTE_SOURCES).toEqual(
      expect.arrayContaining([HEAP, ACCESSORIES]),
    );
  });
});

// Real names of the three metal-drill sections, 2026-12-14.
describe('metalDrillRouteFor', () => {
  const DRILLING = `${O}/sverlenie`;
  it.each([
    [
      'Сверло ступенчатоеhss4241( 5-65мм)в блистере',
      `${DRILLING}/sverla-po-metallu/sverla-stupenchatye`,
    ],
    [
      'Набор ступенчатых сверл GARWIN INDUSTRIAL 102550-4-12*4-30 (4-12, 4-20, 4-30 мм, HSS, TiN)',
      `${DRILLING}/sverla-po-metallu/sverla-stupenchatye`,
    ],
    [
      'Сверло по металлу ступенчатое 9,0-36,0мм, 110мм, 62 HRC KRANZ',
      `${DRILLING}/sverla-po-metallu/sverla-stupenchatye`,
    ],
    [
      'Бур по бетону SDS-Plus Runtec 2 Cutter 10x140x210, RT-RD2X10210',
      `${DRILLING}/sverla-po-betonu-dlya-perforatorov-sds-plus`,
    ],
    [
      'Сверло по бетону Runtec RT-DC8, HRC45 8 x 120 мм HEX 1/4"',
      `${DRILLING}/sverla-po-betonu-kamnyu-cilindricheskii-hvostovik`,
    ],
    [
      'Набор сверл по бетону Milwaukee 4932493881, Premium 4 / 5 / 6 / 8 / 10 / 12 мм',
      `${DRILLING}/sverla-po-betonu-kamnyu-cilindricheskii-hvostovik`,
    ],
    [
      'Сверло Форстнера чашечное RUNTEC TCT 35x70 мм, Z2+2, S10 мм, RH, RT-DTF3570',
      `${DRILLING}/sverla-po-derevu`,
    ],
    [
      'Развертка ручная цилиндрическая GARWIN INDUSTRIAL 130520-9*H7 (9 мм, 9ХС, H7)',
      'ruchnoi-instrument/metalloobrabotka/razvertki',
    ],
    [
      'Набор экстракторов и сверл KING TONY 11310SQ, 10 предметов',
      'ruchnoi-instrument/metalloobrabotka/ekstraktory',
    ],
  ])('%s → %s', (name, expected) => {
    expect(metalDrillRouteFor(name)).toBe(expected);
    expect([...ACCESSORY_ROUTE_TARGETS, ...METAL_DRILL_TARGETS]).toContain(
      expected,
    );
  });

  it.each([
    'TDB103K5 Сверло спиральное по металлу HSS Co в ПВХ упаковке, d10.3 мм',
    'Сверло спиральное по металлу HSS, d2.5 мм',
    'Сверло корончатое по металлу GARWIN 102805-12-35',
    'Сверло для точечной сварки 6 мм, длина 66 мм NORDBERG DS0666',
    'Набор сверл 1,0-13,0 х 0,5 мм 25 пр. HSS-G Spiralbohrer (Metall) GARWIN INDUSTRIAL GM-BS25',
    'GARWIN INDUSTRIAL 79441 Пластина к перовому сверлу 80 мм по металлу 2000-1256',
    'Сверло для извлечения сломанных болтов 6 мм',
  ])('keeps the metal drill «%s»', (name) => {
    expect(metalDrillRouteFor(name)).toBeNull();
  });

  it('sorts the sections the merge list gathers into «Сверла по металлу»', () => {
    const into = `${O}/sverlenie/sverla-po-metallu`;
    const gathered = TAXONOMY_MERGES.filter((m) => m.into === into).map(
      (m) => m.from,
    );
    for (const source of METAL_DRILL_SOURCES.slice(1)) {
      expect([into, ...gathered]).toContain(source);
    }
  });
});
