(function (root) {
  'use strict';
  const screens = {};

  let ui = null;

  // Що говорять екрани (записи голосу робить tools/voice).
  const SAY = screens.SAY = {
    menu: 'Привіт, гонщику! Натискай грати!',
    win: 'Перемога! Ти справжній чемпіон!',
    sticker: 'Нова наліпка!',
    album: 'Твої наліпки!',
    albumEmpty: 'Проїдь гонку і отримаєш наліпку!',
    locked: 'Цю наліпку ще треба виграти!',
    who: 'Хто сьогодні гонщик?',
    car: 'Обери машинку!',
    track: 'Куди поїдемо?'
  };
  let cb = {};
  let current = null;
  let hud = null;
  let hudCar = null;
  let hudTurbo = null;
  let taskEl = null;
  let taskButtons = [];

  function el(tag, className, text) {
    const e = document.createElement(tag);
    if (className) e.className = className;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  // Кутова кнопка звуку — використовується на всіх екранах, щоб перемикач
  // 🔊/🔇 завжди був доступний (вимога специфікації).
  function buildMuteButton(className) {
    // Три стани по колу: 🔊 усе → 🔉 без музики → 🔇 тиша.
    function icon() { return root.audio.isMuted() ? '🔇' : root.audio.isMusicOn() ? '🔊' : '🔉'; }
    const mute = el('button', className || 'btn btn-corner btn-mute', icon());
    mute.addEventListener('click', function () {
      if (cb.onMuteToggle) cb.onMuteToggle();
      mute.textContent = icon();
    });
    return mute;
  }

  // Вихід із гонки — лише довгим натиском, щоб випадковий дотик її не обривав.
  // Поки тримаєш, кнопку обводить коло; короткий дотик показує підказку для дорослих.
  const HOLD_MS = 800;
  function buildHoldButton(text, onHold) {
    const b = el('button', 'btn btn-corner btn-home btn-hold', text);
    b.title = 'Потримай, щоб вийти';
    const tip = el('span', 'hold-tip', 'Потримай');
    b.appendChild(tip);
    let timer = null;
    function start(e) {
      if (e.type === 'keydown' && ((e.code !== 'Enter' && e.code !== 'Space') || e.repeat)) return;
      if (timer !== null) return;
      b.classList.remove('tip');
      b.classList.add('holding');
      timer = setTimeout(function () { timer = null; b.classList.remove('holding'); onHold(); }, HOLD_MS);
    }
    function stop() {
      if (timer === null) return;
      clearTimeout(timer);
      timer = null;
      b.classList.remove('holding');
      void b.offsetWidth;
      b.classList.add('tip');
    }
    b.addEventListener('pointerdown', start);
    b.addEventListener('keydown', start);
    ['pointerup', 'pointerleave', 'pointercancel', 'keyup', 'blur'].forEach(function (n) { b.addEventListener(n, stop); });
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    return b;
  }

  // Спільний декор екранів: сонце, хмаринки та смуга дороги з машинками унизу.
  // Все декоративне — pointer-events:none, щоб не перехоплювати кліки по кнопках.
  function decorScreen(s) {
    const sky = el('div', 'scene-sky');
    sky.appendChild(el('div', 'scene-sun', '☀️'));
    sky.appendChild(el('div', 'scene-cloud scene-cloud-1', '☁️'));
    sky.appendChild(el('div', 'scene-cloud scene-cloud-2', '☁️'));
    sky.appendChild(el('div', 'scene-cloud scene-cloud-3', '☁️'));
    s.appendChild(sky);

    const road = el('div', 'scene-road');
    const dash = el('div', 'scene-dash');
    road.appendChild(dash);
    const cars = el('div', 'scene-cars');
    ['🏎️', '🚙', '🚗', '🚕', '🚓'].forEach(function (c, i) {
      const car = el('div', 'scene-car scene-car-' + i, c);
      cars.appendChild(car);
    });
    road.appendChild(cars);
    s.appendChild(road);
  }

  screens.init = function (callbacks) {
    cb = callbacks || {};
    ui = document.getElementById('ui');
  };

  screens.show = function (name, data) {
    screens.hide();
    let scr = null;
    if (name === 'menu') scr = buildMenu(data || {});
    else if (name === 'player') scr = buildPlayer();
    else if (name === 'car') scr = buildCar(data || {});
    else if (name === 'track') scr = buildTrack(data || {});
    else if (name === 'album') scr = buildAlbum(data || {});
    else if (name === 'finish') scr = buildFinish(data || {});
    else if (name === 'bonus') {
      scr = root.bonus.build(data.plan, data.car, data.onDone);
      const cv = el('canvas', 'bonus-scene'); // та сама траса й машина, якою приїхали
      cv.width = window.innerWidth; cv.height = window.innerHeight;
      // Коли миємо, машина стоїть великою посередині, тож на дорозі її немає.
      drawTrackPicture(cv, data.track, { car: data.car, driver: data.driver, hidden: data.plan.kind === 'wash' });
      scr.insertBefore(cv, scr.firstChild);
      scr.appendChild(buildMuteButton());
    }
    if (!scr) return;
    current = scr;
    ui.appendChild(scr);
  };

  screens.hide = function () {
    if (current && current.parentNode) current.parentNode.removeChild(current);
    current = null;
  };

  // --- HUD ---

  screens.showHUD = function () {
    if (hud) return;
    hud = el('div', 'hud');
    const mute = buildMuteButton();
    const home = buildHoldButton('🏠', function () {
      root.audio.sfx('click');
      if (cb.onHome) cb.onHome();
    });
    // Смужка шляху: машинка їде до прапорця — видно, скільки лишилось до фінішу.
    const track = el('div', 'hud-track');
    hudCar = el('div', 'hud-track-car', '🏎️');
    track.appendChild(hudCar);
    track.appendChild(el('div', 'hud-track-flag', '🏁'));
    hud.appendChild(track);
    hudTurbo = el('button', 'btn hud-turbo', '🚀');
    hudTurbo.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (cb.onTurbo) cb.onTurbo();
    });
    hudTurbo.disabled = true;
    hud.appendChild(hudTurbo);
    hud.appendChild(mute);
    hud.appendChild(home);
    ui.appendChild(hud);
  };

  screens.updateHUD = function (data) {
    if (hudTurbo && data && typeof data.turbo === 'number') {
      hudTurbo.disabled = !data.turbo;
      hudTurbo.setAttribute('data-n', data.turbo || '');
    }
    if (hudCar && data && typeof data.distance === 'number') {
      hudCar.style.left = (Math.max(0, Math.min(1, data.distance)) * 100).toFixed(1) + '%';
    }
  };

  // Смужка місії: картинка й клітинки слова чи ряду чисел, або приклад.
  screens.showMission = function (bar) {
    screens.hidePrompt();
    if (!bar || (!bar.slots && !bar.text)) return;
    promptEl = el('div', 'hud-prompt hud-mission' + (bar.done ? ' done' : ''));
    if (bar.pic) promptEl.appendChild(el('span', 'hud-mission-pic', bar.pic));
    if (bar.items) { // лічити зручно п'ятірками
      const box = el('span', 'hud-items');
      for (let i = 0; i < bar.items.n; i++) box.appendChild(el('span', '', bar.items.emoji));
      promptEl.appendChild(box);
    }
    if (bar.text) promptEl.appendChild(el('span', 'hud-mission-text', bar.text));
    (bar.slots || []).forEach(function (v, i) {
      const pale = !v && bar.ghost ? bar.ghost[i] : '';
      promptEl.appendChild(el('span', 'hud-slot' + (v ? ' full' : i === bar.now ? ' now' : '') + (pale ? ' ghost' : '') + (i === bar.pop ? ' pop' : ''),
        v || pale || (i === bar.now ? '?' : '')));
    });
    ui.appendChild(promptEl);
  };

  // Велика картка перед стартом: що складаємо чи рахуємо в цій гонці.
  let goalEl = null;
  screens.showGoal = function (goal, level, power) {
    screens.hideGoal();
    goalEl = el('div', 'hud-goal');
    goalEl.appendChild(el('div', 'hud-goal-title', level + ' · ' + goal.title));
    const row = el('div', 'hud-goal-row');
    if (goal.pic) row.appendChild(el('span', 'hud-goal-pic', goal.pic));
    row.appendChild(el('span', 'hud-goal-text', goal.text));
    goalEl.appendChild(row);
    if (power) goalEl.appendChild(el('div', 'hud-goal-power', power.icon + ' ' + power.text));
    ui.appendChild(goalEl);
  };
  screens.hideGoal = function () {
    if (goalEl && goalEl.parentNode) goalEl.parentNode.removeChild(goalEl);
    goalEl = null;
  };

  screens.hideHUD = function () {
    if (hud && hud.parentNode) hud.parentNode.removeChild(hud);
    hud = null;
    hudCar = null;
    hudTurbo = null;
  };

  // --- Оверлей завдань (сюжетні зупинки) ---

  function emojiRow(emoji, count) {
    const row = el('span', 'task-emoji-row');
    for (let i = 0; i < count; i++) {
      if (emoji === '🚧' || emoji === '🚃') { // ті самі конуси й вагончики, що й на дорозі
        const cv = document.createElement('canvas');
        cv.className = 'task-emoji';
        cv.width = 72; cv.height = 72;
        if (emoji === '🚧') root.sprites.drawCone(cv.getContext('2d'), 36, 70, 56);
        else root.sprites.drawWagon(cv.getContext('2d'), 0, 62, 72, i);
        row.appendChild(cv);
      } else {
        row.appendChild(el('span', 'task-emoji', emoji));
      }
    }
    return row;
  }

  function buildVisual(v) {
    const wrap = el('div', 'task-visual');
    wrap.appendChild(emojiRow(v.emoji, v.count));
    if (v.emoji2) {
      wrap.appendChild(el('span', 'task-plus', '+'));
      wrap.appendChild(emojiRow(v.emoji2, v.count2));
    }
    return wrap;
  }

  screens.showTask = function (task, onAnswer) {
    screens.hideTask();
    taskEl = el('div', 'task task-' + task.kind);
    const box = el('div', 'task-box');
    box.appendChild(el('div', 'task-prompt', task.prompt));
    if (task.visual && !task.onScene) box.appendChild(buildVisual(task.visual));
    const row = el('div', 'task-options');
    taskButtons = [];
    task.options.forEach(function (opt, i) {
      const b = el('button', 'btn task-option', String(opt.text));
      b.addEventListener('click', function () { onAnswer(i); });
      taskButtons.push(b);
      row.appendChild(b);
    });
    box.appendChild(row);
    taskEl.appendChild(box);
    ui.appendChild(taskEl);
    if (task.say || task.prompt) root.audio.speak(task.say || task.prompt);
  };

  // --- Банер підказки воріт (питання поверх гонки) ---
  let promptEl = null;

  // target — шукана буква/цифра: показуємо її такою ж табличкою, як над дорогою.
  screens.showPrompt = function (text, target) {
    screens.hidePrompt();
    promptEl = el('div', 'hud-prompt');
    if (target) {
      promptEl.appendChild(el('span', 'hud-prompt-text', text.replace(' ' + target + '!', '')));
      promptEl.appendChild(el('span', 'hud-prompt-sign', target));
    } else {
      promptEl.textContent = text;
    }
    ui.appendChild(promptEl);
  };

  // Велика буква/цифра на мить після воріт: ✅ або «ось вона була».
  let toastEl = null;

  screens.showToast = function (text, good) {
    screens.hideToast();
    toastEl = el('div', 'hud-toast ' + (good ? 'good' : 'bad'), text);
    toastEl.appendChild(el('span', 'hud-toast-mark', good ? '⭐' : '👀'));
    const mine = toastEl;
    mine.addEventListener('animationend', function (e) {
      if (e.target === mine && toastEl === mine) screens.hideToast();
    });
    ui.appendChild(mine);
  };

  screens.hideToast = function () {
    if (toastEl && toastEl.parentNode) toastEl.parentNode.removeChild(toastEl);
    toastEl = null;
  };

  // Відлік «3, 2, 1, Руш!» перед стартом. null — прибрати.
  let countEl = null;

  screens.showCount = function (text, hint) {
    if (countEl && countEl.parentNode) countEl.parentNode.removeChild(countEl);
    countEl = null;
    if (text === null) return;
    countEl = el('div', 'hud-count');
    countEl.appendChild(el('div', 'hud-count-num', text));
    if (hint) {
      const h = el('div', 'hud-hint');
      h.appendChild(el('span', 'hud-hint-hand', '👆'));
      h.appendChild(el('span', '', hint));
      countEl.appendChild(h);
    }
    ui.appendChild(countEl);
  };

  screens.fadePrompt = function () {
    if (promptEl) promptEl.classList.add('faded');
  };

  screens.hidePrompt = function () {
    if (promptEl && promptEl.parentNode) promptEl.parentNode.removeChild(promptEl);
    promptEl = null;
  };

  screens.markWrong = function (index) {
    const b = taskButtons[index];
    if (!b) return;
    b.classList.remove('shake');
    void b.offsetWidth;
    b.classList.add('shake');
  };

  // Підстрибує той вагончик у картці, який гра зараз рахує вголос.
  screens.countVisual = function (index) {
    const items = taskEl ? taskEl.querySelectorAll('.task-emoji') : [];
    if (!items[index]) return;
    items[index].classList.remove('hop');
    void items[index].offsetWidth;
    items[index].classList.add('hop');
  };

  screens.markCorrect = function (index) {
    const b = taskButtons[index];
    if (b) b.classList.add('pulse');
  };

  screens.hideTask = function () {
    if (taskEl && taskEl.parentNode) taskEl.parentNode.removeChild(taskEl);
    taskEl = null;
    taskButtons = [];
  };

  // --- Білдери екранів (кроки 5–7) ---

  // next — {track, level}: гонки вже були, тож «ГРАТИ» одразу пускає наступний рівень.
  // Машина під назвою під'їжджає, блимає вогниками, а від дотику сигналить і підстрибує.
  const ARRIVE = 1.1;
  function buildMenuCar(data) {
    const cv = el('canvas', 'menu-car'), ctx = cv.getContext('2d');
    const car = data.car || root.sprites.CAR_TYPES[0], driver = data.driver || root.sprites.CHARACTERS[0];
    cv.width = 720; cv.height = 340;
    let start = null, hop = null, tapped = false;
    cv.addEventListener('click', function () {
      root.audio.init();
      root.audio.sfx('honk');
      tapped = true;
    });
    function frame(ts) {
      if (!cv.isConnected) return;
      if (start === null) start = ts;
      if (tapped) { hop = ts; tapped = false; }
      const t = (ts - start) / 1000, k = Math.min(1, t / ARRIVE), away = Math.pow(1 - k, 3);
      const jump = hop === null ? 1 : Math.min(1, (ts - hop) / 600);
      const beat = (t - ARRIVE) % 4; // двічі блимнула — і пауза
      const lights = k === 1 && (beat < 0.22 || (beat > 0.4 && beat < 0.62)) || jump < 1;
      ctx.clearRect(0, 0, cv.width, cv.height);
      root.sprites.drawCar(ctx, 360 + away * 620, 316 + Math.sin(t * 9) * 1.5, car.shape === 'moto' ? 190 : 290, car, {
        driver: driver, t: t, brake: lights, view: k < 1 ? -0.95 : -0.7 + Math.sin((t - ARRIVE) * 0.9) * 0.18, lift: Math.sin(jump * Math.PI) * 50
      });
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    return cv;
  }

  function buildMenu(data) {
    const s = el('div', 'screen screen-menu');
    decorScreen(s);
    s.appendChild(buildMuteButton());
    const hero = el('div', 'menu-hero');
    hero.appendChild(el('h1', 'title title-bounce', 'Ромчик-Гонщик'));
    hero.appendChild(buildMenuCar(data));
    const play = el('button', 'btn btn-big', 'ГРАТИ ▶');
    play.addEventListener('click', function () {
      root.audio.sfx('click');
      if (cb.onPlay) cb.onPlay();
    });
    hero.appendChild(play);
    const row = el('div', 'menu-row');
    if (data.next) {
      hero.appendChild(el('div', 'menu-next', data.next.track.emoji + ' Рівень ' + data.next.level));
      const pick = el('button', 'btn btn-small', '🏎️ Вибрати');
      pick.setAttribute('aria-label', 'Вибрати гонщика, машинку й трасу');
      pick.addEventListener('click', function () {
        root.audio.sfx('click');
        if (cb.onChoose) cb.onChoose();
      });
      row.appendChild(pick);
    }
    const album = el('button', 'btn btn-small', '📒 Наліпки');
    album.addEventListener('click', function () {
      root.audio.sfx('click');
      if (cb.onAlbum) cb.onAlbum();
    });
    row.appendChild(album);
    hero.appendChild(row);
    s.appendChild(hero);
    root.audio.speak(SAY.menu);
    return s;
  }

  const PICK_MS = 450; // стільки видно, що саме вибрано
  // isLocked — картку ще не виграно: її видно силуетом, вибрати не можна.
  function buildCardScreen(titleText, items, renderCard, speakFor, onDone, isLocked, queue) {
    const s = el('div', 'screen screen-cards');
    decorScreen(s);
    s.appendChild(buildMuteButton());
    const hero = el('div', 'menu-hero');
    hero.appendChild(el('h2', 'title', titleText));
    const grid = el('div', 'cards cards-' + items.length);
    let picked = null; // дотик до картинки одразу веде далі, окремої кнопки немає
    items.forEach(function (item, i) {
      const card = el('button', 'card');
      card.style.animationDelay = i * 45 + 'ms'; // картки вистрибують одна за одною
      renderCard(card, item);
      const locked = !!isLocked && isLocked(item);
      if (locked) card.classList.add('card-locked');
      card.addEventListener('click', function () {
        if (picked) return;
        if (locked) {
          card.classList.remove('shake');
          void card.offsetWidth;
          card.classList.add('shake');
          root.audio.sfx('pop');
          return;
        }
        picked = item;
        card.classList.add('selected');
        root.audio.sfx('pop');
        root.audio.sfx(item.shape ? 'honk' : 'ding'); // машина озивається гудком
        root.audio.speak(speakFor(item));
        setTimeout(function () { if (s.isConnected) onDone(item); }, PICK_MS);
      });
      grid.appendChild(card);
    });
    hero.appendChild(grid);
    s.appendChild(hero);
    root.audio.speak(titleText, queue); // назву вибраного договорюємо
    return s;
  }

  function buildPlayer() {
    return buildCardScreen(SAY.who, root.sprites.CHARACTERS,
      function (card, ch) {
        const cv = document.createElement('canvas');
        cv.width = 240; cv.height = 240;
        root.sprites.drawCharacter(cv.getContext('2d'), 120, 10, 220, ch);
        card.appendChild(cv);
        card.appendChild(el('div', 'card-label', ch.name));
      },
      function (ch) { return ch.hello; },
      function (ch) { if (cb.onPlayerPicked) cb.onPlayerPicked(ch); });
  }

  function buildCar(data) {
    const have = data.cars || [];
    const gifts = root.sprites.GIFT_CARS;
    function locked(car) { return gifts.indexOf(car) >= 0 && have.indexOf(car.id) < 0; }
    return buildCardScreen(SAY.car, root.sprites.CAR_TYPES.concat(gifts),
      function (card, car) {
        const cv = document.createElement('canvas');
        cv.width = 300; cv.height = 215;
        const ctx = cv.getContext('2d');
        const gift = gifts.indexOf(car) >= 0;
        // Звичайні машини — в повороті, подаровані вищі, тож показуємо їх збоку й менші.
        if (gift) root.sprites.drawCar(ctx, 156, 203, 150, car, { view: -0.75 });
        else root.sprites.drawCar(ctx, 156, 194, 205, car, { steer: -0.85 }); // у три чверті
        if (locked(car)) {
          ctx.globalCompositeOperation = 'source-atop';
          ctx.fillStyle = '#90A4AE';
          ctx.fillRect(0, 0, cv.width, cv.height);
        }
        card.appendChild(cv);
        card.appendChild(el('div', 'card-label', locked(car) ? '🎁' : car.label));
        card.appendChild(el('div', 'card-power', root.race.POWERS[root.race.powerOf(car)].icon));
        if (locked(car)) card.setAttribute('aria-label', 'Цю машину ще треба виграти');
      },
      function (car) { return car.say || car.label; },
      function (car) { if (cb.onCarPicked) cb.onCarPicked(car); }, locked, !!data.queue);
  }

  // Картинка траси — справжній кадр гонки: дорога, узбіччя й машинка саме такі, як будуть.
  // Випадковість щоразу та сама, тож картка завжди показує той самий гарний краєвид.
  function drawTrackPicture(canvas, tr, who) {
    let seed = tr.shot ? tr.shot[1] : 7;
    const r = root.race.create({
      canvas: canvas, trackDef: tr, playerChar: who ? who.driver : root.sprites.CHARACTERS[0], carDef: who ? who.car : root.sprites.CAR_TYPES[0],
      rng: function () { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }
    });
    r.hidden = !!who && who.hidden;
    r.playerZ = (tr.shot ? tr.shot[0] : 30) * root.road.SEG_LEN;
    r.draw();
  }

  function buildTrack(data) {
    return buildCardScreen(SAY.track, root.tracks.TRACKS,
      function (card, tr) {
        card.classList.add('card-track');
        const cv = document.createElement('canvas');
        cv.width = 480; cv.height = 330;
        drawTrackPicture(cv, tr);
        card.appendChild(cv);
        card.appendChild(el('div', 'card-label', tr.emoji + ' ' + tr.name));
      },
      function (tr) { return tr.name; },
      function (tr) { if (cb.onTrackPicked) cb.onTrackPicked(tr); }, null, !!data.queue);
  }

  // Альбом: зібрані наліпки кольорові, решта — сірі силуети «ще попереду».
  function buildAlbum(data) {
    const have = data.stickers || [];
    const all = root.learning.STICKERS;
    const s = el('div', 'screen screen-album');
    s.appendChild(buildMuteButton());
    const home = el('button', 'btn btn-corner btn-home', '🏠');
    home.addEventListener('click', function () {
      root.audio.sfx('click');
      if (cb.onHome) cb.onHome();
    });
    s.appendChild(home);
    const count = all.filter(function (st) { return have.indexOf(st.id) >= 0; }).length;
    s.appendChild(el('h2', 'title', '📒 ' + count + ' з ' + all.length));
    const grid = el('div', 'album-grid');
    all.forEach(function (st) {
      const got = have.indexOf(st.id) >= 0;
      const b = el('button', 'album-cell' + (got ? '' : ' album-missing'), st.emoji);
      b.setAttribute('aria-label', got ? st.label : 'Ще не зібрана наліпка');
      b.addEventListener('click', function () {
        root.audio.sfx('pop');
        root.audio.speak(got ? st.label : SAY.locked);
      });
      grid.appendChild(b);
    });
    s.appendChild(grid);
    root.audio.speak(count ? SAY.album : SAY.albumEmpty);
    return s;
  }

  // Подарунок: коробка чекає на дотик (або відкривається сама), і з неї виїжджає машина.
  const GIFT_WAIT = 3500;
  const GIFT_DRIVE = 1.1; // с, скільки машина виїжджає; далі крутиться, показуючи себе
  function buildGift(car, onOpened) {
    const box = el('button', 'gift', '🎁');
    box.setAttribute('aria-label', 'Відкрити подарунок');
    let opened = false;
    function open() {
      if (opened || !box.isConnected) return;
      opened = true;
      root.audio.sfx('gift');
      root.audio.speak(car.say || car.label, true);
      box.textContent = '';
      box.classList.add('open');
      const cv = document.createElement('canvas');
      cv.width = 520; cv.height = 400;
      box.appendChild(cv);
      const power = root.race.POWERS[root.race.powerOf(car)];
      box.appendChild(el('div', 'gift-name', car.label));
      box.appendChild(el('div', 'gift-power', power.icon + ' ' + power.text));
      const ctx = cv.getContext('2d');
      let start = null;
      const big = car.shape === 'moto'; // мотоцикл вузький, тож малюємо його більшим
      function frame(ts) {
        if (!box.isConnected) return;
        if (start === null) start = ts;
        const t = (ts - start) / 1000;
        const k = Math.min(1, t / GIFT_DRIVE);
        const out = 1 - Math.pow(1 - k, 3);
        ctx.clearRect(0, 0, cv.width, cv.height);
        ctx.save();
        ctx.translate(cv.width / 2, cv.height * 0.42);
        ctx.rotate(t * 0.4);
        for (let i = 0; i < 12; i++) { // промені за машиною
          ctx.rotate(Math.PI / 6);
          ctx.fillStyle = 'rgba(255,241,118,0.4)';
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-20, -166); ctx.lineTo(20, -166); ctx.fill();
        }
        ctx.restore();
        const hop = Math.sin(Math.min(1, t / GIFT_DRIVE) * Math.PI) * 60;
        root.sprites.drawCar(ctx, cv.width / 2, (big ? 385 : 350) - hop, (big ? 110 : 90) + (big ? 175 : 150) * out, car, {
          view: k < 1 ? -0.8 : Math.sin((t - GIFT_DRIVE) * 1.3 - 1.05) * 0.85, t: t
        });
        requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
      setTimeout(onOpened, GIFT_DRIVE * 1000);
    }
    box.addEventListener('click', open);
    setTimeout(open, GIFT_WAIT);
    return box;
  }

  function buildFinish(data) {
    const s = el('div', 'screen screen-finish');
    s.appendChild(buildMuteButton());
    const conf = el('div', 'confetti');
    const colors = ['#E53935', '#FDD835', '#43A047', '#1E88E5', '#8E24AA', '#FF9800'];
    for (let i = 0; i < 40; i++) {
      const p = el('div', 'confetti-piece');
      p.style.left = (Math.random() * 100) + '%';
      p.style.background = colors[i % colors.length];
      p.style.animationDelay = (Math.random() * 2) + 's';
      p.style.animationDuration = (2.5 + Math.random() * 2) + 's';
      conf.appendChild(p);
    }
    s.appendChild(conf);
    s.appendChild(el('h2', 'title', '🏆 Перемога!'));
    const got = el('div', 'finish-got');
    got.appendChild(el('div', 'finish-stars', '⭐ ' + (data.stars || 0)));
    if (data.word) got.appendChild(el('div', 'finish-word', data.word[1] + ' ' + data.word[0]));
    root.audio.speak(SAY.win);
    if (data.sticker) {
      const st = el('div', 'sticker');
      st.appendChild(el('span', 'sticker-emoji', data.sticker.emoji));
      st.appendChild(el('span', 'sticker-label', SAY.sticker));
      got.appendChild(st);
      root.audio.speak(SAY.sticker, true);
      root.audio.speak(data.sticker.label, true);
    }
    s.appendChild(got);
    // У коробці — машина для наступного рівня. Кнопки з'являться, коли вона виїде.
    const row = el('div', 'btn-row waiting');
    s.appendChild(buildGift(data.car, function () { row.classList.remove('waiting'); }));
    const go = el('button', 'btn btn-go');
    const next = document.createElement('canvas'); // куди поїдемо далі
    next.className = 'go-picture';
    next.width = 240; next.height = 150;
    drawTrackPicture(next, data.track);
    go.appendChild(next);
    go.appendChild(el('span', '', data.track.emoji + ' Рівень ' + data.level + ' ▶'));
    go.addEventListener('click', function () {
      root.audio.sfx('click');
      if (cb.onNextLevel) cb.onNextLevel(data.track);
    });
    const other = el('button', 'btn', 'Інша траса');
    other.addEventListener('click', function () {
      root.audio.sfx('click');
      if (cb.onOtherTrack) cb.onOtherTrack();
    });
    row.appendChild(go);
    row.appendChild(other);
    s.appendChild(row);
    return s;
  }

  root.screens = screens;
  if (typeof module !== 'undefined' && module.exports) module.exports = screens;
})(typeof window !== 'undefined' ? (window.RG = window.RG || {}) : {});
