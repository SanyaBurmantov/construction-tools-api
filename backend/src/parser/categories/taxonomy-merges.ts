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
  /**
   * Re-parent `from` **under** `into` instead of merging it away
   * (`CategoryMergeService.moveUnder`, 2026-12-09): the section keeps its URL,
   * its subsections and its text, only its place in the tree changes. For a
   * whole department that sits under the wrong root — «Торцевые головки» under
   * «Наборы и специнструмент» — where a merge would flatten it or 301 a good
   * address.
   */
  asChild?: true;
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

  // «Ручной инструмент» × «Наборы инструментов и специнструмент» (owner,
  // 2026-12-09: «делай!» on the second level of the root review). Two suppliers
  // filed the same mechanic's tools under both roots: «Ключи» 4 027 and 3 443,
  // bits twice, ratchets and breaker bars three times, pliers four times. The
  // generic hand tools now live in «Ручной инструмент»; «Наборы и
  // специнструмент» keeps what its name says — sets and the specialist (car)
  // tools. The survivor of a pair is the clean address (/klyuchi, /treshchotki,
  // /torcevye-golovki); a whole section that only sat under the wrong root is
  // **moved** (asChild) and keeps its URL. Twins are folded in before the
  // survivor moves, children before their parent.
  //
  // Keys: the clean «Ключи» survives; its 20 kinds take in the 29 of the
  // other «Ключи» and the brand-split «Ключи слесарные» (TOPTUL, STARTUL, ВОЛАТ
  // are not kinds).
  {
    from: 'ruchnoi-instrument/klyuchi/kombinirovannye',
    into: 'nabory-instrumentov-i-specinstrument/klyuchi/kombinirovannye-klyuchi',
    why: '733 — те же комбинированные ключи',
  },
  {
    from: 'ruchnoi-instrument/klyuchi/kombinirovannye-usilennye',
    into: 'nabory-instrumentov-i-specinstrument/klyuchi/kombinirovannye-klyuchi',
    why: '13 — те же комбинированные ключи',
  },
  {
    from: 'ruchnoi-instrument/klyuchi/rozhkovye',
    into: 'nabory-instrumentov-i-specinstrument/klyuchi/rozhkovye-klyuchi',
    why: '455 — те же рожковые ключи',
  },
  {
    from: 'ruchnoi-instrument/klyuchi/nakidnye',
    into: 'nabory-instrumentov-i-specinstrument/klyuchi/nakidnye-klyuchi',
    why: '363 — те же накидные ключи',
  },
  {
    from: 'ruchnoi-instrument/klyuchi/g-obraznye-hex',
    into: 'nabory-instrumentov-i-specinstrument/klyuchi/shestigrannye-klyuchi',
    why: '308 — те же шестигранные ключи',
  },
  {
    from: 'ruchnoi-instrument/klyuchi/g-obraznye-torx',
    into: 'nabory-instrumentov-i-specinstrument/klyuchi/klyuchi-torx',
    why: '237 — те же ключи torx',
  },
  {
    from: 'ruchnoi-instrument/klyuchi/treshchetochnye',
    into: 'nabory-instrumentov-i-specinstrument/klyuchi/gaechnye-klyuchi-s-treshchotkoi',
    why: '185 — те же гаечные ключи с трещоткой',
  },
  {
    from: 'ruchnoi-instrument/klyuchi/treshchetochnye-s-reversom',
    into: 'nabory-instrumentov-i-specinstrument/klyuchi/gaechnye-klyuchi-s-treshchotkoi',
    why: '13 — те же гаечные ключи с трещоткой',
  },
  {
    from: 'ruchnoi-instrument/klyuchi/treshchetochnye-s-twist',
    into: 'nabory-instrumentov-i-specinstrument/klyuchi/gaechnye-klyuchi-s-treshchotkoi',
    why: '12 — те же гаечные ключи с трещоткой',
  },
  {
    from: 'ruchnoi-instrument/klyuchi/torcovye',
    into: 'nabory-instrumentov-i-specinstrument/klyuchi/torcevye-klyuchi',
    why: '141 — те же торцевые ключи',
  },
  {
    from: 'ruchnoi-instrument/klyuchi/razreznye',
    into: 'nabory-instrumentov-i-specinstrument/klyuchi/razreznye-klyuchi',
    why: '94 — те же разрезные ключи',
  },
  {
    from: 'ruchnoi-instrument/klyuchi/gazovye-trubnye',
    into: 'nabory-instrumentov-i-specinstrument/klyuchi/trubnye-klyuchi',
    why: '89 — те же трубные ключи',
  },
  {
    from: 'ruchnoi-instrument/klyuchi/razvodnye',
    into: 'nabory-instrumentov-i-specinstrument/klyuchi/razvodnye-klyuchi',
    why: '87 — те же разводные ключи',
  },
  {
    from: 'ruchnoi-instrument/klyuchi/radiusnye',
    into: 'nabory-instrumentov-i-specinstrument/klyuchi/radiusnye-klyuchi',
    why: '55 — те же радиусные ключи',
  },
  {
    from: 'ruchnoi-instrument/klyuchi/svechnye',
    into: 'nabory-instrumentov-i-specinstrument/klyuchi/svechnye-klyuchi',
    why: '23 — те же свечные ключи',
  },
  {
    from: 'nabory-instrumentov-i-specinstrument/klyuchi/klyuchi-gazovye',
    into: 'nabory-instrumentov-i-specinstrument/klyuchi/trubnye-klyuchi',
    why: '18 газовых — это трубные ключи',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/klyuchi-slesarnye/klyuchi-kombinirovannye-toptul',
    into: 'nabory-instrumentov-i-specinstrument/klyuchi/kombinirovannye-klyuchi',
    why: '227 — раздел по бренду, а не по виду ключа',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/klyuchi-slesarnye/klyuchi-kombinirovannye-pro-startul-startul',
    into: 'nabory-instrumentov-i-specinstrument/klyuchi/kombinirovannye-klyuchi',
    why: '84 — раздел по бренду, а не по виду ключа',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/klyuchi-slesarnye/klyuchi-kombinirovannye-volat',
    into: 'nabory-instrumentov-i-specinstrument/klyuchi/kombinirovannye-klyuchi',
    why: '24 — раздел по бренду, а не по виду ключа',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/klyuchi-slesarnye/klyuchi-imbusovye',
    into: 'nabory-instrumentov-i-specinstrument/klyuchi/shestigrannye-klyuchi',
    why: '134 — раздел по бренду, а не по виду ключа',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/klyuchi-slesarnye/klyuchi-nakidnye-toptul',
    into: 'nabory-instrumentov-i-specinstrument/klyuchi/nakidnye-klyuchi',
    why: '134 — раздел по бренду, а не по виду ключа',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/klyuchi-slesarnye/klyuchi-nakidnye-pro-startul-startul',
    into: 'nabory-instrumentov-i-specinstrument/klyuchi/nakidnye-klyuchi',
    why: '15 — раздел по бренду, а не по виду ключа',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/klyuchi-slesarnye/klyuchi-rozhkovye-toptul',
    into: 'nabory-instrumentov-i-specinstrument/klyuchi/rozhkovye-klyuchi',
    why: '45 — раздел по бренду, а не по виду ключа',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/klyuchi-slesarnye/klyuchi-rozhkovye-pro-startul-startul',
    into: 'nabory-instrumentov-i-specinstrument/klyuchi/rozhkovye-klyuchi',
    why: '23 — раздел по бренду, а не по виду ключа',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/klyuchi-slesarnye/klyuchi-trubnye',
    into: 'nabory-instrumentov-i-specinstrument/klyuchi/trubnye-klyuchi',
    why: '30 — раздел по бренду, а не по виду ключа',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/klyuchi-slesarnye/klyuchi-razvodnye',
    into: 'nabory-instrumentov-i-specinstrument/klyuchi/razvodnye-klyuchi',
    why: '27 — раздел по бренду, а не по виду ключа',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/klyuchi-slesarnye/klyuchi-torcevye',
    into: 'nabory-instrumentov-i-specinstrument/klyuchi/torcevye-klyuchi',
    why: '22 — раздел по бренду, а не по виду ключа',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/klyuchi-slesarnye/klyuchi-razreznye',
    into: 'nabory-instrumentov-i-specinstrument/klyuchi/razreznye-klyuchi',
    why: '1 — раздел по бренду, а не по виду ключа',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/klyuchi-slesarnye/klyuchi-dinamometricheskie',
    into: 'nabory-instrumentov-i-specinstrument/dinamometricheskie-klyuchi',
    why: '89 динамометрических — к 463 в «Динамометрических ключах»',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/klyuchi-slesarnye',
    into: 'nabory-instrumentov-i-specinstrument/klyuchi',
    why: 'остаток «Ключей слесарных» — в «Ключи»',
  },
  {
    from: 'ruchnoi-instrument/klyuchi-i-nabory',
    into: 'nabory-instrumentov-i-specinstrument/klyuchi',
    why: '65 комбинированных и динамометрических ключей одним списком',
  },
  {
    from: 'ruchnoi-instrument/klyuchi',
    into: 'nabory-instrumentov-i-specinstrument/klyuchi',
    why: '4027 товаров; адрес /klyuchi чище, наборы и редкие виды переезжают подразделами со своими адресами',
  },

  // Bits: the socket bits («Насадка торцевая 1/2" с вставкой-битой») of one
  // supplier, the 13 drive sizes of the other.
  {
    from: 'ruchnoi-instrument/bity',
    into: 'nabory-instrumentov-i-specinstrument/torcevye-nasadki-i-vstavki-bity',
    why: '1523 бит в 13 подразделах — к 1660 таких же; подразделы сохраняют адреса',
  },

  // Ratchets, breaker bars, extensions: the clean flat sections survive, and
  // the drive sizes of «Воротки, удлинители, трещотки» move under them as
  // subsections (their URLs stay).
  {
    from: 'ruchnoi-instrument/vorotki-udliniteli-treshchotki/1-2-treshchotki',
    into: 'nabory-instrumentov-i-specinstrument/treshchotki',
    why: '141 трещоток 1/2" — подразделом «Трещоток»',
    asChild: true,
  },
  {
    from: 'ruchnoi-instrument/vorotki-udliniteli-treshchotki/1-2-vorotki',
    into: 'nabory-instrumentov-i-specinstrument/vorotki',
    why: '197 воротков 1/2" — подразделом «Воротков»',
    asChild: true,
  },
  {
    from: 'ruchnoi-instrument/vorotki-udliniteli-treshchotki/1-2-udliniteli',
    into: 'nabory-instrumentov-i-specinstrument/udliniteli-dlya-treshchotok-i-golovok',
    why: '98 удлинителей 1/2" — подразделом «Удлинителей»',
    asChild: true,
  },
  {
    from: 'ruchnoi-instrument/vorotki-udliniteli-treshchotki/1-4-treshchotki',
    into: 'nabory-instrumentov-i-specinstrument/treshchotki',
    why: '84 трещоток 1/4" — подразделом «Трещоток»',
    asChild: true,
  },
  {
    from: 'ruchnoi-instrument/vorotki-udliniteli-treshchotki/1-4-vorotki',
    into: 'nabory-instrumentov-i-specinstrument/vorotki',
    why: '28 воротков 1/4" — подразделом «Воротков»',
    asChild: true,
  },
  {
    from: 'ruchnoi-instrument/vorotki-udliniteli-treshchotki/1-4-udliniteli',
    into: 'nabory-instrumentov-i-specinstrument/udliniteli-dlya-treshchotok-i-golovok',
    why: '54 удлинителей 1/4" — подразделом «Удлинителей»',
    asChild: true,
  },
  {
    from: 'ruchnoi-instrument/vorotki-udliniteli-treshchotki/3-8-treshchotki',
    into: 'nabory-instrumentov-i-specinstrument/treshchotki',
    why: '75 трещоток 3/8" — подразделом «Трещоток»',
    asChild: true,
  },
  {
    from: 'ruchnoi-instrument/vorotki-udliniteli-treshchotki/3-8-vorotki',
    into: 'nabory-instrumentov-i-specinstrument/vorotki',
    why: '25 воротков 3/8" — подразделом «Воротков»',
    asChild: true,
  },
  {
    from: 'ruchnoi-instrument/vorotki-udliniteli-treshchotki/3-8-udliniteli',
    into: 'nabory-instrumentov-i-specinstrument/udliniteli-dlya-treshchotok-i-golovok',
    why: '31 удлинителей 3/8" — подразделом «Удлинителей»',
    asChild: true,
  },
  {
    from: 'ruchnoi-instrument/vorotki-udliniteli-treshchotki/3-4-treshchotki',
    into: 'nabory-instrumentov-i-specinstrument/treshchotki',
    why: '34 трещоток 3/4" — подразделом «Трещоток»',
    asChild: true,
  },
  {
    from: 'ruchnoi-instrument/vorotki-udliniteli-treshchotki/3-4-vorotki',
    into: 'nabory-instrumentov-i-specinstrument/vorotki',
    why: '70 воротков 3/4" — подразделом «Воротков»',
    asChild: true,
  },
  {
    from: 'ruchnoi-instrument/vorotki-udliniteli-treshchotki/3-4-udliniteli',
    into: 'nabory-instrumentov-i-specinstrument/udliniteli-dlya-treshchotok-i-golovok',
    why: '69 удлинителей 3/4" — подразделом «Удлинителей»',
    asChild: true,
  },
  {
    from: 'ruchnoi-instrument/vorotki-udliniteli-treshchotki/1-treshchotki',
    into: 'nabory-instrumentov-i-specinstrument/treshchotki',
    why: '22 трещоток 1" — подразделом «Трещоток»',
    asChild: true,
  },
  {
    from: 'ruchnoi-instrument/vorotki-udliniteli-treshchotki/1-vorotki',
    into: 'nabory-instrumentov-i-specinstrument/vorotki',
    why: '36 воротков 1" — подразделом «Воротков»',
    asChild: true,
  },
  {
    from: 'ruchnoi-instrument/vorotki-udliniteli-treshchotki/1-udliniteli',
    into: 'nabory-instrumentov-i-specinstrument/udliniteli-dlya-treshchotok-i-golovok',
    why: '50 удлинителей 1" — подразделом «Удлинителей»',
    asChild: true,
  },
  {
    from: 'ruchnoi-instrument/vorotki-udliniteli-treshchotki/adaptery-perehodniki',
    into: 'nabory-instrumentov-i-specinstrument/perehodniki',
    why: '187 переходников к 128',
  },
  {
    from: 'ruchnoi-instrument/vorotki-udliniteli-treshchotki/kardany',
    into: 'nabory-instrumentov-i-specinstrument/sharniry-kardannye-dlya-udarnogo-instrumenta',
    why: '53 карданов 1/2", 1/4" — к шарнирам карданным (69)',
  },
  {
    from: 'ruchnoi-instrument/vorotki-udliniteli-treshchotki',
    into: 'nabory-instrumentov-i-specinstrument/treshchotki',
    why: 'пустой после переездов раздел; адрес ведёт в «Трещотки»',
  },
  {
    from: 'ruchnoi-instrument/vorotki-treshchotki',
    into: 'nabory-instrumentov-i-specinstrument/vorotki',
    why: '14 воротков Maxpiler и Milwaukee',
  },

  // Socket heads of the third supplier (tools.by): heads by drive, flat into
  // «Торцевые головки» (half of which is flat already); its sets into
  // «Головки: наборы».
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/golovki-udliniteli-vorotki-treshchotki/golovki-golovki-s-nasadkami-bity-golovki-1-2',
    into: 'nabory-instrumentov-i-specinstrument/torcevye-golovki',
    why: '190 головок 1/2"',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/golovki-udliniteli-vorotki-treshchotki/golovki-golovki-s-nasadkami-bity-golovki-1-4',
    into: 'nabory-instrumentov-i-specinstrument/torcevye-golovki',
    why: '127 головок 1/4"',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/golovki-udliniteli-vorotki-treshchotki/golovki-golovki-s-nasadkami-bity-golovki-3-8',
    into: 'nabory-instrumentov-i-specinstrument/torcevye-golovki',
    why: '76 головок 3/8"',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/golovki-udliniteli-vorotki-treshchotki/golovki-golovki-s-nasadkami-bity-golovki-3-4',
    into: 'nabory-instrumentov-i-specinstrument/torcevye-golovki',
    why: '50 головок 3/4"',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/golovki-udliniteli-vorotki-treshchotki/golovki-golovki-s-nasadkami-bity-golovki-1',
    into: 'nabory-instrumentov-i-specinstrument/torcevye-golovki',
    why: '9 головок 1"',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/golovki-udliniteli-vorotki-treshchotki/nabory-golovok',
    into: 'ruchnoi-instrument/golovki-nabory',
    why: '22 наборов головок',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/golovki-udliniteli-vorotki-treshchotki',
    into: 'nabory-instrumentov-i-specinstrument/torcevye-golovki',
    why: 'пустой после переездов раздел',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/golovki-udliniteli-udarnye/golovki-golovki-s-nasadkami-bity-golovki-udarnye-1-2',
    into: 'nabory-instrumentov-i-specinstrument/torcevye-golovki',
    why: '83 ударных головок 1/2"',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/golovki-udliniteli-udarnye/golovki-golovki-s-nasadkami-bity-golovki-udarnye-1',
    into: 'nabory-instrumentov-i-specinstrument/torcevye-golovki',
    why: '31 ударных головок 1"',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/golovki-udliniteli-udarnye/golovki-golovki-s-nasadkami-bity-golovki-udarnye-3-4',
    into: 'nabory-instrumentov-i-specinstrument/torcevye-golovki',
    why: '29 ударных головок 3/4"',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/golovki-udliniteli-udarnye/golovki-golovki-s-nasadkami-bity-golovki-udarnye-3-8',
    into: 'nabory-instrumentov-i-specinstrument/torcevye-golovki',
    why: '18 ударных головок 3/8"',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/golovki-udliniteli-udarnye/nabory-golovok-udarnyh',
    into: 'ruchnoi-instrument/golovki-nabory',
    why: '19 наборов ударных головок',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/golovki-udliniteli-udarnye',
    into: 'nabory-instrumentov-i-specinstrument/torcevye-golovki',
    why: 'пустой после переездов раздел',
  },

  // Torque wrenches: the flat 463 survive; the drive sizes from
  // «Измерительный» move under them, the multipliers join their twin.
  {
    from: 'ruchnoi-instrument/izmeritelnyi/dinamometricheskie-klyuchi-1-2',
    into: 'nabory-instrumentov-i-specinstrument/dinamometricheskie-klyuchi',
    why: '50 ключей 1/2" — подразделом',
    asChild: true,
  },
  {
    from: 'ruchnoi-instrument/izmeritelnyi/dinamometricheskie-klyuchi-3-8',
    into: 'nabory-instrumentov-i-specinstrument/dinamometricheskie-klyuchi',
    why: '22 ключей 3/8" — подразделом',
    asChild: true,
  },
  {
    from: 'ruchnoi-instrument/izmeritelnyi/dinamometricheskie-klyuchi-1-4',
    into: 'nabory-instrumentov-i-specinstrument/dinamometricheskie-klyuchi',
    why: '16 ключей 1/4" — подразделом',
    asChild: true,
  },
  {
    from: 'ruchnoi-instrument/izmeritelnyi/dinamometricheskie-klyuchi-3-4',
    into: 'nabory-instrumentov-i-specinstrument/dinamometricheskie-klyuchi',
    why: '16 ключей 3/4" — подразделом',
    asChild: true,
  },
  {
    from: 'ruchnoi-instrument/izmeritelnyi/dinamometricheskie-klyuchi-1',
    into: 'nabory-instrumentov-i-specinstrument/dinamometricheskie-klyuchi',
    why: '8 ключей 1" — подразделом',
    asChild: true,
  },
  {
    from: 'ruchnoi-instrument/izmeritelnyi/zapchasti-dlya-dinamometricheskih-klyuchei',
    into: 'nabory-instrumentov-i-specinstrument/dinamometricheskie-klyuchi',
    why: '18 запчастей — подразделом ключей',
    asChild: true,
  },
  {
    from: 'ruchnoi-instrument/izmeritelnyi/reduktory-usiliteli',
    into: 'nabory-instrumentov-i-specinstrument/usiliteli-krutyashchego-momenta',
    why: '11 — те же усилители крутящего момента',
  },

  // Pliers in four places: the clean «Шарнирно-губцевый инструмент»
  // survives, the kinds fold by what they are (a «Клещи зажимные» is a locking
  // plier, which the other supplier calls «Зажим с фиксатором»).
  {
    from: 'ruchnoi-instrument/sharnirno-gubcevyi/kleshchi-zazhimnye',
    into: 'nabory-instrumentov-i-specinstrument/sharnirno-gubcevyi-instrument/zazhimy-s-fiksatorom',
    why: '157 — то же, что «Зажимы с фиксатором»',
  },
  {
    from: 'ruchnoi-instrument/sharnirno-gubcevyi/ploskogubcy',
    into: 'nabory-instrumentov-i-specinstrument/sharnirno-gubcevyi-instrument/ploskogubcy-i-dlinnogubcy',
    why: '118 — то же, что «Плоскогубцы и длинногубцы»',
  },
  {
    from: 'ruchnoi-instrument/sharnirno-gubcevyi/utkonosy',
    into: 'nabory-instrumentov-i-specinstrument/sharnirno-gubcevyi-instrument/ploskogubcy-i-dlinnogubcy',
    why: '77 — то же, что «Плоскогубцы и длинногубцы»',
  },
  {
    from: 'ruchnoi-instrument/sharnirno-gubcevyi/bokorezy-kusachki',
    into: 'nabory-instrumentov-i-specinstrument/sharnirno-gubcevyi-instrument/bokorezy',
    why: '71 — то же, что «Бокорезы»',
  },
  {
    from: 'ruchnoi-instrument/sharnirno-gubcevyi/zaklepochniki',
    into: 'nabory-instrumentov-i-specinstrument/sharnirno-gubcevyi-instrument/zaklepochniki',
    why: '48 — то же, что «Заклепочники»',
  },
  {
    from: 'ruchnoi-instrument/sharnirno-gubcevyi/nabory-sharnirno-gubcevye',
    into: 'nabory-instrumentov-i-specinstrument/sharnirno-gubcevyi-instrument/nabory-sharnirno-gubcevogo-instrumenta',
    why: '25 — то же, что «Наборы шарнирно-губцевого инструмента»',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/gubcevyi-instrument/ploskogubcy-passatizhi',
    into: 'nabory-instrumentov-i-specinstrument/sharnirno-gubcevyi-instrument/passatizhi',
    why: '37 — то же, что «Пассатижи»',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/gubcevyi-instrument/zazhimnoi-gubcevyi-instrument',
    into: 'nabory-instrumentov-i-specinstrument/sharnirno-gubcevyi-instrument/zazhimy-s-fiksatorom',
    why: '35 — то же, что «Зажимы с фиксатором»',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/gubcevyi-instrument/tonkogubcy-kruglogubcy-dlinnogubcy',
    into: 'nabory-instrumentov-i-specinstrument/sharnirno-gubcevyi-instrument/ploskogubcy-i-dlinnogubcy',
    why: '26 — то же, что «Плоскогубцы и длинногубцы»',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/gubcevyi-instrument/kleshchi',
    into: 'nabory-instrumentov-i-specinstrument/sharnirno-gubcevyi-instrument/kleshchi',
    why: '23 — то же, что «Клещи»',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/gubcevyi-instrument/kusachki-bokorezy',
    into: 'nabory-instrumentov-i-specinstrument/sharnirno-gubcevyi-instrument/bokorezy',
    why: '23 — то же, что «Бокорезы»',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/gubcevyi-instrument',
    into: 'nabory-instrumentov-i-specinstrument/sharnirno-gubcevyi-instrument',
    why: 'пустой после переездов раздел',
  },
  {
    from: 'ruchnoi-instrument/gubcevyi-instrument',
    into: 'nabory-instrumentov-i-specinstrument/sharnirno-gubcevyi-instrument',
    why: '85 губцевых одним списком',
  },
  {
    from: 'ruchnoi-instrument/sharnirno-gubcevyi',
    into: 'nabory-instrumentov-i-specinstrument/sharnirno-gubcevyi-instrument',
    why: '868; остальные виды (стопорные кольца, переставные клещи…) переезжают подразделами',
  },

  // Vises and clamps: one «Тиски, струбцины» in «Ручной инструмент».
  {
    from: 'nabory-instrumentov-i-specinstrument/sharnirno-gubcevyi-instrument/strubciny-ruchnye',
    into: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/tiski-strubciny/strubciny',
    why: '34 струбцин к 51',
  },
  {
    from: 'nabory-instrumentov-i-specinstrument/tiski-slesarnye',
    into: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/tiski-strubciny/tiski-slesarnye',
    why: '78 слесарных тисков к 25',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/tiski-strubciny',
    into: 'ruchnoi-instrument/tiski-strubciny',
    why: '76; струбцины и слесарные тиски переезжают подразделами',
  },
  {
    from: 'ruchnoi-instrument/metalloobrabotka/tiski-nakovalni',
    into: 'ruchnoi-instrument/tiski-strubciny',
    why: '345 тисков и наковален — к тискам',
  },

  // Striking tools: sledgehammers to «Кувалды», punches and chisels to
  // «Металлообработка», where the rest of them are.
  {
    from: 'nabory-instrumentov-i-specinstrument/slesarnye-udarnye-instrumenty/kuvaldy',
    into: 'ruchnoi-instrument/universalnyi/kuvaldy',
    why: '39 кувалд к 85',
  },
  {
    from: 'nabory-instrumentov-i-specinstrument/slesarnye-udarnye-instrumenty/vykolotki-kernery-zubila',
    into: 'ruchnoi-instrument/metalloobrabotka/vykolotki-proboiniki',
    why: '129 выколоток, кернеров и зубил к 117',
  },
  {
    from: 'nabory-instrumentov-i-specinstrument/slesarnye-udarnye-instrumenty/borodki',
    into: 'ruchnoi-instrument/metalloobrabotka/vykolotki-proboiniki',
    why: '16 бородков — к выколоткам',
  },
  {
    from: 'nabory-instrumentov-i-specinstrument/slesarnye-udarnye-instrumenty/doloto',
    into: 'ruchnoi-instrument/metalloobrabotka/zubila',
    why: '14 — к зубилам',
  },
  {
    from: 'nabory-instrumentov-i-specinstrument/slesarnye-udarnye-instrumenty/kiyanki',
    into: 'ruchnoi-instrument/universalnyi/molotki',
    why: 'одна киянка — к молоткам',
  },
  {
    from: 'nabory-instrumentov-i-specinstrument/slesarnye-udarnye-instrumenty',
    into: 'ruchnoi-instrument/metalloobrabotka/vykolotki-proboiniki',
    why: 'пустой после переездов раздел',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/molotki-kuvaldy-kiyanki',
    into: 'ruchnoi-instrument/universalnyi/molotki',
    why: '151 — к 297 молоткам',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/zubila-borodki-vykolotki',
    into: 'ruchnoi-instrument/metalloobrabotka/vykolotki-proboiniki',
    why: '3 — к выколоткам',
  },

  // Pry bars: «Монтировки, ломы» names both.
  {
    from: 'nabory-instrumentov-i-specinstrument/montirovki',
    into: 'ruchnoi-instrument/universalnyi/montirovki-lomy',
    why: '117 монтажек и лопаток — к 191',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/lomy-montirovki',
    into: 'ruchnoi-instrument/universalnyi/montirovki-lomy',
    why: '23 — туда же',
  },

  // Threading: the flat 1 412 «Резьбонарезной инструмент» survives.
  {
    from: 'ruchnoi-instrument/metalloobrabotka/metchiki-plashki-vorotki',
    into: 'nabory-instrumentov-i-specinstrument/rezbonareznoi-instrument',
    why: '226 — метчики, плашки, восстановление резьбы',
  },
  {
    from: 'ruchnoi-instrument/metalloobrabotka/metchiki-plashki-nabory',
    into: 'nabory-instrumentov-i-specinstrument/rezbonareznoi-instrument',
    why: '85 — метчики, плашки, восстановление резьбы',
  },
  {
    from: 'ruchnoi-instrument/metalloobrabotka/vosstanovlenie-rezby',
    into: 'nabory-instrumentov-i-specinstrument/rezbonareznoi-instrument',
    why: '72 — метчики, плашки, восстановление резьбы',
  },
  {
    from: 'ruchnoi-instrument/metalloobrabatyvayushchii-instrument/metchiki-i-metchikoderzhateli',
    into: 'nabory-instrumentov-i-specinstrument/rezbonareznoi-instrument',
    why: '16 — метчики, плашки, восстановление резьбы',
  },
  {
    from: 'ruchnoi-instrument/metalloobrabatyvayushchii-instrument/plashki-i-plashkoderzhateli',
    into: 'nabory-instrumentov-i-specinstrument/rezbonareznoi-instrument',
    why: '9 — метчики, плашки, восстановление резьбы',
  },
  {
    from: 'ruchnoi-instrument/metalloobrabatyvayushchii-instrument/nabory-metchikov-i-plashek',
    into: 'nabory-instrumentov-i-specinstrument/rezbonareznoi-instrument',
    why: '4 — метчики, плашки, восстановление резьбы',
  },
  {
    from: 'ruchnoi-instrument/metalloobrabatyvayushchii-instrument',
    into: 'nabory-instrumentov-i-specinstrument/rezbonareznoi-instrument',
    why: '31 — метчики, плашки, восстановление резьбы',
  },
  {
    from: 'ruchnoi-instrument/metchiki-plashki',
    into: 'nabory-instrumentov-i-specinstrument/rezbonareznoi-instrument',
    why: '6 — метчики, плашки, восстановление резьбы',
  },
  {
    from: 'ruchnoi-instrument/slesarno-stolyarnyi-instrument/nabory-sety-dlya-telezhek-i-yashchikov',
    into: 'nabory-instrumentov-i-specinstrument/instrumenty-dlya-instrumentalnyh-telezhek',
    why: '79 ложементов для тележек — к 359 таким же',
  },

  // Measuring: the specialist root's calipers, micrometers and gauges go to
  // the measuring department; rulers, levels and tape measures fold into the
  // ones it has.
  {
    from: 'nabory-instrumentov-i-specinstrument/instrument-dlya-lineino-uglovyh-izmerenii/ruletki',
    into: 'izmeritelnyi-instrument/ruletki-mernye-lenty',
    why: '50 рулеток — к рулеткам отдела',
  },
  {
    from: 'nabory-instrumentov-i-specinstrument/instrument-dlya-lineino-uglovyh-izmerenii/urovni',
    into: 'izmeritelnyi-instrument/urovni',
    why: '28 уровней — к уровням отдела',
  },
  {
    from: 'nabory-instrumentov-i-specinstrument/instrument-dlya-lineino-uglovyh-izmerenii/lineiki',
    into: 'izmeritelnyi-instrument/lineiki',
    why: '10 линеек — к линейкам отдела',
  },
  {
    from: 'nabory-instrumentov-i-specinstrument/instrument-dlya-lineino-uglovyh-izmerenii/dalnomery',
    into: 'izmeritelnyi-instrument/dalnomery',
    why: '4 дальномеров',
  },
  {
    from: 'ruchnoi-instrument/izmeritelnyi/ruletki',
    into: 'izmeritelnyi-instrument/ruletki-mernye-lenty',
    why: '26 рулеток — к рулеткам отдела',
  },
  {
    from: 'ruchnoi-instrument/izmeritelnyi/lineiki',
    into: 'izmeritelnyi-instrument/lineiki',
    why: '7 линеек — к линейкам отдела',
  },
  {
    from: 'ruchnoi-instrument/izmeritelnyi/dalnomery-urovni',
    into: 'izmeritelnyi-instrument/urovni',
    why: '6 дальномеров и уровней — к уровням',
  },
  {
    from: 'ruchnoi-instrument/izmeritelnyi/areometry',
    into: 'nabory-instrumentov-i-specinstrument/areometry',
    why: '21 ареометров к 29',
  },
  {
    from: 'ruchnoi-instrument/izmeritelnyi',
    into: 'izmeritelnyi-instrument',
    why: 'остаток (щупы, толщиномеры, термометры) — в измерительный отдел',
  },
  {
    from: 'nabory-instrumentov-i-specinstrument/instrument-dlya-lineino-uglovyh-izmerenii',
    into: 'izmeritelnyi-instrument',
    why: '526 штангенциркулей, индикаторов, нутромеров — в измерительный отдел',
    asChild: true,
  },
  {
    from: 'nabory-instrumentov-i-specinstrument/mikrometry',
    into: 'izmeritelnyi-instrument',
    why: '350 микрометров — в измерительный отдел',
    asChild: true,
  },

  // Whole generic sections re-homed under «Ручной инструмент» — last, after
  // their twins were folded in. URLs, subsections and texts stay.
  {
    from: 'nabory-instrumentov-i-specinstrument/klyuchi',
    into: 'ruchnoi-instrument',
    why: 'общий ручной инструмент, не набор и не специнструмент',
    asChild: true,
  },
  {
    from: 'nabory-instrumentov-i-specinstrument/torcevye-golovki',
    into: 'ruchnoi-instrument',
    why: 'общий ручной инструмент, не набор и не специнструмент',
    asChild: true,
  },
  {
    from: 'nabory-instrumentov-i-specinstrument/otvertki',
    into: 'ruchnoi-instrument',
    why: 'общий ручной инструмент, не набор и не специнструмент',
    asChild: true,
  },
  {
    from: 'nabory-instrumentov-i-specinstrument/torcevye-nasadki-i-vstavki-bity',
    into: 'ruchnoi-instrument',
    why: 'общий ручной инструмент, не набор и не специнструмент',
    asChild: true,
  },
  {
    from: 'nabory-instrumentov-i-specinstrument/treshchotki',
    into: 'ruchnoi-instrument',
    why: 'общий ручной инструмент, не набор и не специнструмент',
    asChild: true,
  },
  {
    from: 'nabory-instrumentov-i-specinstrument/vorotki',
    into: 'ruchnoi-instrument',
    why: 'общий ручной инструмент, не набор и не специнструмент',
    asChild: true,
  },
  {
    from: 'nabory-instrumentov-i-specinstrument/udliniteli-dlya-treshchotok-i-golovok',
    into: 'ruchnoi-instrument',
    why: 'общий ручной инструмент, не набор и не специнструмент',
    asChild: true,
  },
  {
    from: 'nabory-instrumentov-i-specinstrument/perehodniki',
    into: 'ruchnoi-instrument',
    why: 'общий ручной инструмент, не набор и не специнструмент',
    asChild: true,
  },
  {
    from: 'nabory-instrumentov-i-specinstrument/sharniry-kardannye-dlya-udarnogo-instrumenta',
    into: 'ruchnoi-instrument',
    why: 'общий ручной инструмент, не набор и не специнструмент',
    asChild: true,
  },
  {
    from: 'nabory-instrumentov-i-specinstrument/dinamometricheskie-klyuchi',
    into: 'ruchnoi-instrument',
    why: 'общий ручной инструмент, не набор и не специнструмент',
    asChild: true,
  },
  {
    from: 'nabory-instrumentov-i-specinstrument/sharnirno-gubcevyi-instrument',
    into: 'ruchnoi-instrument',
    why: 'общий ручной инструмент, не набор и не специнструмент',
    asChild: true,
  },
  {
    from: 'nabory-instrumentov-i-specinstrument/rezbonareznoi-instrument',
    into: 'ruchnoi-instrument',
    why: 'общий ручной инструмент, не набор и не специнструмент',
    asChild: true,
  },

  // Rules of 2026-12-04/05 whose keys never matched (the section is still
  // there under another chain).
  {
    from: 'nabory-instrumentov-i-specinstrument/universalnoe-primenenie/semniki-gidravlicheskie',
    into: 'nabory-instrumentov-i-specinstrument/semniki/semniki-gidravlicheskie',
    why: '52 гидравлических съёмника к 32',
  },
  {
    from: 'nabory-instrumentov-i-specinstrument/universalnoe-primenenie/semniki',
    into: 'nabory-instrumentov-i-specinstrument/semniki',
    why: '416 съёмников к 2039',
  },
  {
    from: 'pnevmaticheskii-instrument/instrument/produvochnye-pistolety',
    into: 'pnevmaticheskii-instrument/produvochnye-pistolety',
    why: '40 продувочных пистолетов к 129',
  },
  {
    from: 'pnevmaticheskii-instrument/osnastka/fitingi',
    into: 'pnevmaticheskii-instrument/pnevmoosnastka/fitingi',
    why: '12 фитингов к 987 пневмофитингам',
  },
  {
    from: 'elektroinstrument/obrabotka-betona/perforatory',
    into: 'elektroinstrument/perforatory',
    why: '27 перфораторов к 127',
  },

  // Screwdrivers, 2026-12-14 (owner: «делай»). ~400 screwdrivers sat in
  // eight sections; the page Google showed for «шуруповерт» held 24 of them,
  // at position 48–62 (Search Console 14.11–11.12). «Электроинструмент /
  // Шуруповерты» becomes the one department: the exact name and a clean URL.
  // The twins and the two mixed sections are merged in (their plain drills
  // are sent on by `products/machine-routes.ts`), the kinds move under it as
  // subsections and keep their URLs. Pneumatic screwdrivers, spare parts,
  // bits and the cordless platform lines are left where they are.
  {
    from: 'elektroinstrument/obshchestroitelnyi-instrument/dreli/shurupoverty',
    into: 'elektroinstrument/shurupoverty',
    why: '10 шуруповёртов MAKITA — тот же раздел под «Дрелями»',
  },
  {
    from: 'elektroinstrument/elektricheskie-dreli-shurupoverty',
    into: 'elektroinstrument/shurupoverty',
    why: '100 товаров: 85 дрелей-шуруповёртов и шуруповёртов, 10 дрелей уходят в «Дрели» по названию',
  },
  {
    from: 'elektroinstrument/shurupoverty-elektrootvertki',
    into: 'elektroinstrument/shurupoverty',
    why: '60 товаров: 58 дрелей-шуруповёртов и шуруповёртов, 2 электроотвёртки',
  },
  {
    from: 'elektroinstrument/obshchestroitelnyi-instrument/dreli/dreli-shurupoverty',
    into: 'elektroinstrument/shurupoverty',
    why: '12 сетевых дрелей-шуруповёртов — подразделом «Шуруповертов»',
    asChild: true,
  },
  {
    from: 'elektroinstrument/akkumulyatornaya-tehnika/akkumulyatornye-dreli-shurupoverty',
    into: 'elektroinstrument/shurupoverty',
    why: '95 аккумуляторных дрелей-шуруповёртов — подразделом',
    asChild: true,
  },
  {
    from: 'elektroinstrument/akkumulyatornaya-tehnika/akkumulyatornye-shurupoverty',
    into: 'elektroinstrument/shurupoverty',
    why: '39 аккумуляторных шуруповёртов — подразделом',
    asChild: true,
  },
  {
    from: 'elektroinstrument/akkumulyatornaya-tehnika/akkumulyatornye-udarnye-dreli-shurupoverty',
    into: 'elektroinstrument/shurupoverty',
    why: '33 ударные дрели-шуруповёрта — подразделом',
    asChild: true,
  },
  {
    from: 'elektroinstrument/akkumulyatornaya-tehnika/akkumulyatornye-lentochnye-shurupoverty',
    into: 'elektroinstrument/shurupoverty',
    why: 'ленточный шуруповёрт — подразделом (адрес с показами)',
    asChild: true,
  },
  {
    from: 'elektroinstrument/vintoverty',
    into: 'elektroinstrument/shurupoverty',
    why: '59 винтовёртов — подразделом, под запрос «импакт»',
    asChild: true,
  },

  // Metal drills, angle grinders and impact wrenches, 2026-12-14 (owner:
  // «давай свёрла плюс УШМ и гайковёрты»), the same way as the screwdrivers:
  // one department per kind (`seo/obedinenie-razdelov-2026-12-14.md`, part 2).
  //
  // ~1 200 metal drills sat in 11 sections — «сверло по металлу» is
  // 135 936 a month in Wordstat, and our page for it stood at 33. They
  // gather in the advertised «Оснастка»: the spiral and stepped sections
  // move under «Сверла по металлу» with their URLs (articles show products
  // of both by slug), the hand-tool «Сверла, фрезы» (315 metal drills and
  // 39 stepped) is merged in; concrete and wood drills, reamers and
  // extractor sets are sent on by name (`products/accessory-routes.ts`,
  // `metalDrillRouteFor`).
  {
    from: 'nabory-instrumentov-i-specinstrument/rezhushchii-instrument/sverla-spiralnye-po-metallu',
    into: 'osnastka-k-elektroinstrumentu/sverlenie/sverla-po-metallu',
    why: '569 спиральных свёрл по металлу — подразделом «Свёрл по металлу», адрес остаётся (на него ссылаются статьи)',
    asChild: true,
  },
  {
    from: 'nabory-instrumentov-i-specinstrument/rezhushchii-instrument/sverla-stupenchatye',
    into: 'osnastka-k-elektroinstrumentu/sverlenie/sverla-po-metallu',
    why: '19 ступенчатых свёрл — подразделом «Свёрл по металлу»',
    asChild: true,
  },
  {
    from: 'ruchnoi-instrument/metalloobrabotka/sverla-frezy',
    into: 'osnastka-k-elektroinstrumentu/sverlenie/sverla-po-metallu',
    why: '369 товаров: 315 свёрл по металлу и 39 ступенчатых, фрез нет',
  },

  // Angle grinders: 275 in seven sections, two general and two cordless
  // twins. The survivor carries «болгарки» in its name and sits right under
  // «Электроинструмент»; the other one brings its one- and two-handed
  // subsections. The cordless twins fold into the shorter «Аккумуляторные
  // УШМ» (the one with impressions), which becomes a subsection.
  {
    from: 'elektroinstrument/obshchestroitelnyi-instrument/ugloshlifmashiny',
    into: 'elektroinstrument/uglovye-shlifmashiny-bolgarki',
    why: '96 УШМ с подразделами одноручных и двуручных к 86 в «Угловых шлифмашинах (болгарках)»',
  },
  {
    from: 'elektroinstrument/akkumulyatornaya-tehnika/akkumulyatornye-ugloshlifmashiny',
    into: 'elektroinstrument/akkumulyatornye-ushm',
    why: '50 аккумуляторных УШМ к 28 — один вид под двумя названиями',
  },
  {
    from: 'elektroinstrument/akkumulyatornye-ushm',
    into: 'elektroinstrument/uglovye-shlifmashiny-bolgarki',
    why: 'аккумуляторные УШМ — подразделом «Угловых шлифмашин»',
    asChild: true,
  },

  // Impact wrenches: 294 in seven sections.
  {
    from: 'elektroinstrument/obshchestroitelnyi-instrument/gaikoverty',
    into: 'elektroinstrument/gaikoverty',
    why: '7 сетевых гайковёртов — тот же раздел под «Общестроительным инструментом»',
  },
  {
    from: 'elektroinstrument/akkumulyatornaya-tehnika/akkumulyatornye-gaikoverty',
    into: 'elektroinstrument/gaikoverty',
    why: '79 аккумуляторных гайковёртов — подразделом «Гайковертов»',
    asChild: true,
  },
  {
    from: 'elektroinstrument/gaikoverty-akkumulyatornye-udarnye',
    into: 'elektroinstrument/gaikoverty',
    why: '94 ударных аккумуляторных — подразделом «Гайковертов»',
    asChild: true,
  },

  // Left over from folding «Измерительные приборы и инструменты» into
  // «Измерительный инструмент» the same night: the same kinds named twice.
  {
    from: 'izmeritelnyi-instrument/lazernye-niveliry',
    into: 'izmeritelnyi-instrument/niveliry-lazernye-i-postroiteli-ploskostei',
    why: '8 лазерных нивелиров к 16 — один вид под двумя названиями',
  },
  {
    from: 'izmeritelnyi-instrument/lazernye-dalnomery',
    into: 'izmeritelnyi-instrument/dalnomery',
    why: '4 лазерных дальномера к 14 дальномерам',
  },
  {
    from: 'izmeritelnyi-instrument/uglomery',
    into: 'izmeritelnyi-instrument/uglomery-lineiki-stroitelnye',
    why: '7 угломеров к 21 в «Угломеры, линейки строительные»',
  },
  {
    from: 'izmeritelnyi-instrument/urovni-ruchnye-uklonomery',
    into: 'izmeritelnyi-instrument/urovni',
    why: '31 ручной уровень к 145 уровням',
  },

  // Pipe cutters in three places, 30 together.
  {
    from: 'ruchnoi-instrument/truborezy',
    into: 'ruchnoi-instrument/metalloobrabotka/truborezy',
    why: '8 труборезов к 13 в «Металлообработке»',
  },
  {
    from: 'nabory-instrumentov-i-specinstrument/truborezy',
    into: 'ruchnoi-instrument/metalloobrabotka/truborezy',
    why: '9 труборезов — туда же, это не специнструмент',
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
  // A merge target that is merged on again is a chain; a merge target that is
  // then *moved* is the normal order (fold the twin in, then re-home the
  // survivor), so moves are left out of this check.
  const targets = new Set(
    merges.filter((merge) => !merge.asChild).map((merge) => merge.into),
  );
  const seen = new Set<string>();

  for (const { from, into, asChild } of merges) {
    if (from === into) problems.push(`${from}: сливается сама в себя`);
    if (seen.has(from)) problems.push(`${from}: правило повторяется`);
    seen.add(from);
    if (!asChild && targets.has(from)) {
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
