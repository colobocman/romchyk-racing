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
    ['honk', 'ding', 'wrong', 'train', 'whistle', 'win', 'pop', 'click', 'crash', 'cone', 'turbo']
      .forEach(function (n) { audio.sfx(n); });
  }));
check('speak() safe no-op in Node',
  noThrow(function () { audio.speak('Привіт, Ромчику!'); }));
check('engine start/update/stop safe no-op in Node',
  noThrow(function () { audio.startEngine(); audio.engine(0.5); audio.stopEngine(); }));

check('довгі звуки, музика й пробудження — безпечні no-op у Node',
  noThrow(function () {
    ['crossing', 'siren', 'digger'].forEach(function (n) { audio.scene(n, 3); });
    audio.wake(); audio.playMusic('sea'); audio.setMusic(false); audio.setMusic(true); audio.playMusic(null);
  }));

// --- музика: у кожної траси своя мелодія, такти рівні, сильні долі — ноти акорду ---
const music = require('../js/music.js');
require('../js/tracks.js').TRACKS.forEach(function (t) {
  const tune = music.TUNES[t.id];
  check('мелодія для траси ' + t.id, !!tune && tune.chords.length === 8 && tune.lead.length === 8);
  const pc = function (n) { return music.midi(n) % 12; };
  tune.lead.forEach(function (bar, i) {
    const cells = bar.split(' ');
    const chord = music.chord(tune.chords[i]).map(pc);
    check(t.id + ' такт ' + (i + 1) + ': 8 восьмих', cells.length === 8);
    check(t.id + ' такт ' + (i + 1) + ': починається з ноти акорду (' + cells[0] + '/' + tune.chords[i] + ')', chord.indexOf(pc(cells[0])) >= 0);
  });
  let loud = 0;
  for (let s = 0; s < 192; s++) loud = Math.max(loud, music.notesAt(tune, s).length);
  check('мелодія ' + t.id + ': не більше 5 звуків одразу', loud <= 5);
});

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
