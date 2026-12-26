// Доріжки зірок і трампліни: є чим зайнятись щонайрідше раз на 4 с, але й не частіше ніж раз на секунду; біля воріт іграшок немає.
const { check, done } = require('./t.js');
const road = require('../js/road.js');
const race = require('../js/race.js');
const tracks = require('../js/tracks.js');
const events = require('../js/events.js');
const learning = require('../js/learning.js');
const sprites = require('../js/sprites.js');

const CHAR = sprites.CHARACTERS[0];
function make(trackDef) {
  return race.create({
    canvas: { width: 800, height: 600, getContext: function () { return null; } },
    trackDef: trackDef, rounds: 2, playerChar: CHAR, carDef: sprites.CAR_TYPES[0],
    opponents: [1, 2, 3].map(function (i) { return { charDef: CHAR, carDef: sprites.CAR_TYPES[i] }; })
  });
}
const noop = function () {};
const UI = { showTask: noop, markWrong: noop, markCorrect: noop, hideTask: noop, updateHUD: noop };

tracks.TRACKS.forEach(function (def) {
  let worst = 0, nearGate = 99, nearStop = 99, ramps = 99, megas = 0, odd = 99, pads = 99, cones = 0, close = 99, jumpy = 0, stars = 0;
  for (let k = 0; k < 40; k++) {
    const r = make(def);
    const p = learning.createProgress();
    p.races = k; // усі місії: від трьох воріт до шести
    const ctrl = events.createController(r, p, UI, Math.random);
    const at = [];
    r.segments.forEach(function (seg) {
      seg.sprites.forEach(function (s) {
        if (s.type === 'star' || s.type === 'ramp' || s.type === 'pad' || s.type === 'arch' || s.type === 'patch' || s.key === '🚧') at.push({ i: seg.index, s: s });
      });
    });
    stars += at.filter(function (a) { return a.s.type === 'star'; }).length;
    ramps = Math.min(ramps, at.filter(function (a) { return a.s.type === 'ramp'; }).length);
    megas = Math.max(megas, r.ramps.filter(function (q) { return q.mega; }).length);
    odd = Math.min(odd, r.arches.length + r.patches.length);
    pads = Math.min(pads, r.pads.length);
    cones = Math.max(cones, at.filter(function (a) { return a.s.key === '🚧'; }).length);
    ctrl.events.forEach(function (ev) {
      const e = ev.z / road.SEG_LEN;
      at.forEach(function (a) {
        if (a.i > e) return;
        if (ev.type === 'gate') nearGate = Math.min(nearGate, e - a.i); else nearStop = Math.min(nearStop, e - a.i);
      });
    });
    for (let i = 1; i < at.length; i++) {
      const di = at[i].i - at[i - 1].i;
      if (at[i].s.line !== at[i - 1].s.line && !at[i].s.h && di > 0) close = Math.min(close, di);
      if (di > 0 && di <= 3 && !at[i].s.h && Math.abs(at[i].s.offset - at[i - 1].s.offset) > 0.45) jumpy++;
    }
    const last = r.length / road.SEG_LEN;
    const marks = at.map(function (a) { return a.i; }).concat(ctrl.events.map(function (e) { return e.z / road.SEG_LEN; }), 5, last)
      .sort(function (a, b) { return a - b; });
    for (let i = 1; i < marks.length; i++) worst = Math.max(worst, (marks[i] - marks[i - 1]) / 20);
  }
  check(def.name + ': діло щонайрідше раз на 4 с (' + worst.toFixed(1) + ' с)', worst <= 4);
  check(def.name + ': перед воротами вільно (' + nearGate.toFixed(0) + ' сегм.)', nearGate >= 34);
  check(def.name + ': перед зупинкою вільно (' + nearStop.toFixed(0) + ' сегм.)', nearStop >= 27);
  check(def.name + ': щонайменше 2 трампліни', ramps >= 2);
  check(def.name + ': великий трамплін не більше одного на гонку (' + megas + ')', megas === 1);
  check(def.name + ': своя дивина є в кожній гонці (' + odd + ')', odd >= 1);
  check(def.name + ': прискорювачі є (' + pads + '), конусів небагато (' + cones + ')', pads >= 5 && cones <= 6);
  check(def.name + ': між іграшками вільна дорога (' + close + ' сегм.)', close >= 16);
  check(def.name + ': доріжка без різких стрибків', jumpy === 0);
  check(def.name + ': зірок у середньому ' + Math.round(stars / 40), stars / 40 >= 20);
});

