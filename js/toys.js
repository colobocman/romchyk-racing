// Іграшки на дорозі між подіями: зірки, стрілки-прискорювачі, трампліни й поодинокі перешкоди.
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
  // Рівні чергуються: швидкий, стрибучий, зоряний. special — те, чим дивує сама траса.
  toys.STYLES = [
    ['pad', 'special', 'stars', 'ramp', 'pad', 'bump'],
    ['ramp', 'stars', 'special', 'ramp', 'bump', 'pad'],
    ['stars', 'pad', 'special', 'stars', 'ramp', 'bump']
  ];
  // Скільки дороги забирає іграшка разом із політом чи розгоном після неї.
  const LEN = { stars: 5 * STEP, pad: 20, ramp: 36, bump: 4, special: 26, mega: 68 };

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

  toys.place = function (r, evs, rng, style) {
    rng = rng || Math.random;
    const last = Math.floor(r.length / road.SEG_LEN);
    let lane = 0;  // де закінчилась попередня іграшка
    const queue = toys.STYLES[(style || 0) % toys.STYLES.length].slice(); // хто не вліз на коротку ділянку, чекає на наступну першим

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
      bump: function (at) { r.addCone(at, lane); }, // саме там, де їдемо: треба об'їхати
      ramp: function (at) {
        const x = lane = utils.pick([-0.4, 0, 0.4], rng), group = { size: 3, got: 0 };
        r.addRamp(at, x);
        [7, 12, 17].forEach(function (d) { star(at + d, x, r.arc(d), group); });
      },
      mega: function (at) { // один на гонку: довгий політ над усіма
        const group = { size: 5, got: 0 };
        lane = 0;
        r.addRamp(at, 0, true);
        [12, 21, 30, 39, 48].forEach(function (d) { star(at + d, 0, r.arc(d, true), group); });
      },
      special: function (at) {
        const kind = r.trackDef.special;
        if (kind === 'ring') r.addArches(at, kind, 5, 5);
        else if (kind === 'rock' || kind === 'bridge') r.addArches(at, kind, 9, 3);
        else { lane = side() * 0.6; r.addPatch(at + 4, lane, kind); }
      }
    };

    const zones = toys.zones(evs, last);
    const wide = zones.filter(function (z, i) { return i && z[1] - z[0] >= LEN.mega; })[0];
    zones.forEach(function (z) {
      let at = z[0];
      if (z === wide) {
        put.mega(at);
        at += LEN.mega + GAP;
      }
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
