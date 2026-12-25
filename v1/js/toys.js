// Іграшки на дорозі між подіями: доріжки зірок і трампліни. Перед воротами й зупинками
// місце лишається вільним, щоб дитина спокійно прочитала букву.
(function (root) {
  'use strict';
  const utils = (typeof require !== 'undefined') ? require('./utils.js') : root.utils;
  const road = (typeof require !== 'undefined') ? require('./road.js') : root.road;
  const toys = {};

  // Усе в сегментах; на повному ходу машина проїжджає 12 за секунду.
  const START = 11;          // перші секунди машина тільки розганяється
  const BEFORE_GATE = 22;
  const BEFORE_STOP = 18;
  const AFTER = 4;
  const STEP = 2;            // від зірки до зірки
  const GAP = 5;             // від доріжки до доріжки
  const RAMP_LEN = 24;       // три зірки ведуть, трамплін, політ і приземлення
  const RAMPS = 3;

  // Вільні ділянки між подіями: [від, до].
  toys.zones = function (evs, last) {
    const out = [];
    let from = START;
    evs.forEach(function (ev) {
      const at = Math.floor(ev.z / road.SEG_LEN);
      out.push([from, at - (ev.type === 'gate' ? BEFORE_GATE : BEFORE_STOP)]);
      from = at + AFTER;
    });
    out.push([from, last - 6]);
    return out.filter(function (z) { return z[1] - z[0] >= 2 * STEP; });
  };

  toys.place = function (r, evs, rng) {
    rng = rng || Math.random;
    const zones = toys.zones(evs, Math.floor(r.length / road.SEG_LEN));
    // Трампліни — на найдовших ділянках, по одному на кожній.
    const wide = zones.filter(function (z) { return z[1] - z[0] >= RAMP_LEN; })
      .sort(function (a, b) { return (b[1] - b[0]) - (a[1] - a[0]); }).slice(0, RAMPS);
    let lane = 0; // де закінчилась попередня доріжка: наступна починається поруч

    function coneNear(i, x) {
      for (let k = Math.max(0, i - 2); k <= Math.min(r.segments.length - 1, i + 2); k++) {
        const c = r.segments[k].sprites.filter(function (s) { return s.key === '🚧' && Math.abs(s.offset - x) < 0.45; })[0];
        if (c) return c;
      }
      return null;
    }

    function line(from, n, to) {
      const start = lane;
      to = start + utils.clamp(to - start, -0.19 * (n - 1), 0.19 * (n - 1)); // коротка доріжка круто не звертає
      const xs = [];
      for (let i = 0; i < n; i++) xs.push(utils.lerp(start, to, utils.easeInOut(n === 1 ? 1 : i / (n - 1))));
      // Доріжка з конусом цілою пливе вбік: огинати його одною зіркою було б ривком.
      let shift = 0;
      for (let d = 0; d <= 1.3; d += 0.05) {
        const fits = [d, -d].filter(function (s) {
          return xs.every(function (x, i) { return Math.abs(x + s) <= 0.75 && !coneNear(from + i * STEP, x + s); });
        });
        if (fits.length) { shift = fits[0]; break; }
        if (d > 1.2) return false;
      }
      const group = { size: n, got: 0 };
      xs.forEach(function (x, i) {
        r.segments[from + i * STEP].sprites.push({ type: 'star', offset: x + shift, h: 0, line: group });
      });
      lane = xs[n - 1] + shift;
      return true;
    }

    function pickLane() { // щоразу в інший бік, щоб було куди кермувати
      return lane > 0.1 ? -0.2 - 0.4 * rng() : lane < -0.1 ? 0.2 + 0.4 * rng() : (rng() < 0.5 ? -1 : 1) * (0.3 + 0.3 * rng());
    }

    zones.forEach(function (z) {
      let at = z[0];
      if (wide.indexOf(z) >= 0) {
        // Шукаємо місце, де ні розгін, ні сам трамплін не стоять на конусі.
        const xs = utils.shuffle([-0.35, 0, 0.35], rng);
        for (let i = 0; i < xs.length * 4; i++) {
          const x = xs[i % 3];
          const base = at + Math.floor(i / 3) * 2;
          if (base + RAMP_LEN > z[1]) break;
          let free = true;
          for (let k = 0; k <= 9; k++) if (coneNear(base + k, x)) free = false;
          if (!free) continue;
          lane = x;
          line(base, 3, x);
          r.addRamp(base + 7, x);
          const group = { size: 3, got: 0 };
          [11, 13, 15].forEach(function (d, k) {
            r.segments[base + d].sprites.push({ type: 'star', offset: x, h: [480, 540, 480][k], line: group });
          });
          at = base + RAMP_LEN;
          break;
        }
      }
      while (z[1] - at >= 2 * STEP) {
        const n = Math.min(6, Math.floor((z[1] - at) / STEP) + 1);
        // Не вийшло обігнути конус — пробуємо інший бік, далі трохи відступаємо.
        if (!line(at, n, pickLane()) && !line(at, Math.min(3, n), lane)) { at += 2; continue; }
        at += n * STEP + GAP;
      }
    });
  };

  root.toys = toys;
  if (typeof module !== 'undefined' && module.exports) module.exports = toys;
})(typeof window !== 'undefined' ? (window.RG = window.RG || {}) : {});