// --- збирання зірок ---
(function () {
  const r = make(tracks.TRACKS[2]);
  const got = [];
  r.onStar = function (n, full) { got.push(n + (full ? '!' : '')); };
  const line = { size: 3, got: 0 };
  [8, 10, 12].forEach(function (i) { r.segments[i].sprites = [{ type: 'star', offset: 0, h: 0, line: line }]; });
  r.segments[14].sprites = [{ type: 'star', offset: 0.9, h: 0, line: { size: 1, got: 0 } }];
  r.opponents = [];
  for (let i = 0; i < 400 && r.carZ() < 17 * road.SEG_LEN; i++) r.update(1 / 60);
  check('зірки: нота вище з кожною, повна доріжка помічена', got.join() === '1,2,3!');
  check('зірка збоку лишається', r.segments[14].sprites[0].got !== true);
})();

// --- прискорювач ---
(function () {
  [[0.5, true], [-0.5, false]].forEach(function (c) {
    const r = make(tracks.TRACKS[2]);
    r.opponents = [];
    r.segments.forEach(function (s) { s.sprites = []; });
    r.addPad(60, 0.5);
    let top = 0;
    for (let i = 0; i < 400; i++) { r.playerX = c[0]; r.update(1 / 60); top = Math.max(top, r.speed); }
    check('прискорювач ' + (c[1] ? 'розганяє' : 'повз — звичайна швидкість'), (top > race.MAX_SPEED) === c[1]);
  });
})();

