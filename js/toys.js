// Іграшки на дорозі між подіями: зірки, стрілки-прискорювачі, трампліни й поодинокі конуси.
// Стоять по одній, із вільною дорогою між ними, а перед воротами й зупинками не стоїть нічого.
(function (root) {
  'use strict';
  const utils = (typeof require !== 'undefined') ? require('./utils.js') : root.utils;
  const road = (typeof require !== 'undefined') ? require('./road.js') : root.road;
  const toys = {};

  // Усе в сегментах; на повному ходу машина проїжджає 20 за секунду.
  const START = 14;          // перші секунди машина тільки розганяється
  const BEFORE_GATE = 38;
  const BEFORE_STOP = 30;
  const AFTER = 8;
  const STEP = 3;            // від зірки до зірки
  const GAP = 16;            // вільна дорога між іграшками
  const SPRINT = 48;         // за стільки до фінішу — прискорювачі на всю ширину
  const ORDER = ['stars', 'pad', 'ramp', 'stars', 'cone', 'pad'];
  // Скільки дороги забирає іграшка разом із політом чи розгоном після неї.
  const LEN = { stars: 5 * STEP, pad: 24, ramp: 36, cone: 4 };

  // Вільні ділянки між подіями: [від, до].
  toys.zones = function (evs, last) {
    const out = [];
    let from = START;
    evs.forEach(function (ev) {
      const at = Math.floor(ev.z / road.SEG_LEN);
      out.push([from, at - (ev.type === 'gate' ? BEFORE_GATE : BEFORE_STOP)]);
      from = at + AFTER;
    });
    out.push([from, last - SPRINT - GAP]);
    return out.filter(function (z) { return z[1] - z[0] >= 4; });
  };

  toys.place = function (r, evs, rng) {
    rng = rng || Math.random;
    const last = Math.floor(r.length / road.SEG_LEN);
    let lane = 0;  // де закінчилась попередня іграшка
    const queue = ORDER.slice(); // хто не вліз на коротку ділянку, чекає на наступну першим

    function star(i, x, h, line) { r.segments[i].sprites.push({ type: 'star', offset: x, h: h, line: line }); }
    function side() { // щоразу в інший бік, щоб було куди кермувати
      return lane > 0.1 ? -0.5 : lane < -0.1 ? 0.5 : (rng() < 0.5 ? -0.5 : 0.5);
    }

    const put = {
      stars: function (at) {
        const to = side(), group = { size: 5, got: 0 };
        for (let i = 0; i < 5; i++) star(at + i * STEP, utils.lerp(lane, to, utils.easeInOut(i / 4)), 0, group);
        lane = to;
      },
      pad: function (at) { lane = side(); r.addPad(at, lane); },
      cone: function (at) { r.addCone(at, lane); }, // саме там, де їдемо: треба об'їхати
      ramp: function (at) {
        const x = lane = utils.pick([-0.4, 0, 0.4], rng), group = { size: 3, got: 0 };
        r.addRamp(at, x);
        [7, 12, 17].forEach(function (d, k) { star(at + d, x, [480, 540, 480][k], group); });
      }
    };

    toys.zones(evs, last).forEach(function (z) {
      let at = z[0];
      for (;;) {
        const i = queue.findIndex(function (k) { return at + LEN[k] <= z[1]; });
        if (i < 0) break;
        const kind = queue.splice(i, 1)[0];
        queue.push(kind);
        put[kind](at);
        at += LEN[kind] + GAP;
      }
    });
    if (last > 2 * SPRINT) [-0.6, 0, 0.6].forEach(function (x) { r.addPad(last - SPRINT, x); });
  };

  root.toys = toys;
  if (typeof module !== 'undefined' && module.exports) module.exports = toys;
})(typeof window !== 'undefined' ? (window.RG = window.RG || {}) : {});
