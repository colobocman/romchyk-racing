const { check, done } = require('./t.js');
const road = require('../js/road.js');
const race = require('../js/race.js');
const tracks = require('../js/tracks.js');
const events = require('../js/events.js');

const PAL = {
  skyTop: '#4FC3F7', skyBottom: '#B3E5FC', hillFar: '#90A4AE', hillNear: '#78909C',
  ground: '#66BB6A', groundAlt: '#81C784', road: '#616161', roadAlt: '#757575',
  rumbleA: '#F44336', rumbleB: '#FAFAFA', lane: '#FAFAFA'
};
const CHAR = { id: 'romchyk', name: 'Ромчик', hair: '#8B5A2B', shirt: '#E53935', skin: '#FFD8B5' };
const CAR = { id: 'race', label: 'Червона гоночна', color: '#E53935', accent: '#FFCDD2', shape: 'race' };

function fakeTrack(layout) {
  return {
    id: 'test', name: 'Тест', emoji: '🏁', palette: PAL, scenery: ['🌲'],
    bgTrain: false, bgBoats: false,
    layout: layout || [['straight', 10], ['curve', 10, 4], ['straight', 20]]
  };
}
function makeRace(shortTrack, layout) {
  return race.create({
    canvas: { width: 800, height: 600, getContext: function () { return null; } },
    trackDef: fakeTrack(layout),
    playerChar: CHAR, carDef: CAR,
    opponents: [
      { charDef: CHAR, carDef: CAR },
      { charDef: CHAR, carDef: CAR },
      { charDef: CHAR, carDef: CAR }
    ],
    shortTrack: !!shortTrack
  });
}

check('MAX_SPEED = SEG_LEN * 12', race.MAX_SPEED === road.SEG_LEN * 12);
check('rubberBand: рівні позиції -> base', race.rubberBand(0, 0, 100) === 100);
check('rubberBand: далеко позаду -> 0.6*base', race.rubberBand(0, 100000, 100) === 60);
check('rubberBand: далеко попереду -> 1.15*base', Math.abs(race.rubberBand(100000, 0, 100) - 115) < 1e-9);
check('rubberBand: +400 -> 1.05*base', Math.abs(race.rubberBand(400, 0, 100) - 105) < 1e-9);

const r1 = makeRace(false);
check('початковий стан', r1.state === 'running' && r1.playerZ === 0 && r1.playerX === 0 && r1.speed === 0);
check('фініш після 120 сегментів layout', r1.length === 120 * road.SEG_LEN);
check('за фінішем дорога триває', r1.segments.length >= 120 + 60);
check('фінішна арка стоїть на лінії фінішу', r1.segments[120].sprites.some(function (s) { return s.type === 'finish'; }));
check('3 суперники', r1.opponents.length === 3);
check('суперники стартують попереду машини гравця, з проміжками', r1.opponents.every(function (o, i) { return o.z === r1.carZ() + 700 * (i + 1); }));
check('смуги: -0.5/0/0.5', r1.opponents[0].lane === -0.5 && r1.opponents[1].lane === 0 && r1.opponents[2].lane === 0.5);

const rs = makeRace(true,
  [['straight', 20], ['straight', 20], ['straight', 20], ['straight', 20], ['straight', 20]]);
check('shortTrack обрізає 300 -> ~80+ сегментів', rs.length === 120 * road.SEG_LEN);

const r2 = makeRace(false);
r2.update(1);
check('авто-газ: ACCEL за секунду і рух', r2.speed === race.MAX_SPEED / 3 && r2.playerZ === race.MAX_SPEED / 3);
r2.update(1); r2.update(1); r2.update(1);
check('швидкість не перевищує MAX_SPEED', r2.speed === race.MAX_SPEED);

const r3 = makeRace(false);
r3.setPointerX(1);
r3.update(0.1);
check('палець: тягне до цілі зі швидкістю 3.5/с', Math.abs(r3.playerX - 0.35) < 1e-9);

const r4 = makeRace(false);
r4.setKeys(false, true);
r4.update(0.1);
check('клавіші: 1.8/с', Math.abs(r4.playerX - 0.18) < 1e-9);

