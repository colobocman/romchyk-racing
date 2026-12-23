// Доріжки зірок і трампліни: є чим зайнятись щонайрідше раз на 3 с, біля воріт іграшок немає.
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
    trackDef: trackDef, playerChar: CHAR, carDef: sprites.CAR_TYPES[0],
    opponents: [1, 2, 3].map(function (i) { return { charDef: CHAR, carDef: sprites.CAR_TYPES[i] }; })
  });
}
const noop = function () {};
const UI = { showTask: noop, markWrong: noop, markCorrect: noop, hideTask: noop, updateHUD: noop };

tracks.TRACKS.forEach(function (def) {
  let worst = 0, nearGate = 99, nearStop = 99, ramps = 99, onCone = 0, jumpy = 0, stars = 0;
  for (let k = 0; k < 40; k++) {
    const r = make(def);
    const ctrl = events.createController(r, learning.createProgress(), UI, Math.random);
    const at = [];
    const cones = [];
    r.segments.forEach(function (seg) {
      seg.sprites.forEach(function (s) {
        if (s.type === 'star' || s.type === 'ramp') at.push({ i: seg.index, s: s });
        if (s.key === '🚧') cones.push({ i: seg.index, x: s.offset });
      });
    });
    stars += at.filter(function (a) { return a.s.type === 'star'; }).length;
    ramps = Math.min(ramps, at.filter(function (a) { return a.s.type === 'ramp'; }).length);
    ctrl.events.forEach(function (ev) {
      const e = ev.z / road.SEG_LEN;
      at.forEach(function (a) {
        if (a.i > e) return;
        if (ev.type === 'gate') nearGate = Math.min(nearGate, e - a.i); else nearStop = Math.min(nearStop, e - a.i);
      });
    });
    at.forEach(function (a) {
      if (a.s.h) return; // зірки в повітрі конусам не заважають
      cones.forEach(function (c) { if (Math.abs(c.i - a.i) <= 2 && Math.abs(c.x - a.s.offset) < 0.4) onCone++; });
    });
    for (let i = 1; i < at.length; i++) {
      const di = at[i].i - at[i - 1].i;
      if (di <= 3 && !at[i].s.h && Math.abs(at[i].s.offset - at[i - 1].s.offset) > 0.45) jumpy++;
    }
    const last = r.length / road.SEG_LEN;
    const marks = at.map(function (a) { return a.i; }).concat(ctrl.events.map(function (e) { return e.z / road.SEG_LEN; }), 5, last)
      .sort(function (a, b) { return a - b; });
    for (let i = 1; i < marks.length; i++) worst = Math.max(worst, (marks[i] - marks[i - 1]) / 12);
  }
  check(def.name + ': діло щонайрідше раз на 3 с (' + worst.toFixed(1) + ' с)', worst <= 3);
  check(def.name + ': перед воротами вільно (' + nearGate.toFixed(0) + ' сегм.)', nearGate >= 18);
  check(def.name + ': перед зупинкою вільно (' + nearStop.toFixed(0) + ' сегм.)', nearStop >= 15);
  check(def.name + ': щонайменше 2 трампліни', ramps >= 2);
  check(def.name + ': зірки й трампліни не на конусах', onCone === 0);
  check(def.name + ': доріжка без різких стрибків', jumpy === 0);
  check(def.name + ': зірок у середньому ' + Math.round(stars / 40), stars / 40 >= 25);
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

// --- трамплін ---
function jumpAt(x, fps) {
  const r = make(tracks.TRACKS[2]);
  r.opponents = [];
  r.segments.forEach(function (s) { s.sprites = []; });
  r.addRamp(30, 0);
  r.segments[36].sprites.push({ type: 'star', offset: 0, h: 480, line: { size: 1, got: 0 } });
  r.segments[37].sprites.push({ key: '🚧', offset: 0, scale: 1 });
  let top = 0, sec = 0, stars = 0;
  r.onStar = function () { stars++; };
  r.playerX = x;
  for (let i = 0; i < 60 * fps && r.carZ() < 60 * road.SEG_LEN; i++) {
    r.playerX = x;
    r.update(1 / fps);
    top = Math.max(top, r.lift);
    if (r.lift > 0) sec += 1 / fps;
  }
  return { top: top, sec: sec, stars: stars, cone: r.segments[37].sprites[0].hit === true, landed: r.lift === 0 };
}
[30, 60].forEach(function (fps) {
  const j = jumpAt(0, fps);
  check('трамплін ' + fps + ' к/с: злетіла (' + Math.round(j.top) + ', ' + j.sec.toFixed(2) + ' с) і приземлилась', j.top > 450 && j.sec > 0.9 && j.sec < 1.6 && j.landed);
  check('трамплін ' + fps + ' к/с: зірка в повітрі наша, конус перелетіли', j.stars === 1 && !j.cone);
});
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
