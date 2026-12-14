/**
 * Where a power-tool accessory goes inside «Оснастка к электроинструменту»,
 * by what its own name says it is.
 *
 * One supplier files ~1 660 accessories — drills, SDS bits, hole saws,
 * cutting discs, bits, sockets, blades, chisels, 1 107 of them Milwaukee — as
 * one flat heap, «Электроинструмент / Сверла, буры, зенкеры, расходники для
 * инструмента», beside the machines. The owner (2026-12-09): «это разве не
 * оснастка к электроинструменту?». It is, and «Оснастка» — the branch we
 * advertise — has a section for every one of those kinds. The heap is merged
 * into «Оснастка / Принадлежности для электроинструмента»
 * (`taxonomy-merges.ts`; its alias keeps the supplier's breadcrumb landing
 * there), and this rule takes each product on from there to its section; what
 * it cannot name stays in «Принадлежности», which is the right home for
 * a thread die or a drain-cleaner cable.
 *
 * Unlike `category-fit.ts`, which only ever moves a product into a sibling
 * whose name repeats the title's head noun, this is a **written list**: a
 * section of a supplier heap is a judgement call («Хвостовик» for a hole saw,
 * «Скребок SDS» as a chisel), so each route is spelt out and checked on the
 * real names before it ships (all 1 662 of the heap and the 254 of «Аксессуары
 * и запчасти для электроинструмента», 2026-12-09). A route is anchored on
 * what the name **starts** with — «Выталкиватель сверла коронки» is not
 * a hole saw and «Удлинитель для бит» is not a bit.
 *
 * Pure; `ProductCategoryFitService` applies it inside
 * `ProductIdentityService.save()` (so a re-parse cannot put the product back)
 * and in the nightly repair over the stored catalogue.
 */

const O = 'osnastka-k-elektroinstrumentu';
const DRILLING = `${O}/sverlenie`;
const METAL_DRILLS = `${DRILLING}/sverla-po-metallu`;
const STEPPED_DRILLS = `${METAL_DRILLS}/sverla-stupenchatye`;
const HOLE_SAWS = `${O}/koronki`;
const DIAMOND = `${O}/almaznaya-rezka-shlifovanie-i-sverlenie`;
const DRIVERS = `${O}/osnastka-dlya-drelei-shurupovertov`;
const GRINDERS = `${O}/osnastka-dlya-uglovyh-shlifmashin`;
const SANDING = `${O}/shlifovanie-i-polirovanie`;
const SAWS = `${O}/pily-i-pilki`;
const BREAKING = `${O}/razrushenie-kamnya-i-betona`;
const ACCESSORIES = `${O}/prinadlezhnosti-dlya-elektroinstrumenta`;
const GARDEN = 'sadovaya-tehnika-osnastka-i-prinadlezhnosti';
const CHAIN_SAWS = `${GARDEN}/benzopily-i-pily-cepnye-elektricheskie`;

/**
 * «Электроинструмент» is a department of machines. Anything directly in one of
 * its sections that the name says is an accessory, a garden machine, a
 * grease nipple or a thermal camera is misfiled by its supplier (checked on
 * all 5 467 products of the branch, 2026-12-09: lawnmowers and trimmers of
 * the WORTEX «XLT ALL IN ONE» line, router bits in «Фрезеры», bench-grinder
 * wheels in «Точила», chainsaw chains in «Пилы, фрезеры»…). A machine's name
 * starts with the machine («Фрезер», «Миксер строительный», «Пила
 * дисковая»), so the anchored routes below do not touch one.
 */
const POWER_TOOLS = 'elektroinstrument/';

/**
 * Where the extension cords from «Электроинструмент / Удлинители» are merged
 * (`taxonomy-merges.ts`) — with ~15 Milwaukee socket extensions among them,
 * which the routes send on to the impact-wrench accessories.
 */
const CORDS =
  'elektrotehnicheskaya-produkciya/udliniteli-i-setevye-filtry/udliniteli-dlya-stroitelnyh-i-sadovyh-rabot';

/**
 * Categories whose products this rule sorts: the merged heap's own key (so it
 * works even before the merge has run), the section it is merged into, the
 * cords section the power-tool «Удлинители» join — and, by prefix, every
 * section of «Электроинструмент» (`POWER_TOOLS`).
 */
