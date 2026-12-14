(() => {
  // ===== Список запросов (можно править) =====
  const KEYWORDS =  [
    'сверло по металлу',
    'как выбрать сверло по металлу',
    'сверло по нержавейке',
    'сверло hss co',

    'бур для перфоратора',
    'sds plus sds max отличие',
    'как выбрать бур для перфоратора',
    'чем бур отличается от сверла',

    'влагоотделитель для компрессора',
    'блок подготовки воздуха',
    'лубрикатор для пневмоинструмента',
    'фильтр для компрессора для покраски',

    'коронка для подрозетников',
    'коронка для подрозетников 68 или 72',
    'алмазная коронка по бетону 68 мм',
    'какую коронку выбрать для подрозетников',

    'биты для шуруповерта',
    'ph pz отличие',
    'как выбрать биты для шуруповерта',
    'ударные биты отличие',

    'диск для болгарки по металлу',
    'отрезной диск по металлу 125',
    'какой толщины отрезной диск выбрать',
    'отрезной и зачистной диск разница',

    'ударные головки для гайковерта',
    'чем отличаются ударные головки от обычных',
    'какие головки выбрать для гайковерта',
    'торцевые головки 6 и 12 граней',

    'гидравлический пресс для автосервиса',
    'как выбрать гидравлический пресс',
    'гидравлический пресс 20 тонн',
    'пресс для сайлентблоков'
  ]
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