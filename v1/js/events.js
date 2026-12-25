(function (root) {
  'use strict';
  const utils = (typeof require !== 'undefined') ? require('./utils.js') : root.utils;
  const road = (typeof require !== 'undefined') ? require('./road.js') : root.road;
  const learning = (typeof require !== 'undefined') ? require('./learning.js') : root.learning;
  const audio = (typeof require !== 'undefined') ? require('./audio.js') : root.audio;
  const toys = (typeof require !== 'undefined') ? require('./toys.js') : root.toys;
  const events = {};

  const GATE_FRACS = [0.12, 0.25, 0.4, 0.55, 0.72, 0.88];
  const STOP_FRACS = [0.33, 0.6, 0.8];

  // Скільки секунд дитина думає мовчки, перш ніж гра повторить питання й підкаже.
  events.REPEAT_AFTER = 5.5; // разом із затримкою кадрів — не довше 6 с тиші
  events.HINT_AFTER = 11.5;

  // Розклад сцени: lead — коли починається лічба, step — крок лічби, ask — коли питати.
  events.sceneTiming = function (type, count) {
    if (type === 'train') {
      const step = count > 5 ? 0.85 : 1;
      return { lead: 3.6, step: step, ask: 3.6 + count * step + 1 };
    }
    if (type === 'roadwork') return { lead: 1.6, step: 0.35, ask: 1.6 + count * 0.35 + 0.5 };
    return { lead: 0, step: 0, ask: 2.2 };
  };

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

    // Переїзд, поліція й ремонт стоять на дорозі від початку гонки: їх видно здалеку.
    ctrl.events.forEach(function (ev) {
      if (ev.type === 'gate') return;
      ev.scene = { type: ev.type, t: 0, count: 0, active: false, open: null, counted: 0, recount: false, lead: 0, step: 1, text: '' };
      const seg = road.findSegment(r.segments, ev.z);
      // Дерева перед сценою не мають її затуляти.
      for (let i = Math.max(0, seg.index - 8); i <= seg.index; i++) {
        r.segments[i].sprites = r.segments[i].sprites.filter(function (s) { return !(Math.abs(s.offset) > 1); });
      }
      seg.sprites.push({ type: 'scene', offset: 0, scene: ev.scene });
      if (r.scenes) r.scenes.push(ev.scene);
    });

    // Доріжки зірок і трампліни між подіями.
    if (r.addRamp) toys.place(r, ctrl.events, rng);
    r.onStar = function (n, full) {
      learning.awardStar(progress);
      ui.updateHUD({ stars: progress.stars });
      if (audio.star) audio.star(n);
      if (full && n > 2) { // зібрав усю доріжку — трохи турбо
        audio.sfx('ding');
        if (r.boost) r.boost(0.7);
      }
    };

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

    // Журнал для батьків: що питали й чи вийшло з першого разу.
    function note(ev, correct) {
      if (!root.stats) return;
      const math = ev.task.skill === 'math';
      root.stats.answer(math ? 'math' : ev.task.skill === 'letters' ? 'letter' : 'number',
        math ? ev.task.prompt.replace(' = ?', '') : rightText(ev), correct);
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
      note(ev, correct);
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
      ev.placed = 0;
      r.pause(ev.z - road.STOP_GAP);
      // На ремонті з прикладом (a+b) сцена малює декоративні конуси, а не «a» —
      // рахувати треба машинки в коробці завдання, тож число сцени не збігається з відповіддю.
      let sceneCount = ev.task.visual ? ev.task.visual.count : 0;
      if (ev.type === 'roadwork' && ev.task.kind === 'math') sceneCount = 3;
      const scene = r.stopScene = ev.scene;
      scene.active = true;
      scene.count = sceneCount;
      const timing = events.sceneTiming(ev.type, sceneCount);
      scene.lead = timing.lead;
      scene.step = timing.step;
      ev.askAt = timing.ask;
      // Вагони й конуси дитина рахує на самій дорозі, тож у картці конуси не повторюємо.
      ev.task.onScene = ev.type === 'roadwork' && ev.task.kind === 'count';
      if (ev.type === 'police') scene.text = rightText(ev);
      if (ev.type === 'train') {
        audio.sfx('train');
        if (audio.scene) audio.scene('crossing', timing.ask + 0.6);
      } else if (ev.type === 'roadwork' && audio.scene) audio.scene('digger', timing.ask);
    }

    // Рахуємо вголос те, що проїжджає повз: вагон порівнявся з дорогою — «Один!», «Два!»…
    function countScene(ev) {
      const s = ev.scene;
      if (ev.type === 'police' || ev.task.kind !== 'count') return;
      const n = Math.floor((s.t - s.lead) / s.step + 1e-9);
      if (ev.type === 'train') {
        if (n > s.counted && s.counted < s.count) { s.counted++; audio.speak(s.counted + '!'); }
      } else if (n + 1 > ev.placed && ev.placed < s.count) { // конус упав на дорогу
        ev.placed++;
        audio.sfx('cone');
      }
    }

    // Дитина мовчить: повторюємо питання, далі рахуємо разом, далі світимо відповідь.
    function helpAnswer(ev, dt) {
      if (audio.isSpeaking && audio.isSpeaking()) return; // не перебиваємо власний голос
      ev.idle += dt;
      if (ev.recountTo) {
        if (ev.idle < 0.35) return;
        ev.idle = 0;
        if (ev.recounted < ev.recountTo) {
          ev.recounted++;
          ev.scene.recount = true;
          ev.scene.counted = ev.recounted;
          audio.speak(ev.recounted + '!');
          if (ui.countVisual) ui.countVisual(ev.recounted - 1);
          return;
        }
        ev.recountTo = 0;
        ui.markCorrect(rightIndex(ev));
      } else if (ev.asks === 0 && ev.idle >= events.REPEAT_AFTER) {
        ev.asks++;
        ev.idle = 0;
        audio.speak(ev.task.say);
      } else if (ev.asks > 0 && ev.idle >= events.HINT_AFTER - events.REPEAT_AFTER) {
        ev.asks++;
        ev.idle = 0;
        if (ev.asks === 2 && ev.task.kind === 'count') {
          ev.recounted = 0;
          ev.recountTo = ev.task.visual.count;
        } else {
          ui.markCorrect(rightIndex(ev));
          audio.speak(ev.task.say);
        }
      }
    }

    function rightIndex(ev) {
      return ev.task.options.findIndex(function (o) { return o.correct; });
    }

    function showStopTask(ev) {
      ev.taskShown = true;
      ev.idle = 0;
      ev.asks = 0;
      ev.recountTo = 0;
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
        note(ev, correct);
      }
      if (correct) {
        audio.sfx('ding');
        learning.awardStar(progress);
        ui.updateHUD({ stars: progress.stars });
        ui.markCorrect(idx);
        audio.speak(praise());
        ui.hideTask();
        ctrl.active = null;
        ev.scene.open = 0; // шлагбаум угору, конуси вбік, поліцейський махає «проїжджай»
        r.stopScene = null;
        r.resume();
        if (ev.type === 'train') audio.sfx('whistle');
        if (ev.type === 'police') {
          if (r.sendEscort) r.sendEscort(ev.z);
          if (audio.scene) audio.scene('siren', 5.5);
        }
      } else {
        audio.sfx('wrong');
        ui.markWrong(idx);
        ui.markCorrect(rightIndex(ev));
        ev.idle = 0;
        ev.recountTo = 0;
        audio.speak(utils.pick(GENTLE, rng));
      }
    }

    r.onTick = function (rr, dt) {
      if (r.stopScene) {
        // t накопичує race.update (Task 7) — тут НЕ інкрементуємо, інакше анімація йтиме вдвічі швидше
        const ev = ctrl.active;
        if (!ev) return;
        if (ev.taskShown) { helpAnswer(ev, dt || 0); return; }
        countScene(ev);
        if (r.stopScene.t >= ev.askAt) showStopTask(ev);
        return;
      }
      const ahead = 40 * road.SEG_LEN;
      // Рахуємо від самої машини (carZ), а не від камери, що їде позаду неї.
      const carZ = r.carZ ? r.carZ() : r.playerZ;
      for (let i = 0; i < ctrl.events.length; i++) {
        const ev = ctrl.events[i];
        if (!ev.done) {
          if (ev.type !== 'gate') {
            // Гальмуємо заздалегідь, щоб стати перед сценою, а не на ній.
            if (carZ >= ev.z - road.STOP_GAP - (r.brakeDistance ? r.brakeDistance() : 0)) startStop(ev);
            // Події йдуть по черзі: ворота за зупинкою готуємо лише після неї,
            // інакше їхня підказка губилася б під час зупинки.
            return;
          }
          if (!ev.task && carZ >= ev.z - ahead) prepareGate(ev);
          if (ev.task && carZ >= ev.z) passGate(ev);
          else if (ev.task) {
            highlightGate(ev);
            // Табличка вже велика перед очима — банер більше не потрібен і лише закриває її.
            if (!ev.close && carZ >= ev.z - 2300) { ev.close = true; if (ui.fadePrompt) ui.fadePrompt(); }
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