export const ACCESSORY_ROUTE_SOURCES = [
  'elektroinstrument/sverla-bury-zenkery-rashodniki-dlya-instrumenta',
  ACCESSORIES,
  CORDS,
];

/** Every section a route can name — the spec checks each is in the list. */
export const ACCESSORY_ROUTE_TARGETS = [
  DRILLING,
  METAL_DRILLS,
  STEPPED_DRILLS,
  `${DRILLING}/sverla-po-derevu`,
  `${DRILLING}/sverla-po-betonu-dlya-perforatorov-sds-plus`,
  `${DRILLING}/sverla-po-betonu-dlya-perforatorov-sds-max`,
  `${DRILLING}/sverla-po-betonu-kamnyu-cilindricheskii-hvostovik`,
  `${DRILLING}/sverla-po-steklu-kafelyu-keramike-keramogranitu`,
  HOLE_SAWS,
  `${HOLE_SAWS}/koronki-bimetallicheskie`,
  `${HOLE_SAWS}/koronki-tverdosplavnye`,
  `${HOLE_SAWS}/koronki-pilnye`,
  `${HOLE_SAWS}/koronki-almaznye-dlya-tverdoi-keramiki`,
  `${HOLE_SAWS}/koronki-burovye-dlya-perforatorov-sds-plus`,
  `${HOLE_SAWS}/koronki-burovye-dlya-perforatorov-sds-max`,
  `${DIAMOND}/almaznye-krugi`,
  `${DIAMOND}/almaznye-chashki`,
  `${DRIVERS}/bity-nasadki-krestoobraznye`,
  `${DRIVERS}/bity-nasadki-shlicevye`,
  `${DRIVERS}/bity-nasadki-prochie`,
  `${DRIVERS}/nabory-bit`,
  `${DRIVERS}/derzhateli-dlya-bit`,
  `${DRIVERS}/golovki`,
  `${DRIVERS}/shchetki-shliftarelki-dlya-drelei`,
  `${GRINDERS}/shchetki-provolochnye`,
  ...[76, 105].map((d) => `${GRINDERS}/krugi-otreznye-i-obdirochnye-f-${d}mm`),
  ...[115, 125, 150, 180, 230].map(
    (d) => `${GRINDERS}/krugi-otreznye-i-obdirochnye-f-${d}-mm`,
  ),
  ...[115, 125, 150, 180].map((d) => `${GRINDERS}/krugi-lepestkovye-f${d}mm`),
  `${SANDING}/shliftarelki`,
  `${SANDING}/krugi-lepestkovye-s-opravkoi`,
  SAWS,
  `${SAWS}/pilnye-diski-dlya-cirkulyarnyh-pil`,
  `${SAWS}/pilki-lobzikovye`,
  `${SAWS}/osnastka-dlya-sabelnyh-pil`,
  `${BREAKING}/zubila-dlya-perforatorov-i-otboinyh-molotkov`,
  `${O}/frezerovanie`,
  `${O}/osnastka-dlya-mnogofunkcionalnogo-instrumenta`,
  `${ACCESSORIES}/kleevye-sterzhni`,
  `${ACCESSORIES}/patrony-sverlilnye`,
  `${ACCESSORIES}/osnastka-k-perforatoram`,
  `${ACCESSORIES}/osnastka-dlya-gaikovertov`,
  `${ACCESSORIES}/osnastka-dlya-rubanka`,
  `${ACCESSORIES}/osnastka-dlya-graverov`,
  `${ACCESSORIES}/nozhi-puansony-matricy`,
  `${ACCESSORIES}/meshalki-dlya-mikserov-stroitelnyh-i-drelei`,
  `${SANDING}/krugi-zatochnye`,
  `${GARDEN}/gazonokosilki`,
  `${GARDEN}/motokosy-i-trimmery/trimmery`,
  `${GARDEN}/vozduhoduvki-akkumulyatornye-i-elektricheskie`,
  `${GARDEN}/opryskivateli-akkumulyatornye`,
  `${GARDEN}/kultivatory-i-motobloki/kultivatory-benzinovye-elektricheskie-akkumulyatornye`,
  `${GARDEN}/motonozhnicy-elektronozhnicy-kustorezy-vysotorezy`,
  `${GARDEN}/akkum-nozhnicy-sadovye-sekatory-nozhovki`,
  `${GARDEN}/snegouborochnaya-tehnika`,
  `${GARDEN}/aeratory-gazona`,
  `${GARDEN}/seyalki`,
  `${CHAIN_SAWS}/pily-cepnye-elektricheskie`,
  `${CHAIN_SAWS}/cepi-dlya-cepnyh-pil`,
  `${CHAIN_SAWS}/shiny-dlya-cepnyh-pil`,
  'oborudovanie-dlya-zameny-masla-i-tehnicheskih-zhidkostei/press-maslenki',
  'izmeritelnyi-instrument/detektory-provodki-pirometry-teplovizory',
];

