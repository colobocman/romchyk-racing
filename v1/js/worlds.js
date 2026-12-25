// Світи трас «Зима», «Ніч» і «Космос»: малюнки на узбіччі, небо й обрій, снігопад і маленькі
// сюрпризи (пінгвін на санчатах, падаюча зірка, НЛО). Усе намальовано кодом. Малюнки й смуги
// обрію готуємо один раз на прихованих полотнах, тож кадр коштує стільки ж, як і з емодзі.
(function (root) {
  'use strict';
  const utils = (typeof require !== 'undefined') ? require('./utils.js') : root.utils;
  const worlds = {};
  const SEG_LEN = (typeof require !== 'undefined' ? require('./road.js') : root.road).SEG_LEN;
  const TAU = Math.PI * 2;

  // --- Прості фігури ---------------------------------------------------------
  function oval(c, x, y, rx, ry, color, rot) {
    c.fillStyle = color;
    c.beginPath(); c.ellipse(x, y, rx, ry, rot || 0, 0, TAU); c.fill();
  }
  function ball(c, x, y, r, color) { oval(c, x, y, r, r, color); }
  function poly(c, pts, color) {
    c.fillStyle = color;
    c.beginPath();
    pts.forEach(function (p, i) { if (i) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); });
    c.closePath(); c.fill();
  }
  function rect(c, x, y, w, h, color) { c.fillStyle = color; c.fillRect(x, y, w, h); }
  function box(c, x, y, w, h, r, color) {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r);
    c.closePath(); c.fill();
  }
  function line(c, pts, color, width) {
    c.strokeStyle = color; c.lineWidth = width; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath();
    pts.forEach(function (p, i) { if (i) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); });
    c.stroke();
  }
  // М'яке сяйво: rgb — '255,220,120', a — яскравість у центрі.
  function glow(c, x, y, r, rgb, a) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(' + rgb + ',' + a + ')');
    g.addColorStop(0.4, 'rgba(' + rgb + ',' + a * 0.4 + ')');
    g.addColorStop(1, 'rgba(' + rgb + ',0)');
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function star(c, x, y, r, color) {
    c.fillStyle = color;
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5;
      const d = i % 2 ? r * 0.48 : r;
      if (i) c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); else c.moveTo(x, y - r);
    }
    c.closePath(); c.fill();
  }
  function smile(c, x, y, r, color, width) {
    c.strokeStyle = color; c.lineWidth = width; c.lineCap = 'round';
    c.beginPath(); c.arc(x, y, r, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
  }

  // --- Малюнки узбіччя -------------------------------------------------------
  // Полотно 100 одиниць завширшки й h заввишки; земля — нижній край.
  // k — розмір відносно решти, frames — скільки кадрів руху, float — ширяє над землею.

  // Ялинка: яруси, правий бік у тіні, на гілках сніг (snow = null — без снігу).
  function fir(c, x, y, w, h, leaf, dark, snow) {
    rect(c, x - w * 0.06, y - h * 0.14, w * 0.12, h * 0.14, '#6D4C41');
    for (let k = 0; k < 4; k++) {
      const hw = w * (0.5 - k * 0.09);
      const by = y - h * (0.09 + k * 0.2);
      const ty = by - h * (0.33 - k * 0.012);
      c.fillStyle = leaf;
      c.beginPath(); c.moveTo(x, ty);
      c.lineTo(x - hw, by); c.quadraticCurveTo(x, by + h * 0.05, x + hw, by); c.closePath(); c.fill();
      c.fillStyle = dark;
      c.beginPath(); c.moveTo(x, ty); c.lineTo(x + hw, by); c.quadraticCurveTo(x + hw * 0.5, by + h * 0.03, x + hw * 0.12, by + h * 0.022); c.closePath(); c.fill();
      if (!snow) continue;
      c.fillStyle = snow;
      c.beginPath(); c.moveTo(x, ty);
      c.lineTo(x - hw, by);
      c.quadraticCurveTo(x - hw * 0.62, by - h * 0.015, x - hw * 0.55, by - h * 0.085);
      c.quadraticCurveTo(x - hw * 0.3, by - h * 0.03, x - hw * 0.18, by - h * 0.13);
      c.quadraticCurveTo(x + hw * 0.1, by - h * 0.07, x + hw * 0.3, by - h * 0.15);
      c.lineTo(x + hw * 0.42, by - h * 0.17);
      c.closePath(); c.fill();
    }
  }

  // Пінгвін: x — середина, y — лапи, s — зріст; wing — куди підняв крило (0..1).
  function penguin(c, x, y, s, wing) {
    oval(c, x - s * 0.12, y - s * 0.03, s * 0.12, s * 0.05, '#FB8C00');
    oval(c, x + s * 0.12, y - s * 0.03, s * 0.12, s * 0.05, '#FB8C00');
    line(c, [[x + s * 0.24, y - s * 0.52], [x + s * (0.36 + 0.06 * wing), y - s * (0.3 + 0.45 * wing)]], '#263238', s * 0.12);
    line(c, [[x - s * 0.24, y - s * 0.52], [x - s * 0.36, y - s * 0.3]], '#263238', s * 0.12);
    oval(c, x, y - s * 0.4, s * 0.29, s * 0.38, '#263238');
    ball(c, x, y - s * 0.78, s * 0.22, '#263238');
    oval(c, x, y - s * 0.35, s * 0.2, s * 0.29, '#FFFFFF');
    oval(c, x - s * 0.08, y - s * 0.76, s * 0.1, s * 0.13, '#FFFFFF');
    oval(c, x + s * 0.08, y - s * 0.76, s * 0.1, s * 0.13, '#FFFFFF');
    ball(c, x - s * 0.08, y - s * 0.79, s * 0.035, '#102027');
    ball(c, x + s * 0.08, y - s * 0.79, s * 0.035, '#102027');
    poly(c, [[x - s * 0.07, y - s * 0.72], [x + s * 0.07, y - s * 0.72], [x, y - s * 0.63]], '#FFA726');
    line(c, [[x - s * 0.2, y - s * 0.58], [x, y - s * 0.54], [x + s * 0.2, y - s * 0.58]], '#E53935', s * 0.09); // шарфик
    line(c, [[x + s * 0.12, y - s * 0.55], [x + s * 0.16, y - s * 0.36]], '#E53935', s * 0.08);
  }

  // Інопланетянин: привітний, із великими очима. wave 0..1 — рука вгору.
  function alien(c, x, y, s, wave) {
    line(c, [[x + s * 0.14, y - s * 0.3], [x + s * 0.3, y - s * (0.3 + 0.1 * wave)], [x + s * (0.36 + 0.1 * wave), y - s * (0.52 + 0.14 * wave)]], '#66BB6A', s * 0.08);
    line(c, [[x - s * 0.14, y - s * 0.3], [x - s * 0.28, y - s * 0.17]], '#66BB6A', s * 0.08);
    line(c, [[x - s * 0.08, y - s * 0.1], [x - s * 0.1, y - s * 0.02]], '#66BB6A', s * 0.09);
    line(c, [[x + s * 0.08, y - s * 0.1], [x + s * 0.1, y - s * 0.02]], '#66BB6A', s * 0.09);
    oval(c, x, y - s * 0.23, s * 0.17, s * 0.19, '#FF7043'); // комбінезон
    star(c, x, y - s * 0.24, s * 0.08, '#FFF176');
    line(c, [[x - s * 0.1, y - s * 0.78], [x - s * 0.17, y - s * 0.93]], '#66BB6A', s * 0.04);
    line(c, [[x + s * 0.1, y - s * 0.78], [x + s * 0.17, y - s * 0.93]], '#66BB6A', s * 0.04);
    ball(c, x - s * 0.17, y - s * 0.94, s * 0.05, '#FFEE58');
    ball(c, x + s * 0.17, y - s * 0.94, s * 0.05, '#FFEE58');
    oval(c, x, y - s * 0.6, s * 0.29, s * 0.24, '#81C784');
    oval(c, x - s * 0.06, y - s * 0.68, s * 0.16, s * 0.09, 'rgba(255,255,255,0.25)');
    [-1, 1].forEach(function (k) {
      oval(c, x + k * s * 0.12, y - s * 0.62, s * 0.09, s * 0.11, '#FFFFFF');
      ball(c, x + k * s * 0.11, y - s * 0.61, s * 0.055, '#1A237E');
      ball(c, x + k * s * 0.09, y - s * 0.64, s * 0.02, '#FFFFFF');
      oval(c, x + k * s * 0.21, y - s * 0.52, s * 0.04, s * 0.025, '#F48FB1');
    });
    smile(c, x, y - s * 0.52, s * 0.08, '#1B5E20', s * 0.03);
  }

  // Куля планети зі світлим боком ліворуч; bands — смуги [зсув, товщина, колір].
  function planet(c, x, y, r, color, bands, spots) {
    c.save();
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.clip();
    rect(c, x - r, y - r, r * 2, r * 2, color);
    (bands || []).forEach(function (b) { oval(c, x, y + b[0] * r, r * 1.15, b[1] * r, b[2], -0.12); });
    (spots || []).forEach(function (s) { oval(c, x + s[0] * r, y + s[1] * r, s[2] * r, s[3] * r, s[4], s[5] || 0); });
    const g = c.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.1, x - r * 0.2, y - r * 0.2, r * 1.35);
    g.addColorStop(0, 'rgba(255,255,255,0.45)');
    g.addColorStop(0.4, 'rgba(255,255,255,0)');
    g.addColorStop(0.65, 'rgba(20,10,70,0)');
    g.addColorStop(1, 'rgba(20,10,70,0.6)');
    c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
    c.restore();
  }
  // Кільце: спершу дальня половина, потім планета, потім ближня.
  function ringed(c, x, y, r, tilt, colors, body) {
    function half(from, to) {
      colors.forEach(function (col, i) {
        c.strokeStyle = col; c.lineWidth = r * 0.13; c.lineCap = 'butt';
        c.beginPath(); c.ellipse(x, y, r * (1.45 + i * 0.16), r * (0.36 + i * 0.05), tilt, from, to); c.stroke();
      });
    }
    half(Math.PI, TAU); body(); half(0, Math.PI);
  }
  const GAS = [[-0.55, 0.13, '#FFCC80'], [-0.1, 0.16, '#FFE0B2'], [0.35, 0.12, '#F4793B'], [0.7, 0.15, '#FFCC80']];
  const MINT = [[-0.55, 0.14, '#B2F5DF'], [-0.05, 0.13, '#7BE3C6'], [0.35, 0.12, '#26A083'], [0.7, 0.16, '#7BE3C6']];
  const CANDY = [[-0.5, 0.16, '#F8BBD0'], [0.05, 0.14, '#CE93D8'], [0.5, 0.18, '#F8BBD0']];
  const EARTH = [[-0.35, -0.3, 0.42, 0.3, '#66BB6A', 0.4], [0.4, 0.15, 0.35, 0.42, '#66BB6A', -0.3], [-0.4, 0.55, 0.3, 0.18, '#81C784', 0],
    [0.1, -0.82, 0.5, 0.16, '#FFFFFF', 0], [0.05, 0.02, 0.5, 0.07, 'rgba(255,255,255,0.7)', -0.2], [-0.3, 0.3, 0.4, 0.06, 'rgba(255,255,255,0.7)', 0.1]];
  const CRATERS = [[-0.35, -0.3, 0.2, 0.17, '#B0B7CF'], [0.3, 0.1, 0.26, 0.23, '#B0B7CF'], [-0.2, 0.45, 0.16, 0.13, '#B0B7CF'],
    [0.2, -0.6, 0.12, 0.09, '#B0B7CF'], [0.65, -0.3, 0.12, 0.14, '#B0B7CF']];

  // Камінь-острівець, на якому хтось стоїть у космосі.
  function islet(c, x, y, w, top, low) {
    poly(c, [[x - w * 0.5, y], [x - w * 0.3, y + w * 0.2], [x - w * 0.06, y + w * 0.27], [x + w * 0.2, y + w * 0.22], [x + w * 0.5, y]], low);
    oval(c, x, y, w * 0.5, w * 0.12, top);
    oval(c, x - w * 0.2, y + w * 0.01, w * 0.1, w * 0.03, low);
    oval(c, x + w * 0.24, y + w * 0.03, w * 0.07, w * 0.022, low);
  }

  function windowLit(c, x, y, w, h) {
    glow(c, x + w / 2, y + h / 2, w * 1.7, '255,200,90', 0.55);
    box(c, x, y, w, h, w * 0.12, '#FFE082');
    rect(c, x + w * 0.46, y, w * 0.08, h, '#B26A2E');
    rect(c, x, y + h * 0.46, w, h * 0.08, '#B26A2E');
  }

  const ART = {
    // --- Зима
    fir: { h: 150, k: 1.5, draw: function (c) { oval(c, 50, 146, 34, 4, 'rgba(90,130,180,0.3)'); fir(c, 50, 147, 88, 142, '#2F8F7A', '#1F6F63', '#FFFFFF'); } },
    firs: { h: 130, k: 1.7, draw: function (c) {
      oval(c, 50, 126, 46, 4, 'rgba(90,130,180,0.3)');
      fir(c, 72, 122, 52, 92, '#3E9C8A', '#2A7B6F', '#FFFFFF'); fir(c, 34, 127, 66, 120, '#2F8F7A', '#1F6F63', '#FFFFFF');
    } },
    tree: { h: 155, k: 1.5, frames: 2, draw: function (c, f) { // святкова ялинка
      oval(c, 50, 151, 34, 4, 'rgba(90,130,180,0.3)');
      fir(c, 50, 152, 88, 134, '#2E9E6B', '#1E7D55', '#FFFFFF');
      const colors = ['#FF5252', '#FFD740', '#40C4FF', '#FF80AB'];
      [[30, 131], [48, 136], [70, 131], [36, 105], [58, 109], [68, 103], [42, 79], [59, 81], [50, 54]].forEach(function (p, i) {
        const on = (i + f) % 2 === 0;
        if (on) glow(c, p[0], p[1], 10, '255,240,170', 0.7);
        ball(c, p[0], p[1], on ? 4.4 : 3.6, colors[i % 4]);
      });
      glow(c, 50, 15, 20, '255,225,90', 0.8);
      star(c, 50, 15, 12, '#FFC107'); star(c, 50, 15, 8, '#FFF176');
    } },
    snowman: { h: 128, k: 0.95, frames: 2, draw: function (c, f) {
      oval(c, 50, 124, 34, 4, 'rgba(90,130,180,0.35)');
      line(c, [[70, 68], [86, 54 - f * 14], [92, 44 - f * 18]], '#795548', 4);
      line(c, [[30, 68], [14, 60], [8, 50]], '#795548', 4);
      [[98, 27], [66, 21], [39, 17]].forEach(function (b) { ball(c, 50, b[0], b[1], '#C9DDF2'); ball(c, 48, b[0] - 2, b[1] - 2.5, '#FFFFFF'); });
      [62, 72, 92].forEach(function (y) { ball(c, 50, y, 2.6, '#37474F'); });
      line(c, [[34, 53], [50, 57], [66, 53]], '#E53935', 8);
      line(c, [[60, 55], [65, 74]], '#C62828', 8);
      ball(c, 43, 35, 2.8, '#263238'); ball(c, 57, 35, 2.8, '#263238');
      poly(c, [[49, 39], [50, 45], [70, 44]], '#FB8C00');
      smile(c, 50, 42, 8, '#263238', 2);
      box(c, 30, 20, 40, 6, 3, '#1565C0'); box(c, 36, 2, 28, 20, 4, '#1E88E5'); rect(c, 36, 14, 28, 5, '#FFD54F');
    } },
    igloo: { h: 66, k: 1.7, draw: function (c) {
      oval(c, 50, 62, 48, 4, 'rgba(90,130,180,0.35)');
      c.save();
      c.beginPath(); c.arc(46, 62, 42, Math.PI, TAU); c.closePath(); c.clip();
      rect(c, 0, 0, 100, 66, '#EAF6FF');
      oval(c, 78, 50, 26, 50, '#BBD9F2');
      for (let r = 0; r < 4; r++) {
        line(c, [[2, 51 - r * 11], [90, 51 - r * 11]], '#9CC3E4', 1.6);
        for (let i = 0; i < 6; i++) line(c, [[8 + i * 16 + (r % 2) * 8, 51 - r * 11], [8 + i * 16 + (r % 2) * 8, 62 - r * 11]], '#9CC3E4', 1.6);
      }
      c.restore();
      c.fillStyle = '#D3E8F9'; c.beginPath(); c.arc(68, 62, 23, Math.PI, TAU); c.fill();
      c.fillStyle = '#FFFFFF'; c.beginPath(); c.arc(70, 62, 21, Math.PI, TAU); c.fill();
      c.fillStyle = '#5D4037'; c.beginPath(); c.arc(70, 62, 15, Math.PI, TAU); c.fill();
      glow(c, 70, 60, 15, '255,190,80', 0.95);
      line(c, [[38, 20], [38, 4]], '#795548', 2); poly(c, [[38, 3], [56, 8], [38, 13]], '#E53935');
    } },
    penguins: { h: 86, k: 0.9, frames: 2, draw: function (c, f) {
      oval(c, 50, 82, 44, 4, 'rgba(90,130,180,0.35)');
      penguin(c, 34, 82, 76, f); penguin(c, 76, 82, 50, 1 - f);
    } },
    drift: { h: 40, k: 0.8, draw: function (c) { // кущик із ягодами в заметі
      oval(c, 50, 36, 46, 4, 'rgba(90,130,180,0.3)');
      [[30, 22], [44, 10], [58, 12], [70, 22]].forEach(function (p) { line(c, [[50, 34], p], '#8D6E63', 2.5); });
      [[30, 21], [44, 9], [58, 11], [70, 21], [38, 16], [64, 16], [51, 14]].forEach(function (p) { ball(c, p[0], p[1], 3.6, '#E53935'); ball(c, p[0] - 1, p[1] - 1.4, 1.1, '#FFCDD2'); });
      oval(c, 50, 38, 46, 13, '#D6E7F7'); oval(c, 45, 37, 38, 11, '#FFFFFF');
      rect(c, 0, 38, 100, 2, '#EEF6FD');
    } },
    lake: { h: 34, k: 3, frames: 2, draw: function (c, f) { // замерзле озерце з ковзаном-пінгвіном
      oval(c, 50, 24, 49, 9.5, '#FFFFFF'); oval(c, 50, 24.4, 46, 8, '#8FD0F2'); oval(c, 46, 23.4, 38, 5.6, '#B9E4FA');
      line(c, [[22, 23], [36, 21.4]], '#FFFFFF', 0.8); line(c, [[60, 27], [78, 25]], '#FFFFFF', 0.8); line(c, [[30, 28], [44, 27]], '#FFFFFF', 0.8);
      penguin(c, 44 + f * 8, 24, 18, f);
    } },
    cane: { h: 150, k: 0.62, draw: function (c) { // стовпчик-льодяник із ліхтариком
      oval(c, 34, 146, 17, 3.5, 'rgba(90,130,180,0.35)');
      function path() { c.beginPath(); c.moveTo(34, 146); c.lineTo(34, 42); c.arc(54, 42, 20, Math.PI, TAU); c.lineTo(74, 52); c.stroke(); }
      c.lineCap = 'round'; c.strokeStyle = '#FFFFFF'; c.lineWidth = 11; path();
      c.lineCap = 'butt'; c.strokeStyle = '#E53935'; c.lineWidth = 11; c.setLineDash([9, 9]); path(); c.setLineDash([]);
      glow(c, 74, 68, 26, '255,190,80', 0.7);
      box(c, 65, 54, 18, 24, 4, '#6D4C41'); box(c, 68, 58, 12, 17, 3, '#FFE082');
      oval(c, 34, 146, 15, 6, '#FFFFFF'); oval(c, 74, 53, 11, 4, '#FFFFFF');
    } },
    sled: { h: 84, k: 1, frames: 2, draw: function (c, f) { // сюрприз: пінгвін на санчатах (їде праворуч від нас, спиною вниз)
      oval(c, 50, 80, 42, 3.5, 'rgba(90,130,180,0.4)');
      line(c, [[14, 77], [80, 77], [92, 66]], '#90A4AE', 4);
      line(c, [[26, 76], [26, 66]], '#90A4AE', 3.5); line(c, [[70, 76], [70, 66]], '#90A4AE', 3.5);
      box(c, 12, 60, 72, 8, 4, '#E53935'); box(c, 12, 60, 72, 3.5, 1.7, '#FF8A80');
      penguin(c, 46, 62, 58, f);
      line(c, [[30, 30], [10, 26 + f * 8]], '#E53935', 5); // шарф майорить
    } },
    // --- Ніч
    lamp: { h: 190, k: 0.95, draw: function (c) { // ліхтар; плафон — над дорогою, праворуч
      line(c, [[24, 187], [24, 34]], '#8FA3C8', 6);
      line(c, [[24, 40], [32, 22], [56, 18]], '#8FA3C8', 5);
      box(c, 15, 180, 18, 8, 2, '#6F83AA');
      glow(c, 66, 26, 34, '255,214,110', 0.95);
      poly(c, [[48, 12], [82, 12], [88, 24], [42, 24]], '#B8C7E6');
      oval(c, 65, 25, 20, 6, '#FFF8D6');
    } },
    pool: { h: 24, k: 1, draw: function (c) { // світляне коло на дорозі під ліхтарем
      c.save(); c.scale(1, 0.24); glow(c, 50, 50, 50, '255,220,130', 0.62); c.restore();
    } },
    post: { h: 90, k: 0.2, draw: function (c) { // стовпчик із відбивачем
      box(c, 34, 14, 32, 76, 8, '#E8EDF7'); glow(c, 50, 36, 34, '255,193,7', 0.9); box(c, 38, 26, 24, 20, 5, '#FFD740');
    } },
    house: { h: 116, k: 1.9, draw: function (c) {
      rect(c, 68, 20, 11, 28, '#4A3F78'); rect(c, 66, 16, 15, 6, '#6B5FA3');
      [[74, 9, 5], [80, 3, 3.5]].forEach(function (s) { ball(c, s[0], s[1], s[2], 'rgba(200,205,240,0.35)'); });
      rect(c, 14, 58, 72, 55, '#4E5A9C'); rect(c, 60, 58, 26, 55, '#434E8C');
      poly(c, [[4, 61], [50, 18], [96, 61]], '#8A4E86'); poly(c, [[50, 18], [96, 61], [66, 61]], '#6F3E72');
      windowLit(c, 22, 68, 17, 17); windowLit(c, 62, 68, 17, 17); windowLit(c, 43, 37, 13, 13);
      box(c, 42, 82, 17, 31, 3, '#A1662F'); ball(c, 55, 98, 1.5, '#FFE082');
      glow(c, 50, 80, 14, '255,210,110', 0.8);
      rect(c, 8, 111, 84, 3, '#38447F');
    } },
    tower: { h: 150, k: 1.7, draw: function (c) { // багатоповерхівка
      rect(c, 12, 14, 76, 133, '#3F4B8F'); rect(c, 66, 14, 22, 133, '#354080'); rect(c, 8, 10, 84, 6, '#5A67B0');
      line(c, [[30, 10], [30, 1]], '#8FA3C8', 2); ball(c, 30, 2, 2.4, '#FF5252');
      for (let r = 0; r < 6; r++) for (let k = 0; k < 4; k++) {
        const on = (r * 3 + k * 5 + r * k) % 4 !== 0;
        if (on) glow(c, 24.5 + k * 17, 28.5 + r * 19, 12, '255,205,100', 0.4);
        box(c, 19 + k * 17, 22 + r * 19, 11, 13, 2, on ? ['#FFE082', '#FFD54F', '#FFF3C4'][(r + k) % 3] : '#2B3570');
      }
      box(c, 42, 131, 16, 16, 2, '#FFCA28');
    } },
    nightfir: { h: 150, k: 1.5, draw: function (c) { fir(c, 50, 148, 86, 142, '#2F6C86', '#234F70', null); } },
    nighttree: { h: 125, k: 1.4, frames: 2, draw: function (c, f) { // дерево зі світлячками
      rect(c, 45, 78, 10, 45, '#5B4A78');
      [[50, 42, 38], [26, 60, 23], [74, 60, 23]].forEach(function (b) { ball(c, b[0], b[1], b[2], '#2C6379'); });
      [[42, 34, 22], [22, 54, 13]].forEach(function (b) { ball(c, b[0], b[1], b[2], '#3B7C8E'); });
      [[24, 40], [58, 26], [76, 58], [44, 62], [90, 34], [12, 72], [64, 78]].forEach(function (p, i) {
        if ((i + f) % 2) return;
        glow(c, p[0], p[1], 10, '240,255,120', 0.9); ball(c, p[0], p[1], 2, '#FCFFC4');
      });
    } },
    owl: { h: 118, k: 0.85, frames: 2, draw: function (c, f) {
      box(c, 28, 82, 44, 36, 6, '#6C5688'); oval(c, 50, 83, 22, 6, '#9D86BB'); oval(c, 50, 83, 12, 3, '#7F689E');
      oval(c, 50, 54, 27, 31, '#A5744A'); oval(c, 50, 60, 18, 22, '#E0BE93');
      if (f) { line(c, [[25, 48], [10, 28]], '#8D5F3A', 11); line(c, [[75, 48], [90, 28]], '#8D5F3A', 11); }
      else { oval(c, 25, 56, 8, 21, '#8D5F3A', 0.15); oval(c, 75, 56, 8, 21, '#8D5F3A', -0.15); }
      poly(c, [[27, 34], [26, 14], [42, 25]], '#8D5F3A'); poly(c, [[73, 34], [74, 14], [58, 25]], '#8D5F3A');
      [-1, 1].forEach(function (k) {
        ball(c, 50 + k * 12, 38, 12.5, '#FFF8E1'); ball(c, 50 + k * 12, 38, 9, '#FFCA28'); ball(c, 50 + k * 11, 38, 5.4, '#1A1238'); ball(c, 50 + k * 11 - 2, 36, 1.7, '#FFFFFF');
      });
      poly(c, [[45, 45], [55, 45], [50, 54]], '#FB8C00');
      line(c, [[42, 82], [42, 86]], '#FB8C00', 4); line(c, [[58, 82], [58, 86]], '#FB8C00', 4);
    } },
    tent: { h: 72, k: 1.35, draw: function (c) { // намет, який світиться зсередини
      glow(c, 50, 46, 50, '255,170,80', 0.45);
      poly(c, [[50, 8], [96, 68], [4, 68]], '#FF8A50'); poly(c, [[50, 8], [96, 68], [66, 68]], '#D8653A');
      poly(c, [[50, 24], [66, 68], [34, 68]], '#FFE9A8'); poly(c, [[50, 24], [66, 68], [54, 68]], '#FFD36B');
      line(c, [[50, 8], [50, 2]], '#B0BEC5', 2.5);
      ball(c, 47, 56, 5, '#8D6E63'); ball(c, 43.5, 51.5, 2, '#8D6E63'); ball(c, 50.5, 51.5, 2, '#8D6E63'); // ведмедик усередині
      box(c, 42, 60, 10, 8, 3, '#8D6E63');
    } },
    // --- Космос
    saturn: { h: 104, k: 2.3, float: true, draw: function (c) {
      glow(c, 50, 42, 41, '110,255,210', 0.4);
      ringed(c, 50, 42, 26, -0.28, ['#FFE082', '#FFB74D', '#FFF3E0'], function () { planet(c, 50, 42, 26, '#3FC8A4', MINT); });
    } },
    candy: { h: 104, k: 1.9, float: true, draw: function (c) {
      glow(c, 50, 42, 41, '240,120,220', 0.45);
      ringed(c, 50, 42, 26, 0.3, ['#80DEEA', '#4DD0E1'], function () { planet(c, 50, 42, 26, '#EC79B5', CANDY); });
    } },
    earth: { h: 110, k: 1.7, float: true, draw: function (c) { glow(c, 50, 46, 45, '90,190,255', 0.6); planet(c, 50, 46, 34, '#2196F3', null, EARTH); } },
    moon: { h: 104, k: 1.3, float: true, draw: function (c) {
      planet(c, 50, 50, 36, '#D5DAE8', null, CRATERS);
      line(c, [[50, 15], [50, -2]], '#ECEFF1', 2.5); poly(c, [[50, 1], [72, 1], [72, 13], [50, 13]], '#1E88E5'); poly(c, [[50, 7], [72, 7], [72, 13], [50, 13]], '#FDD835');
    } },
    alien: { h: 122, k: 1.25, frames: 2, float: true, draw: function (c, f) {
      islet(c, 50, 90, 84, '#B39DDB', '#7E57C2'); alien(c, 48, 93, 84, f);
    } },
    crystal: { h: 104, k: 1, float: true, draw: function (c) {
      islet(c, 50, 74, 80, '#9FA8DA', '#5C6BC0'); glow(c, 50, 50, 44, '100,255,240', 0.55);
      [[32, 76, 9, 36, '#4DD0E1', '#B2EBF2'], [68, 76, 10, 42, '#F06292', '#F8BBD0'], [50, 79, 13, 66, '#7C4DFF', '#D1C4E9']].forEach(function (k) {
        poly(c, [[k[0] - k[2], k[1]], [k[0] - k[2], k[1] - k[3] * 0.7], [k[0], k[1] - k[3]], [k[0] + k[2], k[1] - k[3] * 0.7], [k[0] + k[2], k[1]]], k[4]);
        poly(c, [[k[0] - k[2], k[1]], [k[0] - k[2], k[1] - k[3] * 0.7], [k[0], k[1] - k[3]], [k[0] - k[2] * 0.1, k[1]]], k[5]);
      });
    } },
    satellite: { h: 84, k: 1.3, frames: 2, float: true, draw: function (c, f) {
      c.save(); c.translate(50, 36); c.rotate(-0.22);
      [-1, 1].forEach(function (k) {
        const x = k > 0 ? 17 : -47;
        box(c, x, -13, 30, 26, 2, '#E3F2FD'); box(c, x + 1.5, -11.5, 27, 23, 1, '#1E88E5');
        for (let i = 1; i < 4; i++) rect(c, x + i * 7.5, -11.5, 1, 23, '#90CAF9');
        rect(c, x + 1.5, -0.6, 27, 1.2, '#90CAF9');
      });
      rect(c, -18, -2, 36, 4, '#CFD8DC'); box(c, -11, -15, 22, 30, 4, '#ECEFF1'); box(c, -11, -4, 22, 8, 0.1, '#FFB300');
      line(c, [[0, 15], [0, 23]], '#CFD8DC', 2.5);
      c.fillStyle = '#FFFFFF'; c.beginPath(); c.arc(0, 32, 10, Math.PI, TAU); c.fill();
      if (f) glow(c, 0, -19, 13, '255,80,80', 0.95);
      ball(c, 0, -19, 3, f ? '#FF5252' : '#8E2430');
      c.restore();
    } },
    astronaut: { h: 122, k: 0.95, frames: 2, float: true, draw: function (c, f) {
      c.save(); c.translate(50, 52); c.rotate(0.14);
      box(c, -19, -9, 38, 38, 6, '#90A4AE');
      line(c, [[17, 0], [31, -8 - f * 8], [35, -26 - f * 12]], '#FFFFFF', 11); line(c, [[-17, 0], [-31, 12]], '#FFFFFF', 11);
      ball(c, 35, -27 - f * 12, 6.5, '#FF7043'); ball(c, -32, 13, 6.5, '#FF7043');
      line(c, [[-8, 26], [-12, 46]], '#FFFFFF', 13); line(c, [[8, 26], [14, 44]], '#FFFFFF', 13);
      line(c, [[-15, 50], [-9, 50]], '#FF7043', 8); line(c, [[12, 49], [18, 47]], '#FF7043', 8);
      box(c, -18, -8, 36, 38, 11, '#FFFFFF'); box(c, -9, 6, 18, 12, 2, '#CFD8DC'); ball(c, -4, 12, 2.2, '#E53935'); ball(c, 4, 12, 2.2, '#43A047');
      ball(c, 0, -24, 22, '#FFFFFF'); oval(c, 0, -23, 16.5, 14.5, '#FFD8B5');
      c.fillStyle = '#8B5A2B'; c.beginPath(); c.ellipse(0, -28, 15.5, 9.5, 0, Math.PI, TAU); c.fill();
      ball(c, -6, -23, 2.1, '#263238'); ball(c, 6, -23, 2.1, '#263238'); smile(c, 0, -20, 6, '#263238', 2);
      oval(c, -8, -30, 6, 3, 'rgba(255,255,255,0.55)', -0.5);
      c.restore();
    } },
    beacon: { h: 150, k: 0.42, draw: function (c) { // неоновий маячок уздовж дороги
      poly(c, [[36, 148], [64, 148], [56, 60], [44, 60]], '#7E8CE0'); poly(c, [[50, 148], [64, 148], [56, 60], [50, 60]], '#5C68BE');
      rect(c, 40, 100, 20, 7, '#64FFDA'); rect(c, 38, 122, 24, 7, '#FF80DF');
      glow(c, 50, 38, 48, '255,235,120', 0.85); star(c, 50, 38, 26, '#FFF59D');
    } }
  };
  worlds.ART = ART;
  worlds.has = function (key) { return Object.prototype.hasOwnProperty.call(ART, key); };
  worlds.scale = function (key) { return ART[key].k; };

  function canvasOf(w, h) {
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(w));
    cv.height = Math.max(1, Math.round(h));
    return cv;
  }

  const cache = {};
  // Готовий малюнок: size — ширина полотна, frame — кадр руху, flip — дзеркально.
  worlds.sprite = function (key, size, frame, flip) {
    const id = key + '@' + size + '@' + (frame || 0) + (flip ? 'f' : '');
    if (cache[id]) return cache[id];
    const a = ART[key];
    const cv = canvasOf(size, size * a.h / 100);
    const c = cv.getContext('2d');
    if (flip) { c.translate(cv.width, 0); c.scale(-1, 1); }
    c.scale(size / 100, size / 100);
    a.draw(c, frame || 0);
    return (cache[id] = cv);
  };

  // Малюнок на узбіччі: x — середина, y — земля, w — ширина в px, i — номер сегмента.
  worlds.drawSprite = function (ctx, key, x, y, w, t, i, side) {
    const a = ART[key];
    const frame = a.frames ? Math.floor(t * 2.4 + i * 0.7) % a.frames : 0;
    const img = worlds.sprite(key, w > 260 ? 512 : w > 110 ? 256 : 128, frame, side > 0);
    const h = w * a.h / 100;
    if (a.float) y += Math.sin(t * 1.3 + i) * w * 0.03 - w * 0.05;
    ctx.drawImage(img, x - w / 2, y - h, w, h);
  };

  // --- Небо й обрій ----------------------------------------------------------
  function noise(i) {
    const v = Math.sin(i * 127.1 + 11.7) * 43758.5453;
    return v - Math.floor(v);
  }
  function gradient(c, h, stops) {
    const g = c.createLinearGradient(0, 0, 0, h);
    stops.forEach(function (s) { g.addColorStop(s[0], s[1]); });
    return g;
  }
  function stars(c, W, H, n, s, seed) {
    const colors = ['#FFFFFF', '#FFF8D6', '#CFE3FF', '#FFE1F3'];
    for (let i = 0; i < n; i++) {
      c.globalAlpha = 0.45 + 0.55 * noise(seed + i * 3);
      const r = s * (0.1 + 0.2 * Math.pow(noise(seed + i * 7), 3));
      ball(c, noise(seed + i) * W, noise(seed + i * 5 + 2) * H, r, colors[i % 4]);
    }
    c.globalAlpha = 1;
  }
  // Чотирипроменева зірочка, що мерехтить.
  function twinkle(ctx, x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r);
    ctx.fill();
  }
  function hills(c, w, h, base, amp, waves, color) { // хвилі, що сходяться на краях смуги
    c.fillStyle = color;
    c.beginPath(); c.moveTo(0, h);
    for (let i = 0; i <= 120; i++) {
      const a = i / 120 * TAU;
      c.lineTo(i / 120 * w, h - base - amp * (0.5 + 0.35 * Math.sin(a * waves) + 0.15 * Math.sin(a * (waves * 2 + 1) + 1)));
    }
    c.lineTo(w, h); c.closePath(); c.fill();
  }
  function hillTop(x, w, h, base, amp, waves) {
    const a = x / w * TAU;
    return h - base - amp * (0.5 + 0.35 * Math.sin(a * waves) + 0.15 * Math.sin(a * (waves * 2 + 1) + 1));
  }

  // Смуга обрію, що повторюється: {speed — паралакс, w і h у частках, below — частка нижче обрію, draw(c, w, h, s)}.
  // s — «відсоток екрана»: однаковий масштаб на телефоні боком, сторч і на планшеті.
  const LANDS = {
    winter: {
      sky: function (c, W, H, s) {
        c.fillStyle = gradient(c, H, [[0, '#5B9BE0'], [0.45, '#A9CBF2'], [0.75, '#FFD9C4'], [1, '#FFC3A0']]);
        c.fillRect(0, 0, W, H);
        glow(c, W * 0.23, H * 0.72, s * 44, '255,226,150', 0.95);
        ball(c, W * 0.23, H * 0.72, s * 7, '#FFF6D0');
        [[0.62, 0.3, 1], [0.9, 0.5, 0.75], [0.42, 0.18, 0.6]].forEach(function (k) {
          [[-8, 1, 4], [-3, -1.5, 5.4], [3, -1, 5], [8, 1.2, 3.6]].forEach(function (b) { ball(c, W * k[0] + b[0] * s * k[2], H * k[1] + b[1] * s * k[2], b[2] * s * k[2], '#EEF4FD'); });
        });
      },
      strips: [
        { speed: 0.12, h: 30, draw: function (c, w, h, s) { // далекі гори в рожевому світлі
          const n = Math.round(w / (s * 26));
          for (let i = 0; i < n; i++) {
            const x = (i + 0.5) * w / n;
            const ph = s * (15 + 13 * noise(i + 3));
            const hw = w / n * 0.95;
            [0, -w, w].forEach(function (d) {
              if (x + d < -hw || x + d > w + hw) return;
              poly(c, [[x + d - hw, h], [x + d, h - ph], [x + d + hw, h]], '#A8B9E4');
              poly(c, [[x + d, h - ph], [x + d - hw * 0.62, h - ph * 0.38], [x + d - hw * 0.36, h - ph * 0.5], [x + d - hw * 0.14, h - ph * 0.34], [x + d, h - ph * 0.5]], '#FFF1EA');
              poly(c, [[x + d, h - ph], [x + d + hw * 0.5, h - ph * 0.5], [x + d + hw * 0.27, h - ph * 0.55], [x + d + hw * 0.1, h - ph * 0.42], [x + d, h - ph * 0.5]], '#D6DDF6');
            });
          }
        } },
        { speed: 0.3, h: 22, draw: function (c, w, h, s) { // засніжені пагорби: ліс, хатинки
          hills(c, w, h, s * 3.5, s * 7, 2, '#CFE0F5');
          const n = Math.round(w / (s * 4.4));
          for (let i = 0; i < n; i++) {
            if (noise(i + 40) < 0.3) continue;
            const x = i / n * w;
            const f = s * (6 + 5 * noise(i + 9));
            fir(c, x, hillTop(x, w, h, s * 3.5, s * 7, 2) + s * 1.2, f * 0.62, f, '#5FA7A6', '#4A8E93', '#FFFFFF');
          }
          hills(c, w, h, s * 0.5, s * 4.6, 3, '#F3F9FF');
          for (let k = 0; k < 3; k++) {
            const x = w * (0.2 + 0.31 * k);
            const y = hillTop(x, w, h, s * 0.5, s * 4.6, 3) + s;
            rect(c, x - s * 2.6, y - s * 3.2, s * 5.2, s * 3.2, '#8D5B3F');
            poly(c, [[x - s * 3.6, y - s * 3], [x, y - s * 6], [x + s * 3.6, y - s * 3]], '#FFFFFF');
            rect(c, x - s * 0.8, y - s * 2.4, s * 1.6, s * 1.5, '#FFD54F');
          }
        } }
      ],
      live: function (ctx, e) { // канатка: опори їдуть з обрієм, крісла — канатом
        const s = e.s;
        const gap = s * 46;
        const top = e.horizon - s * 21;
        const at = e.shift * 0.3;
        const first = Math.floor(at / gap) - 1;
        const n = Math.ceil(e.W / gap) + 2;
        ctx.strokeStyle = '#5C6F92'; ctx.lineWidth = Math.max(1, s * 0.28);
        ctx.beginPath();
        for (let i = first; i < first + n; i++) {
          const x = i * gap - at;
          ctx.moveTo(x, top); ctx.quadraticCurveTo(x + gap / 2, top + s * 5, x + gap, top);
        }
        ctx.stroke();
        for (let i = first; i <= first + n; i++) {
          const x = i * gap - at;
          rect(ctx, x - s * 0.5, top - s * 0.4, s, s * 19, '#5C6F92'); rect(ctx, x - s * 2, top - s * 0.8, s * 4, s * 0.9, '#465777');
        }
        const step = gap / 2;
        const run = at - e.t * s * 5;
        const colors = ['#E53935', '#FDD835', '#1E88E5', '#43A047'];
        const from = Math.floor(run / step) - 1;
        for (let i = from; i * step - run < e.W + step; i++) {
          const x = i * step - run;
          const k = (((x + at) / gap) % 1 + 1) % 1;
          const y = top + s * 10 * k * (1 - k);
          rect(ctx, x - s * 0.12, y, s * 0.24, s * 2.2, '#465777');
          box(ctx, x - s * 2, y + s * 2, s * 4, s * 3.4, s * 0.9, colors[((i % 4) + 4) % 4]);
          rect(ctx, x - s * 1.4, y + s * 2.6, s * 2.8, s * 1.3, '#E1F5FE');
        }
      }
    },
    night: {
      sky: function (c, W, H, s) {
        c.fillStyle = gradient(c, H, [[0, '#0C1445'], [0.55, '#27357F'], [0.85, '#5A4FA0'], [1, '#8A62AE']]);
        c.fillRect(0, 0, W, H);
        c.save(); c.translate(W * 0.35, H * 0.4); c.rotate(-0.35); c.scale(1, 0.16); // Чумацький Шлях
        glow(c, 0, 0, W * 0.6, '170,180,255', 0.35); c.restore();
        stars(c, W, H * 0.92, 150, s * 1.7, 5);
        const mx = W * 0.8, my = H * 0.5, r = s * 8;
        glow(c, mx, my, r * 3.4, '255,240,190', 0.55);
        ball(c, mx, my, r, '#FFF3C4');
        [[-0.45, -0.4, 0.17], [0.5, -0.5, 0.13], [0.62, 0.2, 0.15], [-0.3, 0.68, 0.12]].forEach(function (k) { ball(c, mx + k[0] * r, my + k[1] * r, k[2] * r, '#F2DD9C'); });
        [-1, 1].forEach(function (k) { // місяць усміхається й дрімає
          c.strokeStyle = '#A9824A'; c.lineWidth = r * 0.08; c.lineCap = 'round';
          c.beginPath(); c.arc(mx + k * r * 0.32, my - r * 0.08, r * 0.15, 0.1 * Math.PI, 0.9 * Math.PI); c.stroke();
          oval(c, mx + k * r * 0.52, my + r * 0.2, r * 0.13, r * 0.08, '#FFC9A0');
        });
        smile(c, mx, my + r * 0.18, r * 0.24, '#A9824A', r * 0.08);
      },
      strips: [
        { speed: 0.12, h: 18, draw: function (c, w, h, s) { hills(c, w, h, s * 3, s * 11, 3, '#39428F'); hills(c, w, h, s, s * 8, 4, '#2E3780'); } },
        { speed: 0.3, h: 24, draw: function (c, w, h, s) { // містечко з вогниками у вікнах
          const n = Math.round(w / (s * 7));
          for (let i = 0; i < n; i++) {
            const bw = w / n;
            const x = i * bw;
            const bh = s * (6 + 12 * noise(i + 21));
            rect(c, x + bw * 0.05, h - bh, bw * 0.9, bh, i % 2 ? '#232B66' : '#2A3374');
            if (noise(i + 3) > 0.5) poly(c, [[x, h - bh], [x + bw / 2, h - bh - s * 3.4], [x + bw, h - bh]], '#4A3C7E');
            for (let y = 0; y < Math.floor(bh / (s * 2.7)); y++) for (let k = 0; k < 2; k++) {
              if (noise(i * 7 + y * 3 + k * 11) > 0.38) rect(c, x + bw * (0.2 + 0.36 * k), h - bh + s * (1 + y * 2.7), bw * 0.22, s * 1.4, ['#FFD866', '#FFE9A8', '#FFB74D'][(i + y) % 3]);
            }
          }
          c.save(); c.translate(0, h); c.scale(1, 0.12); glow(c, w / 2, 0, w / 2, '255,190,110', 0.4); c.restore();
        } }
      ],
      live: function (ctx, e) {
        const s = e.s;
        ctx.fillStyle = '#FFFFFF';
        for (let i = 0; i < 9; i++) {
          const k = Math.sin(e.t * 1.6 + i * 1.9);
          if (k > 0) twinkle(ctx, noise(i + 60) * e.W, e.horizon * (0.1 + 0.55 * noise(i + 80)), s * 1.9 * k);
        }
      },
      mid: function (ctx, e) { // оглядове колесо між пагорбами й містечком
        const s = e.s;
        const span = Math.max(e.W * 1.5, s * 150);
        const x = ((e.W * 0.3 - e.shift * 0.2) % span + span) % span - s * 15;
        if (x > e.W + s * 15) return;
        const y = e.horizon - s * 18;
        const r = s * 12;
        ctx.strokeStyle = '#8C9BE8'; ctx.lineWidth = s * 0.5;
        ctx.beginPath();
        ctx.moveTo(x, y); ctx.lineTo(x - s * 6, e.horizon); ctx.moveTo(x, y); ctx.lineTo(x + s * 6, e.horizon);
        for (let i = 0; i < 4; i++) {
          const a = e.t * 0.25 + i * Math.PI / 4;
          ctx.moveTo(x - Math.cos(a) * r, y - Math.sin(a) * r); ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
        }
        ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, TAU);
        ctx.stroke();
        const colors = ['#FF5F7E', '#FFD54F', '#4DD0E1', '#AED581'];
        for (let i = 0; i < 8; i++) {
          const a = e.t * 0.25 + i * Math.PI / 4;
          ball(ctx, x + Math.cos(a) * r, y + Math.sin(a) * r + s * 0.6, s * 1.6, colors[i % 4]);
        }
        ball(ctx, x, y, s * 1.5, '#FFF59D');
      }
    },
    space: {
      whole: true, // небо й під дорогою: вона ширяє серед зірок
      sky: function (c, W, H, s) {
        c.fillStyle = gradient(c, H, [[0, '#150C42'], [0.42, '#3A1B7A'], [0.6, '#2B2583'], [1, '#0E1148']]);
        c.fillRect(0, 0, W, H);
        [[0.15, 0.25, 60, '255,90,190', 0.4], [0.85, 0.3, 55, '60,190,255', 0.38], [0.5, 0.5, 70, '190,100,255', 0.38],
          [0.1, 0.85, 60, '50,140,255', 0.32], [0.92, 0.8, 60, '255,80,170', 0.28]].forEach(function (k) { glow(c, W * k[0], H * k[1], s * k[2], k[3], k[4]); });
        stars(c, W, H, 300, s * 1.8, 9);
      },
      strips: [
        { speed: 0.1, w: 2.4, h: 46, below: 10, draw: function (c, w, h, s) {
          const y = h - s * 10; // обрій
          [0, -w, w].forEach(function (d) {
            const a = d + w * 0.12;
            glow(c, a, y - s * 15, s * 20, '255,170,90', 0.45);
            ringed(c, a, y - s * 15, s * 13, -0.3, ['#FFE0B2', '#F0A55B', '#FFF3E0'], function () { planet(c, a, y - s * 15, s * 13, '#FFA552', GAS); });
            planet(c, d + w * 0.32, y - s * 25, s * 4, '#D5DAE8', null, CRATERS);
            glow(c, d + w * 0.45, y - s * 9, s * 16, '90,190,255', 0.6);
            planet(c, d + w * 0.45, y - s * 9, s * 10, '#2196F3', null, EARTH);
            ringed(c, d + w * 0.66, y - s * 19, s * 7, 0.35, ['#80DEEA', '#4DD0E1'], function () { planet(c, d + w * 0.66, y - s * 19, s * 7, '#EC79B5', CANDY); });
            planet(c, d + w * 0.83, y - s * 10, s * 8, '#7ED6A5', [[-0.4, 0.15, '#B8F0CF'], [0.25, 0.2, '#4DB385']]);
          });
        } }
      ],
      live: function (ctx, e) {
        const s = e.s;
        ctx.fillStyle = '#FFFFFF';
        for (let i = 0; i < 9; i++) {
          const k = Math.sin(e.t * 1.8 + i * 2.3);
          if (k > 0) twinkle(ctx, noise(i + 30) * e.W, e.H * (0.05 + 0.4 * noise(i + 50)), s * 2.2 * k);
        }
        if (e.quiet) return;
        // Ракета стартує збоку від дороги: спершу димить, далі злітає щоразу швидше.
        const cycle = e.t % 13;
        const n = Math.floor(e.t / 13);
        if (cycle > 7) return;
        const x = e.W * (n % 2 ? 0.86 : 0.13);
        const up = Math.max(0, cycle - 1.4);
        const base = e.horizon + s * 3;
        const y = base - s * 2.2 * up * up;
        for (let i = 0; i < 12; i++) { // клуби диму лишаються там, де вона летіла
          const age = cycle - i * 0.28;
          if (age < 0) continue;
          const u = Math.max(0, i * 0.28 - 1.4);
          const a = Math.max(0, 0.75 - age * 0.16);
          if (a <= 0) continue;
          ball(ctx, x + Math.sin(i * 2.4) * s * (1 + age * 0.8), base - s * 2.2 * u * u + s, s * (1.4 + age * 0.7), 'rgba(235,225,255,' + a.toFixed(2) + ')');
        }
        worlds.drawRocket(ctx, x + (up ? 0 : Math.sin(e.t * 50) * s * 0.15), y, s * 13, e.t);
      }
    }
  };

  // Ракета носом угору; y — низ корпусу, h — висота.
  worlds.drawRocket = function (ctx, x, y, h, t) {
    const u = h / 100;
    const f = 1 + 0.25 * Math.sin(t * 40);
    poly(ctx, [[x - 13 * u, y - 4 * u], [x, y + 42 * u * f], [x + 13 * u, y - 4 * u]], '#FF9800');
    poly(ctx, [[x - 7 * u, y - 4 * u], [x, y + 24 * u * f], [x + 7 * u, y - 4 * u]], '#FFF59D');
    poly(ctx, [[x - 16 * u, y - 36 * u], [x - 33 * u, y], [x - 12 * u, y - 8 * u]], '#E53935');
    poly(ctx, [[x + 16 * u, y - 36 * u], [x + 33 * u, y], [x + 12 * u, y - 8 * u]], '#C62828');
    ctx.fillStyle = '#FAFAFA';
    ctx.beginPath(); ctx.moveTo(x, y - 100 * u);
    ctx.bezierCurveTo(x + 27 * u, y - 72 * u, x + 22 * u, y - 24 * u, x + 13 * u, y - 4 * u); ctx.lineTo(x - 13 * u, y - 4 * u);
    ctx.bezierCurveTo(x - 22 * u, y - 24 * u, x - 27 * u, y - 72 * u, x, y - 100 * u); ctx.fill();
    ctx.fillStyle = '#E53935';
    ctx.beginPath(); ctx.moveTo(x, y - 100 * u);
    ctx.quadraticCurveTo(x + 14 * u, y - 86 * u, x + 17 * u, y - 72 * u); ctx.lineTo(x - 17 * u, y - 72 * u);
    ctx.quadraticCurveTo(x - 14 * u, y - 86 * u, x, y - 100 * u); ctx.fill();
    ball(ctx, x, y - 52 * u, 10 * u, '#90A4AE'); ball(ctx, x, y - 52 * u, 7 * u, '#4FC3F7');
  };

  // Літаюча тарілка з інопланетянином під куполом. w — ширина в px, spin — радіє (0..1).
  worlds.drawUfo = function (ctx, x, y, w, t, spin) {
    const u = w / 100;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(t * 2.2) * 0.1 + spin * Math.sin(t * 18) * 0.2);
    ctx.fillStyle = 'rgba(130,255,200,' + (0.22 + 0.08 * Math.sin(t * 6)).toFixed(3) + ')'; // промінь
    ctx.beginPath(); ctx.moveTo(-14 * u, 8 * u); ctx.lineTo(-30 * u, 46 * u); ctx.lineTo(30 * u, 46 * u); ctx.lineTo(14 * u, 8 * u); ctx.fill();
    alien(ctx, 0, 6 * u, 44 * u, 0.5 + 0.5 * Math.sin(t * 9));
    ctx.fillStyle = 'rgba(190,240,255,0.32)';
    ctx.beginPath(); ctx.ellipse(0, -8 * u, 25 * u, 33 * u, 0, Math.PI, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.6 * u;
    ctx.beginPath(); ctx.ellipse(0, -8 * u, 21 * u, 28 * u, 0, Math.PI * 1.08, Math.PI * 1.4); ctx.stroke();
    oval(ctx, 0, 3 * u, 50 * u, 13 * u, '#7E57C2'); oval(ctx, 0, -1 * u, 47 * u, 11 * u, '#D1C4E9'); oval(ctx, 0, -3 * u, 27 * u, 6 * u, '#9575CD');
    const colors = ['#FFEB3B', '#FF5F9E', '#40E0FF', '#B2FF59'];
    for (let i = 0; i < 7; i++) {
      const k = (i - 3) / 3;
      ball(ctx, k * 40 * u, (6 - 4.5 * k * k) * u, 3.4 * u, colors[(i + Math.floor(t * 6)) % 4]);
    }
    ctx.restore();
  };

  // --- Живий світ однієї гонки -----------------------------------------------
  // Де з'являється сюрприз (частка траси): одразу за воротами, коли читати нічого.
  worlds.SURPRISE_FRACS = [0.128, 0.41, 0.89];
  const SHOW_SEC = { sled: 6, star: 3, ufo: 5.5 };
  const LEAVE = { sled: 4.2, ufo: 4.4 }; // з цієї миті мчить геть
  const KIND = { winter: 'sled', night: 'star', space: 'ufo' };

  // r — гонка; повертає null для трас, які малює сама race.js.
  worlds.create = function (trackDef, r) {
    const land = LANDS[trackDef.world];
    if (!land) return null;
    const w = { show: null, whole: !!land.whole };
    let layers = null;
    let next = 0;

    function prepare(W, H) {
      if (layers && layers.W === W && layers.H === H) return layers;
      const s = Math.min(H, W * 1.6) / 100;
      const skyH = land.whole ? H : Math.ceil(H / 2) + 2;
      const sky = canvasOf(W, skyH);
      land.sky(sky.getContext('2d'), W, skyH, s);
      layers = { W: W, H: H, s: s, sky: sky, strips: land.strips.map(function (d) {
        const cv = canvasOf(Math.max(W, H, s * 100) * (d.w || 1.4), d.h * s);
        d.draw(cv.getContext('2d'), cv.width, cv.height, s);
        return cv;
      }) };
      return layers;
    }

    w.update = function (dt, carZ) {
      if (w.show) {
        const o = w.show;
        o.t += dt;
        if (o.joy > 0) o.joy = Math.max(0, o.joy - dt);
        if (o.t >= SHOW_SEC[o.show]) { w.show = null; return; }
        if (r.stopScene && o.t < LEAVE[o.show]) o.t = LEAVE[o.show]; // на зупинці увагу не відвертаємо
        if (o.show === 'sled') { // наздоганяє збоку, їде поруч, махає і мчить уперед
          const k = o.t;
          const ahead = k < 1.6 ? utils.lerp(-650, 1300, utils.easeInOut(k / 1.6)) : k < LEAVE.sled ? 1300 + 150 * Math.sin((k - 1.6) * 2.4) : 1300 + Math.pow(k - LEAVE.sled, 2) * 2600;
          o.z = carZ + ahead;
          o.x = o.side * (1.24 + 0.04 * Math.sin(k * 3));
          o.lift = Math.abs(Math.sin(k * 3.2)) * 60 + o.joy * 500 * Math.abs(Math.sin(o.joy * 7));
        } else if (o.show === 'ufo') {
          // Спускається згори, пливе перед нами й злітає. Під'їхали до воріт — злітає раніше.
          if (o.t < LEAVE.ufo && signAhead(carZ)) o.t = LEAVE.ufo;
          o.z = carZ + 1500;
          o.x = o.side * 0.62 * Math.cos(o.t * 0.9);
        }
        return;
      }
      if (r.state !== 'running' || r.stopScene || next >= worlds.SURPRISE_FRACS.length) return;
      if (carZ < worlds.SURPRISE_FRACS[next] * r.length) return;
      next++;
      w.show = { show: KIND[trackDef.world], t: 0, joy: 0, side: next % 2 ? -1 : 1, z: carZ - 5000, x: 9, lift: 0, seen: null };
    };

    function signAhead(carZ) { // чи є ворота ближче за 24 сегменти
      const from = Math.floor(carZ / SEG_LEN);
      for (let i = from; i < Math.min(from + 24, r.segments.length); i++) {
        if (r.segments[i].sprites.some(function (s) { return s.type === 'sign'; })) return true;
      }
      return false;
    }

    // Що їде чи летить серед машин, у порядку від дальніх до ближніх.
    w.movers = function () { return w.show && w.show.show !== 'star' ? [w.show] : []; };

    // Дотик по сюрпризу: повертає {x, y}, якщо влучили. Кермо це не чіпає, коли він у небі.
    w.tap = function (x, y, reach) {
      const o = w.show;
      if (!o || !o.seen || o.joy > 0 || Math.hypot(x - o.seen.x, y - o.seen.y) > Math.max(reach, o.seen.r)) return null;
      o.joy = 1.2;
      if (o.show === 'star') w.show = null;
      return { x: o.seen.x, y: o.seen.y };
    };

    w.drawSky = function (ctx, W, H, shift, t, quiet) {
      const L = prepare(W, H);
      const e = { W: W, H: H, s: L.s, horizon: H / 2, shift: shift, t: t, quiet: quiet };
      ctx.drawImage(L.sky, 0, 0);
      if (land !== LANDS.winter) land.live(ctx, e);
      if (w.show && w.show.show === 'star') drawShootingStar(ctx, e);
      L.strips.forEach(function (cv, i) {
        const d = land.strips[i];
        const x0 = -(((shift * d.speed) % cv.width) + cv.width) % cv.width;
        const y = Math.round(H / 2 + 2 - cv.height + (d.below || 0) * L.s);
        for (let x = Math.round(x0); x < W; x += cv.width) ctx.drawImage(cv, x, y);
        if (i === 0 && land.mid) land.mid(ctx, e);
        if (i === 0 && land === LANDS.winter) land.live(ctx, e);
      });
    };

    function drawShootingStar(ctx, e) {
      const o = w.show;
      const k = o.t / SHOW_SEC.star;
      const dir = o.side;
      const x = e.W * (0.5 + dir * (0.42 - 0.5 * k));
      const y = e.horizon * (0.2 + 0.42 * k);
      const r2 = e.s * 3.4;
      const fade = Math.min(1, o.t * 3, (1 - k) * 5);
      const tx = dir * e.s * 34, ty = -e.s * 12;
      ctx.save();
      ctx.globalAlpha = fade;
      const g = ctx.createLinearGradient(x, y, x + tx, y + ty);
      g.addColorStop(0, 'rgba(255,244,170,0.95)'); g.addColorStop(1, 'rgba(160,190,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(x - r2 * 0.2, y - r2 * 0.75); ctx.lineTo(x + tx, y + ty); ctx.lineTo(x + r2 * 0.2, y + r2 * 0.75); ctx.fill();
      ball(ctx, x, y, r2 * 1.7, 'rgba(255,244,170,0.3)');
      ctx.translate(x, y); ctx.rotate(e.t * 3);
      star(ctx, 0, 0, r2 * 1.25, '#FFB300'); star(ctx, 0, 0, r2 * 0.95, '#FFF59D');
      ctx.restore();
      o.seen = { x: x, y: y, r: r2 * 2.5 };
    }

    // Сніг падає позаду ближніх предметів, тож не закриває ні букв, ні машин.
    w.drawWeather = function (ctx, W, H, t, shift) {
      if (trackDef.world !== 'winter') return;
      const s = layers.s;
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath();
      for (let i = 0; i < 70; i++) {
        const big = 0.35 + 0.65 * noise(i + 5);
        const x = (((noise(i) * W + Math.sin(t * 0.8 + i) * s * 3 - shift * 0.5 * big) % W) + W) % W;
        const y = (noise(i + 200) * H * 0.8 + t * s * 9 * big) % (H * 0.8);
        const q = s * 0.62 * big;
        ctx.moveTo(x + q, y); ctx.arc(x, y, q, 0, TAU);
      }
      ctx.fill();
    };

    // x, y — точка дороги під сюрпризом; unit — px на світову одиницю; z — відстань від камери.
    w.drawMover = function (ctx, o, x, y, unit, z, W, H, t) {
      const m = Math.min(W, H);
      if (o.show === 'sled') {
        const wd = m * 0.3 * 2200 / z;
        const top = y - o.lift * unit;
        const img = worlds.sprite('sled', wd > 200 ? 512 : 256, Math.floor(t * 5) % 2, false);
        ctx.save();
        ctx.translate(x, top - wd * 0.42);
        ctx.rotate(Math.sin(t * 6) * 0.05 + (o.joy > 0 ? (1.2 - o.joy) / 1.2 * TAU : 0));
        ctx.drawImage(img, -wd / 2, -wd * 0.42, wd, wd * 0.84);
        ctx.restore();
        o.seen = { x: x, y: top - wd * 0.42, r: wd * 0.55 };
      } else {
        const wd = m * 0.44;
        const down = utils.easeInOut(Math.min(1, o.t / 1.3));
        const away = Math.max(0, o.t - LEAVE.ufo);
        const uy = utils.lerp(-wd, H * 0.27, down) + Math.sin(t * 2.6) * wd * 0.05 - away * away * H * 1.1;
        worlds.drawUfo(ctx, x, uy, wd, t, Math.min(1, o.joy));
        o.seen = { x: x, y: uy, r: wd * 0.6 };
      }
    };
    return w;
  };

  root.worlds = worlds;
  if (typeof module !== 'undefined' && module.exports) module.exports = worlds;
})(typeof window !== 'undefined' ? (window.RG = window.RG || {}) : {});
