/**
 * Sections that are the same shop department under two names, and which of
 * the two survives.
 *
 * `taxonomy.ts` unifies **roots** by synonym, and the nightly duplicates cron
 * folds **same-named siblings**. Neither can see what the owner saw on the
 * storefront: two suppliers describing one department in different words, in
 * different places in the tree — «Торцевые головки» (4 324 products) beside
 * «Головки торцовые» (3 307 in 20 subcategories), «Съёмники» in four places,
 * bottle jacks twice, multimeters twice. Two pages compete for one query,
 * each with half the range; a buyer landing on either sees half the shop.
 *
 * These are judgement calls, so they are written down one by one with what
 * was on prod when the call was made (2026-12-04) — not guessed by a rule.
 * Applying them is `CategoryNormalizerService`, through
 * `CategoryMergeService.merge()`: products, supplier mappings, pricing rules,
 * children and specifications move onto the survivor, the merged address
 * becomes a 301, and its `pathKey` becomes a `CategoryPathAlias` — which is
 * what makes the merge survive the next parse of the supplier's own
 * breadcrumb (`CategoryTreeService.upsertBranch` follows the alias). Without
 * that alias the branch would come back the next night.
 *
 * Survivor rules of thumb, in this order: the name a buyer searches for, the
 * cleaner URL, the better home in the tree (a jack kind under «Домкраты»
 * beats one under «Подъемное»), then the bigger of the two. Every surviving
 * category here already has its own description, so no written text is lost
 * in the merge.
 */

export type TaxonomyMerge = {
  /** `pathKey` of the category that disappears (301 + alias to the target). */
  from: string;
  /** `pathKey` of the category that stays. */
  into: string;
  /** Why this one survives — the counts are from prod, 2026-12-04. */
  why: string;
};