const normalize = (text: string) =>
  text.toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();

const SDS_MAX = /sds[\s-]*max/;
const SDS_PLUS = /sds[\s-]*(\+|plus|плюс)/;

/** Cut-off and flap-disc diameters that have a section of their own. */
const CUTOFF_SIZES = [76, 105, 115, 125, 150, 180, 230];
const FLAP_SIZES = [115, 125, 150, 180];

/**
 * The disc's outer diameter: the first 2–3-digit number in the name that is
 * one of the sizes we have a section for («T41-230x2.0x22.2» → 230; «T41»
 * itself is skipped, an article like «BCD23016M» is five digits).
 */
function discDiameter(name: string, sizes: number[]): number | null {
  for (const match of name.matchAll(/(?<![\d.,])(\d{2,3})(?![\d.,]\d|\d)/g)) {
    const value = Number(match[1]);
    if (sizes.includes(value)) return value;
  }
  return null;
}

function cutoffDisc(name: string): string | null {
  const d = discDiameter(name, CUTOFF_SIZES);
  if (!d) return null;
  return d < 110
    ? `${GRINDERS}/krugi-otreznye-i-obdirochnye-f-${d}mm`
    : `${GRINDERS}/krugi-otreznye-i-obdirochnye-f-${d}-mm`;
}

function drill(n: string): string {
  if (SDS_MAX.test(n))
    return `${DRILLING}/sverla-po-betonu-dlya-perforatorov-sds-max`;
  if (SDS_PLUS.test(n))
    return `${DRILLING}/sverla-po-betonu-dlya-perforatorov-sds-plus`;
  if (/по металлу|hss/.test(n)) return METAL_DRILLS;
  if (/по дереву|перов|форстнер/.test(n)) return `${DRILLING}/sverla-po-derevu`;
  if (/по стеклу|кафел|керам|плитк|ceramic/.test(n)) {
    return `${DRILLING}/sverla-po-steklu-kafelyu-keramike-keramogranitu`;
  }
  if (/^(набор\S* )?сверл\S* по (бетону|камню)/.test(n)) {
    return `${DRILLING}/sverla-po-betonu-kamnyu-cilindricheskii-hvostovik`;
  }
  return DRILLING;
}

function holeSaw(n: string): string {
  if (/алмазн/.test(n)) {
    return /керам|плитк|кафел|ceramic/.test(n)
      ? `${HOLE_SAWS}/koronki-almaznye-dlya-tverdoi-keramiki`
      : HOLE_SAWS;
  }
  if (SDS_MAX.test(n))
    return `${HOLE_SAWS}/koronki-burovye-dlya-perforatorov-sds-max`;
  if (SDS_PLUS.test(n))
    return `${HOLE_SAWS}/koronki-burovye-dlya-perforatorov-sds-plus`;
  if (/carbide|твердосплав/.test(n))
    return `${HOLE_SAWS}/koronki-tverdosplavnye`;
  if (/биметалл|bi-?metal|hole dozer/.test(n)) {
    return `${HOLE_SAWS}/koronki-bimetallicheskie`;
  }
  return HOLE_SAWS;
}

function bit(n: string): string {
  if (/^набор\S* бит/.test(n)) return `${DRIVERS}/nabory-bit`;
  if (/(ph|pz)\s?\d|крест/.test(n))
    return `${DRIVERS}/bity-nasadki-krestoobraznye`;
  if (/\bsl\s?\d|шлиц/.test(n)) return `${DRIVERS}/bity-nasadki-shlicevye`;
  return `${DRIVERS}/bity-nasadki-prochie`;
}

