// Захист від недовантажених файлів: вбудований скрипт в index.html (окремий файл міг би загубитись сам).
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { check, done } = require('./t.js');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const m = html.match(/<script>([\s\S]*?)<\/script>/);
check('захист вбудовано в index.html', !!m);
check('захист стоїть до стилів і скриптів', !!m && m.index < html.indexOf('rel="stylesheet"') && m.index < html.indexOf('src="js/'));

function page(store) {
  const on = {}, timers = [], added = [];
  const node = function () { return { style: {}, appendChild: function () {}, addEventListener: function (n, f) { this['on' + n] = f; } }; };
  const p = { reloads: 0, timers: timers, added: added, covers: [] };
  const win = {
    addEventListener: function (n, f) { (on[n] = on[n] || []).push(f); },
    setTimeout: function (f, ms) { timers.push({ f: f, ms: ms }); return timers.length; },
    location: { reload: function () { p.reloads++; } },
    sessionStorage: store === null ? { getItem: function () { throw new Error('ні'); }, setItem: function () { throw new Error('ні'); }, removeItem: function () { throw new Error('ні'); } } : {
      getItem: function (k) { return k in store ? store[k] : null; },
      setItem: function (k, v) { store[k] = String(v); },
      removeItem: function (k) { delete store[k]; }
    },
    document: {
      createElement: node,
      documentElement: { appendChild: function (n) { p.covers.push(n); } },
      head: { appendChild: function (n) { added.push(n); } }
    }
  };
  win.window = win;
  vm.runInNewContext(m[1], win);
  p.RG = win.RG;
  p.fire = function (n, e) { (on[n] || []).forEach(function (f) { f(e || {}); }); };
  p.lose = function (tag, src) { p.fire('error', { target: { tagName: tag, src: src, href: src, rel: 'stylesheet' } }); };
  p.tick = function () { timers.splice(0).forEach(function (t) { t.f(); }); };
  return p;
}

if (m) {
  let store = {};
  let p = page(store);
  p.fire('error', { target: undefined, message: 'звичайна помилка коду' });
  check('помилка коду гру не перезавантажує', !p.RG.isLost() && p.timers.length === 0);

  p.lose('SCRIPT', 'https://x/js/race.js');
  p.lose('SCRIPT', 'https://x/js/road.js');
  check('загублений файл: одна заставка, одне перезавантаження', p.RG.isLost() && p.covers.length === 1 && p.timers.length === 1);
  p.tick();
  check('перезавантажилась сама', p.reloads === 1);

  p = page(store = {});
  p.lose('LINK', 'https://x/css/style.css');
  check('загублені стилі теж ловить', p.RG.isLost());

  store = {};
  let auto = 0, last = 0, grows = true;
  for (let i = 0; i < 10; i++) {
    p = page(store);
    p.lose('SCRIPT', 'https://x/js/race.js');
    if (p.timers.length) { auto++; grows = grows && p.timers[0].ms > last; last = p.timers[0].ms; }
    p.fire('load');
  }
  check('спроб небагато, далі чекає на дотик', auto === 4);
  check('паузи між спробами ростуть', grows);
  p.fire('online');
  check('інтернет повернувся: пробує знову', p.reloads === 1);

  store = { rg_reload: '3' };
  p = page(store);
  p.fire('load');
  check('вдале завантаження скидає лічильник', !('rg_reload' in store));
  p.fire('online');
  check('справну гру поява інтернету не чіпає', p.reloads === 0);

  p = page({});
  p.fire('DOMContentLoaded');
  check('обірваний main.js: гра не запустилась, пробуємо ще', p.RG.isLost() && p.timers.length === 1);
  p = page({});
  p.RG.main = {};
  p.fire('DOMContentLoaded');
  check('справний запуск не чіпаємо', !p.RG.isLost());

  p = page(null);
  p.lose('SCRIPT', 'https://x/js/race.js');
  check('без сховища не крутиться по колу', p.timers.length === 0 && p.covers.length === 1);

  p = page({});
  p.lose('SCRIPT', 'https://x/js/voice-data.js');
  check('загублений голос гру не зупиняє', !p.RG.isLost() && p.covers.length === 0);
  p.tick();
  check('голос довантажується окремо', p.added.length === 1 && /voice-data\.js$/.test(p.added[0].src) && p.reloads === 0);
}

done();
