const { check, done } = require('./t.js');
const road = require('../js/road.js');
const tracks = require('../js/tracks.js');
const events = require('../js/events.js');

const HEX = /^#[0-9A-Fa-f]{6}$/;
const PALETTE_KEYS = [
  'skyTop', 'skyBottom', 'hillFar', 'hillNear', 'ground', 'groundAlt',
  'road', 'roadAlt', 'rumbleA', 'rumbleB', 'lane'
];

function curveStrengths(t) {
  return t.layout
    .filter(function (el) { return el[0] === 'curve' || el[0] === 'curvyhill'; })
    .map(function (el) { return Math.abs(el[2]); });
}

function hillHeights(t) {
  return t.layout
    .filter(function (el) { return el[0] === 'hill' || el[0] === 'curvyhill'; })
    .map(function (el) { return Math.abs(el[0] === 'hill' ? el[2] : el[3]); });
}

// --- загальна структура ---
check('TRACKS is an array of 6 tracks',
  Array.isArray(tracks.TRACKS) && tracks.TRACKS.length === 6);
check('track ids in order',
  tracks.TRACKS.map(function (t) { return t.id; }).join(',') === 'mountains,sea,city,winter,night,space');
check('track names in order',
  tracks.TRACKS.map(function (t) { return t.name; }).join(',') === 'Гори,Море,Місто,Зима,Ніч,Космос');

// --- обов'язкові поля і збірка кожної траси ---
tracks.TRACKS.forEach(function (t) {
  check(t.id + ': emoji is a non-empty string',
    typeof t.emoji === 'string' && t.emoji.length > 0);
  check(t.id + ': bgTrain is boolean', typeof t.bgTrain === 'boolean');
  check(t.id + ': bgBoats is boolean', typeof t.bgBoats === 'boolean');
  check(t.id + ': scenery has at least 5 entries',
    Array.isArray(t.scenery) && t.scenery.length >= 5);
  check(t.id + ': scenery entries are non-empty strings',
    t.scenery.every(function (s) { return typeof s === 'string' && s.length > 0; }));
  check(t.id + ': palette has all 11 keys',
    PALETTE_KEYS.every(function (k) { return typeof t.palette[k] === 'string'; }));
  check(t.id + ': palette colors are valid hex',
    PALETTE_KEYS.every(function (k) { return HEX.test(t.palette[k]); }));
  check(t.id + ': layout is a non-empty array',
    Array.isArray(t.layout) && t.layout.length > 0);

  const built = road.buildTrack(t);
  check(t.id + ': builds 450..550 segments',
    built.segments.length >= 450 && built.segments.length <= 550);
  check(t.id + ': length = segments * SEG_LEN',
    built.length === built.segments.length * road.SEG_LEN);
});

const mountains = tracks.TRACKS[0];
const sea = tracks.TRACKS[1];
const city = tracks.TRACKS[2];

// --- точні емодзі ---
check('mountains emoji', mountains.emoji === '🏔️');
check('sea emoji', sea.emoji === '🌊');
check('city emoji', city.emoji === '🏙️');

// --- характер: гори = серпантин + пагорби ---
check('mountains: at least 4 hill elements', hillHeights(mountains).length >= 4);
check('mountains: hill heights within 3..8',
  hillHeights(mountains).every(function (h) { return h >= 3 && h <= 8; }));
check('mountains: curve strengths within 4..6',
  curveStrengths(mountains).every(function (c) { return c >= 4 && c <= 6; }));

// --- характер: море = плавні повороти, майже рівнина ---
check('sea: gentle curves within 2..3',
  curveStrengths(sea).every(function (c) { return c >= 2 && c <= 3; }));
check('sea: almost flat (max 2 hills, height <= 3)',
  hillHeights(sea).length <= 2 &&
  hillHeights(sea).every(function (h) { return h <= 3; }));

// --- характер: місто = прямі + короткі круті повороти, рівнина ---
check('city: completely flat (no hill elements)', hillHeights(city).length === 0);
check('city: at least 5 straights',
  city.layout.filter(function (el) { return el[0] === 'straight'; }).length >= 5);
check('city: sharp curves within 5..6',
  curveStrengths(city).every(function (c) { return c >= 5 && c <= 6; }));

// --- фонові анімації ---
check('bgTrain: mountains and city only',
  mountains.bgTrain === true && city.bgTrain === true && sea.bgTrain === false);
check('bgBoats: sea only',
  sea.bgBoats === true && mountains.bgBoats === false && city.bgBoats === false);

// --- видимість воріт: головна вимога гри — букву/цифру на дорозі ВИДНО ---
// Старі пагорби мали нахил понад 1.0 (дорога ставала стіною) і ховали ворота.
tracks.TRACKS.forEach(function (t) {
  const built = road.buildTrack({ layout: t.layout.concat(t.layout) }); // у грі траса йде двічі поспіль
  const maxSlope = Math.max.apply(null, built.segments.map(function (s) {
    return Math.abs(s.p2.world.y - s.p1.world.y) / road.SEG_LEN;
  }));
  check(t.id + ': нахил дороги не більший за 0.45 (зараз ' + maxSlope.toFixed(2) + ')', maxSlope <= 0.45);

  [3, 4, 6].forEach(function (n) { events.plan(built.length, n, 'train').forEach(function (g) {
    const z = events.clearSpot(built.segments, g);
    check(t.id + ': поруч є видне місце', Math.abs(z - g.z) <= 24 * road.SEG_LEN);
    g.z = z;
    if (g.type !== 'gate') return;
    let clear = true;
    // Останні 34 сегменти під'їзду (~2,5 с) табличка не ховається за пагорбом.
    for (let d = 34; d >= 5; d--) {
      const camZ = Math.max(0, g.z - d * road.SEG_LEN);
      if (!road.sightClear(built.segments, camZ, g.z, events.SIGN_BOTTOM)) clear = false;
    }
    check(t.id + ': ворота ' + (g.z / built.length).toFixed(2) + ' видно весь під\'їзд', clear);
  }); });
});

check('next: наступна траса по колу', tracks.TRACKS.map(function (t) { return tracks.next(t).id; }).join() === 'sea,city,winter,night,space,mountains');

done();