export const TAXONOMY_MERGES: TaxonomyMerge[] = [
  // Socket heads: one flat section of 4 324 and one of 3 307 in 20 kinds.
  // The flat one keeps the clean `torcevye-golovki` URL and the name people
  // type; the 20 subcategories move under it, so the merged page is the only
  // one and the better one.
  {
    from: 'ruchnoi-instrument/ruchnoi-instrument-golovki-torcovye',
    into: 'nabory-instrumentov-i-specinstrument/torcevye-golovki',
    why: '4324 товара и чистый адрес против 3307; 20 подкатегорий переезжают к выжившей',
  },

  // Pullers in four places: 1 864 (with 21 kinds) against 540, 125 and 3.
  {
    from: 'nabory-instrumentov-i-specinstrument/specialnyi-instrument-universalnoe-primenenie/universalnoe-primenenie-semniki',
    into: 'nabory-instrumentov-i-specinstrument/semniki',
    why: 'Съёмники: 1864 товара в 21 подкатегории против 540',
  },
  {
    from: 'avtomobilnye-tovary-instrumenty/avtoslesarnyi-instrument/avtoslesarnyi-instrument-semniki',
    into: 'nabory-instrumentov-i-specinstrument/semniki',
    why: 'те же съёмники, 125 товаров',
  },
  {
    from: 'ruchnoi-instrument/semniki',
    into: 'nabory-instrumentov-i-specinstrument/semniki',
    why: 'те же съёмники, 3 товара',
  },

  // Screwdrivers: `otvertki` (1 010) keeps the address; the two «Ручной
  // инструмент» sections (625 in 10 kinds, 188 in 3, 137 flat) join it.
  // Not «Диэлектрический / Отвертки» — insulated screwdrivers are their own
  // thing — and not the pneumatic ones.
  {
    from: 'ruchnoi-instrument/ruchnoi-instrument-otvertki',
    into: 'nabory-instrumentov-i-specinstrument/otvertki',
    why: 'отвёртки: 1010 товаров и адрес /otvertki против 625',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/slesarno-stolyarnyi-instrument-otvertki',
    into: 'nabory-instrumentov-i-specinstrument/otvertki',
    why: 'те же отвёртки, 188 товаров (крестообразные и шлицевые переедут подкатегориями)',
  },
  {
    from: 'ruchnoi-instrument/otvertki-i-nabory-otvertok',
    into: 'nabory-instrumentov-i-specinstrument/otvertki',
    why: 'те же отвёртки и их наборы, 137 товаров',
  },

  // Jacks: «Подъемное оборудование / Домкраты» groups every kind under one
  // parent, the «Оборудование / Подъемное» list does not — so the kinds
  // under «Домкраты» survive even where they are the smaller of the pair.
  {
    from: 'oborudovanie/oborudovanie-podemnoe/podemnoe-domkraty-butylochnye',
    into: 'podemnoe-oborudovanie/domkraty/butylochnye-gidravlicheskie-domkraty',
    why: 'бутылочные домкраты: выжившая стоит в разделе «Домкраты» рядом с остальными видами',
  },
  {
    from: 'oborudovanie/oborudovanie-podemnoe/podemnoe-domkraty-podkatnye',
    into: 'podemnoe-oborudovanie/domkraty/podkatnye-gidravlicheskie-domkraty',
    why: 'подкатные домкраты, тот же раздел «Домкраты»',
  },
  {
    from: 'oborudovanie/oborudovanie-podemnoe/podemnoe-domkraty-pnevmaticheskie',
    into: 'podemnoe-oborudovanie/domkraty/pnevmogidravlicheskie-i-pnevmaticheskie-domkraty',
    why: 'пневматические домкраты, тот же раздел «Домкраты»',
  },
  {
    from: 'oborudovanie/oborudovanie-podemnoe/podemnoe-domkraty-reechnye',
    into: 'podemnoe-oborudovanie/domkraty/reechnye-domkraty-hai-dzhek',
    why: 'реечные домкраты (хай-джек), тот же раздел «Домкраты»',
  },
  {
    from: 'oborudovanie/oborudovanie-podemnoe/podemnoe-zapchasti-dlya-domkratov',
    into: 'zapchasti-i-aksessuary-dlya-oborudovaniya/aksessuary-i-zapchasti-dlya-domkratov',
    why: 'запчасти для домкратов: 233 товара в разделе запчастей против 119',
  },

  // Tyre service: two sections with different content, so only the pairs
  // that are the same thing are folded — not the parents.
  {
    from: 'oborudovanie/oborudovanie-shinomontazhnoe/shinomontazhnoe-shinomontazhnye-stanki',
    into: 'shinomontazhnoe-oborudovanie/shinomontazhnye-stanki',
    why: 'шиномонтажные станки: 218 товаров против 3',
  },
  {
    from: 'oborudovanie/oborudovanie-shinomontazhnoe/shinomontazhnoe-bortorasshiritel',
    into: 'shinomontazhnoe-oborudovanie/vulkanizatory-i-bortorasshiriteli/bortorasshiriteli',
    why: 'борторасширители: 21 товар против 3',
  },

  // Grease and oil dispensers: «Нагнетатели масла, смазки» is the wider name
  // and the bigger section (252 against 147).
  {
    from: 'oborudovanie-dlya-zameny-masla-i-tehnicheskih-zhidkostei/nagnetateli-gustoi-smazki',
    into: 'oborudovanie/oborudovanie-dlya-zameny-teh-zhidkostei-smazka/dlya-zameny-teh-zhidkostei-smazka-nagnetateli-masla-smazki',
    why: 'нагнетатели: 252 товара и название, покрывающее и масло, и смазку, против 147',
  },

  // Hand hydraulic cylinders: «Ручные гидроцилиндры» says what they are.
  {
    from: 'oborudovanie/oborudovanie-gidravlicheskoe/gidravlicheskoe-cilindry',
    into: 'gidravlicheskoe-oborudovanie/ruchnye-gidrocilindry',
    why: 'гидроцилиндры: 151 товар и однозначное название против 143 «Цилиндры»',
  },

  // Protective clothing and PPE: one root instead of three sections. The
  // footwear redirect already points at this root
  // (`categories/removed-sections.ts`), so it is the address that must stay.
  {
    from: 'stroitelnoe-oborudovanie-stanki-specodezhda/specodezhda-i-sredstva-zashchity',
    into: 'sredstva-individualnoi-zashchity-i-specodezhda',
    why: 'СИЗ и спецодежда: корневой раздел на 850 товаров, туда же ведёт редирект с обуви',
  },
  {
    from: 'aksessuary/aksessuary-specodezhda-zashchita',
    into: 'sredstva-individualnoi-zashchity-i-specodezhda',
    why: 'тот же раздел, 99 товаров в 5 подкатегориях',
  },

  // Multimeters: the name that covers the clamp meters too, on a clean URL.
  {
    from: 'nabory-instrumentov-i-specinstrument/elektromontazhnyi-instrument/elektromontazhnyi-instrument-multimetry',
    into: 'elektrotehnicheskaya-produkciya/instrumenty-elektrika/multimetry-i-tokoizmeritelnye-kleshchi',
    why: 'мультиметры: название с токоизмерительными клещами и адрес без префикса раздела',
  },
  {
    from: 'ruchnoi-instrument/ruchnoi-instrument-elektromontazhnyi/multimetry',
    into: 'elektrotehnicheskaya-produkciya/instrumenty-elektrika/multimetry-i-tokoizmeritelnye-kleshchi',
    why: 'те же мультиметры, 3 товара',
  },
  /* --- Checked on prod 2026-12-05, the counts are of that day. The parallel
     sections below were found by name over the whole tree (69 pairs ≥40
     products); these are the ones where both sides are the same thing. What
     is **not** here matters as much: «Гайковерты» (1 075), «Трещотки» (184)
     and «Дрели» (133) under «Запчасти для пневмоинструмента» are spare parts
     for those tools, not the tools, and «1/2"» under «Биты» is not the
     «1/2"» under «Головки» — a name alone never decides a merge. --- */

  // Fittings: two parallel «оснастка» branches of one department, 710 and 291.
  // The survivor keeps the short `fitingi`.
  {
    from: 'pnevmaticheskii-instrument/pnevmatika-osnastka/osnastka-fitingi',
    into: 'pnevmaticheskii-instrument/pnevmoosnastka/fitingi',
    why: 'Фитинги 291 в «Оснастке» и 710 в «Пневмооснастке» — один раздел; выживает больший с коротким URL',
  },

  // Tool trolleys in three departments: 541, 61 and 25 of the same thing.
  {
    from: 'oborudovanie/oborudovanie-mebel-hranenie-instrumenta/mebel-hranenie-instrumenta-telezhki-instrumentalnye',
    into: 'metallicheskaya-mebel/metallicheskaya-mebel-telezhki-instrumentalnye',
    why: 'Тележки инструментальные 61 против 541 в «Металлической мебели» — то же самое',
  },
  {
    from: 'hranenie-instrumenta-yashchiki-sumki-poyasa-telezhki/hranenie-instrumenta-yashchiki-sumki-poyasa-telezhki-telezhki-instrumentalnye',
    into: 'metallicheskaya-mebel/metallicheskaya-mebel-telezhki-instrumentalnye',
    why: 'Тележки инструментальные 25 — третья копия того же раздела',
  },

  // Micrometers: 327 in «специнструмент» against 33 in «Измерительном».
  {
    from: 'ruchnoi-instrument/ruchnoi-instrument-izmeritelnyi/izmeritelnyi-mikrometry',
    into: 'nabory-instrumentov-i-specinstrument/mikrometry',
    why: 'Микрометры 33 против 327; выживает короткий `mikrometry`',
  },

  // Calipers in four places: 206, 28, 9 and 2. The biggest keeps the page.
  {
    from: 'ruchnoi-instrument/ruchnoi-instrument-izmeritelnyi/izmeritelnyi-shtangencirkuli',
    into: 'nabory-instrumentov-i-specinstrument/instrument-dlya-lineino-uglovyh-izmerenii/instrument-dlya-lineino-uglovyh-izmerenii-shtangencirkuli',
    why: 'Штангенциркули 28 против 206 в «Инструменте для линейно-угловых измерений»',
  },
  {
    from: 'izmeritelnyi-instrument/izmeritelnyi-instrument-shtangencirkuli',
    into: 'nabory-instrumentov-i-specinstrument/instrument-dlya-lineino-uglovyh-izmerenii/instrument-dlya-lineino-uglovyh-izmerenii-shtangencirkuli',
    why: 'Штангенциркули 9 — третья копия',
  },
  {
    from: 'izmeritelnye-pribory-i-instrumenty/shtangencirkuli',
    into: 'nabory-instrumentov-i-specinstrument/instrument-dlya-lineino-uglovyh-izmerenii/instrument-dlya-lineino-uglovyh-izmerenii-shtangencirkuli',
    why: 'Штангенциркули 2 — четвёртая копия',
  },

  // Tool sets: 449 flat against 20 with ten size subsections, which move
  // under the survivor.
  {
    from: 'ruchnoi-instrument/ruchnoi-instrument-nabory-instrumentov',
    into: 'nabory-instrumentov-i-specinstrument/nabory-instrumentov',
    why: 'Наборы инструментов 20 (+10 подкатегорий по размерам) против 449; подкатегории переезжают под выжившую',
  },

  // Hammers: 168 and 131.
  {
    from: 'nabory-instrumentov-i-specinstrument/slesarnye-udarnye-instrumenty/slesarnye-udarnye-instrumenty-molotki',
    into: 'ruchnoi-instrument/ruchnoi-instrument-universalnyi/universalnyi-molotki',
    why: 'Молотки 131 против 168 — один раздел, выживает больший',
  },

  // Breaker bars and ratchets: the clean `vorotki` / `treshchotki` pages of
  // «специнструмент» against the same kinds inside a combined section.
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/golovki-udliniteli-vorotki-treshchotki/vorotki',
    into: 'nabory-instrumentov-i-specinstrument/vorotki',
    why: 'Воротки 67 против 216 с коротким URL',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/golovki-udliniteli-vorotki-treshchotki/treshchotki',
    into: 'nabory-instrumentov-i-specinstrument/treshchotki',
    why: 'Трещотки 70 против 308; пневмотрещотки и запчасти к ним — другой товар и не сливаются',
  },

  // Ladders: 186 of them sit in «Ручной инструмент», which is not where a
  // ladder belongs — the smaller page is in the right department.
  {
    from: 'ruchnoi-instrument/ruchnoi-instrument-stroitelnyi/stroitelnyi-lestnicy',
    into: 'stroitelnoe-oborudovanie/lestnicy-stremyanki-lesa-podmosti-musoroprovod-stroitelnyi/lestnicy-stremyanki-lesa-podmosti-musoroprovod-stroitelnyi-lestnicy',
    why: 'Лестницы 186 в «Ручном инструменте» против 153 в «Строительном оборудовании» — лестница не ручной инструмент, дом важнее размера',
  },

  // Extractors: 174 against 36. Here the bigger page stays — it is the one
  // search engines already know.
  {
    from: 'nabory-instrumentov-i-specinstrument/ekstraktory',
    into: 'ruchnoi-instrument/ruchnoi-instrument-metalloobrabotka/metalloobrabotka-ekstraktory',
    why: 'Экстракторы 36 против 174; выживает больший, несмотря на более короткий URL у меньшего',
  },

  // Blow guns: 113 on the department root against 56 one level deeper.
  {
    from: 'pnevmaticheskii-instrument/pnevmatika-instrument/instrument-produvochnye-pistolety',
    into: 'pnevmaticheskii-instrument/produvochnye-pistolety',
    why: 'Продувочные пистолеты 56 против 113 с коротким URL',
  },

  // Rotary hammers: 108 on the department root against 54 in «Обработке бетона».
  {
    from: 'elektroinstrument/obrabotka-betona/obrabotka-betona-perforatory',
    into: 'elektroinstrument/perforatory',
    why: 'Перфораторы 54 против 108 с коротким URL',
  },

  // Cleaning discs: 215 against 8.
  {
    from: 'ruchnoi-instrument/ruchnoi-instrument-stroitelnyi/stroitelnyi-krugi-zachistnye',
    into: 'ruchnoi-instrument/ruchnoi-instrument-metalloobrabotka/metalloobrabotka-krugi-zachistnye',
    why: 'Круги зачистные 8 против 215 в «Металлообработке»',
  },

  // Compressors in three places: the root with 14 kinds under it is the
  // department; the other two are its copies (6 products, and 5 empty kinds).
  {
    from: 'pnevmoinstrument/kompressory',
    into: 'kompressory',
    why: 'Компрессоры 6 против корневого раздела с 14 подкатегориями',
  },
  {
    from: 'pnevmaticheskoe-i-gidravlicheskoe-oborudovanie/pnevmaticheskoe-i-gidravlicheskoe-oborudovanie-kompressory',
    into: 'kompressory',
    why: 'Компрессоры с 5 подкатегориями — третья копия раздела, подкатегории переезжают под корневую',
  },

  // Found on 2026-12-06 while writing the category texts — three departments
  // that existed twice, once in the car-accessories tree and once in the
  // household one. Applied by hand the same day through
  // `POST /admin/categories/:id/merge` (products moved, 301s and aliases
  // written), so these rules are now silent: the source `pathKey` is an alias
  // and the pass skips it. They stay as the written judgement call.
  {
    from: 'dacha-otdyh-i-razvlecheniya/raznoe/zamki',
    into: 'hoztovary/zamki-zashchelki/zamki-navesnye',
    why: 'навесные замки: 43 товара в «Дача / Разное» против 46 в разделе замков, где рядом врезные и велосипедные',
  },
  {
    from: 'aksessuary/aksessuary-zapchasti-krepezh/zapchasti-krepezh-izolenta',
    into: 'hoztovary/izolenta-skotch-lenty/izolenta',
    why: 'изолента: 36 товаров в автоаксессуарах против 31 в «Изолента, скотч, ленты» — там её и ищут, и раздел core',
  },
  {
    from: 'aksessuary/aksessuary-zapchasti-krepezh/zapchasti-krepezh-homut-lentochnyi',
    into: 'krepezh/homuty/homut-styazhka',
    why: 'в «Хомут ленточный» лежали нейлоновые стяжки (35) — то же, что 92 хомута-стяжки в «Крепеж / Хомуты», и название там правильное',
  },

  // Worm clamps were in three places: 79 in the car-accessories tree, 22 as
  // «Хомуты ленточные» under «Материалы расходные», and 46 in «Крепеж /
  // Хомуты», where the siblings are the other clamp kinds. The third is the
  // home. «Хомут червячный DIN 3017» under «Нержавеющий крепеж» (49) stays
  // apart on purpose: a standard and a material are a department of their own.
  {
    from: 'aksessuary/aksessuary-zapchasti-krepezh/zapchasti-krepezh-homut-chervyachnyi',
    into: 'krepezh/homuty/homuty-homut-chervyachnyi',
    why: 'червячные хомуты: 79 в автоаксессуарах против 46 в «Крепеж / Хомуты», где рядом хомут-стяжка, силовой и бабочка',
  },
  {
    from: 'nabory-instrumentov-i-specinstrument/materialy-rashodnye/homuty-lentochnye',
    into: 'krepezh/homuty/homuty-homut-chervyachnyi',
    why: 'те же червячные хомуты, 22 нержавеющих JTC, лежали в «Материалы расходные»',
  },

  // Power-tool accessories filed under «Электроинструмент» by one supplier,
  // beside the machines, while «Оснастка к электроинструменту» — the branch
  // we advertise — has a section for each (owner, 2026-12-09: «это разве не
  // оснастка?»). A buyer from the ad saw the оснастка page without ~1 350
  // Milwaukee items, and two pages competed for «шлифлисты», «патрон».
  {
    from: 'elektroinstrument/shlifovalnaya-osnastka',
    into: 'osnastka-k-elektroinstrumentu/shlifovanie-i-polirovanie',
    why: 'шлифлисты, шлифленты, шлифовальные диски — 117 товаров (59 Milwaukee) лежали среди машин; в «Шлифовании и полировании» 434 и подразделы по видам',
  },
  {
    from: 'elektroinstrument/aksessuary-i-zapchasti-dlya-elektroinstrumenta',
    into: 'osnastka-k-elektroinstrumentu/prinadlezhnosti-dlya-elektroinstrumenta',
    why: 'патроны, кожухи, опорные тарелки, удлинители, пылеотводы, станины — 254 принадлежности (184 Milwaukee), а не запчасти; «Запчасти» (102) остаются в «Электроинструменте»',
  },
  // The flat heap of every kind at once — drills, SDS bits, hole saws, discs,
  // bits, blades, chisels. No single section of «Оснастка» is its twin, so it
  // lands in «Принадлежности» and `products/accessory-routes.ts` takes each
  // product on to its own section (1 582 of 1 927 on the names of 2026-12-09;
  // thread dies, drain cables and the like stay in «Принадлежности»).
  {
    from: 'elektroinstrument/sverla-bury-zenkery-rashodniki-dlya-instrumenta',
    into: 'osnastka-k-elektroinstrumentu/prinadlezhnosti-dlya-elektroinstrumenta',
    why: '1662 товара оснастки (1107 Milwaukee) одной кучей среди машин; дальше их раскладывает accessory-routes.ts по разделам «Оснастки»',
  },

  // The rest of what did not belong in «Электроинструмент» (checked on all
  // 5 467 products of the branch, 2026-12-09). Single misfiled items — garden
  // machines of the cordless lines, router bits, bench-grinder wheels — are
  // routed by name (`products/accessory-routes.ts`); whole sections are here.
  {
    from: 'elektroinstrument/dreli-udarnye/patrony',
    into: 'osnastka-k-elektroinstrumentu/prinadlezhnosti-dlya-elektroinstrumenta/patrony-sverlilnye',
    why: '50 цанговых и ключевых патронов Forsage/RockFORCE лежали под «Дрели ударные»; в «Оснастке» есть «Патроны сверлильные»',
  },
  {
    from: 'elektroinstrument/fonari-perenoski-akkumulyatornye-svetodiodnye',
    into: 'elektrotehnicheskaya-produkciya/svetotehnika/fonari',
    why: '199 фонарей SCANGRIP, Nordberg, King Tony — налобные, карманные, переноски; не электроинструмент, их ищут в «Фонарях» (42)',
  },
  {
    from: 'elektroinstrument/udliniteli',
    into: 'elektrotehnicheskaya-produkciya/udliniteli-i-setevye-filtry/udliniteli-dlya-stroitelnyh-i-sadovyh-rabot',
    why: '~45 сетевых удлинителей и катушек; ~15 удлинителей для головок Milwaukee accessory-routes.ts отправляет в оснастку для гайковертов',
  },
  {
    from: 'elektroinstrument/udliniteli-elektricheskie',
    into: 'elektrotehnicheskaya-produkciya/udliniteli-i-setevye-filtry/udliniteli-dlya-stroitelnyh-i-sadovyh-rabot',
    why: 'те же удлинители на катушке, 2 товара Nordberg',
  },
  {
    from: 'elektroinstrument/obshchestroitelnyi-instrument/verstaki',
    into: 'oborudovanie/mebel-hranenie-instrumenta/verstaki',
    why: '28 складных верстаков и козел WORTEX/BULL; верстаки (45) живут в «Оборудование / Мебель, хранение инструмента»',
  },
  {
    from: 'stroitelnoe-oborudovanie-stanki-specodezhda/verstaki-stoiki-kozly',
    into: 'oborudovanie/mebel-hranenie-instrumenta/verstaki',
    why: 'третий раздел верстаков и козел, 8 товаров',
  },
  {
    from: 'elektroinstrument/chemodany-boksy',
    into: 'hranenie-instrumenta-yashchiki-sumki-poyasa-telezhki/yashchiki-instrumentalnye-plastmassovye',
    why: '22 кейса MAKITA MAKPAC и платформы BULL Xcase — хранение инструмента (владелец, 2026-12-09)',
  },
  {
    from: 'elektroinstrument/shlifovanie-i-polirovka/shlifovalnye-stanki/osnastka-dlya-shlifovaniya',
    into: 'osnastka-k-elektroinstrumentu/shlifovanie-i-polirovanie/shliflenty-dlya-lentochnyh-shlifmashin',
    why: '3 шлифленты к станку WORTEX GM 1228 под шлифовальными станками',
  },

  // Root review (owner, 2026-12-09: «посмотри все категории родительские»).
  // Whole duplicate roots are folded by name in `taxonomy.ts`; these are the
  // sections that belong to another root than their own. A key may name a
  // section by the path the storefront shows even after `taxonomy.ts` moved
  // its root — `resolveCategoryKey` follows the alias.
  //
  // «Оборудование» (2 838) is one supplier's catch-all: each of its sections
  // is a department we already have as a root, where buyers look for it.
  {
    from: 'oborudovanie/dlya-zameny-teh-zhidkostei-smazka',
    into: 'oborudovanie-dlya-zameny-masla-i-tehnicheskih-zhidkostei',
    why: '566 товаров для замены жидкостей и смазки — у них есть свой корень (1 392)',
  },
  {
    from: 'oborudovanie/dlya-zameny-tehzhidkostei-smazka',
    into: 'oborudovanie-dlya-zameny-masla-i-tehnicheskih-zhidkostei',
    why: 'то же, второе написание, 38 товаров',
  },
  {
    from: 'oborudovanie/gidravlicheskoe',
    into: 'gidravlicheskoe-oborudovanie',
    why: '458 единиц гидравлики — к корню «Гидравлическое оборудование» (1 173)',
  },
  {
    from: 'oborudovanie/shinomontazhnoe',
    into: 'shinomontazhnoe-oborudovanie',
    why: '453 — к корню «Шиномонтажное оборудование» (510)',
  },
  {
    from: 'oborudovanie/mebel-hranenie-instrumenta',
    into: 'metallicheskaya-mebel',
    why: '411 верстаков, ящиков и шкафов — к «Металлической мебели» (5 212)',
  },
  {
    from: 'oborudovanie/podemnoe',
    into: 'podemnoe-oborudovanie',
    why: '394 — к корню «Подъемное оборудование» (1 621)',
  },
  {
    from: 'oborudovanie/podemniki',
    into: 'podemnoe-oborudovanie',
    why: '43 подъёмника — туда же',
  },
  {
    from: 'oborudovanie/kuzovnoe',
    into: 'oborudovanie-dlya-kuzovnogo-remonta',
    why: '187 — к корню «Оборудование для кузовного ремонта» (294)',
  },
  {
    from: 'oborudovanie/peskostruinoe',
    into: 'dopolnitelnoe-oborudovanie/peskostruinoe-oborudovanie',
    why: '118 пескоструйных аппаратов к 41 в «Пескоструйном оборудовании»',
  },
  {
    from: 'oborudovanie/svarochnoe',
    into: 'svarochnoe-oborudovanie-i-materialy',
    why: '87 — к «Сварочному оборудованию и материалам»',
  },
  {
    from: 'oborudovanie/moechnoe-uborochnoe',
    into: 'moechnoe-i-uborochnoe-oborudovanie',
    why: '37 — к «Моечному и уборочному оборудованию» (414)',
  },
  {
    from: 'oborudovanie/pusko-zaryadnoe',
    into: 'puskovye-i-zaryadnye-ustroistva',
    why: '23 — к «Пусковым и зарядным устройствам» (177)',
  },
  {
    from: 'oborudovanie/stanki/sverlilnye',
    into: 'elektroinstrument/sverlilnye-stanki',
    why: '17 сверлильных станков к 17 в «Электроинструмент / Сверлильные станки»',
  },
  {
    from: 'oborudovanie/stanki',
    into: 'elektroinstrument/derevoobrabotka',
    why: 'рейсмусовые и раскроечные станки — деревообработка',
  },
  // What is left of «Оборудование» is nothing; the merge keeps its address
  // alive as a 301 instead of the pruning deleting it into a 404.
  {
    from: 'oborudovanie',
    into: 'dopolnitelnoe-oborudovanie',
    why: 'пустой после переездов корень; адрес ведёт в «Дополнительное оборудование»',
  },

  // Generators: two tiny roots beside «Строительное оборудование /
  // Электростанции».
  {
    from: 'generatory',
    into: 'stroitelnoe-oborudovanie/elektrostancii',
    why: '12 бензиновых генераторов отдельным корнем',
  },
  {
    from: 'benzoinstrument-i-oborudovanie',
    into: 'stroitelnoe-oborudovanie/elektrostancii',
    why: '6 генераторов отдельным корнем',
  },

  // Tool storage: the cases, bags and boxes of «Строительное оборудование,
  // станки, спецодежда» (merged into «Строительное оборудование» by name)
  // go to the storage root.
  {
    from: 'stroitelnoe-oborudovanie-stanki-specodezhda/aksessuary-dlya-hraneniya-instrumenta',
    into: 'hranenie-instrumenta-yashchiki-sumki-poyasa-telezhki',
    why: '79 органайзеров и вставок для хранения инструмента',
  },
  {
    from: 'stroitelnoe-oborudovanie-stanki-specodezhda/yashchiki-sumki-shkafy-dlya-instrumenta',
    into: 'hranenie-instrumenta-yashchiki-sumki-poyasa-telezhki',
    why: '62 ящика, сумки и шкафа для инструмента',
  },

  // The garden hand tools of «Дача, отдых и развлечения» (merged into
  // «Товары для дома» by name) belong to the garden department.
  {
    from: 'dacha-otdyh-i-razvlecheniya/sadovyi-instrument',
    into: 'sadovaya-tehnika-osnastka-i-prinadlezhnosti',
    why: '297 садовых инструментов — в «Садовую технику» (1 935), а не в товары для дома',
  },
  {
    from: 'dacha-otdyh-i-razvlecheniya/snegouborshchiki',
    into: 'sadovaya-tehnika-osnastka-i-prinadlezhnosti/snegouborochnaya-tehnika',
    why: '2 снегоуборщика к 7 в «Снегоуборочной технике»',
  },

  // Driver bits under the specialist-tool root.
  {
    from: 'nabory-instrumentov-i-specinstrument/osnastka-dlya-elektroinstrumenta',
    into: 'osnastka-k-elektroinstrumentu/osnastka-dlya-drelei-shurupovertov',
    why: '209 бит и головок для шуруповерта (RUNTEC, Milwaukee) — в «Оснастку», которую рекламируем',
  },
];

/**
 * What is wrong with the list, if anything — a `from` that is also someone's
 * `into` (the merge would then depend on the order), a pair twice, a merge
 * into its own subtree, a key that is not a `pathKey`. Checked by the spec,
 * so a bad rule never reaches a nightly run.
 */
export function taxonomyMergeProblems(
  merges: TaxonomyMerge[] = TAXONOMY_MERGES,
): string[] {
  const problems: string[] = [];
  const targets = new Set(merges.map((merge) => merge.into));
  const seen = new Set<string>();

  for (const { from, into } of merges) {
    if (from === into) problems.push(`${from}: сливается сама в себя`);
    if (seen.has(from)) problems.push(`${from}: правило повторяется`);
    seen.add(from);
    if (targets.has(from)) {
      problems.push(`${from}: и источник, и цель другого правила`);
    }
    if (into.startsWith(`${from}/`)) {
      problems.push(`${from}: цель внутри сливаемой ветки`);
    }
    for (const key of [from, into]) {
      if (!/^[a-z0-9-]+(\/[a-z0-9-]+)*$/.test(key)) {
        problems.push(`${key}: не похоже на pathKey`);
      }
    }
  }

  return problems;
}
