const { check, done } = require('./t.js');
const audio = require('../js/audio.js');

function noThrow(fn) {
  try { fn(); return true; } catch (e) { return false; }
}

// --- muted-стан і безпечні no-op без браузерних API (у Node їх нема) ---
check('isMuted() false by default',
  noThrow(function () { audio.isMuted(); }) && audio.isMuted() === false);
check('setMuted(true) -> isMuted() true',
  noThrow(function () { audio.setMuted(true); }) && audio.isMuted() === true);
check('setMuted(false) -> isMuted() false',
  noThrow(function () { audio.setMuted(false); }) && audio.isMuted() === false);
check('init() safe without AudioContext',
  noThrow(function () { audio.init(); audio.init(); }));
check('every sfx name is a safe no-op in Node',
  noThrow(function () {
    ['honk', 'ding', 'wrong', 'train', 'whistle', 'win', 'pop', 'click', 'crash']
      .forEach(function (n) { audio.sfx(n); });
  }));
check('speak() safe no-op in Node',
  noThrow(function () { audio.speak('Привіт, Ромчику!'); }));
check('engine start/update/stop safe no-op in Node',
  noThrow(function () { audio.startEngine(); audio.engine(0.5); audio.stopEngine(); }));

// --- системний голос прибрано: жоден файл гри не звертається до синтезатора ---
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
['index.html', 'sw.js', 'tools/audio-test.html']
  .concat(fs.readdirSync(path.join(root, 'js')).map(function (f) { return 'js/' + f; }))
  .forEach(function (f) {
    const src = fs.readFileSync(path.join(root, f), 'utf8');
    check('без системного голосу: ' + f, !/speechSynthesis|SpeechSynthesisUtterance/.test(src));
  });

done();
