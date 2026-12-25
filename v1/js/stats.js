// Журнал гри для батьків. Один і той самий файл у всіх іграх (найновіший — romchyk-games/crane/js/stats.js).
// Усе лишається на цьому пристрої: жодних запитів у мережу. Ігри живуть на одній адресі,
// тож сховище спільне, і екран показує всі разом.
(function () {
  'use strict';
  const KEY = 'romchyk-stats', KEEP = 500, IDLE = 60;
  const GAMES = {
    'romchyk-road': ['Намалюй дорогу!', '#1e88e5'], 'romchyk-game': ['Великі Перегони', '#e53935'],
    'romchyk-racing': ['Гонщик', '#fb8c00'], 'romchyk-farm': ['Весела Ферма', '#43a047'], 'romchyk-train': ['Веселий потяг', '#8e24aa'],
    'romchyk-crane': ['Кран-будівельник', '#f9a825']
  };
  const tag = document.currentScript && document.currentScript.getAttribute('data-game');
  const game = GAMES[tag] ? tag : 'romchyk-road';

  function load() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* немає або зіпсоване */ }
    d = d && typeof d === 'object' ? d : {};
    if (!Array.isArray(d.log)) d.log = [];           // [гра, коли відкрито, секунд гри, рівнів]
    ['days', 'learn', 'cars'].forEach(function (k) { if (!d[k] || typeof d[k] !== 'object') d[k] = {}; });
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
  change(function (d) {
    const last = d.log[d.log.length - 1];
    // Оновлення сторінки одразу після відкриття — не новий вхід.
    if (last && last[0] === game && !last[2] && start - last[1] < 60000) start = last[1];
    else opened(d);
  });
  const api = {
    // Пройдено рівень; name — на чому їхав або кого годував.
    level: function (name) { levels++; if (name) api.used(name); flush(); },
    used: function (name) {
      const n = String(name).replace(/[!.]+$/, '');
      change(function (d) { const c = d.cars[game] || (d.cars[game] = {}); c[n] = (c[n] || 0) + 1; });
    },
    // Відповідь: kind — letter, number, color, math.
    answer: function (kind, id, ok) {
      change(function (d) {
        const k = d.learn[kind] || (d.learn[kind] = {}), a = k[id] || (k[id] = [0, 0]);
        a[ok ? 0 : 1]++;
      });
    }
  };
  ['pointerdown', 'keydown'].forEach(function (n) { window.addEventListener(n, function () { touched = Date.now(); }, true); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { flush(); hidden = Date.now(); return; }
    // Повернувся через пів години — це вже нова гра.
    if (hidden && Date.now() - hidden > 1800000) { start = Date.now(); change(opened); }
  });
  window.addEventListener('pagehide', flush);

  function inMenu() {
    const m = document.querySelector('#menu, #title, .screen-menu');
    return !!m && !m.hidden && getComputedStyle(m).display !== 'none';
  }
  // Час гри — лише коли екран видно, меню закрите й торкались не далі як хвилину тому.
  setInterval(function () {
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
  // Які варто повторити: щонайменше дві відповіді й більше помилок, ніж третина.
  function hard(o) {
    return Object.keys(o).filter(function (k) { const a = o[k]; return a[0] + a[1] > 1 && a[1] * 2 > a[0]; });
  }
  const KIND = { letter: '🅰️ Букви', number: '🔢 Цифри', color: '🎨 Кольори', math: '➕ Приклади' };

  api.report = function () {
    flush();
    const d = load(), t = sum(d, ago(0)), w = sum(d, ago(6)), a = sum(d, '');
    const out = ['Ігри: статистика (' + device() + ')', 'Сьогодні: ' + dur(t.s) + ', рівнів ' + t.l, 'За 7 днів: ' + dur(w.s) + ', рівнів ' + w.l, 'Усього: ' + dur(a.s) + ', рівнів ' + a.l, ''];
    Object.keys(GAMES).forEach(function (g) {
      if (!a.by[g]) return;
      out.push(GAMES[g][0] + ': ' + dur(a.by[g][0]) + ', рівнів ' + a.by[g][1] + (best(d, g) ? '; ' + best(d, g) : ''));
    });
    Object.keys(KIND).forEach(function (k) {
      const o = d.learn[k];
      if (o && hard(o).length) out.push(KIND[k] + ', варто повторити: ' + hard(o).join(' '));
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
    const head = el('div', 'display:flex;justify-content:space-between;align-items:center;gap:10px', null, page);
    el('div', 'font-size:22px;font-weight:900', '📊 Скільки й у що грали', head);
    button('✕', 'background:#cfd8dc;color:#263238', close, head).setAttribute('aria-label', 'Закрити');

    const row = el('div', 'display:flex;gap:10px', null, page);
    [['Сьогодні', ago(0)], ['7 днів', ago(6)], ['Усього', '']].forEach(function (p) {
      const s = sum(d, p[1]);
      const c = el('div', 'flex:1;background:#fff;border-radius:16px;padding:10px 12px;margin-top:12px;box-shadow:0 1px 4px rgba(0,0,0,.1)', null, row);
      el('div', 'color:#607d8b;font-size:14px', p[0], c);
      el('div', 'font-size:21px;font-weight:900', dur(s.s), c);
      el('div', 'color:#607d8b;font-size:13px', 'ігор ' + s.n + ', рівнів ' + s.l, c);
    });

    const chart = card('Хвилин на день, останні 14 днів');
    const keys = [], tot = [];
    for (let i = 13; i >= 0; i--) { const k = ago(i), v = d.days[k] || {}; keys.push(k); tot.push(Object.keys(v).reduce(function (s, g) { return s + v[g][0]; }, 0)); }
    const top = Math.max(60, Math.max.apply(null, tot));
    const bars = el('div', 'display:flex;gap:4px;align-items:flex-end;height:120px', null, chart);
    keys.forEach(function (k, i) {
      const c = el('div', 'flex:1;min-width:0;text-align:center;font-size:11px;color:#607d8b', null, bars);
      el('div', '', tot[i] ? String(Math.max(1, Math.round(tot[i] / 60))) : '', c);
      const v = d.days[k] || {}, stack = el('div', 'border-radius:4px;overflow:hidden', null, c);
      Object.keys(GAMES).forEach(function (g) { if (v[g]) el('div', 'height:' + v[g][0] / top * 80 + 'px;background:' + GAMES[g][1], null, stack); });
      el('div', 'border-top:1px solid #cfd8dc', String(+k.slice(8)), c);
    });

    const all = sum(d, ''), games = card('У що грали');
    Object.keys(GAMES).forEach(function (g) {
      const b = all.by[g] || [0, 0], opens = d.opens[g] || 0;
      const r = el('div', 'padding:6px 0 6px 12px;border-left:5px solid ' + GAMES[g][1] + ';margin-top:6px', null, games);
      el('div', 'font-weight:800', GAMES[g][0] + ' — ' + dur(b[0]), r);
      el('div', 'color:#607d8b;font-size:14px', 'рівнів ' + b[1] + ', відкривали ' + opens + (best(d, g) ? '. Найчастіше: ' + best(d, g) : ''), r);
    });

    const learn = card('Що вчили');
    let any = false;
    Object.keys(KIND).forEach(function (k) {
      const o = d.learn[k];
      if (!o) return;
      any = true;
      const bad = hard(o);
      el('div', 'font-weight:800;margin-top:6px', KIND[k], learn);
      const line = el('div', '', null, learn);
      Object.keys(o).sort(function (a, b) { return a.localeCompare(b, 'uk', { numeric: true }); }).forEach(function (id) {
        const weak = bad.indexOf(id) >= 0;
        el('span', 'display:inline-block;margin:3px;padding:3px 9px;border-radius:10px;background:' + (weak ? '#ffe0b2' : '#d8f3dc'), id + ' ✓' + o[id][0] + (o[id][1] ? ' ✗' + o[id][1] : ''), line);
      });
    });
    el('div', 'color:#607d8b;font-size:13px;margin-top:6px', any ? 'Помаранчеві варто повторити. Обведені в «Дорозі» букви рахуються як ✓.' : 'Ще немає відповідей.', learn);

    const last = card('Коли відкривали');
    d.log.slice(-20).reverse().forEach(function (r) {
      el('div', 'padding:3px 0;font-size:15px', when(r[1]) + ' · ' + (GAMES[r[0]] || ['?'])[0] + ' · ' + (r[2] ? dur(r[2]) + (r[3] ? ', рівнів ' + r[3] : '') : 'відкрили й не грали'), last);
    });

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
  // Кран живе в теці самого меню; попередні версії — на теку глибше (v1/).
  home.href = (/\/v\d+\/[^/]*$/.test(location.pathname) ? '../' : '') + (game === 'romchyk-crane' ? '../' : '../romchyk-games/');
  home.setAttribute('aria-label', 'Усі ігри');
  home.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
  home.addEventListener('click', function (e) {
    e.stopPropagation();
    if (navigator.onLine !== false || !window.caches) return;
    // Без інтернету меню відкриється, лише якщо його вже відкривали: інакше була б сторінка помилки.
    e.preventDefault();
    caches.match(home.href).then(function (r) {
      if (r) { location.href = home.href; return; }
      home.textContent = '📶';
      setTimeout(function () { home.textContent = '🏠'; }, 1500);
    });
  });
  const show = function () { btn.style.display = home.style.display = inMenu() ? 'block' : 'none'; };
  show();
  setInterval(show, 300);

  window.Stats = api;
  (window.RG = window.RG || {}).stats = api;
})();
