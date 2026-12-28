(() => {
  // ===== Список запросов (можно править) =====
  const KEYWORDS = [
    // Сверла
    'сверло корпусное', 'сверло со сменными пластинами', 'сверло твердосплавное', 'сверло с коническим хвостовиком',
    'сверло кобальтовое', 'сверло р6м5к5', 'сверло корончатое', 'сверло центровочное',
    'сверло левое', 'сверло длинное по металлу', 'сверло перовое', 'сверло под резьбу',

    // Резьба: метчики и плашки
    'метчик машинный', 'метчик ручной', 'метчик гаечный', 'метчик трубный',
    'метчик трапецеидальный', 'метчик левый', 'метчик винтовой', 'метчик бесстружечный',
    'метчик дюймовый', 'метчик м10', 'плашка м10', 'плашка трубная',
    'плашка дюймовая', 'плашкодержатель',

    // Фрезы, борфрезы, коронки
    'фреза концевая', 'фреза твердосплавная', 'фреза по алюминию', 'фреза отрезная',
    'фреза дисковая трехсторонняя', 'фреза торцевая', 'фреза шпоночная', 'фреза сферическая',
    'борфреза', 'коронка по металлу', 'коронка твердосплавная', 'зенковка',
    'развертка',

    // Токарка: пластины, державки, резцы
    'пластина твердосплавная', 'пластина токарная', 'пластина cnmg', 'пластина wnmg',
    'пластина tnmg', 'пластина ccmt', 'пластина apmt', 'пластина резьбовая',
    'пластина отрезная', 'расшифровка пластин', 'державка токарная', 'державка для пластин',
    'резец токарный', 'резец проходной', 'резец отрезной', 'резец расточной',
    'резец резьбовой', 'резец подрезной', 'вк8', 'т15к6',

    // Оснастка
    'станочная оснастка', 'цанга er', 'цанга er32', 'цанговый патрон',
    'патрон токарный', 'патрон 3 кулачковый', 'кулачки для токарного патрона', 'патрон сверлильный',
    'конус морзе', 'втулка переходная конус морзе', 'оправка для фрез', 'оправка bt40',
    'оправка sk40', 'оправка weldon', 'расточная головка', 'центр вращающийся',
    'тиски станочные', 'тиски лекальные', 'поворотный стол', 'делительная головка',

    // Общее и закупка
    'металлорежущий инструмент', 'инструмент для чпу', 'инструмент для токарного станка', 'режимы резания',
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
        const rows = findRows(json);
        rows.forEach((x) => all.push([kw, x.section, x.phrase, x.count]));
        log(`${i + 1}/${KEYWORDS.length} «${kw}»: ${rows.length} строк`);
      } catch (e) {
        log(`Остановился на «${kw}»: ${e.message}. Обновлять страницу НЕ надо: решите капчу, если есть, и наберите WS_CONTINUE()`);
        window.WS_CONTINUE = () => run(i);
        window.WS_RESULT = toTsv();
        return;
      }
      if (i < KEYWORDS.length - 1) await sleep(DELAY_MS + Math.random() * 1000);
    }
    finish();
  }

  const toTsv = () => ['Ключ\tРаздел\tФраза\tЧастота', ...all.map((r) => r.join('\t'))].join('\n');

  function finish() {
    const tsv = toTsv();
    window.WS_RESULT = tsv;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + tsv], { type: 'text/tab-separated-values' }));
    a.download = 'wordstat.tsv';
    document.body.appendChild(a); a.click(); a.remove();
    log(`Готово: ${all.length} строк, файл wordstat.tsv скачан.`);
    (navigator.clipboard ? navigator.clipboard.writeText(tsv) : Promise.reject())
      .then(() => log('Результат скопирован в буфер обмена.'))
      .catch(() => log('Чтобы скопировать в буфер, наберите в консоли: copy(WS_RESULT)'));
  }

  log('Скрипт запущен. Теперь вручную найдите на странице любое слово (например «чага»), остальное он сделает сам.');
})();