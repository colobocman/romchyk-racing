(function (root) {
  'use strict';
  const audio = {};

  let ctx = null;
  let muted = false;
  let engineOsc = null;
  let engineFilter = null;
  let engineGain = null;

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
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
  };

  audio.setMuted = function (on) {
    muted = !!on;
    if (muted) stopVoice();
    if (engineGain && ctx) {
      engineGain.gain.setTargetAtTime(muted ? 0 : 0.05, ctx.currentTime, 0.05);
    }
  };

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
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + opts.dur + 0.05);
  }

  function noiseBurst(dur, vol) {
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    src.buffer = buf;
    gain.gain.value = vol;
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(ctx.currentTime);
  }

  audio.sfx = function (name) {
    if (muted || !ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    if (name === 'honk') {
      tone({ from: 370, dur: 0.12, type: 'square', vol: 0.12 });
      tone({ from: 370, dur: 0.18, type: 'square', vol: 0.12, at: 0.16 });
    } else if (name === 'ding') {
      tone({ from: 880, to: 1320, dur: 0.15, vol: 0.2 });
      tone({ from: 1760, dur: 0.3, vol: 0.12, at: 0.1 });
    } else if (name === 'wrong') {
      tone({ from: 330, to: 240, dur: 0.35, vol: 0.1 });
    } else if (name === 'train') {
      tone({ from: 311, dur: 0.5, type: 'sawtooth', vol: 0.08 });
      tone({ from: 370, dur: 0.5, type: 'sawtooth', vol: 0.08 });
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
    } else if (name === 'turbo') {
      noiseBurst(0.7, 0.12);
      tone({ from: 120, to: 520, dur: 0.6, type: 'sawtooth', vol: 0.07 });
    } else if (name === 'pop') {
      tone({ from: 400, to: 900, dur: 0.08, vol: 0.15 });
    } else if (name === 'click') {
      tone({ from: 600, dur: 0.05, type: 'square', vol: 0.08 });
    } else if (name === 'crash') {
      noiseBurst(0.25, 0.15);
      tone({ from: 180, to: 90, dur: 0.25, type: 'sawtooth', vol: 0.1 });
    }
  };

  audio.startEngine = function () {
    if (!ctx || engineOsc) return;
    engineOsc = ctx.createOscillator();
    engineFilter = ctx.createBiquadFilter();
    engineGain = ctx.createGain();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 50;
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 300;
    engineGain.gain.value = muted ? 0 : 0.05;
    engineOsc.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOsc.start();
  };

  audio.engine = function (speedRatio) {
    if (!ctx || !engineOsc) return;
    let r = speedRatio || 0;
    if (r < 0) r = 0;
    if (r > 1) r = 1;
    engineOsc.frequency.setTargetAtTime(50 + 70 * r, ctx.currentTime, 0.1);
    engineFilter.frequency.setTargetAtTime(300 + 500 * r, ctx.currentTime, 0.1);
  };

  audio.stopEngine = function () {
    if (!engineOsc) return;
    try {
      engineOsc.stop();
      engineOsc.disconnect();
      engineFilter.disconnect();
      engineGain.disconnect();
    } catch (e) {}
    engineOsc = null;
    engineFilter = null;
    engineGain = null;
  };

  // Згорнули гру чи заблокували телефон — двигун не має гудіти далі.
  audio.setHidden = function (hidden) {
    if (hidden) stopVoice();
    if (!ctx) return;
    if (hidden) ctx.suspend(); else ctx.resume();
  };

  // --- Голос: записані фрагменти з js/voice-data.js (робить tools/voice/build.py) ---
  // Речення з буквою чи числом складаємо з частин; решта фраз записана цілою.
  // Буква й цифра в завданні звучать двічі, щоб дитина встигла розчути.
  audio.voiceParts = function (text) {
    let m = /^(Проїдь через|Знайди|Це) (букв[ау]) (.)([!.])/.exec(text);
    if (m) {
      const start = m[3] === 'Ь' ? m[1] : m[1] + ' ' + m[2];
      return [start, m[3], m[4] === '!' ? m[3] : 'Наступного разу вийде!'];
    }
    m = /^((?:Проїдь через|Це) (?:цифр[ау]|число)) (\d+)([!.])/.exec(text);
    if (m) return [m[1], m[2] + '!', m[3] === '!' ? m[2] + '!' : 'Наступного разу вийде!'];
    m = /^(Скільки буде) (\d+ (?:плюс|мінус)) (\d+\?)$/.exec(text);
    if (m) return [m[1], m[2], m[3]];
    return [text];
  };

  const clips = {};          // 'фрагмент#тон' -> обіцянка AudioBuffer
  let voiceRun = 0;          // змінюється, коли все сказане раніше вже неактуальне
  let voiceEnd = 0;          // коли договорить остання фраза
  let voiceNodes = [];
  let voiceChain = Promise.resolve();
  let lastTone = -1;

  function loadClip(key, tone) {
    const variants = root.voiceData[key];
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

  function stopVoice() {
    voiceRun++;
    voiceEnd = 0;
    voiceNodes.forEach(function (n) { try { n.stop(); } catch (e) {} });
    voiceNodes = [];
  }

  // queue: договорити попередню фразу, а не перебивати її.
  audio.speak = function (text, queue) {
    if (muted || !ctx || !root.voiceData) return;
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
      voiceEnd = t + 0.1;
    }).catch(function () {});
  };

  root.audio = audio;
  if (typeof module !== 'undefined' && module.exports) module.exports = audio;
})(typeof window !== 'undefined' ? (window.RG = window.RG || {}) : {});
