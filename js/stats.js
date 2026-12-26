// Журнал гри для батьків. Один і той самий файл у всіх іграх і в спільному меню (найновіший — romchyk-games/stats.js, розкладає tools/copy_stats.py).
// Усе лишається на цьому пристрої: жодних запитів у мережу. Ігри живуть на одній адресі,
// тож сховище спільне, і екран показує всі разом.
(function () {
  'use strict';
  const KEY = 'romchyk-stats', KEEP = 500, IDLE = 60, LAST = 8;
  // Назва, колір, де гра тримає рівень (ключ і поле).
  const GAMES = {
    'romchyk-tunnel': ['Копай тунель!', '#8d5524', 'rd2_progress', 'level'],
    'romchyk-crane': ['Кран-будівельник', '#f9a825', 'rc2_progress', 'level'], 'romchyk-train': ['Веселий потяг', '#8e24aa', 'rt2_progress', 'level'],
    'romchyk-road': ['Намалюй дорогу!', '#1e88e5', 'rb2_progress', 'level'], 'romchyk-game': ['Великі Перегони', '#e53935', 'romchyk2-level'],
    'romchyk-racing': ['Гонщик', '#fb8c00', 'rg2_progress', 'races'], 'romchyk-farm': ['Весела Ферма', '#43a047', 'rf2_progress', 'level']
  };
  const tag = document.currentScript && document.currentScript.getAttribute('data-game');
  const HUB = tag === 'menu';            // спільне меню лише показує, саме нічого не записує
  const game = tag || 'romchyk-road';
  const about = function (g) { return GAMES[g] || [g, '#78909c']; };
  // Скільки рівнів пройдено: зі збереження самої гри, тож видно й те, що зіграно до появи журналу.
  function done(g) {
    try {
      const v = localStorage.getItem(about(g)[2]), n = about(g)[3] ? JSON.parse(v)[about(g)[3]] : +v;
      return n > 0 && isFinite(n) ? Math.floor(n) : 0;
    } catch (e) { return 0; }
  }

  function load() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* немає або зіпсоване */ }
    d = d && typeof d === 'object' ? d : {};
    if (!Array.isArray(d.log)) d.log = [];           // [гра, коли відкрито, секунд гри, рівнів]
    ['days', 'learn', 'cars', 'first', 'right'].forEach(function (k) { if (!d[k] || typeof d[k] !== 'object') d[k] = {}; });
    if (!d.opens || typeof d.opens !== 'object') { // перша версія рахувала входи з журналу, а він обрізається
      d.opens = {};
      d.log.forEach(function (r) {
        d.opens[r[0]] = (d.opens[r[0]] || 0) + 1;
        const g = (d.days[dayKey(r[1])] || {})[r[0]];
        if (r[2] && g) g[2] = (g[2] || 0) + 1;
      });
    }
    return d;
  }
  // Щоразу читаємо свіже: гра може бути відкрита у двох вкладках.
  function change(fn) {
    const d = load();
    fn(d);
    if (d.log.length > KEEP) d.log.splice(0, d.log.length - KEEP);
    try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* приватний режим */ }
  }
  function dayKey(t) {
    const x = new Date(t), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return x.getFullYear() + '-' + p(x.getMonth() + 1) + '-' + p(x.getDate());
  }

  // --- запис ---
  let start = Date.now(), touched = 0, hidden = 0, secs = 0, levels = 0, counted = '';
  function opened(d) { d.log.push([game, start, 0, 0]); d.opens[game] = (d.opens[game] || 0) + 1; }
  function flush() {
    if (HUB) return;
    if (!secs && !levels) return;
    const s = secs, l = levels;
    secs = 0; levels = 0;
    change(function (d) {
      let row = d.log.filter(function (r) { return r[0] === game && r[1] === start; })[0];
      if (!row) d.log.push(row = [game, start, 0, 0]);
      row[2] += s; row[3] += l;
      const k = dayKey(Date.now()), day = d.days[k] || (d.days[k] = {}), g = day[game] || (day[game] = [0, 0, 0]);
      g[0] += s; g[1] += l;
      if (counted !== k + start) { counted = k + start; g[2] = (g[2] || 0) + 1; } // гра цього дня
    });
  }
  if (!HUB) change(function (d) {
    const last = d.log[d.log.length - 1];
    // Оновлення сторінки одразу після відкриття — не новий вхід.
    if (last && last[0] === game && !last[2] && start - last[1] < 60000) start = last[1];
    else opened(d);
  });
  let slip = false; // чи була помилка в буквах цього слова
  const api = {
    // Пройдено рівень; name — на чому їхав або кого годував.
    level: function (name) { levels++; slip = false; if (name) api.used(name); flush(); },
    used: function (name) {
      const n = String(name).replace(/[!.]+$/, '');
      change(function (d) { const c = d.cars[game] || (d.cars[game] = {}); c[n] = (c[n] || 0) + 1; });
    },
    // Відповідь: kind — letter, number, color, math, word. У записі [вийшло, не вийшло, останні відповіді, коли].
    answer: function (kind, id, ok) {
      if (kind === 'letter' && !ok) slip = true;
      change(function (d) {
        const k = d.learn[kind] || (d.learn[kind] = {}), a = k[id] || (k[id] = [0, 0]), i = ok ? 0 : 1;
        a[i]++;
        a[2] = ((a[2] || '') + (ok ? '1' : '0')).slice(-LAST);
        a[3] = Date.now();
        const f = d.first[game] || (d.first[game] = [0, 0]);
        f[i]++;
        const day = dayKey(Date.now()), r = d.right[day] || (d.right[day] = {}), q = r[kind] || (r[kind] = [0, 0]);
        q[i]++;
        const old = Object.keys(d.right).sort();
        while (old.length > 120) delete d.right[old.shift()];
      });
    },
    // Складено все слово. Без помилки в буквах — вийшло з першого разу.
    word: function (w) { const ok = !slip; slip = false; api.answer('word', String(w).toUpperCase(), ok); },
    done: done,
    learned: function () { return load().learn; }
  };
  ['pointerdown', 'keydown'].forEach(function (n) { window.addEventListener(n, function () { touched = Date.now(); }, true); });
  document.addEventListener('visibilitychange', function () {
    if (HUB) return;
    if (document.hidden) { flush(); hidden = Date.now(); return; }
    // Повернувся через пів години — це вже нова гра.
    if (hidden && Date.now() - hidden > 1800000) { start = Date.now(); change(opened); }
  });
  window.addEventListener('pagehide', flush);
  // Просимо браузер не стирати прогрес, коли на телефоні бракує місця. Firefox про це питав би вікном, тому його минаємо.
  try { if (navigator.storage && navigator.storage.persist && !/Firefox/.test(navigator.userAgent)) navigator.storage.persist().catch(function () {}); } catch (e) { /* не вміє — граємо так */ }

  function inMenu() {
    if (HUB) return !document.querySelector('.over:not([hidden]), #go');
    const m = document.querySelector('#menu, #title, .screen-menu');
    return !!m && !m.hidden && getComputedStyle(m).display !== 'none';
  }
  // Час гри — лише коли екран видно, меню закрите й торкались не далі як хвилину тому.
  if (!HUB) setInterval(function () {
    if (inMenu() || document.hidden || box || Date.now() - touched > IDLE * 1000) return;
    secs++;
    if (secs >= 10) flush();
  }, 1000);

  // --- екран для батьків ---
  let btn = null, box = null;
  function el(name, css, text, parent) {
    const e = document.createElement(name);
    e.style.cssText = css;
    if (text !== undefined && text !== null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  const FONT = 'font-family:ui-rounded,"Arial Rounded MT Bold",system-ui,sans-serif;';
  function dur(s) {
    if (s < 60) return s ? s + ' с' : '0 хв';
    const m = Math.round(s / 60);
    return m < 60 ? m + ' хв' : Math.floor(m / 60) + ' год ' + (m % 60) + ' хв';
  }
  function device() {
    const u = navigator.userAgent, m = /Android[^;)]*; ([^;)]+)/.exec(u);
    const what = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1) ? 'iPad'
      : m ? 'Android' + (m[1].length > 2 ? ' (' + m[1] + ')' : '') : /Macintosh/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows' : 'пристрій';
    const br = /Edg/.test(u) ? 'Edge' : /CriOS|Chrome/.test(u) ? 'Chrome' : /FxiOS|Firefox/.test(u) ? 'Firefox' : /Safari/.test(u) ? 'Safari' : '';
    return what + (br ? ', ' + br : '');
  }
  function sum(d, from) {
    const r = { s: 0, l: 0, n: 0, by: {} };
    Object.keys(d.days).forEach(function (k) {
      if (k < from) return;
      Object.keys(d.days[k]).forEach(function (g) {
        const v = d.days[k][g], b = r.by[g] || (r.by[g] = [0, 0]);
        r.s += v[0]; r.l += v[1]; r.n += v[2] || 0; b[0] += v[0]; b[1] += v[1];
      });
    });
    return r;
  }
  function ago(n) { const x = new Date(); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - n); return dayKey(x.getTime()); }
  function when(t) {
    const x = new Date(t), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return p(x.getDate()) + '.' + p(x.getMonth() + 1) + ' ' + p(x.getHours()) + ':' + p(x.getMinutes());
  }
  function best(d, g) {
    const c = d.cars[g] || {};
    return Object.keys(c).sort(function (a, b) { return c[b] - c[a]; }).slice(0, 3).map(function (k) { return k + ' ×' + c[k]; }).join(', ');
  }
  // --- що дається легко, а що ні ---
  const KIND = { letter: '🅰️ Букви', word: '📖 Слова', number: '🔢 Числа', math: '➕ Приклади', color: '🎨 Кольори' };
  const ABC = 'АБВГҐДЕЄЖЗИІЇЙКЛМНОПРСТУФХЦЧШЩЬЮЯ'.split('');
  // Позначка, тло, колір тексту, підпис: стан видно й без кольору.
  const LOOK = {
    easy: ['✓', '#c8ecd0', '#1b5e20', 'легко'], mid: ['~', '#fff0b8', '#6b4e00', 'вчимо'], hard: ['!', '#ffd0b8', '#9a2f00', 'важко'],
    few: ['', '#e3e9ee', '#455a64', 'ще мало відповідей'], none: ['', 'transparent', '#90a4ae', 'ще не було']
  };
  // Останні відповіді важать більше за давні: вивчене не лишається «важким» назавжди.
  function rate(a) {
    const r = a[2] || '';
    return r.length > 3 ? r.replace(/0/g, '').length / r.length : a[0] / (a[0] + a[1]);
  }
  function state(a) {
    const n = a ? a[0] + a[1] : 0;
    if (!n) return 'none';
    if (n < 3) return a[1] > 1 ? 'hard' : 'few';
    const p = rate(a);
    return p >= 0.8 ? 'easy' : p < 0.55 ? 'hard' : 'mid';
  }
  function add(a, b) { return a ? [a[0] + b[0], a[1] + b[1], (a[2] || '') + (b[2] || '')] : [b[0], b[1], b[2] || '']; }
  // Той самий приклад ігри пишуть по-різному: «2 + 3», «2+3», «2 + 3 = 5».
  function tidy(id) {
    const s = String(id).replace(/[-–]/g, '−').replace(/\s+/g, '').replace(/([+−=])/g, ' $1 ').replace(/,/g, ', ').trim();
    return /\?/.test(s) ? s : s.replace(/^(.*[+−].*) = \d+$/, '$1');
  }
  const SUMS = { plus5: 'Додавання до 5', plus10: 'Додавання до 10', plus: 'Додавання понад 10', minus5: 'Віднімання до 5', minus10: 'Віднімання до 10', minus: 'Віднімання понад 10', three: 'Три числа', make: 'Набрати потрібне число' };
  function sumKind(s) {
    const n = (s.match(/\d+/g) || []).map(Number), ops = (s.match(/[+−]/g) || []).length;
    if (!ops) return 'make';
    if (ops > 1) return 'three';
    if (/−/.test(s)) return n[0] <= 5 ? 'minus5' : n[0] <= 10 ? 'minus10' : 'minus';
    const all = /\?/.test(s) ? n[n.length - 1] : n[0] + n[1];
    return all <= 5 ? 'plus5' : all <= 10 ? 'plus10' : 'plus';
  }
  function tidied(o) {
    const r = {};
    Object.keys(o || {}).forEach(function (id) { const k = tidy(id); r[k] = add(r[k], o[id]); });
    return r;
  }
  function sums(o) {
    const r = {}, all = tidied(o);
    Object.keys(all).forEach(function (k) {
      const g = sumKind(k), x = r[g] || (r[g] = { a: null, hard: [] });
      x.a = add(x.a, all[k]);
      if (state(all[k]) === 'hard') x.hard.push(k);
    });
    return r;
  }
  function order(a, b) { return a.localeCompare(b, 'uk', { numeric: true }); }
  function hard(o) { return Object.keys(o || {}).filter(function (k) { return state(o[k]) === 'hard'; }).sort(order); }
  function easy(o) { return Object.keys(o || {}).filter(function (k) { return state(o[k]) === 'easy'; }).sort(order); }
  function percent(a) { return Math.round(a[0] / (a[0] + a[1]) * 100) + '%'; }
  // Відповіді одного виду від дня from до дня to (без нього).
  function span(d, kind, from, to) {
    const r = [0, 0];
    Object.keys(d.right).forEach(function (k) { const v = d.right[k][kind]; if (v && k >= from && (!to || k < to)) { r[0] += v[0]; r[1] += v[1]; } });
    return r;
  }
  // Кілька речень для батьків: що вдається й що повторити.
  function advice(d) {
    const L = d.learn, out = [], s = sums(L.math), names = Object.keys(SUMS);
    const good = names.filter(function (k) { return s[k] && state(s[k].a) === 'easy'; }), bad = names.filter(function (k) { return s[k] && state(s[k].a) === 'hard'; });
    const el = easy(L.letter), hl = hard(L.letter), hw = hard(L.word), hn = hard(L.number);
    const low = function (k) { return SUMS[k].toLowerCase(); };
    if (el.length) out.push(['✓', 'Легко даються букви: ' + el.join(', ') + '.']);
    if (good.length) out.push(['✓', 'Легко: ' + good.map(low).join(', ') + '.']);
    if (hl.length) out.push(['!', 'Варто повторити букви ' + hl.slice(0, 6).join(', ') + ': пошукайте їх разом на вивісках і в книжках.']);
    if (hw.length) out.push(['!', 'Важкі слова: ' + hw.slice(0, 5).join(', ') + '. Прочитайте їх разом по літерах.']);
    if (hn.length) out.push(['!', 'Варто повторити числа: ' + hn.slice(0, 6).join(', ') + '.']);
    if (bad.length) out.push(['!', 'Поки важко: ' + bad.map(low).join(', ') + '. Допоможе лічба на пальцях, яблуках чи машинках.']);
    if (!out.length) out.push(['', 'Відповідей ще замало для висновків. Після кількох ігор тут з’явиться, що дається легко, а що варто повторити.']);
    return out;
  }
  // Усі ігри, про які щось відомо: список, збереження, журнал.
  function played(d) {
    const by = sum(d, '').by, list = Object.keys(GAMES);
    Object.keys(by).forEach(function (g) { if (list.indexOf(g) < 0) list.push(g); });
    return list.filter(function (g) { return by[g] || d.opens[g] || done(g); });
  }

  api.report = function () {
    flush();
    const d = load(), t = sum(d, ago(0)), w = sum(d, ago(6)), a = sum(d, '');
    const out = ['Ігри: статистика (' + device() + ')', 'Сьогодні: ' + dur(t.s) + ', рівнів ' + t.l, 'За 7 днів: ' + dur(w.s) + ', рівнів ' + w.l, 'Усього: ' + dur(a.s) + ', рівнів ' + a.l, ''];
    advice(d).forEach(function (x) { out.push((x[0] ? x[0] + ' ' : '') + x[1]); });
    out.push('');
    played(d).forEach(function (g) {
      const b = a.by[g] || [0, 0];
      out.push(about(g)[0] + ': рівень ' + (done(g) + 1) + ', ' + dur(b[0]) + (best(d, g) ? '; ' + best(d, g) : ''));
    });
    return out.join('\n');
  };

  function hide() { if (box) { box.remove(); box = null; } }
  function close() { hide(); if (api.onClose) api.onClose(); }
  api.isOpen = function () { return !!box; };
  api.open = function () {
    hide();
    flush();
    const d = load();
    box = el('div', FONT + 'position:fixed;inset:0;z-index:9000;overflow-y:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;background:#eef3f8;color:#263238;font-size:16px;line-height:1.4;text-align:left;user-select:text;-webkit-user-select:text');
    ['pointerdown', 'pointermove', 'pointerup', 'touchstart', 'touchmove', 'touchend', 'click', 'keydown'].forEach(function (n) {
      box.addEventListener(n, function (e) { e.stopPropagation(); });
    });
    const page = el('div', 'max-width:680px;margin:0 auto;padding:max(14px,env(safe-area-inset-top)) max(16px,env(safe-area-inset-right)) max(24px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left))', null, box);
    const card = function (title) {
      const c = el('div', 'background:#fff;border-radius:16px;padding:12px 16px;margin-top:12px;box-shadow:0 1px 4px rgba(0,0,0,.1)', null, page);
      if (title) el('div', 'font-weight:800;font-size:17px;margin-bottom:6px', title, c);
      return c;
    };
    const button = function (text, css, fn, parent) {
      const b = el('button', FONT + 'border:0;border-radius:20px;padding:10px 18px;font-size:16px;font-weight:800;cursor:pointer;' + css, text, parent);
      b.addEventListener('click', fn);
      return b;
    };
    const grey = 'color:#546e7a;font-size:14px';
    const head = el('div', 'display:flex;justify-content:space-between;align-items:center;gap:10px', null, page);
    el('div', 'font-size:22px;font-weight:900', '📊 Для батьків', head);
    button('✕', 'background:#cfd8dc;color:#263238', close, head).setAttribute('aria-label', 'Закрити');

    const row = el('div', 'display:flex;gap:10px', null, page);
    [['Сьогодні', ago(0)], ['7 днів', ago(6)], ['Усього', '']].forEach(function (p) {
      const s = sum(d, p[1]);
      const c = el('div', 'flex:1;min-width:0;background:#fff;border-radius:16px;padding:10px 12px;margin-top:12px;box-shadow:0 1px 4px rgba(0,0,0,.1)', null, row);
      el('div', grey, p[0], c);
      el('div', 'font-size:20px;font-weight:900', dur(s.s), c);
      el('div', 'color:#546e7a;font-size:13px', 'рівнів ' + s.l, c);
    });

    const brief = card('Коротко');
    advice(d).forEach(function (x) {
      const r = el('div', 'display:flex;gap:9px;padding:4px 0', null, brief), k = x[0] === '✓' ? LOOK.easy : LOOK.hard;
      if (x[0]) el('span', 'flex:none;width:24px;height:24px;border-radius:50%;text-align:center;font-weight:900;line-height:24px;background:' + k[1] + ';color:' + k[2], x[0], r);
      el('span', '', x[1], r);
    });

    // Плитка: дотик показує, скільки разів вийшло.
    const chip = function (id, a, parent, note, wide) {
      const k = LOOK[state(a)];
      const b = el('button', FONT + 'border:' + (a ? '2px solid transparent' : '2px dashed #cfd8dc') + ';border-radius:10px;min-height:44px;font-size:17px;font-weight:800;cursor:pointer;padding:0 ' + (wide ? 10 : 0) + 'px;' + (wide ? 'margin:0 6px 6px 0;' : '') + 'background:' + k[1] + ';color:' + k[2], id, parent);
      if (k[0]) el('small', 'font-size:12px;margin-left:3px', k[0], b);
      b.setAttribute('aria-label', id + ', ' + k[3]);
      b.addEventListener('click', function () {
        note.textContent = id + ': ' + k[3] + (a ? '. З першого разу ' + a[0] + ' з ' + (a[0] + a[1]) + (a[2] ? ', останні: ' + a[2].slice(-LAST).split('').map(function (x) { return +x ? '✓' : '✗'; }).join(' ') : '') : '') + '.';
      });
    };
    const trend = function (kind, c) {
      const now = span(d, kind, ago(6)), was = span(d, kind, ago(13), ago(6));
      if (now[0] + now[1] < 5) return;
      el('div', grey, 'За 7 днів з першого разу: ' + percent(now) + (was[0] + was[1] < 5 ? '' : ', тиждень тому було ' + percent(was)) + '.', c);
    };
    const NOTE = grey + ';margin-top:6px;min-height:20px', HINT = 'Торкніться плитки, щоб побачити подробиці.';

    const L = d.learn, abc = card(KIND.letter), key = el('div', 'display:flex;flex-wrap:wrap;gap:4px 12px;margin-bottom:8px;font-size:13px;color:#455a64', null, abc);
    ['easy', 'mid', 'hard', 'few', 'none'].forEach(function (k) {
      const i = el('span', 'display:inline-flex;align-items:center;gap:5px', null, key);
      el('i', 'font-style:normal;font-weight:900;width:18px;height:18px;line-height:18px;text-align:center;border-radius:5px;box-sizing:border-box;background:' + LOOK[k][1] + ';color:' + LOOK[k][2] + (k === 'none' ? ';border:2px dashed #cfd8dc' : ''), LOOK[k][0], i);
      el('span', '', LOOK[k][3], i);
    });
    const grid = el('div', 'display:grid;grid-template-columns:repeat(auto-fill,minmax(46px,1fr));gap:6px', null, abc), abcNote = el('div', NOTE, HINT);
    ABC.forEach(function (c) { chip(c, (L.letter || {})[c], grid, abcNote); });
    abc.appendChild(abcNote);
    trend('letter', abc);

    [['word', 'Ще не складав слів у нових версіях ігор.'], ['number', 'Ще немає відповідей.'], ['color', '']].forEach(function (p) {
      const o = L[p[0]] || {}, ids = Object.keys(o).sort(order);
      if (!ids.length && !p[1]) return;
      const c = card(KIND[p[0]]);
      if (!ids.length) { el('div', grey, p[1], c); return; }
      const line = el('div', 'display:flex;flex-wrap:wrap', null, c), note = el('div', NOTE, HINT, c);
      ids.forEach(function (id) { chip(id, o[id], line, note, true); });
      trend(p[0], c);
    });

    const math = card(KIND.math), S = sums(L.math);
    if (!Object.keys(S).length) el('div', grey, 'Ще немає відповідей.', math);
    Object.keys(SUMS).forEach(function (k) {
      if (!S[k]) return;
      const x = S[k], look = LOOK[state(x.a)], r = el('div', 'padding:7px 0;border-top:1px solid #eceff1', null, math);
      const top = el('div', 'display:flex;align-items:center;gap:8px', null, r);
      el('span', 'flex:1;font-weight:700', SUMS[k], top);
      el('span', grey, x.a[0] + ' з ' + (x.a[0] + x.a[1]), top);
      el('span', 'border-radius:9px;padding:2px 9px;font-size:14px;font-weight:800;background:' + look[1] + ';color:' + look[2], (look[0] ? look[0] + ' ' : '') + look[3], top);
      if (x.hard.length) el('div', grey, 'Повторити: ' + x.hard.sort(order).slice(0, 8).join(' · '), r);
    });
    trend('math', math);
    el('div', 'color:#546e7a;font-size:13px;margin:10px 4px 0', '«Легко» — принаймні три відповіді й не менше 80% останніх з першого разу. «Важко» — менше ніж 55%. Відповідь після підказки не рахується.', page);

    const all = sum(d, ''), games = card('Ігри'), list = played(d);
    if (!list.length) el('div', grey, 'Ще не грали.', games);
    list.forEach(function (g) {
      const b = all.by[g] || [0, 0], f = d.first[g];
      const r = el('div', 'padding:6px 0 6px 12px;border-left:5px solid ' + about(g)[1] + ';margin-top:8px', null, games);
      el('div', 'font-weight:800', about(g)[0] + (GAMES[g] ? ' — рівень ' + (done(g) + 1) : ''), r);
      el('div', grey, dur(b[0]) + ', відкривали ' + (d.opens[g] || 0) + (f && f[0] + f[1] > 4 ? ', з першого разу ' + percent(f) : '') + (best(d, g) ? '. Найчастіше: ' + best(d, g) : ''), r);
    });

    const chart = card('Хвилин на день, останні 14 днів');
    const keys = [], tot = [];
    for (let i = 13; i >= 0; i--) { const k = ago(i), v = d.days[k] || {}; keys.push(k); tot.push(Object.keys(v).reduce(function (s, g) { return s + v[g][0]; }, 0)); }
    const top = Math.max(60, Math.max.apply(null, tot));
    const bars = el('div', 'display:flex;gap:4px;align-items:flex-end;height:120px', null, chart);
    keys.forEach(function (k, i) {
      const c = el('div', 'flex:1;min-width:0;text-align:center;font-size:11px;color:#546e7a', null, bars);
      el('div', '', tot[i] ? String(Math.max(1, Math.round(tot[i] / 60))) : '', c);
      const v = d.days[k] || {}, stack = el('div', 'border-radius:4px;overflow:hidden', null, c);
      Object.keys(v).forEach(function (g) { el('div', 'height:' + v[g][0] / top * 80 + 'px;background:' + about(g)[1], null, stack); });
      el('div', 'border-top:1px solid #cfd8dc', String(+k.slice(8)), c);
    });
    el('div', 'color:#546e7a;font-size:13px;margin-top:4px', 'Кольори ті самі, що біля назв ігор.', chart);

    if (d.log.length) {
      const last = card(), more = el('details', '', null, last);
      el('summary', 'font-weight:800;font-size:17px;cursor:pointer;min-height:30px', 'Коли відкривали', more);
      d.log.slice(-20).reverse().forEach(function (r) {
        el('div', 'padding:3px 0;font-size:15px', when(r[1]) + ' · ' + about(r[0])[0] + ' · ' + (r[2] ? dur(r[2]) + (r[3] ? ', рівнів ' + r[3] : '') : 'відкрили й не грали'), more);
      });
    }

    const foot = card();
    el('div', 'color:#607d8b;font-size:14px;margin-bottom:10px', 'Пристрій: ' + device() + '. Рахуються лише ігри на ньому й у цьому браузері; дані нікуди не надсилаються.', foot);
    button('Поділитися', 'background:#1e88e5;color:#fff', function (e) {
      const text = api.report(), b = e.target, ok = function () { b.textContent = 'Скопійовано'; };
      if (navigator.share) navigator.share({ text: text }).catch(function () {});
      else if (navigator.clipboard) navigator.clipboard.writeText(text).then(ok, function () {});
    }, foot);
    button('Стерти', 'background:none;color:#90a4ae;margin-left:8px', function () {
      if (window.confirm('Стерти всю статистику на цьому пристрої? Рівні в іграх залишаться.')) {
        try { localStorage.removeItem(KEY); } catch (e) { /* нема що стирати */ }
        api.open();
      }
    }, foot);
    document.body.appendChild(box);
  };

  // Кнопка в меню: дитина випадково не відкриє, бо треба потримати секунду.
  btn = el('button', FONT + 'display:none;position:fixed;z-index:60;right:max(8px,env(safe-area-inset-right));bottom:max(8px,env(safe-area-inset-bottom));border:0;border-radius:18px;padding:8px 12px;font-size:14px;font-weight:700;background:rgba(255,255,255,.75);color:#455a64;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none', '📊 батькам', document.body);
  btn.id = 'statsBtn';
  let hold = 0;
  const off = function () { clearTimeout(hold); hold = 0; };
  btn.addEventListener('pointerdown', function (e) {
    e.stopPropagation();
    btn.textContent = '📊 потримай';
    off();
    hold = setTimeout(function () { btn.textContent = '📊 батькам'; api.open(); }, 900);
    setTimeout(function () { btn.textContent = '📊 батькам'; }, 2500);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (n) { btn.addEventListener(n, off); });
  btn.addEventListener('click', function (e) { e.stopPropagation(); });
  btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  // Додому, до вибору всіх ігор.
  const home = el('a', 'display:none;position:fixed;z-index:60;left:max(8px,env(safe-area-inset-left));bottom:max(8px,env(safe-area-inset-bottom));width:60px;height:60px;border-radius:50%;background:rgba(255,255,255,.88);font-size:32px;line-height:58px;text-align:center;text-decoration:none;box-shadow:0 4px 0 rgba(0,0,0,.18);-webkit-touch-callout:none;user-select:none;-webkit-user-select:none', '🏠', document.body);
  home.id = 'homeBtn';
  // Кран і тунель живуть у теках самого меню; попередні версії — на теку глибше (v1/).
  home.href = (/\/v\d+\/[^/]*$/.test(location.pathname) ? '../' : '') + (/\/romchyk-games\//.test(location.pathname) ? '../' : '../romchyk-games/');
  home.setAttribute('aria-label', 'Усі ігри');
  home.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
  // Без інтернету меню відкриється, лише якщо його вже відкривали: інакше була б сторінка помилки.
  function leave(b) {
    const go = function () { location.href = home.href; };
    if (navigator.onLine !== false || !window.caches) { go(); return; }
    caches.match(home.href).then(function (r) {
      if (r) { go(); return; }
      b.textContent = '📶';
      setTimeout(function () { b.textContent = '🏠'; }, 1500);
    });
  }
  home.addEventListener('click', function (e) { e.stopPropagation(); e.preventDefault(); leave(home); });

  // Той самий будиночок посеред гри: на головному екрані iPhone кнопки «назад» немає.
  // Випадковий дотик лише збільшує його, у меню веде другий дотик протягом трьох секунд.
  const OWN = game === 'romchyk-racing'; // у «Гонщика» посеред гонки є свій будиночок
  const SIZE = 44;
  const exit = el('button', 'display:none;position:fixed;z-index:36;width:' + SIZE + 'px;height:' + SIZE + 'px;padding:0;border:0;border-radius:50%;background:rgba(255,255,255,.8);font-size:24px;line-height:' + SIZE + 'px;text-align:center;opacity:.6;transition:transform .2s,opacity .2s;touch-action:none;cursor:pointer;-webkit-touch-callout:none;user-select:none;-webkit-user-select:none', '🏠', document.body);
  exit.id = 'exitBtn';
  exit.setAttribute('aria-label', 'Усі ігри: натисни двічі');
  let armed = 0, since = 0;
  function arm(on) {
    clearTimeout(armed);
    armed = on ? setTimeout(function () { arm(false); }, 3000) : 0;
    exit.style.transform = on ? 'scale(1.5)' : '';
    exit.style.opacity = on ? '1' : '.6';
    if (on && exit.animate) exit.animate([{ rotate: '0deg' }, { rotate: '-14deg' }, { rotate: '14deg' }, { rotate: '0deg' }], { duration: 450, iterations: 3 });
  }
  ['pointerdown', 'pointermove', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup'].forEach(function (n) { exit.addEventListener(n, function (e) { e.stopPropagation(); }, { passive: true }); });
  exit.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  exit.addEventListener('click', function (e) {
    e.stopPropagation();
    exit.blur(); // щоб пробіл чи Enter у грі не натиснув будиночок
    if (!armed) { since = Date.now(); arm(true); } else if (Date.now() - since > 350) { arm(false); leave(exit); } // швидке подвійне тицяння не рахуємо
  });
  // Поруч зі звуком: під ним або збоку, ближче до середини екрана.
  const SIDE = { 'romchyk-farm': true }; // на Фермі під звуком кукурудза й сіно
  function place() {
    const side = SIDE[game], s = document.querySelector('#sound, #mute, #muteBtn'), r = s && s.getBoundingClientRect();
    if (!r || !r.width) { exit.style.right = 'max(10px,env(safe-area-inset-right))'; exit.style.left = 'auto'; exit.style.top = 'max(10px,env(safe-area-inset-top))'; return; }
    if (side && innerHeight > innerWidth) { // стоячи там широка картка завдання, тож будиночок у кутку на сонечку
      exit.style.right = 'auto';
      exit.style.left = 'max(7px,env(safe-area-inset-left))';
      exit.style.top = 'max(7px,env(safe-area-inset-top))';
      return;
    }
    const left = r.left < innerWidth / 2, mid = (r.width - SIZE) / 2;
    exit.style.right = 'auto';
    exit.style.left = (side ? (left ? r.right + 10 : r.left - SIZE - 10) : r.left + mid) + 'px';
    // У «Потязі» стоячи під звуком лежать літери слова, а над ним вільно.
    const over = game === 'romchyk-train' && innerHeight > innerWidth && r.top > SIZE + 10;
    exit.style.top = (side ? r.top + mid : over ? r.top - SIZE - 5 : r.bottom + 12) + 'px';
  }
  const show = function () {
    const menu = inMenu(), play = !menu && !HUB && !OWN && !box;
    btn.style.display = menu ? 'block' : 'none';
    home.style.display = menu && !HUB ? 'block' : 'none';
    if (!play && armed) arm(false);
    exit.style.display = play ? 'block' : 'none';
    if (play) place();
  };
  show();
  setInterval(show, 300);

  window.Stats = api;
  (window.RG = window.RG || {}).stats = api;
})();