// --- трамплін ---
function jumpAt(x, fps) {
  const r = make(tracks.TRACKS[2]);
  r.opponents = [];
  r.segments.forEach(function (s) { s.sprites = []; });
  r.addRamp(30, 0);
  r.segments[42].sprites.push({ type: 'star', offset: 0, h: 480, line: { size: 1, got: 0 } });
  r.segments[45].sprites.push({ key: '🚧', offset: 0, scale: 1 });
  let top = 0, sec = 0, stars = 0;
  r.onStar = function () { stars++; };
  r.playerX = x;
  for (let i = 0; i < 60 * fps && r.carZ() < 80 * road.SEG_LEN; i++) {
    r.playerX = x;
    r.update(1 / fps);
    top = Math.max(top, r.lift);
    if (r.lift > 0) sec += 1 / fps;
  }
  return { top: top, sec: sec, stars: stars, cone: r.segments[45].sprites[0].hit === true, landed: r.lift === 0 };
}
[30, 60].forEach(function (fps) {
  const j = jumpAt(0, fps);
  check('трамплін ' + fps + ' к/с: злетіла (' + Math.round(j.top) + ', ' + j.sec.toFixed(2) + ' с) і приземлилась', j.top > 450 && j.sec > 0.9 && j.sec < 1.6 && j.landed);
  check('трамплін ' + fps + ' к/с: зірка в повітрі наша, конус перелетіли', j.stars === 1 && !j.cone);
});
// --- сили машин ---
function drive(power, prep, sec, x) {
  const p = race.create({ canvas: { width: 800, height: 600, getContext: function () { return null; } }, trackDef: tracks.TRACKS[2], rounds: 2,
    playerChar: CHAR, carDef: sprites.CAR_TYPES[0], opponents: [], power: power });
  p.segments.forEach(function (s) { s.sprites = []; });
  p.log = { stars: 0, smash: 0, top: 0, lift: 0, patch: 0 };
  p.onStar = function () { p.log.stars++; };
  p.onSmash = function () { p.log.smash++; };
  p.onPatch = function () { p.log.patch++; };
  prep(p);
  for (let i = 0; i < sec * 60; i++) {
    p.playerX = x || 0; p.update(1 / 60);
    p.log.top = Math.max(p.log.top, p.speed); p.log.lift = Math.max(p.log.lift, p.lift);
  }
  return p;
}
sprites.CAR_TYPES.concat(sprites.GIFT_CARS).forEach(function (c) { check(c.label + ': є сила', !!race.POWERS[race.powerOf(c)]); });
const ramp = function (p) { p.addRamp(60, 0); };
check('стрибуча машина летить вище', drive('jump', ramp, 6).log.lift > drive(null, ramp, 6).log.lift * 1.15);
const pad = function (p) { p.addPad(60, 0); };
check('швидка розганяється дужче', drive('fast', pad, 6).log.top > drive(null, pad, 6).log.top * 1.05);
const star = function (p) { p.segments[60].sprites.push({ type: 'star', offset: 0.9, h: 0, line: { size: 1, got: 0 } }); };
check('магніт дістає зірку збоку', drive('magnet', star, 6).log.stars === 1 && drive(null, star, 6).log.stars === 0);
const cone = function (p) { p.addCone(60, 0); };
check('сильна машина не гальмує об перешкоду', drive('strong', cone, 6).log.smash === 1 && drive('strong', cone, 6).playerZ > drive(null, cone, 6).playerZ);
check('калюжа хлюпає один раз і не гальмує', (function () {
  const a = drive(null, function (p) { p.addPatch(60, 0, 'puddle'); }, 6);
  return a.log.patch === 1 && a.playerZ >= drive(null, function () {}, 6).playerZ - 1;
})());
check('великий трамплін: довгий політ', drive(null, function (p) { p.addRamp(60, 0, true); }, 6).log.lift > 1100);

const miss = jumpAt(-0.9, 60);
check('повз трамплін: їдемо далі, зірка в повітрі не наша', miss.top === 0 && miss.stars === 0);

// --- проліт дрона ---
tracks.TRACKS.forEach(function (def) {
  const r = make(def);
  events.createController(r, learning.createProgress(), UI, Math.random);
  r.startIntro();
  let sec = 0, ok = true;
  while (r.intro && sec < 10) {
    r.idle(1 / 60); sec += 1 / 60;
    if (r.intro) ok = ok && r.intro.z >= 0 && r.intro.z < r.length;
  }
  check(def.name + ': дрон летить ~3 с над трасою (' + sec.toFixed(1) + ')', ok && sec > 2.5 && sec < 3.6);
  check(def.name + ': після дрона машина на старті', r.playerZ === 0 && r.speed === 0 && r.state === 'running');
  r.startIntro(); r.idle(0.1); r.skipIntro();
  check(def.name + ': дотик пропускає дрон', r.intro === null);
});

// --- хаскі на фініші ---
(function () {
  const r = make(tracks.TRACKS[0]);
  let finished = false;
  r.onFinish = function () { finished = true; };
  r.playerZ = r.length - road.CAR_DZ - 500; r.speed = race.MAX_SPEED;
  for (let i = 0; i < 120 && !finished; i++) r.update(1 / 60);
  check('фініш: двоє хаскі біжать назустріч', finished && r.dogs.length === 2 && r.dogs.every(function (d) { return d.z > r.carZ() + 2000; }));
  let sec = 0;
  while (sec < 6 && !r.dogs.every(function (d) { return d.home; })) { r.update(1 / 60); sec += 1 / 60; }
  check('фініш: обидва в машині за ' + sec.toFixed(1) + ' с', sec > 1.5 && sec < race.DOGS_TIME);
})();

done();
