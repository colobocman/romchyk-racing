(function (root) {
  'use strict';
  const sprites = {};

  sprites.CHARACTERS = [
    { id: 'romchyk',  name: 'Ромчик',   hair: '#8B5A2B', shirt: '#E53935', skin: '#FFD8B5', hello: 'Я готовий! Поїхали!' },
    { id: 'matviyko', name: 'Матвійко', hair: '#3E2723', shirt: '#1E88E5', skin: '#FFD8B5', hello: 'Чур я перший!' },
    { id: 'andriyko', name: 'Андрійко', hair: '#FBC02D', shirt: '#43A047', skin: '#FFE0BD', hello: 'Мотор уже гуде!' },
    { id: 'miya',     name: 'Мія',      hair: '#5D4037', shirt: '#8E24AA', skin: '#FFD8B5', bow: '#F06292', hello: 'Я готова! Поїхали!' }
  ];

  sprites.CAR_TYPES = [
    { id: 'race',   label: 'Червона гоночна',     color: '#E53935', accent: '#FFCDD2', shape: 'race' },
    { id: 'jeep',   label: 'Синій джип',           color: '#1E88E5', accent: '#BBDEFB', shape: 'jeep' },
    { id: 'buggy',  label: 'Зелений баггі',        color: '#43A047', accent: '#C8E6C9', shape: 'buggy' },
    { id: 'pickup', label: 'Жовтий пікап',         color: '#FDD835', accent: '#FFF9C4', shape: 'pickup' },
    { id: 'cabrio', label: 'Фіолетовий кабріолет', color: '#8E24AA', accent: '#E1BEE7', shape: 'cabrio' },
    { id: 'bolid',  label: 'Райдужний болід',      color: '#E53935', accent: '#FFF', shape: 'race', rainbow: true }
  ];

  // Машини-подарунки: по одній за кожен із перших фінішів, саме в такому порядку.
  sprites.GIFT_CARS = [
    { id: 'moto',    label: 'Мотоцикл',           color: '#E53935', accent: '#FFEB3B', shape: 'moto' },
    { id: 'police',  label: 'Поліцейська машина', color: '#FFFFFF', accent: '#1565C0', shape: 'police' },
    { id: 'fire',    label: 'Пожежна машина',     color: '#E53935', accent: '#FFFFFF', shape: 'fire' },
    { id: 'tractor', label: 'Трактор',            color: '#43A047', accent: '#FDD835', shape: 'tractor' }
  ];

  sprites.car = function (id) {
    return sprites.CAR_TYPES.concat(sprites.GIFT_CARS).filter(function (c) { return c.id === id; })[0] || null;
  };

  // Поліцейська машина із зупинки: вона супроводжує.
  sprites.POLICE_CAR = { id: 'police', label: '', color: '#FFFFFF', accent: '#1565C0', shape: 'police' };
  sprites.POLICE_DRIVER = { id: 'police', hair: '#1A237E', shirt: '#1565C0', skin: '#FFD8B5' };

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function roundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // --- Машинки: маленька справжня 3D-модель -------------------------------
  // Машина складена з коробок і коліс у власних координатах (x — праворуч,
  // y — вгору, z — вперед; ширина машини = 1). Модель повертаємо на кут yaw і
  // проєктуємо на екран, тож у повороті видно борт, дах і повернуті колеса.

  const PITCH_SIN = 0.3;   // камера дивиться трохи згори
  const PITCH_COS = 0.95;
  const DEPTH = 0.16;      // наскільки дальші частини менші за ближчі
  const MAX_YAW = 0.5;
  const RAINBOW = ['#E53935', '#FB8C00', '#FDD835', '#43A047', '#1E88E5', '#8E24AA'];

  const shadeCache = {};
  function shade(hex, k) { // k > 0 — світліше, k < 0 — темніше
    const key = hex + k;
    if (shadeCache[key]) return shadeCache[key];
    const full = hex.length === 4 ? '#' + hex[1] + hex[1] + hex[2] + hex[2] + hex[3] + hex[3] : hex;
    const out = [1, 3, 5].map(function (i) {
      const v = parseInt(full.slice(i, i + 2), 16);
      return Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k));
    });
    return (shadeCache[key] = 'rgb(' + out.join(',') + ')');
  }

  function hull(pts) { // опукла оболонка — силует колеса під будь-яким кутом
    const p = pts.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    function half(list) {
      const out = [];
      list.forEach(function (c) {
        while (out.length > 1) {
          const a = out[out.length - 2];
          const b = out[out.length - 1];
          if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0) break;
          out.pop();
        }
        out.push(c);
      });
      out.pop();
      return out;
    }
    return half(p).concat(half(p.reverse()));
  }

  function makePen(ctx, w, yaw, rear) {
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const pen = { side: yaw >= 0 ? 1 : -1, turned: Math.abs(sin) > 0.02 }; // side: який борт видно (1 — правий)

    pen.at = function (x, y, z) {
      const zr = z * cos - x * sin - rear;
      const f = w / (1 + zr * DEPTH);
      return [(x * cos + z * sin) * f, -(y * PITCH_COS + zr * PITCH_SIN) * f];
    };
    pen.fill = function (pts, color, soft) {
      ctx.beginPath();
      pts.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); });
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      if (soft) { // обведення тим самим кольором заокруглює кути
        ctx.strokeStyle = color;
        ctx.lineWidth = soft * w;
        ctx.stroke();
      }
    };
    pen.quad = function (a, b, c, d, color, soft) {
      pen.fill([pen.at(a[0], a[1], a[2]), pen.at(b[0], b[1], b[2]), pen.at(c[0], c[1], c[2]), pen.at(d[0], d[1], d[2])], color, soft);
    };
    // Прямокутник на задній стінці та на видимому борту.
    pen.back = function (x0, x1, y0, y1, z, color, soft) {
      pen.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], color, soft);
    };
    pen.flank = function (x, y0, y1, z0, z1, color, soft) {
      if (!pen.turned) return; // їдемо рівно — бортів не видно
      const sx = x * pen.side;
      pen.quad([sx, y0, z0], [sx, y0, z1], [sx, y1, z1], [sx, y1, z0], color, soft);
    };
    // Бокове скло, звужене догори: [x, y, z-зад, z-перед] знизу і зверху.
    pen.sideGlass = function (lo, hi) {
      if (!pen.turned) return;
      const s = pen.side;
      pen.quad([s * lo[0], lo[1], lo[2]], [s * lo[0], lo[1], lo[3]], [s * hi[0], hi[1], hi[3]], [s * hi[0], hi[1], hi[2]], GLASS, 0.02);
    };
    // Коробка: b = {x: півширина, y0, y1, z0: зад, z1: перед, tx, tr, tf: звуження догори}.
    pen.box = function (b, color, soft) {
      const s = soft === undefined ? 0.03 : soft;
      const cx = b.cx || 0;
      const tx = b.x - (b.tx || 0);
      const zr = b.z0 + (b.tr || 0);
      const zf = b.z1 - (b.tf || 0);
      const sd = pen.side;
      if (pen.turned) {
        pen.quad([cx + sd * b.x, b.y0, b.z0], [cx + sd * b.x, b.y0, b.z1], [cx + sd * tx, b.y1, zf], [cx + sd * tx, b.y1, zr], shade(color, -0.28), s);
      }
      pen.quad([cx - tx, b.y1, zr], [cx + tx, b.y1, zr], [cx + tx, b.y1, zf], [cx - tx, b.y1, zf], shade(color, 0.22), s);
      pen.quad([cx - b.x, b.y0, b.z0], [cx + b.x, b.y0, b.z0], [cx + tx, b.y1, zr], [cx - tx, b.y1, zr], color, s);
    };
    // Колесо — циліндр; turn — додатковий поворот керованих передніх коліс.
    pen.wheel = function (x, z, r, t, turn) {
      const tc = Math.cos(turn || 0);
      const ts = Math.sin(turn || 0);
      function ring(dx, k) {
        const out = [];
        for (let i = 0; i < 14; i++) {
          const a = i / 14 * Math.PI * 2;
          const dz = Math.cos(a) * r * k;
          out.push(pen.at(x + dx * tc + dz * ts, r + Math.sin(a) * r * k, z + dz * tc - dx * ts));
        }
        return out;
      }
      pen.fill(hull(ring(-t / 2, 1).concat(ring(t / 2, 1))), '#263238', 0.015);
      const total = yaw + (turn || 0);
      if (Math.abs(total) > 0.05) {
        const face = (total > 0 ? 1 : -1) * t / 2;
        pen.fill(ring(face, 0.62), pen.hub || '#B0BEC5');
        pen.fill(ring(face, 0.25), '#607D8B');
      }
    };
    pen.ball = function (x, y, z, r, color, from, to) {
      const p = pen.at(x, y, z);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(p[0], p[1], r * w, from === undefined ? 0 : from, to === undefined ? Math.PI * 2 : to);
      ctx.fill();
    };
    pen.rod = function (pts, color, width) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width * w;
      ctx.beginPath();
      pts.forEach(function (q, i) {
        const p = pen.at(q[0], q[1], q[2]);
        if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]);
      });
      ctx.stroke();
    };
    return pen;
  }

  // Гонщик зі спини: плечі, потилиця, вуха; голова трохи повертається в бік повороту.
  function drawDriver(pen, d, y, z, steer, k) {
    const r = 0.135 * (k || 1);
    const look = steer * 0.05;
    pen.box({ x: 0.17 * (k || 1), y0: y - 0.08, y1: y, z0: z - 0.05, z1: z + 0.08, tx: 0.05 }, d.shirt, 0.04);
    pen.ball(look - r * 0.95, y + r * 0.75, z, r * 0.25, d.skin);
    pen.ball(look + r * 0.95, y + r * 0.75, z, r * 0.25, d.skin);
    pen.ball(look, y + r * 0.8, z, r, d.skin);
    pen.ball(look, y + r * 0.95, z, r * 1.04, d.hair, Math.PI * 0.94, Math.PI * 2.06);
    pen.ball(look, y + r * 0.98, z, r * 0.92, d.hair);
    if (d.bow) {
      pen.ball(look + r * 0.45, y + r * 1.95, z, r * 0.34, d.bow);
      pen.ball(look + r * 1.05, y + r * 1.7, z, r * 0.34, d.bow);
    }
  }

  const GLASS = '#B3E5FC';
  const DARK = '#37474F';

  // Опис форм: колеса (x, зад/перед, радіус, товщина) і кузов, який малює body().
  const MODELS = {
    race: {
      rear: -0.78, wx: 0.39, wr: -0.5, wf: 0.5, r: 0.175, rf: 0.15, t: 0.19, wfx: 0.34,
      body: function (pen, c, o) {
        pen.box({ x: 0.34, y0: 0.07, y1: 0.12, z0: 0.74, z1: 0.86 }, shade2(c.color)); // переднє крило
        pen.box({ x: 0.13, y0: 0.1, y1: 0.24, z0: 0.15, z1: 0.8, tx: 0.03, tf: 0.15 }, c.color); // ніс
        o.stripes(pen, { x: 0.35, y0: 0.1, y1: 0.31, z0: -0.4, z1: 0.26, tf: 0.12 }, c);  // бокові понтони
        o.stripes(pen, { x: 0.24, y0: 0.11, y1: 0.4, z0: -0.72, z1: 0.25, tx: 0.04, tf: 0.2 }, c); // кузов
        if (o.driver) drawDriver(pen, o.driver, 0.47, -0.1, o.steer);
        else pen.box({ x: 0.1, y0: 0.38, y1: 0.43, z0: -0.2, z1: 0.05 }, DARK);
        pen.box({ x: 0.07, y0: 0.36, y1: 0.46, z0: -0.5, z1: -0.22, tf: 0.05 }, c.color); // повітрозабірник
      },
      over: function (pen, c, o) { // антикрило — найближче до камери
        pen.back(-0.26, -0.21, 0.3, 0.56, -0.72, DARK);
        pen.back(0.21, 0.26, 0.3, 0.56, -0.72, DARK);
        o.stripes(pen, { x: 0.45, y0: 0.54, y1: 0.61, z0: -0.8, z1: -0.6 }, c.rainbow ? c : { color: shade2(c.color) });
        pen.flank(0.46, 0.46, 0.66, -0.82, -0.58, c.accent, 0.02);
      },
      lights: [0.09, 0.17, 0.2, 0.28, -0.73], plate: null, exhaust: [0.12, 0.17, -0.74]
    },
    jeep: {
      rear: -0.74, wx: 0.39, wr: -0.45, wf: 0.48, r: 0.2, rf: 0.2, t: 0.18,
      body: function (pen, c, o) {
        pen.box({ x: 0.42, y0: 0.18, y1: 0.46, z0: -0.7, z1: 0.75, tf: 0.05 }, c.color);
        pen.flank(0.425, 0.24, 0.29, -0.68, 0.7, c.accent);
        pen.box({ x: 0.4, y0: 0.46, y1: 0.8, z0: -0.7, z1: 0.2, tx: 0.05, tf: 0.16, tr: 0.04 }, c.color);
        pen.sideGlass([0.395, 0.52, -0.6, 0.06], [0.365, 0.74, -0.57, -0.03]);
        pen.back(-0.31, 0.31, 0.51, 0.74, -0.7, '#455A64', 0.03);
        if (o.driver) drawDriver(pen, o.driver, 0.54, -0.69, o.steer, 0.72);
        pen.back(-0.31, 0.31, 0.49, 0.52, -0.71, c.color, 0.02);
        pen.rod([[-0.3, 0.83, -0.6], [-0.3, 0.83, 0]], DARK, 0.03); // рейлінги
        pen.rod([[0.3, 0.83, -0.6], [0.3, 0.83, 0]], DARK, 0.03);
        pen.ball(0, 0.33, -0.76, 0.13, '#263238');                  // запаска
        pen.ball(0, 0.33, -0.76, 0.065, c.accent);
      },
      lights: [0.27, 0.38, 0.3, 0.41, -0.71], plate: null, exhaust: [0.28, 0.16, -0.72]
    },
    buggy: {
      rear: -0.68, wx: 0.39, wr: -0.42, wf: 0.5, r: 0.23, rf: 0.2, t: 0.2,
      body: function (pen, c, o) {
        pen.box({ x: 0.27, y0: 0.16, y1: 0.4, z0: -0.62, z1: 0.7, tx: 0.03, tf: 0.2 }, c.color);
        pen.box({ x: 0.22, y0: 0.4, y1: 0.42, z0: -0.35, z1: 0.15 }, DARK);
        pen.rod([[-0.25, 0.4, 0.2], [-0.2, 0.84, 0], [0.2, 0.84, 0], [0.25, 0.4, 0.2]], DARK, 0.04);
        if (o.driver) drawDriver(pen, o.driver, 0.47, -0.15, o.steer);
        pen.rod([[-0.2, 0.84, 0], [-0.22, 0.84, -0.4]], DARK, 0.04);
        pen.rod([[0.2, 0.84, 0], [0.22, 0.84, -0.4]], DARK, 0.04);
        pen.rod([[-0.27, 0.4, -0.55], [-0.22, 0.84, -0.4], [0.22, 0.84, -0.4], [0.27, 0.4, -0.55]], DARK, 0.045);
        pen.box({ x: 0.16, y0: 0.26, y1: 0.4, z0: -0.68, z1: -0.5 }, '#78909C'); // мотор ззаду
      },
      lights: [0.17, 0.25, 0.28, 0.36, -0.64], plate: null, exhaust: [0.1, 0.2, -0.69]
    },
    pickup: {
      rear: -0.82, wx: 0.39, wr: -0.5, wf: 0.52, r: 0.185, rf: 0.185, t: 0.17,
      body: function (pen, c, o) {
        pen.box({ x: 0.42, y0: 0.17, y1: 0.44, z0: -0.8, z1: 0.82, tf: 0.06 }, c.color);
        pen.flank(0.425, 0.22, 0.27, -0.78, 0.78, shade2(c.color));
        pen.box({ x: 0.38, y0: 0.44, y1: 0.78, z0: -0.1, z1: 0.46, tx: 0.06, tf: 0.18, tr: 0.03 }, c.color);
        pen.sideGlass([0.37, 0.5, -0.04, 0.36], [0.335, 0.72, -0.02, 0.24]);
        pen.back(-0.28, 0.28, 0.5, 0.72, -0.1, '#455A64', 0.03);
        if (o.driver) drawDriver(pen, o.driver, 0.53, -0.09, o.steer, 0.75);
        pen.quad([-0.36, 0.445, -0.74], [0.36, 0.445, -0.74], [0.36, 0.445, -0.14], [-0.36, 0.445, -0.14], '#5D4037'); // кузов зсередини
        pen.box({ x: 0.1, cx: -0.16, y0: 0.44, y1: 0.6, z0: -0.5, z1: -0.28 }, '#FF7043');  // вантаж
        pen.box({ x: 0.1, cx: 0.14, y0: 0.44, y1: 0.56, z0: -0.5, z1: -0.28 }, '#26A69A');
        pen.back(-0.4, 0.4, 0.24, 0.49, -0.8, c.color, 0.03);                                // задній борт
        pen.back(-0.22, 0.22, 0.34, 0.42, -0.81, c.accent, 0.02);
      },
      lights: [0.31, 0.4, 0.26, 0.38, -0.82], plate: [0.2, 0.27, -0.82], exhaust: [0.3, 0.14, -0.82]
    },
    cabrio: {
      rear: -0.78, wx: 0.39, wr: -0.46, wf: 0.5, r: 0.165, rf: 0.165, t: 0.16,
      body: function (pen, c, o) {
        pen.box({ x: 0.43, y0: 0.12, y1: 0.4, z0: -0.76, z1: 0.82, tx: 0.04, tf: 0.12, tr: 0.06 }, c.color);
        pen.flank(0.43, 0.17, 0.21, -0.72, 0.76, '#CFD8DC');
        pen.quad([-0.32, 0.405, -0.32], [0.32, 0.405, -0.32], [0.32, 0.405, 0.2], [-0.32, 0.405, 0.2], '#3E2723', 0.02); // салон
        pen.quad([-0.32, 0.42, 0.2], [0.32, 0.42, 0.2], [0.27, 0.64, 0.1], [-0.27, 0.64, 0.1], GLASS, 0.02);             // лобове скло
        pen.rod([[-0.33, 0.41, 0.2], [-0.28, 0.65, 0.1], [0.28, 0.65, 0.1], [0.33, 0.41, 0.2]], '#ECEFF1', 0.03);
        if (o.driver) drawDriver(pen, o.driver, 0.5, -0.1, o.steer);
        pen.box({ x: 0.3, y0: 0.4, y1: 0.46, z0: -0.4, z1: -0.28 }, '#6D4C41');                                          // спинки сидінь
      },
      lights: [0.22, 0.38, 0.27, 0.34, -0.75], plate: [0.2, 0.27, -0.77], exhaust: [0.28, 0.1, -0.77]
    },
    police: {
      rear: -0.82, wx: 0.39, wr: -0.5, wf: 0.52, r: 0.175, rf: 0.175, t: 0.16,
      body: function (pen, c, o) {
        pen.box({ x: 0.43, y0: 0.13, y1: 0.42, z0: -0.8, z1: 0.84, tx: 0.03, tf: 0.1, tr: 0.04 }, c.color);
        pen.flank(0.43, 0.22, 0.33, -0.76, 0.76, c.accent);
        pen.back(-0.42, 0.42, 0.2, 0.25, -0.805, c.accent, 0.01);
        pen.box({ x: 0.38, y0: 0.42, y1: 0.72, z0: -0.52, z1: 0.36, tx: 0.08, tf: 0.24, tr: 0.14 }, c.color);
        pen.sideGlass([0.375, 0.46, -0.44, 0.26], [0.315, 0.68, -0.36, 0.1]);
        pen.quad([-0.31, 0.46, -0.51], [0.31, 0.46, -0.51], [0.26, 0.68, -0.4], [-0.26, 0.68, -0.4], '#455A64', 0.03);
        if (o.driver) drawDriver(pen, o.driver, 0.47, -0.52, o.steer, 0.62);
        const on = Math.floor((o.t || 0) * 5) % 2 === 0; // мигалка на даху
        pen.box({ x: 0.26, y0: 0.72, y1: 0.76, z0: -0.16, z1: -0.02 }, DARK);
        [[-1, '#2979FF', on], [1, '#FF1744', !on]].forEach(function (l) {
          if (l[2]) pen.ball(l[0] * 0.14, 0.81, -0.1, 0.2, l[0] < 0 ? 'rgba(41,121,255,0.35)' : 'rgba(255,23,68,0.35)');
          pen.box({ x: 0.11, cx: l[0] * 0.14, y0: 0.75, y1: 0.85, z0: -0.15, z1: -0.03 }, l[2] ? l[1] : shade2(shade2(l[1])));
        });
      },
      lights: [0.27, 0.4, 0.29, 0.37, -0.81], plate: [0.15, 0.2, -0.82], exhaust: [0.28, 0.1, -0.82]
    },
    moto: { // два колеса одне за одним; у повороті весь мотоцикл лягає набік
      bike: true, rear: -0.72, wx: 0, wr: -0.46, wf: 0.5, r: 0.25, rf: 0.24, t: 0.17,
      body: function (pen, c, o) {
        const st = o.steer * 0.08;
        pen.rod([[-0.07, 0.24, 0.5], [-0.09, 0.72, 0.3]], '#90A4AE', 0.045); // вилка
        pen.rod([[0.07, 0.24, 0.5], [0.09, 0.72, 0.3]], '#90A4AE', 0.045);
        pen.box({ x: 0.11, y0: 0.46, y1: 0.53, z0: 0.3, z1: 0.72, tx: 0.03 }, c.color);     // переднє крило
        pen.box({ x: 0.2, y0: 0.56, y1: 0.86, z0: 0.24, z1: 0.42, tx: 0.08 }, c.color);     // обтічник
        pen.quad([-0.13, 0.84, 0.3], [0.13, 0.84, 0.3], [0.09, 1.0, 0.24], [-0.09, 1.0, 0.24], GLASS, 0.02);
        pen.box({ x: 0.17, y0: 0.16, y1: 0.46, z0: -0.22, z1: 0.26 }, '#546E7A');             // мотор
        pen.flank(0.18, 0.22, 0.4, -0.12, 0.18, '#B0BEC5', 0.02);
        pen.box({ x: 0.16, y0: 0.46, y1: 0.68, z0: -0.16, z1: 0.26, tx: 0.05, tf: 0.06 }, c.color); // бак
        pen.flank(0.165, 0.52, 0.58, -0.12, 0.2, c.accent);
        // Кермо з дзеркальцями
        pen.rod([[-0.36 + st, 0.82, 0.12 - st], [0, 0.8, 0.24], [0.36 + st, 0.82, 0.12 + st]], DARK, 0.05);
        [-1, 1].forEach(function (k) {
          pen.rod([[k * 0.28, 0.82, 0.16], [k * 0.38, 0.98, 0.16]], DARK, 0.025);
          pen.ball(k * 0.39, 1.0, 0.16, 0.05, '#CFD8DC');
        });
      },
      // Гонщик сидить верхи: чоботи на підніжках, руки на кермі, шолом у колір сорочки.
      over: function (pen, c, o) {
        pen.box({ x: 0.13, y0: 0.5, y1: 0.58, z0: -0.56, z1: -0.12, tx: 0.03 }, '#263238', 0.05); // сидіння
        const d = o.driver;
        if (d) {
          [-1, 1].forEach(function (k) {
            pen.rod([[k * 0.12, 0.6, -0.26], [k * 0.27, 0.5, 0.02], [k * 0.23, 0.24, -0.1]], '#37474F', 0.11);
            pen.box({ x: 0.06, cx: k * 0.23, y0: 0.14, y1: 0.22, z0: -0.2, z1: 0.02 }, '#212121', 0.03);
            pen.rod([[k * 0.17, 0.98, -0.18], [k * 0.33, 0.86, -0.06], [k * 0.33, 0.83, 0.12]], shade(d.shirt, -0.15), 0.1);
          });
          pen.box({ x: 0.17, y0: 0.58, y1: 1.02, z0: -0.36, z1: -0.12, tx: 0.02 }, d.shirt, 0.07);
          pen.back(-0.17, 0.17, 0.74, 0.8, -0.37, '#FFFFFF', 0.01);
          const look = o.steer * 0.05;
          pen.ball(look, 1.2, -0.24, 0.175, shade(d.shirt, 0.12));                                  // шолом
          pen.rod([[look, 1.39, -0.24], [look, 1.2, -0.4]], '#FFFFFF', 0.06);
          pen.quad([look - 0.1, 1.04, -0.38], [look + 0.1, 1.04, -0.38], [look + 0.08, 1.09, -0.4], [look - 0.08, 1.09, -0.4], d.hair, 0.03);
          if (d.bow) {
            pen.ball(look + 0.1, 1.38, -0.26, 0.055, d.bow);
            pen.ball(look + 0.2, 1.34, -0.26, 0.055, d.bow);
          }
        }
        pen.box({ x: 0.1, y0: 0.5, y1: 0.6, z0: -0.74, z1: -0.5, tx: 0.02 }, c.color);             // хвіст
        pen.back(-0.07, 0.07, 0.38, 0.47, -0.75, '#FAFAFA', 0.01);
        pen.back(-0.08, 0.08, 0.53, 0.58, -0.75, o.brake ? '#FF1744' : '#C62828', 0.02);
      },
      lights: null, plate: null, exhaust: [0.17, 0.25, -0.62], pipes: true
    },
    fire: {
      rear: -0.86, wx: 0.4, wr: -0.5, wf: 0.56, r: 0.19, rf: 0.19, t: 0.18,
      body: function (pen, c, o) {
        pen.box({ x: 0.44, y0: 0.17, y1: 0.84, z0: 0.36, z1: 0.88, tx: 0.03, tf: 0.05 }, c.color);  // кабіна
        pen.sideGlass([0.435, 0.5, 0.42, 0.76], [0.42, 0.76, 0.42, 0.74]);
        pen.box({ x: 0.44, y0: 0.17, y1: 0.92, z0: -0.84, z1: 0.3, tx: 0.01 }, c.color);            // кузов
        pen.flank(0.445, 0.36, 0.44, -0.82, 0.28, c.accent, 0.01);
        [-0.76, -0.4, -0.04].forEach(function (z) { pen.flank(0.445, 0.5, 0.82, z, z + 0.28, '#CFD8DC', 0.01); });
        pen.back(-0.32, 0.32, 0.46, 0.82, -0.85, '#CFD8DC', 0.02);                                  // ролета
        [0.54, 0.62, 0.7, 0.78].forEach(function (y) { pen.back(-0.32, 0.32, y, y + 0.012, -0.855, '#90A4AE'); });
        for (let i = 0; i < 7; i++) {                                                               // смугастий бампер
          pen.back(-0.42 + i * 0.12, -0.3 + i * 0.12, 0.2, 0.27, -0.855, i % 2 ? '#FFFFFF' : '#FBC02D');
        }
        // Драбина на даху
        [-1, 1].forEach(function (k) { pen.rod([[k * 0.13, 1.0, -0.84], [k * 0.13, 1.08, 0.7]], '#ECEFF1', 0.045); });
        for (let i = 0; i < 7; i++) {
          const z = -0.8 + i * 0.24;
          pen.rod([[-0.13, 1.0 + i * 0.012, z], [0.13, 1.0 + i * 0.012, z]], '#ECEFF1', 0.03);
        }
        if (o.driver) drawDriver(pen, o.driver, 0.98, 0.3, o.steer, 0.85);                          // виглядає з люка
        const on = Math.floor((o.t || 0) * 5) % 2 === 0;
        [-1, 1].forEach(function (k) {
          const lit = (k < 0) === on;
          if (lit) pen.ball(k * 0.34, 0.98, -0.7, 0.16, 'rgba(41,121,255,0.35)');
          pen.box({ x: 0.06, cx: k * 0.34, y0: 0.92, y1: 1.02, z0: -0.76, z1: -0.64 }, lit ? '#2979FF' : '#1A3F8A');
        });
      },
      lights: [0.33, 0.42, 0.3, 0.42, -0.86], plate: null, exhaust: [0.3, 0.12, -0.86]
    },
    tractor: {
      rear: -0.72, wx: 0.4, wr: -0.34, wf: 0.56, r: 0.34, rf: 0.18, t: 0.2, wfx: 0.3, hub: '#FDD835',
      body: function (pen, c, o) {
        pen.box({ x: 0.17, y0: 0.26, y1: 0.58, z0: 0.02, z1: 0.8, tx: 0.03, tf: 0.05 }, c.color);   // капот
        pen.rod([[0.1, 0.58, 0.46], [0.1, 0.98, 0.46]], '#455A64', 0.055);                          // труба
        const puff = ((o.t || 0) * 1.4) % 1;
        if (o.t) pen.ball(0.1 + puff * 0.1, 1.04 + puff * 0.3, 0.46, 0.05 + puff * 0.07, 'rgba(236,239,241,' + (0.75 * (1 - puff)).toFixed(2) + ')');
        pen.box({ x: 0.2, y0: 0.22, y1: 0.5, z0: -0.6, z1: 0.04 }, shade2(c.color));
        pen.rod([[-0.25, 0.5, 0.06], [-0.25, 1.1, 0]], DARK, 0.04);
        pen.rod([[0.25, 0.5, 0.06], [0.25, 1.1, 0]], DARK, 0.04);
        pen.quad([-0.23, 0.6, 0.05], [0.23, 0.6, 0.05], [0.23, 1.06, 0], [-0.23, 1.06, 0], 'rgba(179,229,252,0.6)');
        if (o.driver) drawDriver(pen, o.driver, 0.68, -0.22, o.steer);
        pen.back(-0.17, 0.17, 0.46, 0.62, -0.42, '#37474F', 0.05);                                  // спинка
        pen.rod([[-0.27, 0.5, -0.5], [-0.25, 1.1, -0.44]], DARK, 0.04);
        pen.rod([[0.27, 0.5, -0.5], [0.25, 1.1, -0.44]], DARK, 0.04);
        pen.box({ x: 0.32, y0: 1.1, y1: 1.17, z0: -0.52, z1: 0.08, tx: 0.03 }, c.color);             // дах
      },
      over: function (pen, c) { // крила над великими колесами й причіпний гак
        [-1, 1].forEach(function (k) { pen.box({ x: 0.13, cx: k * 0.4, y0: 0.69, y1: 0.74, z0: -0.62, z1: -0.08, tx: 0.01 }, c.color); });
        pen.box({ x: 0.05, y0: 0.2, y1: 0.27, z0: -0.74, z1: -0.58 }, DARK);
      },
      lights: [0.12, 0.19, 0.4, 0.47, -0.61], plate: null, exhaust: [0.1, 0.16, -0.62]
    }
  };

  function shade2(hex) { // темніший відтінок у форматі #hex, щоб його знову можна було відтіняти
    return '#' + [1, 3, 5].map(function (i) {
      return ('0' + Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.75).toString(16)).slice(-2);
    }).join('');
  }

  // Райдужний болід: коробка з поздовжніх кольорових смуг (дальші від камери — першими).
  function stripedBox(pen, b, carDef) {
    if (!carDef.rainbow) { pen.box(b, carDef.color); return; }
    const n = RAINBOW.length;
    for (let k = 0; k < n; k++) {
      const i = pen.side > 0 ? k : n - 1 - k;
      const part = { x: b.x / n, cx: -b.x + b.x / n * (2 * i + 1), y0: b.y0, y1: b.y1, z0: b.z0, z1: b.z1, tr: b.tr, tf: b.tf };
      pen.box(part, RAINBOW[i], 0.008);
    }
  }

  // opts: driver, brake, steer (-1..1 — куди повертає), view (кут, під яким камера
  // бачить машину збоку: машину ліворуч від камери видно з правого борту), boost, t.
  sprites.carYaw = function (steer, view) {
    return clamp(clamp(steer || 0, -1, 1) * MAX_YAW + (view || 0), -0.95, 0.95);
  };

  // Куди застрибують двоє хаскі: відстань від середини й висота, у ширинах машини.
  const SEATS = {
    race: [0.24, 0.6], jeep: [0.2, 0.82], buggy: [0.2, 0.82], pickup: [0.21, 0.45], cabrio: [0.22, 0.42],
    police: [0.24, 0.42], fire: [0.2, 0.9], tractor: [0.17, 1.12], moto: [0.52, 0] // біля мотоцикла сідають обабіч
  };
  // Висота машини разом із гонщиком, у ширинах машини.
  const TOPS = { race: 0.76, jeep: 0.88, buggy: 0.9, pickup: 0.84, cabrio: 0.8, police: 0.9, fire: 1.3, tractor: 1.25, moto: 1.45 };
  sprites.carTop = function (carDef) { return TOPS[carDef.shape] || 0.9; };

  sprites.seat = function (carDef) {
    const s = SEATS[carDef.shape] || SEATS.race;
    return { x: s[0], y: s[1] };
  };

  sprites.drawCar = function (ctx, cx, bottomY, w, carDef, opts) {
    opts = opts || {};
    const steer = clamp(opts.steer || 0, -1, 1);
    const yaw = sprites.carYaw(steer, opts.view);
    const m = MODELS[carDef.shape] || MODELS.race;

    ctx.save();
    ctx.translate(cx, bottomY);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const pen = makePen(ctx, w, yaw, m.rear);
    pen.hub = m.hub;
    const lift = opts.lift || 0; // стрибок із трампліна: тінь лишається на дорозі й меншає
    const shrink = 1 - 0.35 * Math.min(1, lift / w);

    const shadow = [];
    for (let i = 0; i < 20; i++) {
      const a = i / 20 * Math.PI * 2;
      shadow.push(pen.at(Math.cos(a) * (m.bike ? 0.3 : 0.58) * shrink, 0, Math.sin(a) * 0.95 * shrink));
    }
    pen.fill(shadow, 'rgba(0,0,0,0.28)');

    ctx.translate(0, -lift);
    // Кузов машини трохи кренить назовні повороту, а мотоцикл лягає всередину.
    ctx.rotate(m.bike ? steer * 0.38 : -steer * 0.035);
    const parts = { driver: opts.driver, steer: steer, stripes: stripedBox, t: opts.t, brake: opts.brake };

    const turn = steer * 0.35;
    const far = -pen.side * m.wx;
    const near = pen.side * m.wx;
    const front = (m.wfx || m.wx) * pen.side;
    if (!m.bike) {
      pen.wheel(-front, m.wf, m.rf, m.t, turn);
      pen.wheel(far, m.wr, m.r, m.t, 0);
    }
    pen.wheel(front, m.wf, m.rf, m.t, turn);
    m.body(pen, carDef, parts);
    pen.wheel(near, m.wr, m.r, m.t, 0);

    const L = m.lights;
    const red = opts.brake || opts.night ? '#FF1744' : '#C62828';
    if (L) [-1, 1].forEach(function (s) {
      if (opts.brake || opts.night) pen.ball(s * (L[0] + L[1]) / 2, (L[2] + L[3]) / 2, L[4], 0.1, 'rgba(255,82,82,0.35)');
      pen.back(s * L[0], s * L[1], L[2], L[3], L[4], red, 0.015);
    });
    if (m.plate) pen.back(-0.12, 0.12, m.plate[0], m.plate[1], m.plate[2], '#FAFAFA', 0.01);

    const e = m.exhaust;
    [-1, 1].forEach(function (s) {
      if (opts.boost) { // турбо-полум'я
        const len = 0.28 + 0.1 * Math.sin((opts.t || 0) * 40 + s);
        pen.fill([pen.at(s * e[0] - 0.07, e[1], e[2]), pen.at(s * e[0] + 0.07, e[1], e[2]), pen.at(s * e[0], e[1] - len * 0.6, e[2] - len)], '#FF9800', 0.03);
        pen.fill([pen.at(s * e[0] - 0.035, e[1], e[2]), pen.at(s * e[0] + 0.035, e[1], e[2]), pen.at(s * e[0], e[1] - len * 0.3, e[2] - len * 0.5)], '#FFF176', 0.01);
      }
      if (m.pipes) pen.rod([[s * e[0], e[1], -0.1], [s * e[0], e[1], e[2]]], '#CFD8DC', 0.085);
      pen.ball(s * e[0], e[1], e[2], m.pipes ? 0.045 : 0.03, m.pipes ? '#455A64' : '#78909C');
    });
    if (m.over) m.over(pen, carDef, parts);
    ctx.restore();
  };

  // --- Хаскі, дрон, трамплін, зірка, подарунок -------------------------------
  sprites.HUSKIES = [
    { id: 'gray',  fur: '#78869C', dark: '#56627A' },
    { id: 'white', fur: '#F4F1EA', dark: '#CFC8BC' }
  ];

  // Хаскі мордочкою до нас. h — зріст у px; opts.run — фаза бігу, opts.sit — сидить, opts.t — час.
  sprites.drawHusky = function (ctx, x, y, h, dog, opts) {
    opts = opts || {};
    const u = h / 100;
    const run = opts.sit ? 0 : Math.sin(opts.run || 0);
    const bob = opts.sit ? Math.abs(Math.sin((opts.t || 0) * 5)) * 1.5 : Math.abs(run) * 9;
    function oval(cx, cy, rx, ry, color, rot) {
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.ellipse(cx * u, cy * u, rx * u, ry * u, rot || 0, 0, Math.PI * 2); ctx.fill();
    }
    function tri(a, b, c, color) {
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.moveTo(a[0] * u, a[1] * u); ctx.lineTo(b[0] * u, b[1] * u); ctx.lineTo(c[0] * u, c[1] * u); ctx.closePath(); ctx.fill();
    }
    ctx.save();
    ctx.translate(x, y);
    if (opts.shadow !== false) oval(0, 0, 27, 6, 'rgba(0,0,0,0.25)');
    ctx.translate(0, -bob * u);
    ctx.lineCap = 'round';
    // Хвіст бубликом виглядає збоку й махає
    ctx.strokeStyle = dog.fur;
    ctx.lineWidth = 12 * u;
    const wag = Math.sin((opts.t || 0) * 14) * 5;
    ctx.beginPath(); ctx.arc((23 + wag) * u, -46 * u, 10 * u, Math.PI * 0.8, Math.PI * 2.1); ctx.stroke();
    if (opts.sit) {
      oval(-16, -10, 13, 11, dog.fur); oval(16, -10, 13, 11, dog.fur);
    } else {
      [[-15, -run], [15, run]].forEach(function (l) { // задні лапи
        ctx.strokeStyle = dog.dark; ctx.lineWidth = 9 * u;
        ctx.beginPath(); ctx.moveTo(l[0] * u, -28 * u); ctx.lineTo(l[0] * 1.1 * u, (-6 - Math.max(0, l[1]) * 12) * u); ctx.stroke();
      });
    }
    oval(0, -32, 23, 25, dog.fur);
    oval(0, -28, 14, 21, '#FFFFFF');
    [[-9, run], [9, -run]].forEach(function (l) { // передні лапи
      const up = opts.sit ? 0 : Math.max(0, l[1]) * 16;
      ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 10 * u;
      ctx.beginPath(); ctx.moveTo(l[0] * u, -24 * u); ctx.lineTo(l[0] * u, (-4 - up) * u); ctx.stroke();
    });
    // Голова: вуха, біла маска, блакитні очі, язик
    tri([-25, -70], [-20, -99], [-5, -80], dog.dark); tri([25, -70], [20, -99], [5, -80], dog.dark);
    tri([-20, -74], [-18, -91], [-9, -80], '#F8BBD0'); tri([20, -74], [18, -91], [9, -80], '#F8BBD0');
    oval(0, -65, 26, 22, dog.fur);
    oval(-11, -60, 12, 14, '#FFFFFF', 0.25); oval(11, -60, 12, 14, '#FFFFFF', -0.25);
    oval(0, -54, 14, 11, '#FFFFFF');
    tri([-5, -86], [5, -86], [0, -62], dog.dark);
    [-1, 1].forEach(function (k) {
      oval(k * 10, -66, 5, 5.6, '#29B6F6'); oval(k * 10, -66, 2.8, 3.4, '#102027'); oval(k * 10 - 1.4, -68, 1.3, 1.3, '#FFFFFF');
    });
    ctx.fillStyle = '#C62828';
    ctx.beginPath(); ctx.arc(0, -52 * u, 7 * u, 0, Math.PI); ctx.fill();
    oval(0, -45, 4, 6.5, '#FF8A9B');
    oval(0, -57, 5, 3.8, '#102027');
    ctx.restore();
  };

  // Дрон-камера ззаду. w — розмах у px.
  sprites.drawDrone = function (ctx, x, y, w, t, tilt) {
    const u = w / 100;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt || 0);
    ctx.lineCap = 'round';
    [[-34, -9, 15], [34, -9, 15], [-42, 5, 20], [42, 5, 20]].forEach(function (m, i) {
      ctx.strokeStyle = '#455A64'; ctx.lineWidth = 5 * u;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(m[0] * u, m[1] * u); ctx.stroke();
      ctx.fillStyle = 'rgba(207,216,220,0.75)';
      ctx.beginPath(); ctx.ellipse(m[0] * u, (m[1] - 8) * u, m[2] * u * (0.75 + 0.25 * Math.abs(Math.sin(t * 40 + i))), 3.2 * u, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#263238';
      ctx.fillRect((m[0] - 3) * u, (m[1] - 8) * u, 6 * u, 10 * u);
      ctx.fillStyle = i % 2 ? '#FF1744' : '#00E676';
      ctx.beginPath(); ctx.arc(m[0] * u, (m[1] + 4) * u, 2.6 * u, 0, Math.PI * 2); ctx.fill();
    });
    ctx.fillStyle = '#ECEFF1';
    roundedRect(ctx, -17 * u, -12 * u, 34 * u, 22 * u, 9 * u); ctx.fill();
    ctx.fillStyle = '#E53935';
    ctx.fillRect(-17 * u, -2 * u, 34 * u, 4 * u);
    ctx.fillStyle = '#263238';
    ctx.beginPath(); ctx.arc(0, 13 * u, 6 * u, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  };

  // Зірка на дорозі: крутиться навколо осі. r — радіус у px.
  sprites.drawStar = function (ctx, x, y, r, t) {
    const k = Math.cos(t * 3.2);
    const flat = 0.35 + 0.65 * Math.abs(k);
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(255,241,118,0.35)';
    ctx.beginPath(); ctx.arc(0, 0, r * 1.35, 0, Math.PI * 2); ctx.fill();
    ctx.scale(flat, 1);
    [[1, '#F57F17'], [0.8, '#FFEB3B']].forEach(function (l) {
      ctx.fillStyle = l[1];
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + i * Math.PI / 5;
        const d = r * l[0] * (i % 2 ? 0.52 : 1);
        if (i) ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d); else ctx.moveTo(Math.cos(a) * d, Math.sin(a) * d);
      }
      ctx.closePath();
      ctx.fill();
    });
    ctx.restore();
  };

  // Трамплін: near і far — ближній край на дорозі й дальній, піднятий на h; {x, y, half}.
  sprites.drawRamp = function (ctx, near, far, h, t, mega) {
    function quad(a, b, c, d, color) {
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.closePath(); ctx.fill();
    }
    function at(k, s) { // k: 0 — ближній край, 1 — верх; s: -1..1 упоперек
      const half = near.half + (far.half - near.half) * k;
      return [near.x + (far.x - near.x) * k + half * s, near.y + (far.y - h - near.y) * k];
    }
    quad([far.x - far.half, far.y], at(0, -1), at(1, -1), at(1, -1), '#0D47A1');
    quad([far.x + far.half, far.y], at(0, 1), at(1, 1), at(1, 1), '#0D47A1');
    const n = 6;
    for (let i = 0; i < n; i++) quad(at(i / n, -1), at(i / n, 1), at((i + 1) / n, 1), at((i + 1) / n, -1), mega ? ['#E53935', '#FB8C00', '#FDD835', '#43A047', '#1E88E5', '#8E24AA'][i] : i % 2 ? '#1E88E5' : '#29B6F6');
    const run = Math.floor(t * 6) % 3; // стрілки біжать угору
    for (let i = 0; i < 3; i++) {
      const a = 0.1 + i * 0.29;
      const c = i === run || mega ? '#FFFFFF' : '#FFEB3B';
      quad(at(a, -0.5), at(a + 0.2, 0), at(a + 0.32, 0), at(a + 0.12, -0.5), c);
      quad(at(a, 0.5), at(a + 0.2, 0), at(a + 0.32, 0), at(a + 0.12, 0.5), c);
    }
    quad(at(1, -1), at(1, 1), at(0.94, 1), at(0.94, -1), '#FF7043');
  };

  // Тунель (скеля чи міст) і світляні арки. half — півширина дороги, unit — пікселів на одиницю висоти, n — котра арка.
  const TUNNEL = { rock: ['#A1887F', '#6D5C52', '#62534A'], bridge: ['#B0BEC5', '#607D8B', '#566F7B'] };
  const RING = ['#4DF0FF', '#FF6FD8', '#FFF176', '#B2FF59', '#FFAB40'];
  sprites.drawArch = function (ctx, style, x, y, half, unit, n, t) {
    const w = half * 1.34, wall = y - unit * 900, top = unit * 1300; // стіна пряма до wall, вище — півколо
    function opening() {
      ctx.moveTo(x - w, y); ctx.lineTo(x - w, wall);
      ctx.ellipse(x, wall, w, top, 0, Math.PI, Math.PI * 2);
      ctx.lineTo(x + w, y);
    }
    if (style === 'ring') {
      const c = RING[n % RING.length];
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.strokeStyle = c;
      ctx.globalAlpha = 0.3; ctx.lineWidth = Math.max(3, half * 0.14);
      ctx.beginPath(); opening(); ctx.stroke();
      ctx.globalAlpha = 1; ctx.lineWidth = Math.max(1.5, half * 0.05);
      ctx.beginPath(); opening(); ctx.stroke();
      ctx.restore();
      return;
    }
    const c = TUNNEL[style] || TUNNEL.rock;
    ctx.fillStyle = n ? c[1 + n % 2] : c[0];
    ctx.beginPath();
    if (n) ctx.rect(x - w * 1.9, y - unit * 3000, w * 3.8, unit * 3000);
    else if (style === 'bridge') ctx.rect(x - w * 3, y - unit * 2900, w * 6, unit * 2900);
    else { // гора, крізь яку веде дорога
      ctx.moveTo(x - w * 3.4, y); ctx.lineTo(x - w * 1.7, y - unit * 2900); ctx.lineTo(x - w * 0.5, y - unit * 4300);
      ctx.lineTo(x + w * 0.8, y - unit * 3400); ctx.lineTo(x + w * 1.8, y - unit * 2700); ctx.lineTo(x + w * 3.2, y); ctx.closePath();
    }
    opening(); ctx.closePath();
    ctx.fill('evenodd');
    if (!n) { // світлий обідок на в'їзді
      ctx.strokeStyle = '#FFF8E1'; ctx.lineWidth = Math.max(1.5, half * 0.06);
      ctx.beginPath(); opening(); ctx.stroke();
      return;
    }
    ctx.fillStyle = '#FFE082'; // ліхтар угорі
    ctx.beginPath(); ctx.ellipse(x, wall - top * 0.93, w * 0.12, Math.max(1, unit * 45), 0, 0, Math.PI * 2); ctx.fill();
  };

  // Калюжа чи крига на дорозі.
  sprites.drawPatch = function (ctx, style, x, y, rx, ry) {
    const ice = style === 'ice';
    ctx.fillStyle = ice ? '#E1F5FE' : '#29B6F6';
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = ice ? '#B3E5FC' : '#81D4FA';
    ctx.beginPath(); ctx.ellipse(x - rx * 0.1, y - ry * 0.05, rx * 0.72, ry * 0.66, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.ellipse(x - rx * 0.35, y - ry * 0.25, rx * 0.2, ry * 0.12, 0, 0, Math.PI * 2); ctx.fill();
  };

  // Перешкода, яку весело збити: на кожній трасі своя.
  sprites.drawBump = function (ctx, kind, cx, bottomY, w) {
    if (!kind || kind === 'cone') { sprites.drawCone(ctx, cx, bottomY, w); return; }
    function dot(x, y, r, c) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
    if (kind === 'ball') {
      const r = w * 0.5, y = bottomY - r;
      ['#E53935', '#FFFFFF', '#1E88E5', '#FFFFFF', '#FDD835', '#FFFFFF'].forEach(function (c, i) {
        ctx.fillStyle = c;
        ctx.beginPath(); ctx.moveTo(cx, y); ctx.arc(cx, y, r, i * Math.PI / 3, (i + 1) * Math.PI / 3 + 0.02); ctx.fill();
      });
      dot(cx, y, r * 0.2, '#FFFFFF');
    } else if (kind === 'snow') {
      dot(cx, bottomY - w * 0.34, w * 0.36, '#FFFFFF');
      dot(cx, bottomY - w * 0.84, w * 0.25, '#FFFFFF');
      dot(cx - w * 0.09, bottomY - w * 0.9, w * 0.035, '#263238'); dot(cx + w * 0.09, bottomY - w * 0.9, w * 0.035, '#263238');
      ctx.fillStyle = '#FB8C00';
      ctx.beginPath(); ctx.moveTo(cx, bottomY - w * 0.86); ctx.lineTo(cx + w * 0.2, bottomY - w * 0.8); ctx.lineTo(cx, bottomY - w * 0.76); ctx.fill();
      ctx.fillStyle = '#E53935'; ctx.fillRect(cx - w * 0.2, bottomY - w * 1.24, w * 0.4, w * 0.2);
    } else { // box
      ctx.fillStyle = '#C68B4E'; ctx.fillRect(cx - w * 0.45, bottomY - w * 0.8, w * 0.9, w * 0.8);
      ctx.fillStyle = '#E0B07A'; ctx.fillRect(cx - w * 0.45, bottomY - w * 0.8, w * 0.9, w * 0.16);
      ctx.fillStyle = '#FFF3E0'; ctx.fillRect(cx - w * 0.09, bottomY - w * 0.8, w * 0.18, w * 0.8);
    }
  };

  // --- Дорожні предмети ----------------------------------------------------

  // Ворота: дві стійки й велика табличка з буквою/цифрою НАД смугою.
  // x, groundY — точка на дорозі; w — ширина таблички; bottom — висота її нижнього краю (px).
  // state: '' | 'active' (машина їде саме в ці ворота) | 'good' | 'bad'.
  const SIGN_COLORS = {
    '': { frame: '#1565C0', board: '#FFFFFF', text: '#0D2B6B' },
    active: { frame: '#FFFFFF', board: '#FFFFFF', text: '#0D2B6B' },
    good: { frame: '#2E7D32', board: '#A5D6A7', text: '#1B5E20' },
    bad: { frame: '#90A4AE', board: '#ECEFF1', text: '#78909C' }
  };

  sprites.drawSign = function (ctx, x, groundY, w, bottom, text, state) {
    const c = SIGN_COLORS[state || ''];
    const h = w * 0.82;
    const top = groundY - bottom - h;
    const post = Math.max(2, w * 0.07);
    ctx.save();
    ctx.fillStyle = '#CFD8DC';
    ctx.fillRect(x - w / 2, top + h * 0.3, post, groundY - top - h * 0.3);
    ctx.fillRect(x + w / 2 - post, top + h * 0.3, post, groundY - top - h * 0.3);
    // «Їдеш сюди» — біла товста рамка й стрілка під табличкою: колір не має підказувати, чи це правильно.
    const grow = state === 'active' ? post * 0.9 : 0;
    if (grow) { // темний обідок, щоб білу рамку було видно й на снігу
      const e = grow + Math.max(1, post * 0.3);
      ctx.fillStyle = '#0D2B6B';
      roundedRect(ctx, x - w / 2 - post * 0.3 - e, top - e, w + post * 0.6 + e * 2, h + e * 2, w * 0.16);
      ctx.fill();
      ctx.beginPath(); ctx.moveTo(x - w * 0.18, top + h + grow); ctx.lineTo(x + w * 0.18, top + h + grow); ctx.lineTo(x, top + h + grow + w * 0.19); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = c.frame;
    roundedRect(ctx, x - w / 2 - post * 0.3 - grow, top - grow, w + post * 0.6 + grow * 2, h + grow * 2, w * 0.14);
    ctx.fill();
    if (grow) {
      ctx.beginPath(); ctx.moveTo(x - w * 0.14, top + h + grow); ctx.lineTo(x + w * 0.14, top + h + grow); ctx.lineTo(x, top + h + grow + w * 0.14); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#1565C0';
      roundedRect(ctx, x - w / 2 - post * 0.3, top, w + post * 0.6, h, w * 0.12);
      ctx.fill();
    }
    ctx.fillStyle = c.board;
    roundedRect(ctx, x - w / 2 + w * 0.06, top + w * 0.09, w * 0.88, h - w * 0.18, w * 0.07);
    ctx.fill();
    ctx.fillStyle = c.text;
    ctx.font = '900 ' + Math.max(8, Math.round(h * (text.length > 1 ? 0.66 : 0.8))) + 'px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, top + h * 0.54);
    ctx.restore();
  };

  // Дорожній конус (емодзі 🚧 — це бар'єр, а дитину просять рахувати саме конуси).
  sprites.drawCone = function (ctx, cx, bottomY, w) {
    const h = w * 1.15;
    function band(a, b, color) { // a, b — частки висоти
      const wa = w * (0.36 - 0.28 * a);
      const wb = w * (0.36 - 0.28 * b);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(cx - wa, bottomY - h * a);
      ctx.lineTo(cx + wa, bottomY - h * a);
      ctx.lineTo(cx + wb, bottomY - h * b);
      ctx.lineTo(cx - wb, bottomY - h * b);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#E65100';
    roundedRect(ctx, cx - w / 2, bottomY - h * 0.12, w, h * 0.12, h * 0.04);
    ctx.fill();
    band(0.1, 1, '#FF6D00');
    band(0.32, 0.5, '#FFFFFF');
    band(0.68, 0.82, '#FFFFFF');
  };

  // Глядач на фініші: підстрибує й махає прапорцем.
  const SHIRTS = ['#E53935', '#1E88E5', '#FDD835', '#43A047', '#8E24AA', '#FB8C00'];
  sprites.drawFan = function (ctx, face, x, y, w, n, t) {
    const color = SHIRTS[n % SHIRTS.length];
    const hop = Math.abs(Math.sin(t * 5 + n * 1.7)) * w * 0.32;
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath(); ctx.ellipse(x, y, w * 0.32, w * 0.07, 0, 0, Math.PI * 2); ctx.fill();
    const top = y - hop - w * 0.5, wave = Math.sin(t * 8 + n) * 0.35, side = n % 2 ? 1 : -1;
    ctx.fillStyle = color;
    roundedRect(ctx, x - w * 0.24, top, w * 0.48, w * 0.5, w * 0.14);
    ctx.fill();
    if (w > 14) { // здалеку прапорця не видно
      ctx.save();
      ctx.translate(x + side * w * 0.24, top + w * 0.16);
      ctx.rotate(side * 0.35 + wave);
      ctx.fillStyle = '#ECEFF1'; ctx.fillRect(-w * 0.025, -w * 0.85, w * 0.05, w * 0.85);
      ctx.fillStyle = SHIRTS[(n + 2) % SHIRTS.length];
      ctx.beginPath(); ctx.moveTo(0, -w * 0.85); ctx.lineTo(side * w * 0.42, -w * 0.7); ctx.lineTo(0, -w * 0.52); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    sprites.drawSprite(ctx, sprites.emoji(face, w > 110 ? 256 : 128), x, top + w * 0.12, w * 0.62);
  };

  // Фінішна арка на всю ширину дороги. half — півширина дороги в пікселях.
  sprites.drawFinish = function (ctx, x, groundY, half, height) {
    const post = Math.max(3, half * 0.07);
    const bh = Math.min(height * 0.42, half * 0.42);
    const top = groundY - height;
    ctx.save();
    ctx.fillStyle = '#E53935';
    ctx.fillRect(x - half * 1.08, top, post, height);
    ctx.fillRect(x + half * 1.08 - post, top, post, height);
    const cell = bh / 4;
    const n = Math.max(1, Math.round(half * 2.16 / cell));
    const cw = half * 2.16 / n;
    for (let r = 0; r < 4; r++) {
      for (let i = 0; i < n; i++) {
        ctx.fillStyle = (i + r) % 2 ? '#212121' : '#FFFFFF';
        ctx.fillRect(x - half * 1.08 + i * cw, top + r * cell, cw + 1, cell + 1);
      }
    }
    ctx.fillStyle = '#E53935';
    roundedRect(ctx, x - half * 0.55, top - bh * 0.06, half * 1.1, bh * 1.12, bh * 0.2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 ' + Math.max(6, Math.round(Math.min(bh * 0.78, half * 0.25))) + 'px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('ФІНІШ', x, top + bh * 0.53);
    // Гірлянда кульок угорі й кетяги на стовпах.
    const br = half * 0.075;
    function balloon(bx, by, i) {
      ctx.fillStyle = SHIRTS[((i % 6) + 6) % 6];
      ctx.beginPath(); ctx.ellipse(bx, by, br, br * 1.18, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.arc(bx - br * 0.32, by - br * 0.42, br * 0.24, 0, Math.PI * 2); ctx.fill();
    }
    for (let i = -8; i <= 8; i++) balloon(x + half * 1.08 * i / 8, top - br * (0.5 + 1.3 * (1 - i * i / 64)), i + 8);
    [-1, 1].forEach(function (s) {
      for (let i = 0; i < 5; i++) balloon(x + s * half * (1.05 + (i % 2 ? 0.07 : -0.05)), top + bh + br * (0.6 + i * 1.3), i + (s > 0 ? 3 : 0));
    });
    ctx.restore();
  };

  // Паровозик (збоку, їде ліворуч) і вагончик: x — лівий край, u — довжина.
  const WAGON_COLORS = ['#1E88E5', '#43A047', '#FB8C00', '#8E24AA', '#00ACC1', '#D81B60', '#FDD835', '#5E35B1', '#7CB342', '#F4511E'];

  const FACES = [['#FFD8B5', '#5D4037'], ['#FFE0BD', '#FBC02D'], ['#F1C27D', '#212121'], ['#FFD8B5', '#D84315']];

  // roll — кут обертання коліс.
  function trainWheels(ctx, x, y, u, n, roll) {
    for (let i = 0; i < n; i++) {
      const wx = x + u * (0.2 + 0.6 * i / (n - 1));
      const wy = y - u * 0.11;
      ctx.fillStyle = '#263238';
      ctx.beginPath(); ctx.arc(wx, wy, u * 0.11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#B0BEC5';
      ctx.beginPath(); ctx.arc(wx, wy, u * 0.075, 0, Math.PI * 2); ctx.fill();
      if (u > 60) { // спиці — видно, що колеса крутяться
        ctx.strokeStyle = '#455A64';
        ctx.lineWidth = u * 0.018;
        ctx.beginPath();
        for (let k = 0; k < 3; k++) {
          const a = (roll || 0) + k * Math.PI / 3;
          ctx.moveTo(wx - Math.cos(a) * u * 0.075, wy - Math.sin(a) * u * 0.075);
          ctx.lineTo(wx + Math.cos(a) * u * 0.075, wy + Math.sin(a) * u * 0.075);
        }
        ctx.stroke();
      }
      ctx.fillStyle = '#ECEFF1';
      ctx.beginPath(); ctx.arc(wx, wy, u * 0.028, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Стінка з дахом: камера дивиться трохи згори, тож верх видно світлою смугою.
  function trainBody(ctx, x, y, w, h, color, r, lid) {
    ctx.fillStyle = shade(color, 0.35);
    ctx.beginPath();
    ctx.moveTo(x, y + r); ctx.lineTo(x + lid, y - lid); ctx.lineTo(x + w - lid, y - lid); ctx.lineTo(x + w, y + r);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = color;
    roundedRect(ctx, x, y, w, h, r);
    ctx.fill();
    ctx.fillStyle = shade(color, -0.22);
    ctx.fillRect(x + r * 0.4, y + h * 0.82, w - r * 0.8, h * 0.13);
  }

  sprites.drawLoco = function (ctx, x, y, u, t, roll) {
    for (let i = 0; i < 4; i++) { // дим
      const k = ((t || 0) * 0.7 + i / 4) % 1;
      ctx.fillStyle = 'rgba(255,255,255,' + (0.8 * (1 - k)).toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(x + u * (0.24 + 0.5 * k), y - u * (0.92 + 0.5 * k), u * (0.07 + 0.14 * k), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#37474F'; // решітка спереду й рама
    ctx.beginPath();
    ctx.moveTo(x - u * 0.05, y - u * 0.03); ctx.lineTo(x + u * 0.12, y - u * 0.24); ctx.lineTo(x + u * 0.12, y - u * 0.03);
    ctx.fill();
    ctx.fillRect(x + u * 0.08, y - u * 0.22, u * 0.9, u * 0.07);
    ctx.fillStyle = '#263238'; // труба
    ctx.fillRect(x + u * 0.18, y - u * 0.84, u * 0.11, u * 0.26);
    ctx.fillStyle = '#FDD835';
    ctx.fillRect(x + u * 0.145, y - u * 0.88, u * 0.18, u * 0.06);
    trainBody(ctx, x + u * 0.04, y - u * 0.6, u * 0.6, u * 0.4, '#E53935', u * 0.09, u * 0.04);
    ctx.fillStyle = '#FDD835'; // обручі котла й купол
    ctx.fillRect(x + u * 0.36, y - u * 0.62, u * 0.03, u * 0.42);
    ctx.fillRect(x + u * 0.5, y - u * 0.62, u * 0.03, u * 0.42);
    ctx.beginPath(); ctx.arc(x + u * 0.44, y - u * 0.62, u * 0.065, Math.PI, Math.PI * 2); ctx.fill();
    trainBody(ctx, x + u * 0.58, y - u * 0.84, u * 0.39, u * 0.64, '#C62828', u * 0.05, u * 0.05);
    ctx.fillStyle = '#B3E5FC';
    roundedRect(ctx, x + u * 0.65, y - u * 0.75, u * 0.25, u * 0.24, u * 0.03);
    ctx.fill();
    if (u > 60) { // машиніст махає рукою
      face(ctx, x + u * 0.79, y - u * 0.6, u * 0.075, FACES[2], '#1565C0');
      ctx.strokeStyle = FACES[2][0];
      ctx.lineWidth = u * 0.03;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x + u * 0.7, y - u * 0.52);
      ctx.lineTo(x + u * (0.63 + 0.03 * Math.sin((t || 0) * 9)), y - u * 0.66);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,241,118,0.35)'; // фара
    ctx.beginPath(); ctx.arc(x + u * 0.05, y - u * 0.44, u * 0.13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFF176';
    ctx.beginPath(); ctx.arc(x + u * 0.06, y - u * 0.44, u * 0.06, 0, Math.PI * 2); ctx.fill();
    trainWheels(ctx, x, y, u, 3, roll);
    if (u > 60) { // шатун
      const a = roll || 0;
      const dx = Math.cos(a) * u * 0.05;
      const dy = Math.sin(a) * u * 0.05;
      ctx.strokeStyle = '#ECEFF1';
      ctx.lineWidth = u * 0.03;
      ctx.beginPath();
      ctx.moveTo(x + u * 0.2 + dx, y - u * 0.11 + dy);
      ctx.lineTo(x + u * 0.8 + dx, y - u * 0.11 + dy);
      ctx.stroke();
    }
  };

  function face(ctx, x, y, r, f, cap) {
    ctx.fillStyle = f[0];
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = cap || f[1];
    ctx.beginPath(); ctx.arc(x, y - r * 0.18, r * 1.03, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#263238';
    ctx.beginPath();
    ctx.arc(x - r * 0.35, y + r * 0.1, r * 0.13, 0, Math.PI * 2);
    ctx.arc(x + r * 0.35, y + r * 0.1, r * 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#263238';
    ctx.lineWidth = r * 0.13;
    ctx.beginPath(); ctx.arc(x, y + r * 0.25, r * 0.38, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  }

  sprites.drawWagon = function (ctx, x, y, u, i, roll) {
    ctx.fillStyle = '#37474F';
    ctx.fillRect(x - u * 0.08, y - u * 0.24, u * 0.16, u * 0.05);
    trainBody(ctx, x + u * 0.05, y - u * 0.7, u * 0.9, u * 0.54, WAGON_COLORS[i % WAGON_COLORS.length], u * 0.07, u * 0.05);
    for (let k = 0; k < 2; k++) {
      const wx = x + u * (0.15 + 0.39 * k);
      ctx.fillStyle = '#E1F5FE';
      roundedRect(ctx, wx, y - u * 0.62, u * 0.31, u * 0.27, u * 0.03);
      ctx.fill();
      if (u > 60) face(ctx, wx + u * 0.155, y - u * 0.45, u * 0.085, FACES[(i * 2 + k) % FACES.length]);
    }
    trainWheels(ctx, x, y, u, 2, roll);
  };

  // Поліцейський на повен зріст. h — зріст у px; text — що на його табличці
  // (шукана буква); wave (0..1) — табличку опущено, рука махає «проїжджай».
  sprites.drawOfficer = function (ctx, x, y, h, text, wave, t) {
    const skin = '#FFD8B5';
    const blue = '#1565C0';
    ctx.save();
    ctx.lineCap = 'round';
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(x, y, h * 0.2, h * 0.035, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#1A237E'; // ноги
    ctx.lineWidth = h * 0.09;
    ctx.beginPath();
    ctx.moveTo(x - h * 0.06, y - h * 0.32); ctx.lineTo(x - h * 0.07, y - h * 0.05);
    ctx.moveTo(x + h * 0.06, y - h * 0.32); ctx.lineTo(x + h * 0.07, y - h * 0.05);
    ctx.stroke();
    ctx.fillStyle = blue; // куртка зі світловідбивною смугою
    roundedRect(ctx, x - h * 0.14, y - h * 0.62, h * 0.28, h * 0.34, h * 0.06);
    ctx.fill();
    ctx.fillStyle = '#EEFF41';
    ctx.fillRect(x - h * 0.14, y - h * 0.46, h * 0.28, h * 0.05);
    ctx.strokeStyle = blue; // ліва рука — на поясі
    ctx.lineWidth = h * 0.07;
    ctx.beginPath();
    ctx.moveTo(x + h * 0.13, y - h * 0.57); ctx.lineTo(x + h * 0.23, y - h * 0.46); ctx.lineTo(x + h * 0.13, y - h * 0.37);
    ctx.stroke();
    ctx.fillStyle = skin; // голова
    ctx.beginPath(); ctx.arc(x, y - h * 0.75, h * 0.125, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1A237E'; // кашкет
    ctx.beginPath(); ctx.ellipse(x, y - h * 0.87, h * 0.16, h * 0.06, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(x - h * 0.115, y - h * 0.86, h * 0.23, h * 0.05);
    ctx.fillStyle = '#FDD835';
    ctx.beginPath(); ctx.arc(x, y - h * 0.865, h * 0.025, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#263238';
    ctx.beginPath();
    ctx.arc(x - h * 0.045, y - h * 0.76, h * 0.016, 0, Math.PI * 2);
    ctx.arc(x + h * 0.045, y - h * 0.76, h * 0.016, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#263238';
    ctx.lineWidth = h * 0.014;
    ctx.beginPath(); ctx.arc(x, y - h * 0.725, h * 0.05, 0.12 * Math.PI, 0.88 * Math.PI); ctx.stroke();
    // Права рука: тримає велику табличку або махає.
    const sx = x - h * 0.13;
    const sy = y - h * 0.57;
    const hx = wave ? x - h * 0.3 : x - h * 0.27;
    const hy = wave ? y - h * (0.72 + 0.09 * Math.sin((t || 0) * 11)) : y - h * 0.52;
    ctx.strokeStyle = blue;
    ctx.lineWidth = h * 0.07;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(hx, hy); ctx.stroke();
    if (!wave && text) {
      const w = h * 0.42;
      ctx.fillStyle = '#8D6E63';
      ctx.fillRect(hx - h * 0.018, hy - h * 0.12, h * 0.036, h * 0.24);
      ctx.restore();
      sprites.drawBoard(ctx, hx - h * 0.06, hy - h * 0.08, w, text);
      ctx.save();
    }
    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.arc(hx, hy, h * 0.042, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  };

  // Табличка з буквою — така сама, як над дорогою. x — центр, bottom — нижній край.
  sprites.drawBoard = function (ctx, x, bottom, w, text) {
    const h = w * 0.95;
    ctx.save();
    ctx.fillStyle = '#1565C0';
    roundedRect(ctx, x - w / 2, bottom - h, w, h, w * 0.14);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    roundedRect(ctx, x - w * 0.42, bottom - h + w * 0.08, w * 0.84, h - w * 0.16, w * 0.08);
    ctx.fill();
    ctx.fillStyle = '#0D2B6B';
    ctx.font = '900 ' + Math.max(8, Math.round(h * 0.72)) + 'px Arial, Helvetica, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, bottom - h * 0.46);
    ctx.restore();
  };

  // Екскаватор збоку, ківшем ліворуч. x — середина гусениць, u — довжина кузова.
  // dig (0..1) — фаза руху ковша.
  sprites.drawDigger = function (ctx, x, y, u, t, dig) {
    const yellow = '#FBC02D';
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(x, y, u * 0.6, u * 0.06, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#263238'; // гусениці
    roundedRect(ctx, x - u * 0.45, y - u * 0.24, u * 0.9, u * 0.23, u * 0.11);
    ctx.fill();
    ctx.fillStyle = '#90A4AE';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath(); ctx.arc(x - u * 0.31 + u * 0.205 * i, y - u * 0.125, u * 0.062, 0, Math.PI * 2); ctx.fill();
    }
    const by = y - u * 0.24 + Math.sin((t || 0) * 30) * u * 0.006; // мотор трясе кузов
    trainBody(ctx, x - u * 0.3, by - u * 0.36, u * 0.74, u * 0.34, yellow, u * 0.06, u * 0.05);
    trainBody(ctx, x - u * 0.3, by - u * 0.72, u * 0.36, u * 0.5, yellow, u * 0.05, u * 0.05);
    ctx.fillStyle = '#B3E5FC';
    roundedRect(ctx, x - u * 0.25, by - u * 0.66, u * 0.26, u * 0.3, u * 0.03);
    ctx.fill();
    if (u > 60) face(ctx, x - u * 0.12, by - u * 0.47, u * 0.085, FACES[0], '#FF6D00');
    ctx.fillStyle = '#37474F'; // вихлопна труба
    ctx.fillRect(x + u * 0.3, by - u * 0.5, u * 0.05, u * 0.15);
    const k = Math.sin((dig || 0) * Math.PI * 2);
    const ax = x - u * 0.2, ay = by - u * 0.3;
    const ex = x - u * 0.68, ey = by - u * (0.82 + 0.08 * k);
    const hx = x - u * (0.98 + 0.05 * k), hy = by - u * (0.28 + 0.2 * k);
    ctx.strokeStyle = '#F57F17'; // стріла
    ctx.lineWidth = u * 0.11;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ex, ey); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.strokeStyle = yellow;
    ctx.lineWidth = u * 0.07;
    ctx.stroke();
    ctx.fillStyle = '#546E7A'; // ківш
    ctx.beginPath();
    ctx.moveTo(hx - u * 0.13, hy - u * 0.03); ctx.lineTo(hx + u * 0.12, hy - u * 0.03);
    ctx.lineTo(hx + u * 0.16, hy + u * 0.14); ctx.lineTo(hx - u * 0.02, hy + u * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  // Трикутний знак «ремонт дороги». h — повна висота.
  sprites.drawWorkSign = function (ctx, x, y, h) {
    const w = h * 0.62;
    const top = y - h;
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.fillStyle = '#90A4AE';
    ctx.fillRect(x - h * 0.025, y - h * 0.5, h * 0.05, h * 0.5);
    ctx.fillStyle = '#FFF59D';
    ctx.strokeStyle = '#E53935';
    ctx.lineWidth = h * 0.06;
    ctx.beginPath();
    ctx.moveTo(x, top + h * 0.04); ctx.lineTo(x + w / 2, top + h * 0.54); ctx.lineTo(x - w / 2, top + h * 0.54);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#212121'; // робітник із лопатою
    ctx.strokeStyle = '#212121';
    ctx.lineWidth = h * 0.035;
    ctx.beginPath(); ctx.arc(x - h * 0.02, top + h * 0.23, h * 0.03, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - h * 0.01, top + h * 0.28); ctx.lineTo(x - h * 0.05, top + h * 0.38); ctx.lineTo(x - h * 0.09, top + h * 0.47);
    ctx.moveTo(x - h * 0.05, top + h * 0.38); ctx.lineTo(x, top + h * 0.47);
    ctx.moveTo(x - h * 0.01, top + h * 0.3); ctx.lineTo(x + h * 0.1, top + h * 0.45);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(x + h * 0.12, top + h * 0.48, h * 0.045, Math.PI, Math.PI * 2); ctx.fill();
    ctx.restore();
  };

  sprites.drawCharacter = function (ctx, cx, topY, size, charDef) {
    const headR = 0.28 * size;
    const headY = topY + headR + 0.04 * size;
    ctx.save();
    ctx.fillStyle = charDef.shirt;
    roundedRect(ctx, cx - 0.32 * size, topY + 0.56 * size, 0.64 * size, 0.44 * size, 0.12 * size);
    ctx.fill();
    ctx.fillStyle = charDef.skin;
    ctx.beginPath();
    ctx.arc(cx, headY, headR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = charDef.hair;
    ctx.beginPath();
    ctx.arc(cx, headY - 0.06 * size, headR, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#263238';
    ctx.beginPath();
    ctx.arc(cx - 0.1 * size, headY + 0.02 * size, 0.035 * size, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx + 0.1 * size, headY + 0.02 * size, 0.035 * size, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#263238';
    ctx.lineWidth = 0.025 * size;
    ctx.beginPath();
    ctx.arc(cx, headY + 0.08 * size, 0.12 * size, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    if (charDef.bow) {
      ctx.fillStyle = charDef.bow;
      ctx.beginPath();
      ctx.arc(cx + headR * 0.7, headY - headR * 0.75, 0.07 * size, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx + headR * 0.95, headY - headR * 0.5, 0.07 * size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  const emojiCache = new Map();

  sprites.emoji = function (char, sizePx) {
    const key = char + '@' + sizePx;
    const cached = emojiCache.get(key);
    if (cached) return cached;
    const c = document.createElement('canvas');
    c.width = sizePx;
    c.height = sizePx;
    const ectx = c.getContext('2d');
    ectx.font = Math.floor(sizePx * 0.92) + 'px sans-serif';
    ectx.textAlign = 'center';
    ectx.textBaseline = 'middle';
    ectx.fillText(char, sizePx / 2, sizePx / 2 + sizePx * 0.04);
    emojiCache.set(key, c);
    return c;
  };

  sprites.drawSprite = function (ctx, spriteCanvas, cx, bottomY, w) {
    const h = w * spriteCanvas.height / spriteCanvas.width;
    ctx.drawImage(spriteCanvas, cx - w / 2, bottomY - h, w, h);
  };

  root.sprites = sprites;
  if (typeof module !== 'undefined' && module.exports) module.exports = sprites;
})(typeof window !== 'undefined' ? (window.RG = window.RG || {}) : {});
