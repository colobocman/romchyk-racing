const { check, done } = require('./t.js');
const learning = require('../js/learning.js');
const sprites = require('../js/sprites.js');

function seqRng(values) {
  let i = 0;
  return () => { const v = values[i % values.length]; i += 1; return v; };
}

// --- createProgress і константи ---
const p1 = learning.createProgress();
check('createProgress: v = 2', p1.v === 2);
check('createProgress: letters 0/0', p1.letters.level === 0 && p1.letters.streak === 0);
check('createProgress: numbers 0/0', p1.numbers.level === 0 && p1.numbers.streak === 0);
check('createProgress: math 0/0', p1.math.level === 0 && p1.math.streak === 0);
check('createProgress: stars 0, stickers []', p1.stars === 0 && Array.isArray(p1.stickers) && p1.stickers.length === 0);
check('MAX_LEVEL: 3/5/5', learning.MAX_LEVEL.letters === 3 && learning.MAX_LEVEL.numbers === 5 && learning.MAX_LEVEL.math === 5);
check('16 найуживаніших літер попереду', learning.LETTERS.length === 33 && learning.LETTERS.slice(0, 16).sort().join('') === 'ОАНИІВРТЕСКЛУДМП'.split('').sort().join(''));

// --- місії та завдання: сотні випадків на кожному рівні ---
const one = (t) => t.options.filter((o) => o.correct).length === 1;
const uniq = (t) => new Set(t.options.map((o) => o.text)).size === t.options.length && (t.options.length === 3 || t.options.length === 2);
const value = (x) => x.split('+').reduce((sum, y) => sum + y.split('−').reduce((m, z, i) => i ? m - Number(z) : Number(z), 0), 0);
function sumOk(t) {
  const parts = t.prompt.replace(' = ?', '').replace('?', learning.rightOf(t)).split('=');
  return value(parts[0]) === (parts[1] ? value(parts[1]) : Number(learning.rightOf(t)));
}
const missingOk = (t) => t.word[0][t.at] === learning.rightOf(t) && t.options.every((o) => o.correct || (t.word[0].indexOf(o.text) < 0 && !(o.text === 'И' && t.word[0].includes('І')) && !(o.text === 'І' && t.word[0].includes('И')))) && /[_?]/.test(t.prompt);
// Візерунок: знаходимо найкоротший повтор і перевіряємо, що відповідь його продовжує.
function patternOk(t) {
  const row = t.prompt.replace(' ?', '').split(' ');
  for (let n = 2; n <= 3; n++) if (row.every((x, i) => x === row[i % n])) return learning.rightOf(t) === row[row.length % n];
  return false;
}
for (let level = 0; level <= 5; level++) {
  let ok = true, big = 0;
  for (let races = 0; races < 200; races++) {
    const p = learning.createProgress();
    p.races = races; p.math.level = p.numbers.level = level; p.letters.level = Math.min(3, level);
    const m = learning.makeMission(p);
    ok = ok && m.tasks.length >= 3 && m.tasks.length <= 6 && new Set(m.tasks.map((t) => t.kind)).size === 1 && m.tasks.every((t) => one(t) && uniq(t));
    if (m.kind === 'word') ok = ok && m.tasks.filter((t) => t.slot !== undefined).map(learning.rightOf).join('') === m.word[0];
    if (m.kind === 'steps') {
      const row = m.slots.slice();
      m.tasks.forEach((t) => { if (t.slot !== undefined) row[t.slot] = learning.rightOf(t); });
      ok = ok && row.length >= 5 && row.every((v, i) => v >= 1 && v <= 50 && (!i || v - row[i - 1] === m.step)) && m.slots[0] && m.slots[1] && !m.slots[2];
      big = Math.max(big, Math.max(...row));
    }
    m.tasks.forEach((t) => { if (t.kind === 'math') ok = ok && sumOk(t) && learning.rightOf(t) > 0 && learning.rightOf(t) <= 10 && t.prompt.match(/\d+/g).every((n) => n <= 10) && (level >= 3 || t.prompt.split(/[+−]/).length === 2); if (t.kind === 'letter' && t.word) ok = ok && missingOk(t);
      if (t.kind === 'picture') ok = ok && learning.rightOf(t) === t.word[1] && t.prompt.indexOf(t.word[0]) === 0;
      if (t.kind === 'count') ok = ok && Number(learning.rightOf(t)) === t.items.n && t.items.n <= 10;
      if (t.kind === 'pattern') ok = ok && patternOk(t); });
    ['train', 'police', 'roadwork'].forEach((c) => {
      const t = learning.makeStopTask(p, c);
      ok = ok && one(t) && uniq(t);
      if (t.kind === 'count') ok = ok && Number(learning.rightOf(t)) === t.visual.count + t.more && t.visual.count >= 3 && learning.rightOf(t) <= 10 && t.visual.count <= 10 && (c === 'train') === (t.visual.emoji === '🚃');
      if (t.kind === 'math') ok = ok && sumOk(t);
      if (c === 'police') ok = ok && missingOk(t);
    });
  }
  check('місії рівня ' + level + ': усе розв’язне й одна відповідь', ok);
  check('ряди чисел рівня ' + level + ': до десяти, лише на останньому трохи далі (' + big + ')', level < 4 ? big <= 10 : level === 4 ? big <= 13 : big > 10 && big <= 25);
}
check('місії чергуються', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((n) => learning.makeMission(Object.assign(learning.createProgress(), { races: n })).kind).join() === 'word,sums,picture,word,pattern,missing,word,count,sums,first,steps,word');
const wordAt = (n) => learning.makeMission(Object.assign(learning.createProgress(), { races: n })).word[0];
check('перші слова: тато, мама, баба, ромчик', [0, 3, 6, 11].map(wordAt).join() === 'ТАТО,МАМА,БАБА,РОМЧИК');
check('слова на 3–4 літери, довший лише РОМЧИК', learning.WORDS.every((w) => w[0] === 'РОМЧИК' || (w[0].length >= 3 && w[0].length <= 4)));
check('слів багато: ' + learning.WORDS.length + ', картинки не повторюються', learning.WORDS.length >= 45 && new Set(learning.WORDS.map((w) => w[1])).size === learning.WORDS.length);
check('за одне коло місій слово в коротких завданнях не повторюється', (() => {
  const list = [2, 5, 9, 13].map((n) => learning.makeMission(Object.assign(learning.createProgress(), { races: n })).tasks.map((t) => t.word[0])).flat();
  return new Set(list).size === 16;
})());
check('спершу слово видно блідим, далі ні', learning.makeMission(learning.createProgress()).ghost.join('') === 'ТАТО' && learning.makeMission(Object.assign(learning.createProgress(), { races: 11, letters: { level: 1, streak: 0 } })).ghost.join('') === 'РОМЧИК' && learning.makeMission(Object.assign(learning.createProgress(), { races: 14, letters: { level: 1, streak: 0 } })).ghost === null);
check('пропущені літери: чотири гонки поспіль слова не повторюються', (() => {
  const list = [5, 16, 27, 38].map((n) => learning.makeMission(Object.assign(learning.createProgress(), { races: n })).tasks.map((t) => t.word[0])).flat();
  return list.length === 16 && new Set(list).size === 16;
})());
const v1 = learning.deserialize('{"v":1,"letters":{"level":3,"streak":1},"numbers":{"level":5,"streak":0},"math":{"level":5,"streak":0},"stars":80,"cars":["moto"],"stickers":[],"races":9}');
check('після попередніх правил: зірки й рівень на місці, навчання з простого', v1.races === 9 && v1.stars === 80 && v1.math.level === 0 && v1.letters.level === 0 && learning.makeMission(v1).word[0] === 'ТАТО');
v1.races++;
check('далі місії йдуть за порядком і після перезавантаження', learning.makeMission(learning.deserialize(learning.serialize(v1))).kind === 'sums');
["Порахуй", "Склади слово", "Знайди літеру", "Що йде далі?", "Знайди картинку", "Що буде далі?", "Перша літера"].forEach((t) => check('картка перед стартом: ' + t, [0, 1, 2, 4, 5, 7, 9, 10].some((n) => { const g = learning.goal(learning.makeMission(Object.assign(learning.createProgress(), { races: n }))); return g.title === t && g.text; })));
const bar = learning.makeMission(learning.createProgress());
check('смужка місії: клітинки й картинка', learning.missionBar(bar, bar.tasks[0]).slots.length === bar.word[0].length && learning.missionBar(bar, bar.tasks[0]).pic === bar.word[1] && !learning.missionBar(bar, null).text);

