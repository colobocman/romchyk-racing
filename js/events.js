(function (root) {
  'use strict';
  const utils = (typeof require !== 'undefined') ? require('./utils.js') : root.utils;
  const road = (typeof require !== 'undefined') ? require('./road.js') : root.road;
  const learning = (typeof require !== 'undefined') ? require('./learning.js') : root.learning;
  const audio = (typeof require !== 'undefined') ? require('./audio.js') : root.audio;
  const events = {};

  const GATE_FRACS = [0.12, 0.25, 0.4, 0.55, 0.72, 0.88];
  const STOP_FRACS = [0.33, 0.6, 0.8];

  // Нижній край таблички воріт над дорогою (світові одиниці): машина проїжджає ПІД нею.
  events.SIGN_BOTTOM = 420;

  events.plan = function (trackLength, progress, rng) {
    rng = rng || Math.random;
    const minDist = 20 * road.SEG_LEN;
    const stopTypes = utils.shuffle(['train', 'police', 'roadwork'], rng);
    const evs = [];
    const stops = [];
    for (let i = 0; i < STOP_FRACS.length; i++) {
      const ev = { type: stopTypes[i], z: Math.round(STOP_FRACS[i] * trackLength), task: null, done: false };
      stops.push(ev);
      evs.push(ev);
    }
    for (let i = 0; i < GATE_FRACS.length; i++) {
      let z = Math.round(GATE_FRACS[i] * trackLength);
      for (let j = 0; j < stops.length; j++) {
        if (Math.abs(z - stops[j].z) < minDist) z -= minDist;
      }
      // Не даємо воротам «випасти» на початок траси (z<=0) при зсуві на коротких трасах.
      z = Math.max(z, 2 * road.SEG_LEN);
      evs.push({ type: 'gate', z: z, task: null, done: false });
    }
    evs.sort(function (a, b) { return a.z - b.z; });
    return evs;
  };

  events.gateChoice = function (laneXs, playerX) {
    let best = 0;
    for (let i = 1; i < laneXs.length; i++) {
      if (Math.abs(playerX - laneXs[i]) < Math.abs(playerX - laneXs[best])) best = i;
    }
    return best;
  };

  const PRAISES = events.PRAISES = ['Молодець!', 'Супер!', 'Чудово!', 'Так тримати!', 'Вау, правильно!', 'Оце швидкість!', 'Ти справжній гонщик!'];
  const GENTLE = events.GENTLE = ['Ой, спробуй ще!', 'Майже! Спробуй ще раз!'];

  events.createController = function (r, progress, ui, rng) {
    rng = rng || Math.random;
    const ctrl = { events: events.plan(r.length, progress, rng), active: null };

    function praise() {
      return utils.pick(PRAISES, rng);
    }

    function prepareGate(ev) {
      ev.task = learning.makeGateTask(progress, rng);
      ev.laneXs = ev.task.options.length === 2 ? [-0.45, 0.45] : [-0.55, 0, 0.55];
      ev.seg = road.findSegment(r.segments, ev.z);
      ev.signs = ev.task.options.map(function (o, i) {
        return { type: 'sign', key: String(o.text), offset: ev.laneXs[i], width: ev.laneXs.length === 2 ? 0.8 : 0.5, state: '' };
      });
      ev.signs.forEach(function (s) { ev.seg.sprites.push(s); });
      r.speedCap = 0.8; // пригальмовуємо, щоб дитина встигла роздивитись і повернути
      if (ui.showPrompt) ui.showPrompt(ev.task.prompt, rightText(ev)); // підказка на екрані, а не лише голос
      audio.speak(ev.task.say, true); // після похвали за попереднє завдання, не перебиваючи її
    }

    function rightText(ev) {
      return String(ev.task.options.filter(function (o) { return o.correct; })[0].text);
    }

    // Табличка, під якою зараз проїде машина, світиться — видно, що саме обираєш.
    function highlightGate(ev) {
      const idx = events.gateChoice(ev.laneXs, r.playerX);
      ev.signs.forEach(function (s, i) { s.state = i === idx ? 'active' : ''; });
    }

    // Прибираємо арки, щойно камера їх проїхала.
    function removeSigns(ev) {
      ev.seg.sprites = ev.seg.sprites.filter(function (s) { return ev.signs.indexOf(s) < 0; });
      ev.signs = null;
    }

    function passGate(ev) {
      ev.done = true;
      r.speedCap = 1;
      if (ui.hidePrompt) ui.hidePrompt();
      const idx = events.gateChoice(ev.laneXs, r.playerX);
      const correct = ev.task.options[idx].correct;
      ev.signs.forEach(function (s, i) { s.state = ev.task.options[i].correct ? 'good' : 'bad'; });
      if (ui.showToast) ui.showToast(rightText(ev), correct);
      learning.applyAnswer(progress, ev.task.skill, correct);
      if (correct) {
        audio.sfx('ding');
        audio.sfx('turbo');
        learning.awardStar(progress);
        ui.updateHUD({ stars: progress.stars });
        r.confetti();
        if (r.boost) r.boost(1.6); // знаєш відповідь — машина летить швидше
        audio.speak(praise());
      } else {
        audio.sfx('wrong');
        const right = rightText(ev);
        const word = ev.task.kind === 'letter' ? 'буква' : (right.length > 1 ? 'число' : 'цифра');
        audio.speak(utils.fmt('Це {word} {x}. Наступного разу вийде!', { word: word, x: right }));
      }
    }

    function startStop(ev) {
      ev.done = true;
      ctrl.active = ev;
      if (ui.hidePrompt) ui.hidePrompt();
      if (ui.hideToast) ui.hideToast();
      ev.task = learning.makeStopTask(progress, ev.type, rng);
      r.pause();
      // На ремонті з прикладом (a+b) сцена малює декоративні конуси, а не «a» —
      // рахувати треба машинки в коробці завдання, тож число сцени не збігається з відповіддю.
      let sceneCount = ev.task.visual ? ev.task.visual.count : 0;
      if (ev.type === 'roadwork' && ev.task.kind === 'math') sceneCount = 3;
      r.stopScene = { type: ev.type, t: 0, count: sceneCount };
      if (ev.type === 'train') audio.sfx('train');
    }

    function showStopTask(ev) {
      ev.taskShown = true;
      // Озвучення робить screens.showTask — тут НЕ дублюємо, інакше synth.cancel() «заїкається».
      ui.showTask(ev.task, function (idx) { onStopAnswer(ev, idx); });
    }

    function onStopAnswer(ev, idx) {
      const correct = ev.task.options[idx].correct;
      // Прогрес рахуємо лише за ПЕРШУ спробу: два випадкові тапи 4-річки не мають
      // штрафувати рівень двічі (правильна кнопка вже підказана пульсацією).
      if (!ev.answered) {
        ev.answered = true;
        learning.applyAnswer(progress, ev.task.skill, correct);
      }
      if (correct) {
        audio.sfx('ding');
        learning.awardStar(progress);
        ui.updateHUD({ stars: progress.stars });
        ui.markCorrect(idx);
        audio.speak(praise());
        ui.hideTask();
        ctrl.active = null;
        r.stopScene = null;
        r.resume();
        if (ev.type === 'train') audio.sfx('whistle');
      } else {
        audio.sfx('wrong');
        ui.markWrong(idx);
        let ci = 0;
        for (let i = 0; i < ev.task.options.length; i++) {
          if (ev.task.options[i].correct) ci = i;
        }
        ui.markCorrect(ci);
        audio.speak(utils.pick(GENTLE, rng));
      }
    }

    r.onTick = function (rr, dt) {
      if (r.stopScene) {
        // t накопичує race.update (Task 7) — тут НЕ інкрементуємо, інакше анімація йтиме вдвічі швидше
        if (ctrl.active && !ctrl.active.taskShown && r.stopScene.t >= 1) showStopTask(ctrl.active);
        return;
      }
      const ahead = 40 * road.SEG_LEN;
      // Рахуємо від самої машини (carZ), а не від камери, що їде позаду неї.
      const carZ = r.carZ ? r.carZ() : r.playerZ;
      for (let i = 0; i < ctrl.events.length; i++) {
        const ev = ctrl.events[i];
        if (!ev.done) {
          if (ev.type !== 'gate') {
            if (carZ >= ev.z) startStop(ev);
            // Події йдуть по черзі: ворота за зупинкою готуємо лише після неї,
            // інакше їхня підказка губилася б під час зупинки.
            return;
          }
          if (!ev.task && carZ >= ev.z - ahead) prepareGate(ev);
          if (ev.task && carZ >= ev.z) passGate(ev);
          else if (ev.task) {
            highlightGate(ev);
            // Табличка вже велика перед очима — банер більше не потрібен і лише закриває її.
            if (!ev.close && carZ >= ev.z - 1500) { ev.close = true; if (ui.fadePrompt) ui.fadePrompt(); }
          }
        }
        if (ev.done && ev.signs && r.playerZ >= ev.z) removeSigns(ev);
        if (!ev.done) return;
      }
    };

    return ctrl;
  };

  root.events = events;
  if (typeof module !== 'undefined' && module.exports) module.exports = events;
})(typeof window !== 'undefined' ? (window.RG = window.RG || {}) : {});
