// Сбор спроса из Вордстата. Как запустить:
// 1. wordstat.yandex.ru, вкладка «Топ запросов». Регион — «Беларусь» (снять «Все регионы»), устройства — все.
// 2. F12 → Console, вставить весь файл, Enter. 3. Найти на странице любое слово: дальше скрипт идёт сам.
// Капча: решить её и набрать WS_CONTINUE(). Собранное до остановки сохраняет WS_SAVE().
(() => {
  // ===== Список запросов (можно править) =====
  const KEYWORDS = [
    // Бренды целиком: что с ними ищут
    'king tony', 'toptul', 'jonnesway', 'licota',
    'ombra', 'мастак', 'thorvik', 'jtc',
    'workpro', 'tolsen', 'nordberg', 'россвик',
    'jeta pro', 'русский мастер', 'devilbiss', 'anest iwata',
    'sagola', 'hyvst', 'wagner краскопульт', 'graco',
    'gepard инструмент', 'startul', 'wortex', 'milwaukee инструмент',
    'bosch инструмент', 'makita', 'mighty seven', 'sumake',
    'chicago pneumatic', 'gav пневматика', 'mirka', 'rupes',
    'menzerna', 'norton круги', 'piusi', 'samoa смазка',
    'petropump', 'launch сканер', 'tip top', 'верстакофф',
    'практик металлическая мебель', 'сапфир ванна', 'volat инструмент', 'starfix',
    'jasic', 'solaris сварка', 'jazzway', 'tdm electric',
    'sola уровень', 'cemo', 'helvi', 'scangrip',
    'dynabrade', 'русский мастер краскопульт', 'луга абразив', 'eco инструмент',
    'bull инструмент', 'dgm инструмент',

    // Посадочные «раздел × бренд»: по запросу на пару
    'пресс гидравлический россвик', 'пресс гидравлический ombra', 'пресс гидравлический станкоимпорт', 'гидравлическая тележка nordberg',
    'гидравлическая тележка shtapler', 'автосканер launch', 'вытяжка выхлопных газов atis', 'подставки под машину nordberg',
    'индукционный нагреватель albatros', 'пескоструй nordberg', 'кантователь двигателя nordberg', 'рулетка milwaukee',
    'рулетка volat', 'рулетка workpro', 'уровень milwaukee', 'уровень sola',
    'уровень asimeto', 'компрессор rossvik', 'компрессор garage', 'хомут червячный starfix',
    'тележка инструментальная jtc', 'тележка инструментальная nordberg', 'тележка инструментальная toptul', 'тележка инструментальная ferrum',
    'верстак практик', 'верстак металл завод', 'верстак ombra', 'тумба инструментальная kronvuz',
    'мебель для мастерской kronvuz', 'шкаф для одежды металлический практик', 'шкаф для одежды металлический верстакофф', 'стол слесарный верстакофф',
    'антистатический стол верстакофф', 'шкаф архивный практик', 'ящик инструментальный king tony', 'ультразвуковая ванна сапфир',
    'ультразвуковая ванна nordberg', 'ультразвуковая ванна ода сервис', 'пылесос для химчистки nordberg', 'набор инструментов king tony',
    'набор инструментов арсенал', 'набор инструментов thorvik', 'набор инструментов мастак', 'набор инструментов ombra',
    'набор инструментов jtc', 'специальные головки мастак', 'специальные головки king tony', 'съемник шаровых jtc',
    'съемник шаровых мастак', 'съемник шаровых king tony', 'съемник масляного фильтра king tony', 'съемник масляного фильтра licota',
    'съемник масляного фильтра jonnesway', 'инструмент для тормозов мастак', 'инструмент для тормозов thorvik', 'съемник подшипников king tony',
    'съемник подшипников licota', 'съемник стопорных колец jonnesway', 'съемник стопорных колец jtc', 'съемник ступицы jtc',
    'съемник форсунок licota', 'компрессометр licota', 'усилитель крутящего момента jtc', 'мультипликатор крутящего момента garwin',
    'стяжка пружин licota', 'стяжка пружин мастак', 'напильник jtc', 'инструмент для грм jonnesway',
    'набор клейм jtc', 'клещи обжимные king tony', 'нож строительный workpro', 'набор инструментов isma',
    'нагнетатель смазки samoa', 'нагнетатель смазки petropump', 'нагнетатель смазки nordberg', 'шприц для смазки nordberg',
    'шприц для смазки petropump', 'шприц для смазки мастак', 'установка для сбора масла nordberg', 'установка для слива масла samoa',
    'насос для масла piusi', 'насос для масла samoa', 'емкость для топлива cemo', 'емкость для топлива petropump',
    'быстросъем для кондиционера nordberg', 'установка для заправки кондиционеров nordberg', 'рихтовочный инструмент nordberg', 'стапель autostapel',
    'стапель siver', 'краскопульт jeta pro', 'краскопульт русский мастер', 'краскопульт devilbiss',
    'краскопульт nordberg', 'краскопульт anest iwata', 'краскопульт sagola', 'окрасочный аппарат schtaer',
    'окрасочный аппарат yokiji', 'окрасочный аппарат hyvst', 'окрасочный аппарат wagner', 'окрасочный аппарат graco',
    'перчатки jeta pro', 'комбинезон малярный jeta pro', 'малярная лента jeta pro', 'краска maston',
    'биты toptul', 'биты startul', 'сверла krino', 'патрон сверлильный milwaukee',
    'фрезы по дереву wortex', 'фрезы по дереву startul', 'насадки для реноватора bosch', 'насадки для реноватора wortex',
    'насадки для мультитула milwaukee', 'круг лепестковый gepard', 'круг лепестковый volat', 'бур sds max makita',
    'бур sds max gepard', 'шлифлента gepard', 'ударные головки milwaukee', 'головки bosch',
    'головки makita', 'шлифкруги volat', 'шлифкруги bosch', 'сверло по дереву milwaukee',
    'коронка makita', 'алмазная коронка bosch', 'алмазная коронка trio diamond', 'пилки для лобзика gepard',
    'алмазный круг 125 bosch', 'алмазный круг 125 trio diamond', 'биметаллическая коронка bosch', 'биметаллическая коронка toptul',
    'черепашки алмазные gepard', 'щетка проволочная gepard', 'зубило sds milwaukee', 'сверло по плитке gepard',
    'сверло по плитке makita', 'отрезной круг 125 startul', 'набор оснастки makita', 'набор оснастки bosch',
    'набор бит bosch', 'пильный диск 190 bosch', 'пильный диск 190 makita', 'бур крестовой gepard',
    'отрезной круг 230 луга', 'пилки по металлу bosch', 'сверло по бетону bosch', 'сверло по бетону makita',
    'бур sds plus volat', 'пика для перфоратора makita', 'пика для перфоратора bosch', 'пневмофитинг jtc',
    'пневмофитинг licota', 'пневмогайковерт licota', 'пневмогайковерт jtc', 'пневмогайковерт sumake',
    'пневмогайковерт rossvik', 'пневмогайковерт jonnesway', 'шланг воздушный gav', 'шланг для компрессора garage',
    'пневмодрель chicago pneumatic', 'пневмотрещотка mighty seven', 'пневмотрещотка nordberg', 'пневмомолоток chicago pneumatic',
    'пневмомолоток nordberg', 'пневмомашинка зачистная mighty seven', 'пистолет для подкачки шин nordberg', 'скобы для степлера starfix',
    'домкрат бутылочный nordberg', 'домкрат бутылочный rossvik', 'домкрат бутылочный jcb', 'домкрат подкатной scheppach',
    'двухстоечный подъемник atis', 'двухстоечный подъемник launch', 'четырехстоечный подъемник nordberg', 'ножничный подъемник nordberg',
    'канавный подъемник nordberg', 'шлифмашинка dynabrade', 'пневмошлифмашинка mighty seven', 'подошва mirka',
    'подошва rupes', 'полировальная паста menzerna', 'полировальная паста rupes', 'шлифовальная лента mirka',
    'шлифовальный круг norton', 'пылесос rupes', 'пуско зарядное устройство helvi', 'клей tip top',
    'клей для шиномонтажа rossvik', 'грузики балансировочные dr reifen', 'ключ комбинированный ombra', 'ключ комбинированный tolsen',
    'ключ с трещоткой мастак', 'ключ с трещоткой thorvik', 'ключ торцевой jonnesway', 'ключ разрезной jonnesway',
    'ключ разрезной king tony', 'ключ накидной licota', 'отвертка ombra', 'ключ шестигранный ombra',
    'ключ шестигранный licota', 'ключ torx jtc', 'ключ torx thorvik', 'динамометрический ключ jtc',
    'динамометрический ключ licota', 'ключ трубный toptul', 'ключ трубный startul', 'пассатижи king tony',
    'пассатижи startul', 'пассатижи toptul', 'бокорезы king tony', 'бокорезы jonnesway',
    'ключ разводной jonnesway', 'ключ разводной toptul', 'молоток workpro', 'клещи workpro',
    'отвертка крестовая toptul', 'отвертка шлицевая toptul', 'тиски слесарные nordberg', 'тиски слесарные ombra',
    'струбцина jonnesway', 'топор startul', 'набор отверток toptul', 'ключ баллонный king tony',
    'ножовка workpro', 'цепь для бензопилы eco', 'насосная станция eco', 'кусторез makita',
    'культиватор asilak', 'культиватор fermer', 'опрыскиватель startul', 'газонокосилка wortex',
    'газонокосилка электрическая makita', 'триммер makita', 'воздуходувка makita', 'мотокоса eco',
    'сварочный аппарат jasic', 'полуавтомат сварочный solaris', 'респиратор рк алина', 'респиратор jeta safety',
    'респиратор исток', 'очки защитные jeta safety', 'перчатки азри', 'краска в баллончике solide',
    'монтажная пена soudal', 'шиномонтажный станок rossvik', 'шиномонтажный станок hofmann', 'балансировочный станок сторм',
    'балансировочный станок nordberg', 'вулканизатор rossvik', 'вулканизатор сибек', 'гайковерт аккумуляторный thorvik',
    'болгарка 125 makita', 'болгарка 125 wortex', 'болгарка bull', 'шлифмашина milwaukee',
    'перфоратор pit', 'фрезер makita', 'фрезер wortex', 'циркулярная пила makita',
    'циркулярная пила wortex', 'лобзик makita', 'торцовочная пила makita', 'торцовочная пила wortex',
    'шуруповерт bull', 'сверлильный станок nordberg', 'дрель ударная makita', 'набор инструмента milwaukee',
    'фонарь king tony', 'фонарь scangrip', 'автоматический выключатель tdm', 'лампа светодиодная jazzway',
    'мультиметр icartool',
  ];
  const DELAY_MS = 2500; // пауза между запросами, чтобы не словить капчу

  const log = (...a) => console.log('%c[WS]', 'color:#0a0;font-weight:bold', ...a);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const S_KEYS = ['text', 'phrase', 'query', 'name', 'title', 'word'];
  const N_KEYS = ['value', 'count', 'shows', 'number', 'absoluteValue', 'total'];
  const isNum = (v) => typeof v === 'number' || (typeof v === 'string' && /^\d[\d\s]*$/.test(v));
  const isStr = (v) => typeof v === 'string' && /[a-zа-яё]/i.test(v);
  let captured = null, running = false, all = [];

  // Ищет в ответе списки вида [{фраза, число}, ...]
  function findRows(obj, path = '', out = []) {
    if (Array.isArray(obj)) {
      const rows = obj.map((it) => {
        if (!it || typeof it !== 'object') return null;
        const sk = S_KEYS.find((k) => isStr(it[k])) ?? Object.keys(it).find((k) => isStr(it[k]));
        const nk = N_KEYS.find((k) => isNum(it[k])) ?? Object.keys(it).find((k) => isNum(it[k]));
        return sk && nk ? { phrase: it[sk], count: Number(String(it[nk]).replace(/\s/g, '')) } : null;
      });
      if (rows.length && rows.every(Boolean)) {
        const section = path.split('.').filter((p) => p && !/^\d+$/.test(p)).pop() || 'list';
        rows.forEach((r) => out.push({ section, ...r }));
        return out;
      }
      obj.forEach((v, i) => findRows(v, path + '.' + i, out));
    } else if (obj && typeof obj === 'object') {
      for (const [k, v] of Object.entries(obj)) findRows(v, path + '.' + k, out);
    }
    return out;
  }

  const currentPhrase = () => {
    const el = [...document.querySelectorAll('input[type=text], input[type=search], input:not([type]), textarea')]
      .find((e) => e.value && e.value.trim());
    return el ? el.value.trim() : null;
  };

  // Подставляет новую фразу в пойманный запрос (в URL и/или тело)
  function makeRequest(kw) {
    const p = captured.phrase;
    const enc = (s) => encodeURIComponent(s);
    const variants = [[p, kw], [enc(p), enc(kw)], [enc(p).replace(/%20/g, '+'), enc(kw).replace(/%20/g, '+')]];
    let url = captured.url, body = captured.body, hit = false;
    for (const [a, b] of variants) {
      if (body && body.includes(a)) { body = body.split(a).join(b); hit = true; }
      if (url.includes(a)) { url = url.split(a).join(b); hit = true; }
    }
    return hit ? { url, body } : null;
  }

  function tryCapture(req, json) {
    if (captured || running || !findRows(json).length) return;
    const phrase = currentPhrase();
    if (!phrase) return;
    captured = { ...req, phrase };
    if (!makeRequest('тест')) {
      log('Нашёл запрос с данными, но фразы в нём нет. Скопируйте это сообщение Claude:', JSON.stringify(req));
      captured = null;
      return;
    }
    log('Запрос пойман:', req.method, req.url, '— поехали');
    // Регион уходит в том же запросе, поэтому все ключи посчитаются по нему же. 149 — Беларусь в Яндексе.
    if (/(^|\D)149(\D|$)/.test(req.url + ' ' + (req.body || ''))) log('Регион: Беларусь.');
    else console.warn('[WS] Похоже, регион НЕ Беларусь. Обновите страницу, выберите «Беларусь» и вставьте скрипт снова. Запрос:', req.url, req.body);
    run(0);
  }

  // Перехват fetch
  const origFetch = window.fetch;
  window.fetch = async function (input, init = {}) {
    const res = await origFetch.call(this, input, init);
    if (!captured && !running) {
      try {
        const url = typeof input === 'string' ? input : input.url;
        const method = (init.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
        const headers = {};
        new Headers(init.headers || (input instanceof Request ? input.headers : {})).forEach((v, k) => (headers[k] = v));
        const body = typeof init.body === 'string' ? init.body : null;
        tryCapture({ url, method, headers, body }, await res.clone().json());
      } catch (e) {}
    }
    return res;
  };

  // Перехват XHR
  const XP = XMLHttpRequest.prototype, XO = XP.open, XS = XP.send, XH = XP.setRequestHeader;
  XP.open = function (m, u) { this._ws = { method: String(m).toUpperCase(), url: String(u), headers: {} }; return XO.apply(this, arguments); };
  XP.setRequestHeader = function (k, v) { if (this._ws) this._ws.headers[k] = v; return XH.apply(this, arguments); };
  XP.send = function (b) {
    if (this._ws) {
      this._ws.body = typeof b === 'string' ? b : null;
      this.addEventListener('load', () => { try { tryCapture(this._ws, JSON.parse(this.responseText)); } catch (e) {} });
    }
    return XS.apply(this, arguments);
  };

  async function run(start) {
    running = true;
    for (let i = start; i < KEYWORDS.length; i++) {
      const kw = KEYWORDS[i];
      const r = makeRequest(kw);
      try {
        const res = await origFetch(r.url, {
          method: captured.method,
          headers: captured.headers,
          body: captured.method === 'GET' ? undefined : r.body,
          credentials: 'include',
        });
        const text = await res.text();
        let json;
        try { json = JSON.parse(text); } catch (e) { throw new Error('ответ не JSON (капча?), HTTP ' + res.status); }
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const rows = findRows(json);
        rows.forEach((x) => all.push([kw, x.section, x.phrase, x.count]));
        log(`${i + 1}/${KEYWORDS.length} «${kw}»: ${rows.length} строк`);
      } catch (e) {
        log(`Остановился на «${kw}»: ${e.message}. Обновлять страницу НЕ надо: решите капчу, если есть, и наберите WS_CONTINUE(). Сохранить собранное: WS_SAVE()`);
        window.WS_CONTINUE = () => run(i);
        window.WS_RESULT = toTsv();
        return;
      }
      if (i < KEYWORDS.length - 1) await sleep(DELAY_MS + Math.random() * 1000);
    }
    save();
  }

  const toTsv = () => ['Ключ\tРаздел\tФраза\tЧастота', ...all.map((r) => r.join('\t'))].join('\n');

  function save() {
    const tsv = toTsv();
    window.WS_RESULT = tsv;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + tsv], { type: 'text/tab-separated-values' }));
    a.download = 'wordstat-posadochnye.tsv';
    document.body.appendChild(a); a.click(); a.remove();
    log(`Готово: ${all.length} строк, файл wordstat-posadochnye.tsv скачан.`);
    (navigator.clipboard ? navigator.clipboard.writeText(tsv) : Promise.reject())
      .then(() => log('Результат скопирован в буфер обмена.'))
      .catch(() => log('Чтобы скопировать в буфер, наберите в консоли: copy(WS_RESULT)'));
  }

  window.WS_SAVE = save;
  log('Скрипт запущен. Теперь вручную найдите на странице любое слово (например «чага»), остальное он сделает сам.');
})();