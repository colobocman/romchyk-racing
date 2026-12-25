const { check, done } = require('./t.js');
const road = require('../js/road.js');
const learning = require('../js/learning.js');
const events = require('../js/events.js');
const audio = require('../js/audio.js');

function makeRng(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// --- events.plan ---
const L = 500 * road.SEG_LEN; // 100000 — типова довжина траси
const progress = learning.createProgress();
const plan = events.plan(L, progress, makeRng(1));

check('plan: 9 подій', plan.length === 9);
check('plan: 6 воріт', plan.filter(e => e.type === 'gate').length === 6);
check('plan: рівно один train', plan.filter(e => e.type === 'train').length === 1);
check('plan: рівно один police', plan.filter(e => e.type === 'police').length === 1);
check('plan: рівно один roadwork', plan.filter(e => e.type === 'roadwork').length === 1);
check('plan: відсортовано за z', plan.every((e, i) => i === 0 || plan[i - 1].z <= e.z));
check('plan: task=null, done=false', plan.every(e => e.task === null && e.done === false));
check('plan: всі z в межах траси', plan.every(e => e.z > 0 && e.z < L));

function minGateStopDist(evs) {
  let min = Infinity;
  const gates = evs.filter(e => e.type === 'gate');
  const stops = evs.filter(e => e.type !== 'gate');
  gates.forEach(g => stops.forEach(s => { min = Math.min(min, Math.abs(g.z - s.z)); }));
  return min;
}
check('plan: ворота не ближче 20 сегментів до зупинок',
  minGateStopDist(plan) >= 20 * road.SEG_LEN);

// Коротша траса (300 сегментів): ворота на 0.55 конфліктують із зупинкою на 0.6
// (|33000-36000| < 4000) і мають зсунутися на -20 сегментів.
const plan2 = events.plan(300 * road.SEG_LEN, progress, makeRng(2));
check('plan: зсув воріт на короткій трасі', minGateStopDist(plan2) >= 20 * road.SEG_LEN);
check('plan: після зсуву відсортовано', plan2.every((e, i) => i === 0 || plan2[i - 1].z <= e.z));

const order = seed => events.plan(L, progress, makeRng(seed))
  .filter(e => e.type !== 'gate').map(e => e.type).join(',');
const orders = new Set([order(1), order(2), order(3), order(4), order(5), order(6), order(7)]);
check('plan: порядок зупинок залежить від rng', orders.size > 1);

// --- events.gateChoice ---
check('gateChoice: ліва з двох', events.gateChoice([-0.45, 0.45], -1) === 0);
check('gateChoice: права з двох', events.gateChoice([-0.45, 0.45], 0.2) === 1);
check('gateChoice: середня з трьох', events.gateChoice([-0.55, 0, 0.55], -0.2) === 1);
check('gateChoice: права з трьох', events.gateChoice([-0.55, 0, 0.55], 0.6) === 2);
check('gateChoice: далеко зліва', events.gateChoice([-0.55, 0, 0.55], -2) === 0);
check('gateChoice: нічия — перша смуга', events.gateChoice([-0.45, 0.45], 0) === 0);

// --- events.createController ---
const segments = [];
road.addRoad(segments, 100, 100, 100, 0, 0); // 300 сегментів, довжина 60000

const ui = {
  shownTask: null, hiddenN: 0, hud: null, wrongIdx: null, correctIdx: null,
  promptText: null, promptHiddenN: 0,
  showTask(task, cb) { this.shownTask = { task, cb }; },
  hideTask() { this.hiddenN++; this.shownTask = null; },
  updateHUD(d) { this.hud = d; },
  markWrong(i) { this.wrongIdx = i; },
  markCorrect(i) { this.correctIdx = i; },
  showPrompt(t, target) { this.promptText = t; this.promptTarget = target; },
  showMission(b) { this.bar = b; },
  showToast(t, good) { this.toast = { t, good }; },
  hidePrompt() { this.promptHiddenN++; this.promptText = null; }
};
const r = {
  length: segments.length * road.SEG_LEN,
  playerZ: 0, playerX: 0, segments: segments,
  state: 'running', stopScene: null, onTick: null,
  pausedN: 0, resumedN: 0, confettiN: 0,
  playerChar: { name: 'Ромчик' },
  pause() { this.state = 'paused'; this.pausedN++; },
  resume() { this.state = 'running'; this.resumedN++; },
  confetti() { this.confettiN++; },
  boosted: 0, boost(s) { this.boosted += s; }
};
const prg = learning.createProgress();
const ctrl = events.createController(r, prg, ui, makeRng(5));

check('controller: повісився на onTick', typeof r.onTick === 'function');
check('controller: план створено', ctrl.events.length === 9);

// Ворота: перші на z = 0.12*60000 = 7200; вже за 40 сегментів (8000) від старту.
const gate1 = ctrl.events.filter(e => e.type === 'gate')[0];
r.onTick(r, 0.016);
check('gate: завдання згенеровано заздалегідь', gate1.task !== null);
check('gate: laneXs відповідає кількості опцій',
  gate1.laneXs.length === gate1.task.options.length);
check('gate: смужка місії на екрані', ui.bar && ui.bar.now === 0 && ui.bar.slots.length === ctrl.mission.slots.length);
const gseg = road.findSegment(segments, gate1.z);
check('gate: таблички додано у сегмент', gseg.sprites.length === gate1.task.options.length);
check('gate: на табличках саме варіанти відповіді',
  gseg.sprites.map(s => s.key).join() === gate1.task.options.map(o => String(o.text)).join());
r.playerZ = gate1.z - 30 * road.SEG_LEN;
r.playerX = gate1.laneXs[1]; r.onTick(r, 0.016);
check('gate: світиться табличка, під яку їде машина', gseg.sprites[1].state === 'active' && gseg.sprites[0].state === '');
check('gate: під\'їзд повільніший', r.speedCap < 1);

const gCorrect = gate1.task.options.findIndex(o => o.correct);
r.playerX = gate1.laneXs[gCorrect];
r.playerZ = gate1.z;
r.onTick(r, 0.016);
check('gate: правильний проїзд дає зірочку', prg.stars === 1);
check('gate: конфеті', r.confettiN === 1);
check('gate: турбо за правильну відповідь', r.boosted > 0);
check('gate: велика підказка після воріт', ui.toast.good === true && ui.toast.t === String(gate1.task.options[gCorrect].text));
check('gate: HUD оновлено', ui.hud !== null && ui.hud.stars === 1);
check('gate: подія завершена', gate1.done === true);
check('gate: відповідь стала в клітинку місії', ctrl.mission.slots[0] === gate1.task.options[gCorrect].text && ui.bar.now === 1);
check('турбо: заряд є, витрачається один раз', ctrl.charge === 1 && ui.hud.turbo === 1 && ctrl.turbo() === true && ctrl.charge === 0 && ctrl.turbo() === false);
check('gate: таблички прибрано після проїзду', gseg.sprites.length === 0);

// Зупинка: перша не-gate подія (z = 0.33*60000 = 19800).
const stop1 = ctrl.events.filter(e => e.type !== 'gate')[0];
r.playerZ = stop1.z;
r.onTick(r, 0.016);
check('stop: пауза', r.state === 'paused' && r.pausedN === 1);
check('stop: сцена на канвасі', r.stopScene !== null && r.stopScene.type === stop1.type);
check('stop: завдання згенеровано', stop1.task !== null);
check('stop: лічильник сцени відповідає visual',
  r.stopScene.count === (stop1.task.visual ? stop1.task.visual.count : 0));
check('stop: оверлей ще не показано', ui.shownTask === null);

const said = [];
const realSpeak = audio.speak;
audio.speak = function (t) { said.push(t); };
function tickStop(rr, sec) { for (let i = 0; i < sec / 0.016; i++) { rr.stopScene.t += 0.016; rr.onTick(rr, 0.016); } } // t інкрементуємо вручну, як робить race.update
tickStop(r, stop1.askAt + 0.1);
check('stop: оверлей показано після анімації', ui.shownTask !== null);

const sCorrect = stop1.task.options.findIndex(o => o.correct);
const sWrong = (sCorrect + 1) % stop1.task.options.length;
const starsBefore = prg.stars;
ui.shownTask.cb(sWrong);
check('stop: неправильна — кнопка трясеться', ui.wrongIdx === sWrong);
check('stop: неправильна — підказка пульсує', ui.correctIdx === sCorrect);
check('stop: неправильна — гонка стоїть', r.state === 'paused');
const streakAfterWrong = prg[stop1.task.skill].streak;
ui.shownTask.cb(sWrong); // друга помилка не має штрафувати прогрес удруге
check('stop: повторна помилка не штрафує прогрес', prg[stop1.task.skill].streak === streakAfterWrong);
ui.shownTask.cb(sCorrect);
check('stop: правильна — зірочка', prg.stars === starsBefore + 1);
check('stop: правильна — оверлей сховано', ui.hiddenN === 1);
check('stop: правильна — гонка їде далі', r.state === 'running' && r.resumedN === 1);
check('stop: сцену прибрано', r.stopScene === null);

// Ворота, що йдуть одразу за зупинкою: підказка має лишитися на екрані (раніше губилась).
(function () {
  const segs = [];
  road.addRoad(segs, 167, 167, 166, 0, 0);
  const rr = Object.assign({}, r, { length: 500 * road.SEG_LEN, segments: segs, playerZ: 0, playerX: 0, state: 'running', stopScene: null });
  const c = events.createController(rr, learning.createProgress(), ui, makeRng(3));
  const missing = [];
  for (rr.playerZ = 0; rr.playerZ < rr.length; rr.playerZ += 50) {
    rr.onTick(rr, 0.016);
    if (c.active) {
      rr.stopScene.t = c.active.askAt; rr.onTick(rr, 0.016);
      ui.shownTask.cb(c.active.task.options.findIndex(o => o.correct));
    }
    const open = c.events.find(e => e.type === 'gate' && e.task && !e.done);
    if (open && ui.bar.now < 0 && ui.bar.text !== open.task.prompt) missing.push(open.z);
  }
  check('усі 9 подій відбулися', c.events.every(e => e.done));
  check('поки ворота попереду — підказка на екрані', missing.length === 0);
  check('після проїзду табличок не лишилось', segs.every(s => s.sprites.every(p => p.type !== 'sign')));
  check('три сцени стоять на своїх сегментах', c.events.filter(e => e.scene).every(e => road.findSegment(segs, e.z).sprites.some(p => p.scene === e.scene)));
})();

// --- Зупинки кожного типу: лічба вголос, підказки, звільнення дороги ---
function runStop(type, seed) {
  const segs = [];
  road.addRoad(segs, 167, 167, 166, 0, 0);
  const log = { correct: [], hops: [], task: null };
  const u = {
    showTask(task, cb) { log.task = task; log.cb = cb; }, hideTask() {}, updateHUD() {}, markWrong() {},
    markCorrect(i) { log.correct.push(i); }, countVisual(i) { log.hops.push(i); }, showPrompt() {}, hidePrompt() {}, showToast() {}
  };
  const rr = Object.assign({}, r, { length: 500 * road.SEG_LEN, segments: segs, playerZ: 0, playerX: 0, state: 'running', stopScene: null, scenes: [],
    pause(z) { this.state = 'paused'; this.stopAt = z; }, sendEscort(z) { log.escort = z; } });
  const c = events.createController(rr, learning.createProgress(), u, makeRng(seed));
  c.events = c.events.filter(e => e.type === type);
  const ev = c.events[0];
  rr.playerZ = ev.z - road.STOP_GAP;
  rr.onTick(rr, 0.016);
  return { rr: rr, c: c, ev: ev, log: log };
}
for (let seed = 1; seed <= 8; seed++) {
  const a = runStop('train', seed);
  check('потяг: машина стає ПЕРЕД колією', a.rr.stopAt === a.ev.z - road.STOP_GAP);
  said.length = 0;
  tickStop(a.rr, a.ev.askAt - 0.05);
  check('потяг: вагони дитина рахує сама', said.length === 0 && a.ev.scene.counted === 0);
  check('потяг: питання лише після лічби', a.log.task === null);
}
['train', 'police', 'roadwork'].forEach(function (type) {
  const a = runStop(type, 4);
  tickStop(a.rr, a.ev.askAt + 0.05);
  const right = a.log.task.options.findIndex(o => o.correct);
  said.length = 0;
  tickStop(a.rr, events.REPEAT_AFTER - 0.3);
  check(type + ': шість секунд гра не заважає думати', said.length === 0);
  tickStop(a.rr, 0.5);
  check(type + ': потім повторює питання', said.join() === a.log.task.say);
  tickStop(a.rr, 12);
  check(type + ': далі сама показує відповідь', a.log.correct.indexOf(right) >= 0);
  if (a.log.task.kind === 'count') check(type + ': рахує разом до правильного числа', said[a.log.task.visual.count] === a.log.task.visual.count + '!' && a.log.hops.length === a.log.task.visual.count);
  check(type + ': дорога закрита, поки немає відповіді', a.ev.scene.open === null);
  a.log.cb(right);
  check(type + ': після відповіді дорога відкривається', a.ev.scene.open === 0 && a.rr.state === 'running');
  check(type + ': поліція супроводжує лише від поліцейського', (a.log.escort !== undefined) === (type === 'police'));
});
check('ремонт: конуси лише на дорозі, не в картці', [1, 2, 3, 4, 5, 6].map(s => runStop('roadwork', s).ev.task).every(t => t.onScene === (t.kind === 'count')));
const pol = runStop('police', 2);
check('поліція: відповідь на табличці лише після розв’язку', pol.ev.scene.text === '?');
tickStop(pol.rr, pol.ev.askAt + 0.05); pol.log.cb(pol.ev.task.options.findIndex(o => o.correct));
check('поліція: потім показує літеру', pol.ev.scene.text === pol.ev.task.options.find(o => o.correct).text);
audio.speak = realSpeak;

done();