const r5 = makeRace(false);
r5.setKeys(true, false);
r5.setPointerX(0.5);
r5.update(0.1);
check('палець пріоритетніший за клавіші', r5.playerX === 0);

const r6 = makeRace(false);
r6.playerX = 5;
r6.update(0.016);
check('узбіччя: playerX <= MAX_X', r6.playerX === race.MAX_X);
r6.playerX = -5;
r6.update(0.016);
check('узбіччя: playerX >= -MAX_X', r6.playerX === -race.MAX_X);

const r7 = makeRace(false);
const cone = { key: '🚧', offset: 0, scale: 1 };
r7.segments[Math.floor(r7.carZ() / road.SEG_LEN)].sprites = [cone]; // саме під машиною, а не під камерою
r7.speed = 1000;
r7.update(0.016);
check('конус: speed *= 0.3', r7.speed < 400);
check('конус: відскок playerX', Math.abs(r7.playerX - 0.3) < 1e-9);
const afterHit = r7.speed;
r7.update(0.016);
check('конус: без повторного удару', cone.hit === true && r7.speed > afterHit);

const r8 = makeRace(true);
let finishCount = 0;
r8.onFinish = function () { finishCount++; };
let guard = 0;
while (r8.state === 'running' && guard < 10000) { r8.update(0.05); guard++; }
check('фініш, коли машина перетнула лінію', r8.state === 'finished' && r8.carZ() >= r8.length && r8.carZ() < r8.length + 2 * road.SEG_LEN);
r8.update(0.05); r8.update(0.05);
check('onFinish рівно один раз', finishCount === 1);

const r9 = makeRace(false);
r9.update(0.5);
check('суперники їдуть уперед', r9.opponents[0].z > 400 && r9.opponents[2].z > 1200);
check('x-коливання в межах ±0.15 від смуги', r9.opponents.every(function (o) { return Math.abs(o.x - o.lane) <= 0.15 + 1e-9; }));
r9.pause();
const oppZ = r9.opponents[0].z;
r9.update(0.5);
check('на паузі суперники стоять', r9.opponents[0].z === oppZ);

const r10 = makeRace(false);
r10.update(1);
r10.pause();
const z10 = r10.playerZ;
r10.update(2);
check('пауза: швидкість плавно до 0, машина стоїть', r10.state === 'paused' && r10.speed === 0 && r10.playerZ === z10);
r10.resume();
r10.update(0.1);
check('resume: знову running і розгін', r10.state === 'running' && r10.speed > 0);

const r11 = makeRace(false);
let ticks = 0;
let tickArg = null;
r11.onTick = function (rr) { ticks++; tickArg = rr; };
r11.update(0.1);
check('onTick щокадру з r', ticks === 1 && tickArg === r11);
r11.stopScene = { type: 'train', t: 0 };
r11.update(0.5);
check('stopScene.t накопичується', Math.abs(r11.stopScene.t - 0.5) < 1e-9);
r11.pause();
r11.resume();
check('resume очищає stopScene', r11.stopScene === null && r11.state === 'running');
r11.confetti();
r11.update(0.1);
check('confetti не ламає update', r11.state === 'running');

// Конуси НА дорозі: кожна повна траса має м'які перешкоди зі |offset| < 1,
// досяжні для зіткнення і подалі від запланованих воріт та зупинок.
for (let ti = 0; ti < tracks.TRACKS.length; ti++) {
  const trackDef = tracks.TRACKS[ti];
  const rc = race.create({
    canvas: { width: 800, height: 600, getContext: function () { return null; } },
    trackDef: trackDef, playerChar: CHAR, carDef: CAR, opponents: []
  });
  const coneSegs = [];
  let reachable = true;
  for (let i = 0; i < rc.segments.length; i++) {
    const sps = rc.segments[i].sprites;
    for (let j = 0; j < sps.length; j++) {
      if (sps[j].key === '🚧' && Math.abs(sps[j].offset) < 1) {
        coneSegs.push(i);
        if (Math.abs(sps[j].offset) > 0.7) reachable = false;
      }
    }
  }
  check(trackDef.name + ': є конуси на дорозі (|offset| < 1)', coneSegs.length >= 3);
  check(trackDef.name + ': конуси досяжні (|offset| <= 0.7)', reachable);
  const evs = events.plan(rc.length, {});
  const farFromEvents = coneSegs.every(function (i) {
    const z = i * road.SEG_LEN;
    return evs.every(function (ev) { return Math.abs(ev.z - z) >= 10 * road.SEG_LEN; });
  });
  check(trackDef.name + ': конуси подалі від воріт і зупинок', farFromEvents);
}

