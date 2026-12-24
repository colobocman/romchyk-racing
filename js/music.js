(function (root) {
  'use strict';
  // Музика траси: маленький секвенсор на Web Audio, без аудіофайлів.
  // Мелодія — 8 тактів по 8 восьмих: нота, '.' — пауза, '-' — попередня нота тягнеться.
  const music = {};

  music.TUNES = {
    mountains: {
      bpm: 116,
      chords: ['C', 'F', 'C', 'G', 'C', 'F', 'G', 'C'],
      lead: [
        'E5 - G5 - E5 C5 D5 E5', 'F5 - A5 - F5 - C5 .', 'E5 - G5 - C6 - G5 .', 'D5 E5 D5 B4 G4 - - .',
        'E5 - G5 - E5 C5 D5 E5', 'F5 - A5 - C6 - A5 .', 'G5 F5 E5 D5 B4 - D5 .', 'C5 - E5 - C5 - - .'
      ]
    },
    sea: {
      bpm: 104,
      chords: ['F', 'Bb', 'C', 'F', 'Dm', 'Bb', 'C', 'F'],
      lead: [
        'A4 - - C5 - - A4 C5', 'D5 - - Bb4 - - D5 .', 'E5 - - D5 C5 - Bb4 .', 'A4 - C5 - F5 - - .',
        'F5 - - E5 D5 - A4 .', 'D5 - - F5 - - D5 Bb4', 'C5 - D5 - E5 - G5 .', 'F5 - - C5 A4 - F4 .'
      ]
    },
    city: {
      bpm: 122,
      chords: ['G', 'Em', 'C', 'D', 'G', 'Em', 'D', 'G'],
      lead: [
        'D5 . B4 D5 . G5 - .', 'E5 . B4 E5 . G5 - .', 'E5 . C5 E5 . G5 - A5', 'F#5 - D5 - A4 - - .',
        'D5 . B4 D5 . G5 - .', 'B5 - G5 - E5 - D5 .', 'D5 - F#5 - A5 - F#5 .', 'G5 - D5 - G4 - - .'
      ]
    },
    // calm — м'яка мелодія: самі дзвіночки, без шурхоту.
    winter: { // бубонці на санчатах
      bpm: 110,
      calm: true,
      chords: ['C', 'Am', 'F', 'G', 'C', 'Am', 'G', 'C'],
      lead: [
        'G5 . E5 G5 . E5 C5 .', 'A5 . E5 A5 . E5 C5 .', 'F5 . A5 . C6 - A5 .', 'G5 - D5 E5 D5 - B4 .',
        'G5 . E5 G5 . C6 G5 .', 'A5 - C6 - B5 A5 E5 .', 'D5 E5 F5 G5 B5 - G5 .', 'C6 - G5 - E5 - C5 .'
      ]
    },
    night: { // колискова
      bpm: 86,
      calm: true,
      chords: ['F', 'Dm', 'Bb', 'C', 'F', 'Dm', 'C', 'F'],
      lead: [
        'C5 - - A4 C5 - F5 -', 'D5 - - F5 A4 - - .', 'Bb4 - D5 - F5 - D5 .', 'E5 - - D5 C5 - - .',
        'A5 - - F5 C5 - F5 .', 'F5 - D5 - A4 - - .', 'G4 - C5 - E5 - D5 .', 'C5 - A4 - F4 - - .'
      ]
    },
    space: { // широкі стрибки, ніби без ваги
      bpm: 98,
      calm: true,
      chords: ['Em', 'C', 'G', 'D', 'Em', 'C', 'D', 'G'],
      lead: [
        'E5 - B5 - G5 - - .', 'E5 - C6 - G5 - - .', 'D5 - B5 - G5 - A5 B5', 'A5 - - F#5 D5 - - .',
        'E5 - G5 - B5 - E6 -', 'C6 - G5 - E5 - G5 .', 'F#5 - A5 - D6 - C6 .', 'B5 - G5 - D5 - - .'
      ]
    }
  };

  const CHORDS = {
    C: ['C3', 'E4', 'G4', 'C5'], F: ['F2', 'F4', 'A4', 'C5'], G: ['G2', 'D4', 'G4', 'B4'], D: ['D3', 'D4', 'F#4', 'A4'],
    Bb: ['Bb2', 'D4', 'F4', 'Bb4'], Dm: ['D3', 'D4', 'F4', 'A4'], Em: ['E3', 'E4', 'G4', 'B4'],
    Am: ['A2', 'E4', 'A4', 'C5']
  };
  const STEPS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

  music.midi = function (name) {
    const m = /^([A-G])([#b]?)(\d)$/.exec(name);
    return 12 * (Number(m[3]) + 1) + STEPS[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  };
  music.freq = function (name) { return 440 * Math.pow(2, (music.midi(name) - 69) / 12); };
  music.chord = function (name) { return CHORDS[name]; };

  // Усе, що звучить у восьмій номер step (рахунок іде без кінця): [{f, dur, kind}].
  music.notesAt = function (tune, step) {
    const bar = Math.floor(step / 8) % 8;
    const beat = step % 8;
    const pass = Math.floor(step / 64) % 3; // третє коло мелодія відпочиває, щоб не набридала
    const chord = CHORDS[tune.chords[bar]];
    const out = [];
    if (beat === 0 || beat === 4) {
      const root = music.freq(chord[0]);
      out.push({ kind: 'bass', f: beat === 0 ? root : root * 1.5, dur: 1.6 });
    }
    if (beat === 2 || beat === 6) {
      for (let i = 1; i < 4; i++) out.push({ kind: 'pluck', f: music.freq(chord[i]), dur: 0.9 });
    }
    if (beat % 2 === 1 && !tune.calm) out.push({ kind: 'hat', dur: 0.3 });
    if (pass < 2) {
      const cells = tune.lead[bar].split(' ');
      if (/^[A-G]/.test(cells[beat])) {
        let len = 1;
        while (cells[beat + len] === '-') len++;
        out.push({ kind: tune.calm ? 'soft' : pass === 0 ? 'lead' : 'bell', f: music.freq(cells[beat]), dur: len });
      }
    }
    return out;
  };

  const VOICES = {
    bass: { type: 'triangle', vol: 0.18 },
    pluck: { type: 'triangle', vol: 0.055 },
    lead: { type: 'square', vol: 0.055 },
    bell: { type: 'sine', vol: 0.13 },
    soft: { type: 'sine', vol: 0.095 } // той самий дзвіночок для спокійних мелодій, що звучать без перерви
  };

  let timer = null;
  let live = [];

  function playNote(ctx, out, n, at, eighth, hat) {
    const gain = ctx.createGain();
    gain.connect(out);
    if (n.kind === 'hat') {
      const src = ctx.createBufferSource();
      src.buffer = hat;
      gain.gain.value = 0.05;
      src.connect(gain);
      src.start(at);
      return src;
    }
    const v = VOICES[n.kind];
    const osc = ctx.createOscillator();
    const end = at + Math.max(0.12, n.dur * eighth * 0.95);
    osc.type = v.type;
    osc.frequency.value = n.f;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(v.vol, at + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    osc.connect(gain);
    osc.start(at);
    osc.stop(end + 0.02);
    return osc;
  }

  music.start = function (ctx, out, id) {
    music.stop();
    const tune = music.TUNES[id] || music.TUNES.mountains;
    const eighth = 30 / tune.bpm;
    const hat = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.04), ctx.sampleRate);
    const data = hat.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 3);
    let step = 0;
    let next = ctx.currentTime + 0.1;
    function fill() {
      // Вкладка спала: пропущене не наздоганяємо, а граємо далі від цієї миті.
      if (next < ctx.currentTime) next = ctx.currentTime + 0.05;
      while (next < ctx.currentTime + 0.6) {
        music.notesAt(tune, step).forEach(function (n) {
          const node = playNote(ctx, out, n, next, eighth, hat);
          live.push(node);
          node.onended = function () { live = live.filter(function (x) { return x !== node; }); };
        });
        step++;
        next += eighth;
      }
    }
    fill();
    timer = setInterval(fill, 150);
  };

  music.stop = function () {
    if (timer !== null) clearInterval(timer);
    timer = null;
    live.forEach(function (n) { try { n.stop(); } catch (e) {} });
    live = [];
  };

  root.music = music;
  if (typeof module !== 'undefined' && module.exports) module.exports = music;
})(typeof window !== 'undefined' ? (window.RG = window.RG || {}) : {});
