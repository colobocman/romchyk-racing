const fs = require('fs');
const path = require('path');
const { check, done } = require('./t.js');
const audio = require('../js/audio.js');
const voice = require('../js/voice-data.js');
const learning = require('../js/learning.js');
const sprites = require('../js/sprites.js');
const tracks = require('../js/tracks.js');
const events = require('../js/events.js');
const screens = require('../js/screens.js');

const eq = function (a, b) { return JSON.stringify(a) === JSON.stringify(b); };

// --- речення з буквами й числами складаються з частин ---
check('буква звучить двічі', eq(audio.voiceParts('Проїдь через букву М!'), ['Проїдь через букву', 'М', 'М']));
check('м\'який знак без слова «букву»', eq(audio.voiceParts('Знайди букву Ь!'), ['Знайди', 'Ь', 'Ь']));
check('помилка: буква один раз', eq(audio.voiceParts('Це буква М. Наступного разу вийде!'), ['Це буква', 'М', 'Наступного разу вийде!']));
check('помилка: м\'який знак', eq(audio.voiceParts('Це буква Ь. Наступного разу вийде!'), ['Це', 'Ь', 'Наступного разу вийде!']));
check('цифра', eq(audio.voiceParts('Проїдь через цифру 7!'), ['Проїдь через цифру', '7!', '7!']));
check('число 10', eq(audio.voiceParts('Це число 10. Наступного разу вийде!'), ['Це число', '10!', 'Наступного разу вийде!']));
check('додавання', eq(audio.voiceParts('Скільки буде 2 плюс 3?'), ['Скільки буде', '2 плюс', '3?']));
check('віднімання', eq(audio.voiceParts('Скільки буде 10 мінус 4?'), ['Скільки буде', '10 мінус', '4?']));
check('звичайна фраза ціла', eq(audio.voiceParts('Молодець!'), ['Молодець!']));

// --- для кожної фрази, яку може сказати гра, є всі записи ---
const texts = [];
learning.LETTER_POOLS.forEach(function (pool) {
  pool.forEach(function (ch) {
    texts.push('Проїдь через букву ' + ch + '!', 'Знайди букву ' + ch + '!', 'Це буква ' + ch + '. Наступного разу вийде!');
  });
});
for (let a = 1; a <= 10; a++) {
  texts.push('Проїдь через ' + (a > 9 ? 'число ' : 'цифру ') + a + '!');
  texts.push('Це ' + (a > 9 ? 'число ' : 'цифра ') + a + '. Наступного разу вийде!');
  for (let b = 1; b <= 10; b++) {
    if (a + b <= 10) texts.push('Скільки буде ' + a + ' плюс ' + b + '?');
    if (b < a) texts.push('Скільки буде ' + a + ' мінус ' + b + '?');
  }
}
sprites.CHARACTERS.forEach(function (c) { texts.push(c.hello); });
sprites.CAR_TYPES.concat(learning.STICKERS).forEach(function (c) { texts.push(c.label); });
sprites.GIFT_CARS.forEach(function (c) { texts.push(c.say || c.label); }); // say — поки назву не начитано
tracks.TRACKS.forEach(function (t) { texts.push(t.name); });
texts.push.apply(texts, events.PRAISES.concat(events.GENTLE, Object.values(screens.SAY)));
// Решта фраз — просто рядки в коді: audio.speak('…') і say: '…'.
['events', 'main', 'screens', 'learning'].forEach(function (f) {
  const src = fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8');
  const re = /(?:speak\(|say: )'([^'{]+)'/g;
  for (let m = re.exec(src); m; m = re.exec(src)) texts.push(m[1]);
});
texts.push('Три', 'Два', 'Один');
// Назви нових трас начитують окремо: поки запису немає, гра мовчить, а тест лише нагадує.
const PENDING = ['Зима', 'Ніч', 'Космос'];
const waiting = PENDING.filter(function (t) { return !(voice[t] && voice[t].length); });
if (waiting.length) console.log('ще не записано: ' + waiting.join(', '));
const missing = texts.filter(function (t) { return waiting.indexOf(t) < 0; }).filter(function (t) {
  return !audio.voiceParts(t).every(function (k) { return voice[k] && voice[k].length; });
});
check('є голос для всіх ' + texts.length + ' фраз; бракує: ' + missing.join(' | '), texts.length > 250 && missing.length === 0);

const keys = Object.keys(voice);
check('усі записи — непорожні mp3', keys.every(function (k) {
  return voice[k].every(function (b64) {
    const b = Buffer.from(b64, 'base64');
    return b.length > 800 && b[0] === 0xFF && (b[1] & 0xE0) === 0xE0;
  });
}));
check('букви, числа й похвали — у трьох тонах', keys.filter(function (k) {
  return /^[А-ЯҐЄІЇ]$/.test(k) || /^\d/.test(k) || events.PRAISES.indexOf(k) >= 0;
}).every(function (k) { return voice[k].length === 3; }));

done();