/**
 * Each route: what the name starts with, then where it goes. Order matters
 * where two could match («Набор бит» before «Набор …» of anything else).
 */
const ROUTES: Array<[RegExp, (n: string) => string | null]> = [
  // Drilling. Stepped drills have a section of their own (2026-12-14);
  // «Набор сверл» follows the drills; «Сверло-фреза» is a drill.
  [
    /^(набор\S* )?(ступен\S* сверл|сверл\S* (по металлу )?ступен)/,
    () => STEPPED_DRILLS,
  ],
  [/^(набор\S* )?(алмазн\S* )?(сверл(о|а)?([ -]|$)|бур(ы|ов)?( |$))/, drill],
  // Hole saws and the self-feed bits that cut the same holes in wood.
  [/^(набор\S* )?(алмазн\S* )?корон(к|ок)/, holeSaw],
  // The arbor a bi-metal hole saw is screwed onto.
  [/^хвостовик/, () => HOLE_SAWS],
  [
    /^(набор\S* )?(пила|пил) кольцев|^набор кольцевых пил/,
    () => `${HOLE_SAWS}/koronki-pilnye`,
  ],
  [
    /^(набор\S* )?самоврезающ\S* насад|^насадк\S* .*forstner/,
    () => `${DRILLING}/sverla-po-derevu`,
  ],
  // Diamond cutting.
  [
    /^(алмазн\S* (диск|круг)|(диск|круг) алмазн)/,
    () => `${DIAMOND}/almaznye-krugi`,
  ],
  [/^(алмазн\S* чашк|чашк\S* алмазн)/, () => `${DIAMOND}/almaznye-chashki`],
  // Cut-off and flap discs, by diameter — a 355 mm disc is for a cut-off
  // saw, not a grinder, so a size without a section stays where it is.
  [
    /^(отрезн\S* (диск|круг)|(диск|круг) отрезн|обдирочн\S* (диск|круг)|(диск|круг) обдирочн|зачистн\S* (диск|круг))/,
    cutoffDisc,
  ],
  [
    /^(круг|диск) лепестков\S* с оправк/,
    () => `${SANDING}/krugi-lepestkovye-s-opravkoi`,
  ],
  [
    /^((круг|диск) лепестков|лепестков\S* (круг|диск))/,
    (n) => {
      const d = discDiameter(n, FLAP_SIZES);
      return d ? `${GRINDERS}/krugi-lepestkovye-f${d}mm` : null;
    },
  ],
  // Wire brushes: on a hex shank for a drill, on an M14 / X-LOCK thread
  // (cup, disc, cone, ring) for a grinder. A brush for cleaning drilled holes
  // is neither, and a brush that says nothing stays where it is.
  [
    /^(кордщетк|щетк)/,
    (n) => {
      if (/прочистк|отверсти/.test(n)) return null;
      if (/hex|шестигр|хвостовик/.test(n)) {
        return `${DRIVERS}/shchetki-shliftarelki-dlya-drelei`;
      }
      if (/x-?lock|м14|m14|чашечн|дисков|конусн|кольцев/.test(n)) {
        return `${GRINDERS}/shchetki-provolochnye`;
      }
      return null;
    },
  ],
  [
    /^(тарелк\S* опорн|опорн\S* тарелк|шлифтарелк)/,
    () => `${SANDING}/shliftarelki`,
  ],
  // Saw blades.
  [
    /^((пильн\S* )?диск пильн|пильн\S* диск)/,
    () => `${SAWS}/pilnye-diski-dlya-cirkulyarnyh-pil`,
  ],
  [
    /^(набор\S* )?(ленточн\S* )?(пильн\S* |сабельн\S* )?(полот|пилк)/,
    (n) => {
      if (/мультитул|реноватор|многофункц/.test(n)) {
        return `${O}/osnastka-dlya-mnogofunkcionalnogo-instrumenta`;
      }
      if (/сабельн|sawzall|ножовк/.test(n))
        return `${SAWS}/osnastka-dlya-sabelnyh-pil`;
      if (/лобзик/.test(n)) return `${SAWS}/pilki-lobzikovye`;
      if (/ленточн|аллигатор/.test(n)) return SAWS;
      return null;
    },
  ],
  [
    /^((набор\S* )?насад\S* для (реноватора|мультитула)|скребок для мультитула)/,
    () => `${O}/osnastka-dlya-mnogofunkcionalnogo-instrumenta`,
  ],
  // Bits and what holds them.
  [/^(набор\S* )?бит(а|ы)?( |$)/, bit],
  [
    /^(держател\S* (для )?бит|битодержател|адаптер для бит|удлинител\S* для бит)/,
    () => `${DRIVERS}/derzhateli-dlya-bit`,
  ],
  // Nut setters on a hex shank are «насадки» — the general rule would put
  // them there anyway (`category-fit.ts`, head noun), so they go there now.
  [/^насадк\S* торцев/, () => `${DRIVERS}/bity-nasadki-prochie`],
  // Impact sockets are for the impact wrenches; ¼" ones for the drill-driver.
  [
    /^((набор\S* )?голов(к|ок)|магнитн\S* торцов\S* головк|ключ торцов)/,
    (n) =>
      /^(набор\S* )?голов/.test(n) && /ударн|shockwave|1\/2|3\/4|1"/.test(n)
        ? `${ACCESSORIES}/osnastka-dlya-gaikovertov`
        : `${DRIVERS}/golovki`,
  ],
  // Chisels for rotary hammers; an SDS scraper is one too.
  [
    /^(долото|зубило|пикообразн\S* зубил|скребок .*sds)/,
    () => `${BREAKING}/zubila-dlya-perforatorov-i-otboinyh-molotkov`,
  ],
  [/^цанг/, () => `${O}/frezerovanie`],
  [/^(стержни клеев|клеев\S* стержн)/, () => `${ACCESSORIES}/kleevye-sterzhni`],
  [
    /^патрон/,
    (n) => (/фрез/.test(n) ? null : `${ACCESSORIES}/patrony-sverlilnye`),
  ],
  [
    // «Удлинитель ударный Milwaukee Shockwave» came with the extension cords
    // too (2026-12-09) and stayed among them.
    /^(набор\S* )?удлинител\S* (для головок|ударн)/,
    () => `${ACCESSORIES}/osnastka-dlya-gaikovertov`,
  ],
  [
    /^(адаптер|переходник|удлинител)/,
    (n) => (/sds/.test(n) ? `${ACCESSORIES}/osnastka-k-perforatoram` : null),
  ],
  [
    /^(набор\S* )?насад\S* для гравер/,
    () => `${ACCESSORIES}/osnastka-dlya-graverov`,
  ],
  [/^ножи для рубанка/, () => `${ACCESSORIES}/osnastka-dlya-rubanka`],
  [/^(матриц|пуансон)/, () => `${ACCESSORIES}/nozhi-puansony-matricy`],
  [
    /^(миксер для смесей|миксер тип|мешалк)/,
    () => `${ACCESSORIES}/meshalki-dlya-mikserov-stroitelnyh-i-drelei`,
  ],
  // Router bits; «Фрезер» is the machine and does not match.
  [/^(набор\S* фрез( |$)|фрез[аы]( |$))/, () => `${O}/frezerovanie`],
  [
    /^круг\S* (абразивн|заточн|шлифовальн)\S* .*точил/,
    () => `${SANDING}/krugi-zatochnye`,
  ],
  [/^цеп(ь|и) .*пил/, () => `${CHAIN_SAWS}/cepi-dlya-cepnyh-pil`],
  [/^шин(а|ы) .*пил/, () => `${CHAIN_SAWS}/shiny-dlya-cepnyh-pil`],
  [
    /^(набор\S* )?пресс-масл/,
    () =>
      'oborudovanie-dlya-zameny-masla-i-tehnicheskih-zhidkostei/press-maslenki',
  ],
  [
    /^тепловизор/,
    () => 'izmeritelnyi-instrument/detektory-provodki-pirometry-teplovizory',
  ],
];