// --- applyAnswer: адаптивність ---
const p4 = learning.createProgress();
learning.applyAnswer(p4, 'letters', true);
check('applyAnswer: перша правильна -> streak 1', p4.letters.streak === 1);
learning.applyAnswer(p4, 'letters', true);
learning.applyAnswer(p4, 'letters', true);
learning.applyAnswer(p4, 'letters', true);
check('applyAnswer: 4 поспіль -> рівень 1', p4.letters.level === 1);
check('applyAnswer: streak скинуто після підйому', p4.letters.streak === 0);
p4.letters.level = learning.MAX_LEVEL.letters;
p4.letters.streak = 3;
learning.applyAnswer(p4, 'letters', true);
check('applyAnswer: рівень не вище MAX_LEVEL', p4.letters.level === 3);
check('applyAnswer: streak скинуто на стелі', p4.letters.streak === 0);
learning.applyAnswer(p4, 'letters', false);
check('applyAnswer: помилка -> streak -1', p4.letters.streak === -1);
learning.applyAnswer(p4, 'letters', false);
check('applyAnswer: 2 помилки -> рівень вниз', p4.letters.level === 2);
check('applyAnswer: streak 0 після зниження', p4.letters.streak === 0);
const p5 = learning.createProgress();
learning.applyAnswer(p5, 'math', false);
learning.applyAnswer(p5, 'math', false);
check('applyAnswer: рівень не нижче 0', p5.math.level === 0 && p5.math.streak === 0);
learning.applyAnswer(p5, 'math', true);
check('applyAnswer: відновлення -> streak 1', p5.math.streak === 1);
learning.applyAnswer(p5, 'math', false);
check('applyAnswer: помилка після успіху -> streak -1', p5.math.streak === -1);