// Конус, поставлений placeCones, реально спрацьовує при наїзді.
const rHit = race.create({
  canvas: { width: 800, height: 600, getContext: function () { return null; } },
  trackDef: fakeTrack([['straight', 40]]), playerChar: CHAR, carDef: CAR, opponents: []
});
const firstConeIdx = Math.floor(race.CONE_FRACS[0] * rHit.length / road.SEG_LEN);
const firstCone = rHit.segments[firstConeIdx].sprites.filter(function (sp) { return sp.key === '🚧'; })[0];
rHit.playerZ = firstConeIdx * road.SEG_LEN - road.CAR_DZ;
rHit.playerX = firstCone.offset;
rHit.speed = 1000;
rHit.update(0.001);
check('конус із placeCones сповільнює гравця', firstCone.hit === true && rHit.speed < 400);

// Турбо за правильну відповідь і повільніший під'їзд до воріт.
const rb = makeRace(false, [['straight', 200]]);
for (let i = 0; i < 80; i++) rb.update(0.05);
rb.boost(1);
rb.update(0.3);
check('турбо: швидше за MAX_SPEED', rb.speed > race.MAX_SPEED && rb.speed <= race.MAX_SPEED * race.BOOST);
for (let i = 0; i < 60; i++) rb.update(0.05);
check('турбо минає', rb.speed === race.MAX_SPEED);
rb.speedCap = 0.8;
for (let i = 0; i < 40; i++) rb.update(0.05);
check('speedCap пригальмовує', Math.abs(rb.speed - 0.8 * race.MAX_SPEED) < 1e-6);

// Нахил машини збігається з напрямком повороту.
const rt = makeRace(false, [['straight', 60]]);
rt.setKeys(false, true); rt.update(0.1); rt.update(0.1);
check('кермо праворуч -> steer > 0', rt.steer > 0);
rt.setKeys(true, false); for (let i = 0; i < 6; i++) rt.update(0.1);
check('кермо ліворуч -> steer < 0', rt.steer < 0);

// Дитина завжди перемагає: перед фінішем суперники позаду (на кожній трасі).
tracks.TRACKS.forEach(function (trackDef) {
  const rw = race.create({
    canvas: { width: 800, height: 600, getContext: function () { return null; } },
    trackDef: trackDef, playerChar: CHAR, carDef: CAR,
    opponents: [0, 1, 2].map(function () { return { charDef: CHAR, carDef: CAR }; })
  });
  let g = 0;
  let overtakes = 0;
  let ahead = 3;
  while (rw.state === 'running' && g++ < 20000) {
    rw.update(1 / 60);
    const now = rw.opponents.filter(function (o) { return o.z > rw.carZ(); }).length;
    if (now < ahead) overtakes += ahead - now;
    ahead = now;
  }
  check(trackDef.name + ': гравець фінішує першим', ahead === 0);
  check(trackDef.name + ': є кого обганяти', overtakes >= 3);
});