/**
 * Garden machines of the cordless lines, by kind. Read after the power-source
 * prefix the suppliers put first («Аккум. воздуходувка», «б/у Триммер»).
 */
const GARDEN_ROUTES: Array<[RegExp, string]> = [
  [/^газонокосилк/, `${GARDEN}/gazonokosilki`],
  [/^триммер/, `${GARDEN}/motokosy-i-trimmery/trimmery`],
  [/^воздуходувк/, `${GARDEN}/vozduhoduvki-akkumulyatornye-i-elektricheskie`],
  [/^опрыскивател/, `${GARDEN}/opryskivateli-akkumulyatornye`],
  [
    /^культиватор/,
    `${GARDEN}/kultivatory-i-motobloki/kultivatory-benzinovye-elektricheskie-akkumulyatornye`,
  ],
  [
    /^(кусторез|высоторез)/,
    `${GARDEN}/motonozhnicy-elektronozhnicy-kustorezy-vysotorezy`,
  ],
  [
    /^(секатор|ножницы садов)/,
    `${GARDEN}/akkum-nozhnicy-sadovye-sekatory-nozhovki`,
  ],
  [/^снегоуборщик/, `${GARDEN}/snegouborochnaya-tehnika`],
  [/^(аэратор|скарификатор)/, `${GARDEN}/aeratory-gazona`],
  [/^(разбрасывател|сеялк)/, `${GARDEN}/seyalki`],
  [/^пила цепн/, `${CHAIN_SAWS}/pily-cepnye-elektricheskie`],
];