// --- зірочки та наліпки ---
check('STICKERS: 24 наліпки', learning.STICKERS.length === 24);
const ids = {};
learning.STICKERS.forEach((s) => { ids[s.id] = true; });
check('STICKERS: id унікальні', Object.keys(ids).length === 24);
check('STICKERS: скрізь emoji і label', learning.STICKERS.every((s) => typeof s.emoji === 'string' && s.emoji.length > 0 && typeof s.label === 'string' && s.label.length > 0));
const p6 = learning.createProgress();
learning.awardStar(p6);
learning.awardStar(p6);
check('awardStar: зірочки накопичуються', p6.stars === 2);
const st1 = learning.awardSticker(p6);
check('awardSticker: перша за порядком', st1 !== null && st1.id === learning.STICKERS[0].id);
check('awardSticker: id додано в progress', p6.stickers.length === 1 && p6.stickers[0] === st1.id);
const st2 = learning.awardSticker(p6);
check('awardSticker: далі наступна', st2.id === learning.STICKERS[1].id);
p6.stickers = learning.STICKERS.map((s) => s.id);
check('awardSticker: всі зібрані -> null', learning.awardSticker(p6) === null);

// --- serialize / deserialize ---
const p7 = learning.createProgress();
p7.letters.level = 3;
p7.stars = 9;
p7.stickers = ['race'];
const restored = learning.deserialize(learning.serialize(p7));
check('serialize: roundtrip level', restored.letters.level === 3);
check('serialize: roundtrip stars', restored.stars === 9);
check('serialize: roundtrip stickers', restored.stickers.length === 1 && restored.stickers[0] === 'race');
check('deserialize: null -> дефолт', learning.deserialize(null).stars === 0);
check('deserialize: зіпсований JSON -> дефолт', learning.deserialize('{oops').letters.level === 0);
const partial = learning.deserialize('{"stars": 5}');
check('deserialize: часткові дані merge з дефолтами', partial.stars === 5 && partial.numbers.level === 0 && Array.isArray(partial.stickers));
check('deserialize: level клемп до MAX', learning.deserialize('{"v":2,"letters":{"level":99,"streak":0}}').letters.level === 3);

