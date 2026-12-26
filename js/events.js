(function (root) {
  'use strict';
  const utils = (typeof require !== 'undefined') ? require('./utils.js') : root.utils;
  const road = (typeof require !== 'undefined') ? require('./road.js') : root.road;
  const learning = (typeof require !== 'undefined') ? require('./learning.js') : root.learning;
  const audio = (typeof require !== 'undefined') ? require('./audio.js') : root.audio;
  const toys = (typeof require !== 'undefined') ? require('./toys.js') : root.toys;
  const events = {};

  // Зупинка в гонці одна, щоразу інша.
  events.STOPS = ['train', 'roadwork', 'police'];
  const FIRST = 0.1, LAST = 0.88; // між ними події стоять рівномірно

  // Скільки секунд дитина думає мовчки, перш ніж гра повторить питання й підкаже.
  events.REPEAT_AFTER = 5.5; // разом із затримкою кадрів — не довше 6 с тиші
  events.HINT_AFTER = 11.5;

  // Розклад сцени: lead — коли починається лічба, step — крок лічби, ask — коли питати.
  events.sceneTiming = function (type, count) {
    if (type === 'train') {
      const step = 0.8;
      return { lead: 3, step: step, ask: 3 + count * step + 0.6 };
    }
    if (type === 'roadwork') return { lead: 1.6, step: 0.35, ask: 1.6 + count * 0.35 + 0.5 };
    return { lead: 0, step: 0, ask: 2.2 };
  };

  // Нижній край таблички воріт над дорогою (світові одиниці): машина проїжджає ПІД нею.
  events.SIGN_BOTTOM = 420;

  // Стільки воріт, скільки завдань у місії, і посередині одна зупинка.
  events.plan = function (trackLength, gates, stop) {
    const n = gates + 1, mid = Math.ceil(gates / 2), evs = [];
    for (let i = 0; i < n; i++) {
      const z = Math.round((FIRST + (LAST - FIRST) * i / (n - 1)) * trackLength);
      evs.push({ type: i === mid ? stop : 'gate', z: z, task: null, done: false });
    }
    return evs;
  };

  const APPROACH = events.APPROACH = 34 * road.SEG_LEN; // звідси трохи пригальмовуємо й читаємо таблички
  // Подію не має ховати пагорб: шукаємо поруч місце, видне здалеку.
  events.clearSpot = function (segments, ev) {
    const gate = ev.type === 'gate', from = gate ? APPROACH : road.STOP_GAP;
    for (let d = 0; d <= 24; d++) {
      for (let s = 1; s >= -1; s -= 2) {
        const z = ev.z + s * d * road.SEG_LEN;
        let clear = z - from - road.CAR_DZ > 0;
        for (let far = from; clear && far > 5 * road.SEG_LEN; far -= 4 * road.SEG_LEN) { // увесь під'їзд, а не лише здалеку
          clear = road.sightClear(segments, z - far - road.CAR_DZ, z, gate ? events.SIGN_BOTTOM : 0);
        }
        if (clear) return z;
      }
    }
    return ev.z;
  };

  events.gateChoice = function (laneXs, playerX) {
    let best = 0;
    for (let i = 1; i < laneXs.length; i++) {
      if (Math.abs(playerX - laneXs[i]) < Math.abs(playerX - laneXs[best])) best = i;
    }
    return best;
  };

  const READABLE = /^[\dА-ЯҐЄІЇ]/; // відповідь — літера чи число, а не картинка
  const PRAISES = events.PRAISES = ['Молодець!', 'Супер!', 'Чудово!', 'Так тримати!', 'Вау, правильно!', 'Оце швидкість!', 'Ти справжній гонщик!'];
  // Після хибної таблички їдемо далі без докору, щоразу з іншою фразою.
  const ONWARD = events.ONWARD = ['Їдемо далі!', 'Поїхали!', 'Повний вперед!'];
  const GENTLE = events.GENTLE = ['Ой, спробуй ще!', 'Майже! Спробуй ще раз!'];

  events.createController = function (r, progress, ui, rng) {
    rng = rng || Math.random;
    const mission = learning.makeMission(progress, rng);
    const ctrl = { events: events.plan(r.length, mission.tasks.length, events.STOPS[learning.turn(progress) % events.STOPS.length]), active: null, mission: mission, charge: 0 };
    ctrl.events.forEach(function (ev) { ev.z = events.clearSpot(r.segments, ev); });
    if (r.world) { // сюрпризи траси — після других і після останніх воріт
      const gates = ctrl.events.filter(function (ev) { return ev.type === 'gate'; });
      r.world.at = [gates[1], gates[gates.length - 1]].map(function (ev) { return ev.z + 5 * road.SEG_LEN; });
    }
    let missed = 0;
    let barIn = 0; // за скільки секунд показати наступне завдання замість розв'язаного
    function showBar() {
      barIn = 0;
      if (ui.showMission) ui.showMission(learning.missionBar(mission, mission.tasks[mission.i]));
    }

    // Перед стартом кажемо, що складаємо.
    ctrl.announce = function (queue) {
      if (mission.kind === 'word') {
        audio.speak('Склади слово!', queue);
        audio.speak(learning.wordKey(mission.word), true);
      }
    };

    // Турбо: кожна правильна відповідь заряджає одну ракету, а коли її пустити — вирішує водій.
    ctrl.turbo = function () {
      if (!ctrl.charge || r.state !== 'running' || (r.boostT || 0) > 0.2) return false;
      ctrl.charge--;
      if (r.boost) r.boost(2.4);
      audio.sfx('turbo');
      if (r.power === 'siren' && audio.scene) audio.scene('siren', 2.4);
      audio.speak('Турбо!');
      if (ui.updateHUD) ui.updateHUD({ stars: progress.stars, turbo: ctrl.charge });
      return true;
    };
    function reward() {
      learning.awardStar(progress);
      ctrl.charge = Math.min(3, ctrl.charge + 1);
      ui.updateHUD({ stars: progress.stars, turbo: ctrl.charge });
    }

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
    if (r.addRamp) toys.place(r, ctrl.events, rng, learning.turn(progress));
    // Обгін — зірочка; вголос хвалимо нечасто й не тоді, коли треба читати таблички.
    let clock = 0, cheered = -20;
    function cheer(text) {
      if (clock - cheered < 14 || r.speedCap < 1 || (audio.isSpeaking && audio.isSpeaking())) return;
      cheered = clock;
      audio.speak(text);
    }
    function bonus() { learning.awardStar(progress); ui.updateHUD({ stars: progress.stars }); }
    r.onPass = function () { bonus(); audio.sfx('pass'); cheer('Обігнали!'); };
    r.onSmash = bonus;
    r.onMega = function () { cheer('Стрибок!'); };
    r.onPatch = function (style) { if (style === 'puddle') cheer('Ой, калюжа!'); };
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
      ev.task = mission.tasks[mission.i];
      ev.laneXs = ev.task.options.length === 2 ? [-0.45, 0.45] : [-0.55, 0, 0.55];
      ev.seg = road.findSegment(r.segments, ev.z);
      ev.signs = ev.task.options.map(function (o, i) {
        return { type: 'sign', key: String(o.text), offset: ev.laneXs[i], width: ev.laneXs.length === 2 ? 0.8 : 0.5, state: '' };
      });
      ev.signs.forEach(function (s) { ev.seg.sprites.push(s); });
      showBar();
      if (ev.task.say) audio.speak(ev.task.say, true); // після похвали за попереднє завдання, не перебиваючи її
      if (ev.task.then) audio.speak(ev.task.then, true); // слово, про яке питаємо
    }

    function rightText(ev) {
      return String(learning.rightOf(ev.task));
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
      if (!root.stats || !READABLE.test(rightText(ev))) return;
      const math = ev.task.skill === 'math';
      root.stats.answer(math ? 'math' : ev.task.skill === 'letters' ? 'letter' : 'number',
        math ? ev.task.prompt.replace(' = ?', '').replace(' + ? = ', ' + ' + rightText(ev) + ' = ') : rightText(ev), correct);
    }

    function passGate(ev) {
      ev.done = true;
      r.speedCap = 1;
      const idx = events.gateChoice(ev.laneXs, r.playerX);
      const correct = ev.task.options[idx].correct;
      ev.signs.forEach(function (s, i) { s.state = ev.task.options[i].correct ? 'good' : 'bad'; });
      learning.applyAnswer(progress, ev.task.skill, correct);
      note(ev, correct);
      const right = rightText(ev), voiced = READABLE.test(right) && !/^\d\d/.test(right) || audio.has(right + '!');
      const slot = ev.task.slot;
      if (slot !== undefined) mission.slots[slot] = right;
      mission.i++;
      const whole = !mission.tasks[mission.i];
      const word = whole && mission.word || ev.task.word;
      if (whole && mission.word && root.stats && root.stats.word) root.stats.word(mission.word[0]);
      if (correct) {
        audio.sfx('ding');
        reward();
        if (r.boost) r.boost(0.8);
        if (voiced) audio.speak(/\d/.test(right) ? right + '!' : right);
        else audio.speak(praise());
      } else {
        // Велика підказка лише тут: правильна відповідь і так стає у смужку місії.
        if (ui.showToast) ui.showToast(right, false);
        audio.sfx('wrong');
        const name = ev.task.kind === 'letter' ? 'буква' : (right.length > 1 ? 'число' : 'цифра');
        if (voiced) audio.speak(utils.fmt('Це {word} {x}.', { word: name, x: right }));
        audio.speak(ONWARD[missed++ % ONWARD.length], voiced);
      }
      if (word) audio.speak(learning.wordKey(word), true);
      if (whole) {
        r.confetti();
        if (mission.kind === 'steps') audio.speak('Усі цифри на місці!', true);
        else if (correct) audio.speak(praise(), true);
      }
      // Розв'язане лишається на видноті ще мить, далі — наступне.
      if (ui.showMission) {
        const bar = learning.missionBar(mission, ev.task);
        bar.text = bar.text.replace(/[?_]/, right);
        bar.now = whole || slot === undefined ? -1 : mission.tasks[mission.i].slot;
        bar.pop = slot;
        bar.done = whole || slot === undefined;
        ui.showMission(bar);
      }
      barIn = whole ? 2.6 : slot === undefined ? 1.4 : 0;
    }

    function startStop(ev) {
      ev.done = true;
      ctrl.active = ev;
      r.speedCap = 1;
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
      if (ev.type === 'police') scene.text = '?'; // відповідь поліцейський покаже потім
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
        return; // вагони дитина рахує сама; разом — лише коли довго мовчить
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
        reward();
        ui.markCorrect(idx);
        if (ev.type === 'police') ev.scene.text = rightText(ev);
        audio.speak(ev.task.word ? learning.wordKey(ev.task.word) : praise());
        ui.hideTask();
        showBar();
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
      clock += dt || 0;
      if (barIn > 0 && (barIn -= dt || 0) <= 0) showBar();
      const ahead = 100 * road.SEG_LEN;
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
            r.speedCap = carZ >= ev.z - APPROACH ? 0.7 : 1; // пригальмовуємо, щоб дитина встигла подумати й повернути
            highlightGate(ev);
            // Табличка вже велика перед очима — банер більше не потрібен і лише закриває її.
            if (!ev.close && carZ >= ev.z - 2600) { ev.close = true; if (ui.fadePrompt) ui.fadePrompt(); }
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
