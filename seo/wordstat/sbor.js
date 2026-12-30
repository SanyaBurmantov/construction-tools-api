// Сбор спроса из Вордстата. Как запустить:
// 1. wordstat.yandex.ru, вкладка «Топ запросов». Регион — «Беларусь» (снять «Все регионы»), устройства — все.
// 2. F12 → Console, вставить весь файл, Enter. 3. Найти на странице любое слово: дальше скрипт идёт сам.
// Капча: решить её и набрать WS_CONTINUE(). Собранное до остановки сохраняет WS_SAVE().
(() => {
  // ===== Список запросов (можно править) =====
  const KEYWORDS = [
    // Мастерская: экранный калибр
    'шаг резьбы', 'таблица резьб', 'как определить резьбу', 'как определить шаг резьбы',
    'как измерить резьбу', 'как определить размер болта', 'как измерить болт', 'диаметр болта',
    'размер болта и ключа', 'размеры ключей и болтов', 'размер под ключ', 'ключ на болт м10',
    'болт м12 под какой ключ', 'резьбомер', 'резьбомер онлайн', 'калибр резьбовой',
    'дюймовая резьба таблица', 'резьба unc', 'метрическая резьба', 'линейка онлайн',
    'линейка на экране',

    // Мастерская: измерительный тренажёр
    'штангенциркуль', 'как пользоваться штангенциркулем', 'показания штангенциркуля', 'штангенциркуль онлайн',
    'тренажер штангенциркуль', 'шкала нониуса', 'цена деления штангенциркуля', 'микрометр',
    'как пользоваться микрометром', 'показания микрометра', 'микрометр онлайн', 'измерительный инструмент',
    'лабораторная работа штангенциркуль', 'поверка штангенциркуля', 'нутромер', 'индикатор часового типа',

    // Мастерская: расчёты
    'сверло под резьбу', 'сверло под резьбу м10', 'таблица сверл под резьбу', 'отверстие под резьбу калькулятор',
    'режимы резания', 'калькулятор режимов резания', 'скорость резания формула', 'обороты сверла по металлу',
    'расчет оборотов шпинделя', 'вес болта', 'вес крепежа калькулятор', 'калькулятор веса болтов',
    'вес метра шпильки', 'момент затяжки болтов',

    // Мастерская: деление и посадки
    'делительная головка', 'расчет делительной головки', 'удг расчет деления', 'диск делительной головки',
    'дифференциальное деление', 'деление окружности на равные части', 'разметка трубы', 'допуски и посадки',
    'таблица допусков и посадок', 'посадка h7', 'калькулятор допусков и посадок', 'посадка подшипника на вал',
    'нагрев подшипника',

    // Что написано на детали: маркировки
    'маркировка болтов', 'класс прочности болтов', 'болт 8.8 что значит', 'маркировка гаек',
    'нержавейка а2 а4', 'маркировка сверл', 'маркировка пластин', 'расшифровка токарных пластин',
    'маркировка державок', 'маркировка отрезных кругов', 'маркировка шлифовальных кругов', 'расшифровка подшипника',
    'конус морзе размеры', 'bt40',

    // Подбор замен и пар
    'аналог гост din', 'din 933 аналог гост', 'din 934 гост', 'din 125 гост',
    'din 912 гост', 'гост 7798 din', 'аналоги пластин', 'cnmg 120408 аналог',
    'аналог sandvik', 'аналог iscar', 'аналог hoffmann', 'какая гайка к болту 8.8',
    'таблица соответствия гост din iso',

    // Справочник цеха: станки и компрессоры
    '16к20', '16к20 патрон', '16к20 конус шпинделя', '16к20 резцы',
    '1к62', '6р82', '2н135', 'оснастка для токарного станка',
    'оснастка для фрезерного станка', 'подбор компрессора', 'расчет компрессора по расходу воздуха', 'расход воздуха пневмоинструмента',
    'компрессор для пневмогайковерта',

    // Заявка и КП
    'заявка на инструмент', 'заявка на закупку инструмента', 'образец заявки на материалы', 'коммерческое предложение на инструмент',
    'спецификация на инструмент', 'подбор инструмента по списку', 'поставщик инструмента для предприятий',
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
    a.download = 'wordstat-masterskaya.tsv';
    document.body.appendChild(a); a.click(); a.remove();
    log(`Готово: ${all.length} строк, файл wordstat-masterskaya.tsv скачан.`);
    (navigator.clipboard ? navigator.clipboard.writeText(tsv) : Promise.reject())
      .then(() => log('Результат скопирован в буфер обмена.'))
      .catch(() => log('Чтобы скопировать в буфер, наберите в консоли: copy(WS_RESULT)'));
  }

  window.WS_SAVE = save;
  log('Скрипт запущен. Теперь вручную найдите на странице любое слово (например «чага»), остальное он сделает сам.');
})();