// Зупинка: з будь-якої швидкості машина м'яко стає рівно перед сценою.
[0.8, 1, race.BOOST].forEach(function (k) {
  const rs2 = makeRace(false, [['straight', 200]]);
  for (let i = 0; i < 60; i++) rs2.update(0.05);
  rs2.speed = k * race.MAX_SPEED;
  rs2.playerX = 1;
  const stopZ = rs2.carZ() + rs2.brakeDistance();
  rs2.pause(stopZ);
  rs2.stopScene = { type: 'train', t: 0 };
  let sec = 0, worst = 0, prev = rs2.speed;
  while (rs2.speed > 0 && sec < 10) { rs2.update(1 / 60); sec += 1 / 60; worst = Math.max(worst, prev - rs2.speed); prev = rs2.speed; }
  check('зупинка x' + k + ': рівно перед сценою (' + (rs2.carZ() - stopZ).toFixed(1) + ')', Math.abs(rs2.carZ() - stopZ) < 5);
  check('зупинка x' + k + ': за ' + sec.toFixed(1) + ' с і без ривка', sec < 3 && worst < race.MAX_SPEED * 0.06);
  for (let i = 0; i < 200; i++) rs2.update(1 / 60);
  check('зупинка x' + k + ': стоїть на місці', Math.abs(rs2.carZ() - stopZ) < 5);
  check('зупинка x' + k + ': суперники не заїхали в сцену', rs2.opponents.every(function (o) {
    return o.z < stopZ + road.STOP_GAP - 400 || o.z > stopZ + road.STOP_GAP;
  }));
  rs2.resume();
  rs2.update(0.5);
  check('зупинка x' + k + ': після відповіді їде далі', rs2.speed > 0 && rs2.stopZ === null);
});

// Перед конусами ніхто не стоїть, хоч би де були суперники, коли ми почали гальмувати.
for (let off = -2000; off <= 3000; off += 250) {
  const rc = makeRace(false, [['straight', 200]]);
  for (let i = 0; i < 60; i++) rc.update(0.05);
  rc.speed = race.MAX_SPEED;
  const stopZ = rc.carZ() + rc.brakeDistance();
  rc.opponents.forEach(function (o, i) { o.z = rc.carZ() + off + i * 80; o.speed = 2300; });
  rc.pause(stopZ);
  rc.stopScene = { type: 'roadwork', t: 0 };
  for (let i = 0; i < 100; i++) rc.update(1 / 60); // 1,67 с — саме падає перший конус
  check('ремонт, суперники на ' + off + ': конуси нічим не затулені', rc.opponents.every(function (o) {
    return o.z < stopZ || o.z > stopZ + road.STOP_GAP;
  }));
}

// Потяг: кожен вагон опиняється посередині дороги саме тоді, коли гра називає його число.
for (let n = 1; n <= 10; n++) {
  const tm = events.sceneTiming('train', n);
  const sc = { t: 0, lead: tm.lead, step: tm.step, count: n };
  let ok = true;
  for (let i = 0; i <= n; i++) { sc.t = tm.lead + i * tm.step; if (Math.abs(race.trainPos(sc) + i) > 1e-6) ok = false; }
  sc.t = 0.8;
  check('потяг ' + n + ': вагони в такт лічбі, спершу за екраном', ok && race.trainPos(sc) > 2.7);
  sc.t = tm.ask + 1.5;
  check('потяг ' + n + ': встигає звільнити переїзд', race.trainPos(sc) + n + 0.5 < -1.6);
}

// Поліцейська машина їде попереду й зникає, а не їде з нами до фінішу.
const re = makeRace(false, [['straight', 400]]);
for (let i = 0; i < 60; i++) re.update(0.05);
re.sendEscort(re.carZ() + 1400);
let near = Infinity;
for (let i = 0; i < 80; i++) { re.update(0.05); if (re.escort) near = Math.min(near, re.escort.z - re.carZ()); }
check('супровід: тримається попереду (' + Math.round(near) + ')', re.escort !== null && near > 500);
for (let i = 0; i < 300; i++) re.update(0.05);
check('супровід: потім їде геть', re.escort === null);

// На кожній справжній трасі сцену видно з місця зупинки.
tracks.TRACKS.forEach(function (def) {
  const b = road.buildTrack(def);
  events.plan(b.length, {}).filter(function (e) { return e.type !== 'gate'; }).forEach(function (e) {
    check(def.name + ': сцену на ' + e.z + ' не ховає пагорб', road.sightClear(b.segments, e.z - road.STOP_GAP - road.CAR_DZ, e.z, 0));
  });
});

done();
