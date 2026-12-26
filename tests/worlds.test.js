// Світи «Зима», «Ніч», «Космос»: малюнки, стовпчики обабіч і сюрпризи, що не заважають їхати.
const { check, done } = require('./t.js');
const road = require('../js/road.js');
const race = require('../js/race.js');
const tracks = require('../js/tracks.js');
const worlds = require('../js/worlds.js');
const events = require('../js/events.js');
const learning = require('../js/learning.js');
const sprites = require('../js/sprites.js');

function mockCtx() {
  const calls = { save: 0, restore: 0, draw: 0 };
  const ctx = { calls: calls, canvas: { width: 800, height: 600 } };
  ['translate', 'rotate', 'scale', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'arcTo', 'arc', 'rect', 'clip', 'quadraticCurveTo',
    'bezierCurveTo', 'setLineDash'].forEach(function (n) { ctx[n] = function () {}; });
  ['fill', 'stroke', 'fillRect', 'ellipse', 'fillText', 'drawImage'].forEach(function (n) { ctx[n] = function () { calls.draw++; }; });
  ctx.save = function () { calls.save++; };
  ctx.restore = function () { calls.restore++; };
  ctx.createLinearGradient = ctx.createRadialGradient = function () { return { addColorStop: function () {} }; };
  return ctx;
}
function canvas(w, h) {
  const ctx = mockCtx();
  const cv = { width: w, height: h, getContext: function () { return ctx; } };
  ctx.canvas = cv;
  return cv;
}

Object.keys(worlds.ART).forEach(function (key) {
  for (let f = 0; f < (worlds.ART[key].frames || 1); f++) {
    const ctx = mockCtx();
    worlds.ART[key].draw(ctx, f);
    check('малюнок ' + key + ' ' + f + ': є, save === restore', ctx.calls.draw > 0 && ctx.calls.save === ctx.calls.restore);
  }
});

const own = tracks.TRACKS.filter(function (t) { return t.world; });
check('три траси зі своїм світом', own.length === 3);
const noop = function () {};
const UI = { showTask: noop, markWrong: noop, markCorrect: noop, hideTask: noop, updateHUD: noop };
global.document = { createElement: function () { return canvas(1, 1); } };
own.forEach(function (def) {
  check(def.id + ': усі предмети намальовано', def.scenery.concat(def.posts.map(function (p) { return p.key; })).every(worlds.has));
  check(def.id + ': інших предметів ні з ким не ділить', own.every(function (o) {
    return o === def || !o.scenery.some(function (k) { return def.scenery.indexOf(k) >= 0; });
  }));
  const cv = canvas(800, 600);
  const r = race.create({
    canvas: cv, trackDef: def, rounds: 2, playerChar: sprites.CHARACTERS[0], carDef: sprites.CAR_TYPES[0],
    opponents: [1, 2, 3].map(function (i) { return { charDef: sprites.CHARACTERS[i], carDef: sprites.CAR_TYPES[i] }; })
  });
  let onRoad = 0;
  r.segments.forEach(function (s) { s.sprites.forEach(function (p) { if (worlds.has(p.key) && Math.abs(p.offset) < 1.2) onRoad++; }); });
  check(def.id + ': на дорозі нічого зі сцени немає', onRoad === 0);

  // Проїжджаємо всю трасу з малюванням: зупинки відкриваємо самі.
  const ctrl = events.createController(r, learning.createProgress(), UI, Math.random);
  let shows = 0, was = false, atStop = 0, covered = 0, tapped = 0, sky = 0, side = true;
  for (let i = 0; i < 60 * 200 && r.state !== 'finished'; i++) {
    if (r.stopScene && r.speed === 0) {
      ctrl.active.done = true; r.stopScene.open = 0; ctrl.active = null; r.resume();
    }
    r.update(1 / 60);
    if (i % 5 === 0) r.draw();
    const o = r.world && r.world.show;
    if (!!o && !was) shows++;
    was = !!o;
    if (!o) continue;
    if (r.stopScene && o.t < 3) atStop++;
    if (o.show === 'sled' && Math.abs(o.x) < 1.15) side = false;
    // НЛО не висить перед близькими воротами.
    if (o.show === 'ufo' && o.t < 4.4 && r.segments.slice(Math.floor(r.carZ() / road.SEG_LEN) + 1, Math.floor(r.carZ() / road.SEG_LEN) + 40)
      .some(function (s) { return s.sprites.some(function (p) { return p.type === 'sign'; }); })) covered++;
    if (o.seen && o.t > 1.5 && !tapped) {
      const x = o.seen.x / cv.width, y = o.seen.y / cv.height;
      check(def.id + ': дотик повз сюрприз — це кермо', r.tap(x > 0.5 ? 0.02 : 0.98, 0.95) === false);
      sky = r.tap(x, y) === (y < 0.45);
      tapped++;
    }
  }
  check(def.id + ': доїхали до фінішу', r.state === 'finished');
  check(def.id + ': сюрприз з\'являється двічі (' + shows + ')', shows === 2);
  check(def.id + ': дотик по ньому працює, а в небі — не чіпає керма', tapped === 1 && sky);
  check(def.id + ': не заважає на зупинці, не закриває воріт, не виїжджає на дорогу', atStop === 0 && covered === 0 && side);
  check(def.id + ': save === restore', cv.getContext().calls.save === cv.getContext().calls.restore);
});
delete global.document;
check('старі траси малює сама гонка', worlds.create(tracks.TRACKS[0], {}) === null);

done();