// --- фініш: машина для наступного рівня ---
const gar = learning.createProgress();
const gifts = [];
let ride = 'jeep';
for (let i = 0; i < 16; i++) { const g = learning.awardGift(gar, ride); gifts.push(g); ride = g.car; }
check('машини: 4 подарунки, далі вся решта по колу', gifts.map(function (g) { return g.car; }).join() ===
  'moto,police,fire,tractor,race,jeep,buggy,pickup,cabrio,bolid,moto,police,fire,tractor,race,jeep');
check('наступна машина завжди інша', gifts.every(function (g, i) { return g.car !== (i ? gifts[i - 1].car : 'jeep'); }));
check('CAR_ORDER — усі машини гри', learning.CAR_ORDER.slice().sort().join() ===
  sprites.CAR_TYPES.concat(sprites.GIFT_CARS).map(function (c) { return c.id; }).sort().join());
check('наліпки — коли гараж повний', gifts.slice(0, 4).every(function (g) { return !g.sticker; }) && gifts[4].sticker.id === 'race' && gar.stickers.length === 12);
check('рахує гонки', gar.races === 16);
const gar2 = learning.deserialize(learning.serialize(gar));
check('гараж і рівень переживають перезавантаження', gar2.cars.join() === 'moto,police,fire,tractor' && gar2.stickers.length === 12 && gar2.races === 16);
const old = learning.deserialize('{"v":1,"letters":{"level":2,"streak":1},"numbers":{"level":1,"streak":0},"math":{"level":0,"streak":0},"stars":57,"stickers":["race","jeep","taxi"]}');
check('старий прогрес: зірки, рівні й наліпки на місці, навчання з простого, гараж порожній', old.stars === 57 && old.letters.level === 0 && old.stickers.length === 3 && old.cars.length === 0);
check('старий прогрес: гонки пораховано з подарунків', old.races === 3 && learning.deserialize('{"cars":["moto","police"],"stickers":["race"],"races":"x"}').races === 3);
check('старий гравець теж дістає мотоцикл першим', learning.awardGift(old, 'race').car === 'moto');
check('чужі й повторні id у гаражі відкидаються', learning.deserialize('{"cars":["moto","ufo","moto",5]}').cars.join() === 'moto');
const full = learning.createProgress();
for (let i = 0; i < 28; i++) learning.awardGift(full, 'race');
const more = learning.awardGift(full, 'bolid');
check('усе зібрано: машина є й далі, наліпки немає', more.car === 'moto' && more.sticker === null);

// --- merge: дві вкладки ---
const mine = learning.createProgress(); mine.stars = 4; mine.stickers = ['race'];
const kept = mine.letters;
learning.merge(mine, '{"v":2,"letters":{"level":5,"streak":1},"stars":900,"races":40,"cars":["moto","police"],"stickers":["jeep"]}');
check('злиття: нічого не губиться', mine.races === 40 && mine.stars === 900 && mine.cars.join() === 'moto,police' && mine.stickers.join() === 'race,jeep' && mine.letters.level === 3);
check('злиття: об’єкт той самий', mine.letters === kept);
learning.merge(mine, null);
check('злиття з порожнім сховищем', mine.races === 40 && mine.letters.level === 3);

done();
