(function (root) {
  'use strict';
  const music = (typeof require !== 'undefined') ? require('./music.js') : root.music;
  const audio = {};

  let ctx = null;
  let muted = false;
  let musicOn = true;
  let tuneId = null;      // яка мелодія має грати зараз (null — ніяка)
  let bed = null;         // музика, двигун, сирена й потяг: стихають, коли говорить голос
  let engine = null;
  let scenes = [];        // довгі звуки зупинок, які треба обірвати при виході з гонки

  function audioCtxClass() {
    if (typeof window === 'undefined') return null;
    return window.AudioContext || window.webkitAudioContext || null;
  }

  audio.init = function () {
    if (!ctx) {
      const AC = audioCtxClass();
      if (AC) {
        try { ctx = new AC(); } catch (e) { ctx = null; }
      }
      if (ctx) {
        bed = ctx.createGain();
        bed.connect(ctx.destination);
      }
      // iPhone: без цього Web Audio мовчить, коли збоку увімкнено беззвучний режим.
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    }
    audio.wake();
  };

  // Після дзвінка чи блокування iPhone лишає звук у стані 'interrupted', і повернути
  // його можна лише з дотику. Тому гра викликає wake() на кожен дотик.
  audio.wake = function () {
    if (!ctx || ctx.state === 'running' || ctx.state === 'closed') return;
    if (typeof document !== 'undefined' && document.hidden) return;
    const p = ctx.resume();
    if (p && p.catch) p.catch(function () {});
  };

  audio.setMuted = function (on) {
    muted = !!on;
    if (muted) { stopVoice(); stopScenes(); }
    if (engine) engine.out.gain.setTargetAtTime(muted ? 0 : ENGINE_VOL, ctx.currentTime, 0.05);
    syncMusic();
  };

  audio.setMusic = function (on) {
    musicOn = !!on;
    syncMusic();
  };

  audio.isMusicOn = function () {
    return musicOn;
  };

  // Мелодія траси; null — тиша.
  audio.playMusic = function (id) {
    tuneId = id || null;
    syncMusic();
  };

  let playing = null;
  function syncMusic() {
    const want = ctx && !muted && musicOn ? tuneId : null;
    if (want === playing) return;
    playing = want;
    if (want) music.start(ctx, bed, want); else music.stop();
  }

  // Поки говорить голос, музика й двигун тихіші, щоб дитина розчула слова.
  function duck(from, to) {
    if (!bed) return;
    bed.gain.cancelScheduledValues(ctx.currentTime);
    bed.gain.setTargetAtTime(0.28, from, 0.06);
    bed.gain.setTargetAtTime(1, to, 0.25);
  }

  audio.isMuted = function () {
    return muted;
  };

  function tone(opts) {
    const t0 = ctx.currentTime + (opts.at || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(opts.from, t0);
    if (opts.to && opts.to !== opts.from) {
      osc.frequency.exponentialRampToValueAtTime(opts.to, t0 + opts.dur);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(opts.vol || 0.15, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.dur);
    osc.connect(gain);
    gain.connect(opts.out || ctx.destination);
    osc.start(t0);
    osc.stop(t0 + opts.dur + 0.05);
    return osc;
  }

  function noiseBurst(dur, vol, at, out) {
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    src.buffer = buf;
    gain.gain.value = vol;
    src.connect(gain);
    gain.connect(out || ctx.destination);
    src.start(ctx.currentTime + (at || 0));
    return src;
  }

  function stopScenes() {
    scenes.forEach(function (n) { try { n.stop(); } catch (e) {} });
    scenes = [];
  }

  audio.stopScenes = stopScenes;

  // Зірки на доріжці: кожна наступна дзвенить нотою вище.
  const STAR_NOTES = [523, 587, 659, 784, 880, 1047];
  audio.star = function (n) {
    if (muted || !ctx) return;
    audio.wake();
    const f = STAR_NOTES[Math.min(n, STAR_NOTES.length) - 1];
    tone({ from: f, dur: 0.28, type: 'triangle', vol: 0.16 });
    tone({ from: f * 2, dur: 0.4, vol: 0.07, at: 0.03 });
  };

  // Гавкіт — лише справжній запис: ключі «гав 1» і «гав 2» у js/voice-data.js. Поки їх немає — тиша.
  audio.bark = function (i) {
    if (muted || !ctx || !root.voiceData) return;
    loadClip('гав ' + (i + 1), 0).then(function (buf) {
      if (!buf || muted) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start();
    });
  };

  // Довгі звуки зупинок і поліцейської машини: name, скільки секунд.
  audio.scene = function (name, dur) {
    if (muted || !ctx) return;
    audio.wake();
    const add = function (n) { scenes.push(n); };
    if (name === 'crossing') {        // дзвінок переїзду й стукіт коліс
      for (let t = 0; t < Math.min(dur, 2.6); t += 0.42) {
        add(tone({ from: 1046, dur: 0.3, vol: 0.09, at: t, out: bed }));
        add(tone({ from: 1318, dur: 0.22, vol: 0.05, at: t + 0.02, out: bed }));
      }
      for (let t = 1.4; t < dur; t += 0.48) {
        add(noiseBurst(0.07, 0.22, t, bed));
        add(noiseBurst(0.09, 0.16, t + 0.13, bed));
        add(tone({ from: 95, to: 60, dur: 0.12, type: 'triangle', vol: 0.22, at: t, out: bed }));
      }
    } else if (name === 'siren') {    // м'яка «віу-віу», а не справжнє завивання
      for (let t = 0; t < dur; t += 0.7) {
        const k = 1 - 0.75 * t / dur; // машина від'їжджає — сирена стихає
        add(tone({ from: 620, to: 930, dur: 0.35, type: 'triangle', vol: 0.11 * k, at: t, out: bed }));
        add(tone({ from: 930, to: 620, dur: 0.35, type: 'triangle', vol: 0.11 * k, at: t + 0.35, out: bed }));
      }
    } else if (name === 'drone') {    // дзижчання пропелерів
      [[176, 0], [223, 0.01], [352, 0.02]].forEach(function (d) {
        for (let t = 0; t < dur; t += 0.4) {
          add(tone({ from: d[0], to: d[0] * 1.05, dur: 0.44, type: 'sawtooth', vol: 0.028, at: t + d[1], out: bed }));
        }
      });
    } else if (name === 'digger') {   // пихкання екскаватора
      for (let t = 0; t < dur; t += 0.16) {
        add(tone({ from: 82, to: 58, dur: 0.12, type: 'sawtooth', vol: 0.06, at: t, out: bed }));
      }
    }
  };

  audio.sfx = function (name) {
    if (muted || !ctx) return;
    audio.wake();
    if (name === 'honk') {
      tone({ from: 370, dur: 0.12, type: 'square', vol: 0.12 });
      tone({ from: 370, dur: 0.18, type: 'square', vol: 0.12, at: 0.16 });
    } else if (name === 'ding') {
      tone({ from: 880, to: 1320, dur: 0.15, vol: 0.2 });
      tone({ from: 1760, dur: 0.3, vol: 0.12, at: 0.1 });
    } else if (name === 'wrong') {
      tone({ from: 330, to: 240, dur: 0.35, vol: 0.1 });
    } else if (name === 'train') {
      [[0, 0.35], [0.45, 0.9]].forEach(function (h) { // гудок паровоза: «ту-туу!»
        [311, 370, 466].forEach(function (f) {
          tone({ from: f, to: f * 0.98, dur: h[1], type: 'sawtooth', vol: 0.055, at: h[0] });
        });
      });
    } else if (name === 'whistle') {
      tone({ from: 1200, to: 1600, dur: 0.15, vol: 0.12 });
      tone({ from: 1600, to: 1200, dur: 0.2, vol: 0.12, at: 0.18 });
    } else if (name === 'win') {
      tone({ from: 523, dur: 0.2, type: 'triangle', vol: 0.18 });
      tone({ from: 659, dur: 0.2, type: 'triangle', vol: 0.18, at: 0.2 });
      tone({ from: 784, dur: 0.2, type: 'triangle', vol: 0.18, at: 0.4 });
      tone({ from: 1047, dur: 0.8, type: 'triangle', vol: 0.2, at: 0.6 });
      tone({ from: 784, dur: 0.25, type: 'triangle', vol: 0.12, at: 1.45 });
      tone({ from: 1047, dur: 0.5, type: 'triangle', vol: 0.16, at: 1.55 });
    } else if (name === 'cheer') {    // оплески й сурми
      for (let i = 0; i < 46; i++) noiseBurst(0.05, 0.05 + Math.random() * 0.06, Math.random() * 2.8);
      [523, 523, 523, 784].forEach(function (f, i) { tone({ from: f, dur: i === 3 ? 0.6 : 0.14, type: 'sawtooth', vol: 0.05, at: 1.9 + i * 0.18 }); });
    } else if (name === 'turbo') {
      noiseBurst(0.7, 0.12);
      tone({ from: 120, to: 520, dur: 0.6, type: 'sawtooth', vol: 0.07 });
    } else if (name === 'pass') {     // обігнали: короткий свист повз
      noiseBurst(0.3, 0.07);
      tone({ from: 700, to: 1050, dur: 0.16, type: 'triangle', vol: 0.1 });
    } else if (name === 'tunnel') {   // гул із луною
      [0, 0.25, 0.5, 0.75].forEach(function (d, i) { noiseBurst(0.3, 0.1 - i * 0.02, d); });
      tone({ from: 110, to: 80, dur: 1.1, type: 'triangle', vol: 0.12 });
    } else if (name === 'splash') {
      noiseBurst(0.4, 0.2);
      [900, 1300, 1000].forEach(function (f, i) { tone({ from: f, to: f * 0.6, dur: 0.12, vol: 0.08, at: 0.05 + i * 0.09 }); });
    } else if (name === 'ice') {
      [1568, 1976, 2349, 1976].forEach(function (f, i) { tone({ from: f, dur: 0.16, type: 'triangle', vol: 0.07, at: i * 0.08 }); });
    } else if (name === 'pad') {      // стрілка-прискорювач
      noiseBurst(0.35, 0.08);
      tone({ from: 260, to: 900, dur: 0.28, type: 'triangle', vol: 0.14 });
    } else if (name === 'jump') {     // «боїнг» і свист угору
      tone({ from: 190, to: 760, dur: 0.45, type: 'triangle', vol: 0.2 });
      tone({ from: 380, to: 1500, dur: 0.6, vol: 0.05, at: 0.05 });
    } else if (name === 'land') {
      noiseBurst(0.18, 0.2);
      tone({ from: 150, to: 60, dur: 0.22, type: 'triangle', vol: 0.28 });
    } else if (name === 'gift') {     // коробка відкрилась: переливи вгору
      [523, 659, 784, 1047, 1319, 1568].forEach(function (f, i) {
        tone({ from: f, dur: 0.35, type: 'triangle', vol: 0.15, at: i * 0.07 });
      });
    } else if (name === 'pop') {
      tone({ from: 400, to: 900, dur: 0.08, vol: 0.15 });
    } else if (name === 'cone') {
      tone({ from: 520, to: 300, dur: 0.1, type: 'triangle', vol: 0.14 });
    } else if (name === 'click') {
      tone({ from: 600, dur: 0.05, type: 'square', vol: 0.08 });
    } else if (name === 'crash') {
      noiseBurst(0.25, 0.15);
      tone({ from: 180, to: 90, dur: 0.25, type: 'sawtooth', vol: 0.1 });
    }
  };

  // Двигун: дві трохи розстроєні пилки й низький бас крізь фільтр.
  const ENGINE_VOL = 0.045;

  // kind: мотоцикл дирчить вище, трактор і пожежна — нижче.
  const ENGINE_PITCH = { moto: 1.6, tractor: 0.62, fire: 0.75 };

  audio.startEngine = function (kind) {
    if (!ctx || engine) return;
    const pitch = ENGINE_PITCH[kind] || 1;
    const filter = ctx.createBiquadFilter();
    const out = ctx.createGain();
    filter.type = 'lowpass';
    filter.frequency.value = 260;
    filter.Q.value = 3;
    out.gain.value = muted ? 0 : ENGINE_VOL;
    const oscs = [['sawtooth', 1, 1], ['sawtooth', 1.012, 0.8], ['triangle', 0.5, 1.6]].map(function (d) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = d[0];
      osc.frequency.value = 48 * d[1] * pitch;
      g.gain.value = d[2] * 0.6;
      osc.connect(g);
      g.connect(filter);
      osc.start();
      return { osc: osc, k: d[1] * pitch };
    });
    filter.connect(out);
    out.connect(bed);
    engine = { oscs: oscs, filter: filter, out: out };
  };

  // speedRatio: 1 — повний хід, більше — турбо. Оберти ростуть «передачами», як у справжньої машини.
  audio.engine = function (speedRatio) {
    if (!ctx || !engine) return;
    const r = Math.max(0, Math.min(1.4, speedRatio || 0));
    const gear = r < 0.3 ? r / 0.3 : r < 0.65 ? 0.45 + (r - 0.3) / 0.35 * 0.55 : 0.6 + (r - 0.65) / 0.35 * 0.4;
    const f = 48 + 62 * gear;
    engine.oscs.forEach(function (o) { o.osc.frequency.setTargetAtTime(f * o.k, ctx.currentTime, 0.09); });
    engine.filter.frequency.setTargetAtTime(260 + 620 * r, ctx.currentTime, 0.1);
  };

  audio.stopEngine = function () {
    stopScenes();
    if (!engine) return;
    engine.oscs.forEach(function (o) { try { o.osc.stop(); } catch (e) {} });
    engine.out.disconnect();
    engine = null;
  };

  // Згорнули гру чи заблокували телефон — двигун не має гудіти далі.
  audio.setHidden = function (hidden) {
    if (hidden) stopVoice();
    if (!ctx) return;
    if (hidden) ctx.suspend(); else audio.wake();
  };

  // --- Голос: записані фрагменти з js/voice-data.js (робить tools/voice/build.py) ---
  // Речення з буквою чи числом складаємо з частин; решта фраз записана цілою.
  // Буква й цифра в завданні звучать двічі, щоб дитина встигла розчути.
  audio.voiceParts = function (text) {
    let m = /^(Проїдь через|Знайди|Це) (букв[ау]) (.)([!.])/.exec(text);
    if (m) {
      const start = m[3] === 'Ь' ? m[1] : m[1] + ' ' + m[2];
      return m[4] === '!' ? [start, m[3], m[3]] : [start, m[3]];
    }
    m = /^((?:Проїдь через|Це) (?:цифр[ау]|число)) (\d+)([!.])/.exec(text);
    if (m) return m[3] === '!' ? [m[1], m[2] + '!', m[2] + '!'] : [m[1], m[2] + '!'];
    m = /^(Скільки буде) ((?:\d+ (?:плюс|мінус) )+)(\d+\?)$/.exec(text); // два числа або три
    if (m) return [m[1]].concat(m[2].match(/\d+ \S+/g), m[3]);
    return [text];
  };

  const clips = {};          // 'фрагмент#тон' -> обіцянка AudioBuffer
  let voiceRun = 0;          // змінюється, коли все сказане раніше вже неактуальне
  let voiceEnd = 0;          // коли договорить остання фраза
  let voiceNodes = [];
  let voiceChain = Promise.resolve();
  let lastTone = -1;

  function loadClip(key, tone) {
    const variants = root.voiceData[key] || (root.voiceMore || {})[key];
    if (!variants) return Promise.resolve(null);
    const n = tone % variants.length;
    const id = key + '#' + n;
    if (!clips[id]) {
      clips[id] = new Promise(function (resolve) {
        const bin = atob(variants[n]);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        // Форма з колбеками: у старих Safari decodeAudioData не повертає обіцянки.
        ctx.decodeAudioData(bytes.buffer, resolve, function () { resolve(null); });
      });
    }
    return clips[id];
  }

  // Чим замінити фразу, поки її не начитано.
  const SPARE = { 'Якої літери бракує?': 'Склади слово!' };

  // Чи є запис цієї фрази.
  audio.has = function (key) {
    return !!((root.voiceData || {})[key] || (root.voiceMore || {})[key]);
  };

  function stopVoice() {
    voiceRun++;
    voiceEnd = 0;
    if (waiting) { clearInterval(waiting); waiting = null; }
    voiceNodes.forEach(function (n) { try { n.stop(); } catch (e) {} });
    voiceNodes = [];
  }

  // Записи голосу вантажаться довше за гру. Останню фразу тримаємо, поки вони прийдуть,
  // але не довше за VOICE_WAIT: потім вона вже не про те, що на екрані.
  const VOICE_WAIT = 8000;
  let waiting = null;

  function speakWhenLoaded(text) {
    stopVoice();
    const until = Date.now() + VOICE_WAIT;
    waiting = setInterval(function () {
      if (root.voiceData) audio.speak(text); // speak сам зупинить це очікування
      else if (Date.now() > until) { clearInterval(waiting); waiting = null; }
    }, 200);
  }

  // Чи голос зараз щось каже (або ось-ось скаже).
  audio.isSpeaking = function () {
    return !!ctx && voiceEnd > ctx.currentTime;
  };

  // queue: договорити попередню фразу, а не перебивати її.
  audio.speak = function (text, queue) {
    if (muted || !ctx) return;
    if (!root.voiceData) { speakWhenLoaded(text); return; }
    if (!audio.has(text) && SPARE[text]) text = SPARE[text];
    if (!queue) stopVoice();
    const run = voiceRun;
    const parts = audio.voiceParts(text);
    // Щоразу інший тон: веселий, захоплений чи ніжний, але в межах речення він один.
    let tone = Math.floor(Math.random() * 3);
    if (tone === lastTone) tone = (tone + 1) % 3;
    lastTone = tone;
    const loading = Promise.all(parts.map(function (key, i) {
      const again = i > 0 && key === parts[i - 1];
      return loadClip(key, again ? tone + 1 : tone); // повтор букви — іншим тоном
    }));
    voiceChain = voiceChain.then(function () { return loading; }).then(function (buffers) {
      if (run !== voiceRun || muted) return;
      let t = Math.max(ctx.currentTime + 0.02, voiceEnd);
      buffers.forEach(function (buf, i) {
        if (!buf) return;
        if (i > 0 && parts[i] === parts[i - 1]) t += 0.25;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        src.onended = function () { voiceNodes = voiceNodes.filter(function (n) { return n !== src; }); };
        src.start(t);
        voiceNodes.push(src);
        t += buf.duration;
      });
      duck(ctx.currentTime, t);
      voiceEnd = t + 0.1;
    }).catch(function () {});
  };

  root.audio = audio;
  if (typeof module !== 'undefined' && module.exports) module.exports = audio;
})(typeof window !== 'undefined' ? (window.RG = window.RG || {}) : {});