const POWER_SOURCE_PREFIX =
  /^(б\/у )?((аккум\.?|аккумуляторн\S*|электрическ\S*) )?/;

function gardenRoute(n: string): string | null {
  const kind = n.replace(POWER_SOURCE_PREFIX, '');
  for (const [starts, target] of GARDEN_ROUTES) {
    if (starts.test(kind)) return target;
  }
  return null;
}

function routeByName(n: string): string | null {
  for (const [starts, route] of ROUTES) {
    if (starts.test(n)) return route(n);
  }
  return null;
}

/**
 * The metal-drill sections (2026-12-14, `taxonomy-merges.ts`): «Сверла по
 * металлу» in «Оснастка» and the two supplier sections gathered into it —
 * «Сверла спиральные по металлу» (moved under it, its old key) and «Сверла,
 * фрезы» (merged in). A section that says «по металлу» makes a drill that
 * names no material a metal drill, so only what the name says is something
 * else moves: concrete and wood drills, SDS bits, Forstner bits, stepped
 * drills to their own section, and the hand reamers and extractor sets that
 * came with the supplier's «Режущий инструмент». Checked on every name of
 * the three (1 438, 2026-12-14).
 */
export const METAL_DRILL_SOURCES = [
  METAL_DRILLS,
  'nabory-instrumentov-i-specinstrument/rezhushchii-instrument/sverla-spiralnye-po-metallu',
  'ruchnoi-instrument/metalloobrabotka/sverla-frezy',
];

const METALWORKING = 'ruchnoi-instrument/metalloobrabotka';
export const METAL_DRILL_TARGETS = [
  `${METALWORKING}/razvertki`,
  `${METALWORKING}/ekstraktory`,
];

/**
 * Where a product of a metal-drill section belongs, or null to leave it.
 * Supplier article codes in front of the name («TDB103K5 Сверло …») are
 * skipped.
 */
export function metalDrillRouteFor(
  productName: string | null | undefined,
): string | null {
  if (!productName) return null;
  const n = normalize(productName).replace(/^[a-z0-9-]*\d[a-z0-9-]* /, '');
  if (/^развертк/.test(n)) return `${METALWORKING}/razvertki`;
  if (/^набор\S* экстрактор/.test(n)) return `${METALWORKING}/ekstraktory`;
  const route = routeByName(n);
  return route === DRILLING || route === METAL_DRILLS ? null : route;
}

/**
 * The `pathKey` of the section a product from `categoryPathKey` belongs in, or
 * null to leave it where it is (another category, or a name no route knows).
 */
export function accessoryRouteFor(
  productName: string | null | undefined,
  categoryPathKey: string | null | undefined,
): string | null {
  if (!productName || !categoryPathKey) return null;
  if (
    !ACCESSORY_ROUTE_SOURCES.includes(categoryPathKey) &&
    !categoryPathKey.startsWith(POWER_TOOLS)
  ) {
    return null;
  }
  const n = normalize(productName);
  const route = ROUTES.find(([starts]) => starts.test(n));
  if (route) return route[1](n);
  return categoryPathKey.startsWith(POWER_TOOLS) ? gardenRoute(n) : null;
}
