(function (root) {
  'use strict';
  const main = {};

  const utils = root.utils;
  const learning = root.learning;
  const audio = root.audio;
  const sprites = root.sprites;
  const race = root.race;
  const events = root.events;
  const screens = root.screens;

  const PROGRESS_KEY = 'rg2_progress';
  const OLD_KEY = 'rg_progress'; // попередня версія у v1/: звідти беремо лише виграні машини
  const LAST_KEY = 'rg2_last';     // хто, на чому й де поїде далі
  const MUTED_KEY = 'rg_muted';
  const MUSIC_KEY = 'rg_music';

  let canvas = null;
  let progress = null;
  const chosen = { charDef: null, carDef: null, trackDef: null };
  let r = null;
  let ctrl = null;
  let steerId = null; // який палець кермує; другий палець чи долоня кермо не збивають
  let skyId = null;   // палець, що торкнувся сюрпризу в небі: він кермує, лише коли затримався
  let skyTimer = null;
  const keys = { left: false, right: false };
  let lastTime = 0;
  let finishTimer = null;
  let countdown = 0;       // секунд до старту
  let countShown = '';
  let introOn = false;     // над трасою летить дрон, двигун ще мовчить
  let menuOpen = false;    // у меню безпечно перезавантажитись на нову версію
  let updateReady = false;

  function storageGet(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }

  function storageSet(key, value) {
    try { localStorage.setItem(key, value); } catch (e) { /* приватний режим — граємо без збереження */ }
  }

  function saveProgress() {
    learning.merge(progress, storageGet(PROGRESS_KEY));
    storageSet(PROGRESS_KEY, learning.serialize(progress));
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    canvas.style.width = window.innerWidth + 'px';
    canvas.style.height = window.innerHeight + 'px';
  }

  function drawBackdrop() {
    const ctx = canvas.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, canvas.height);
    g.addColorStop(0, '#4FC3F7');
    g.addColorStop(1, '#B3E5FC');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  const ui = {
    showTask: function (task, onAnswer) {
      screens.showTask(task, function (index) {
        onAnswer(index);
        saveProgress();
      });
    },
    markWrong: function (index) { screens.markWrong(index); },
    markCorrect: function (index) { screens.markCorrect(index); },
    countVisual: function (index) { screens.countVisual(index); },
    hideTask: function () { screens.hideTask(); },
    showMission: function (bar) { screens.showMission(bar); },
    showPrompt: function (text, target) { screens.showPrompt(text, target); },
    showToast: function (text, good) { screens.showToast(text, good); },
    hideToast: function () { screens.hideToast(); },
    fadePrompt: function () { screens.fadePrompt(); },
    hidePrompt: function () { screens.hidePrompt(); },
    updateHUD: function (data) {
      screens.updateHUD(data);
      saveProgress();
    }
  };

  function isTestMode() {
    return /[?&]test=1/.test(location.search);
  }

  function pickOpponents() {
    const opponents = [];
    const otherChars = sprites.CHARACTERS.filter(function (c) {
      return c.id !== chosen.charDef.id;
    });
    const otherCars = sprites.CAR_TYPES.filter(function (c) {
      return c.id !== chosen.carDef.id;
    });
    for (let i = 0; i < 3; i++) {
      opponents.push({ charDef: otherChars[i], carDef: otherCars[i % otherCars.length] });
    }
    return opponents;
  }

  const COUNT_STEP = 0.6;

  function tickCountdown(dt) {
    countdown -= dt;
    const n = Math.ceil(countdown / COUNT_STEP);
    const text = countdown <= 0 ? null : (n > 1 ? String(n - 1) : 'Руш!');
    if (text === countShown) return;
    countShown = text;
    screens.showCount(text, text ? 'Тримай палець там, куди їхати' : '');
    if (text === 'Руш!') {
      audio.sfx('whistle');
      audio.speak('Руш!');
      if (chosen.carDef.id === 'police' || chosen.carDef.id === 'fire') audio.scene('siren', 2.8);
    }
    else if (text) { audio.sfx('click'); audio.speak(['', 'Один', 'Два', 'Три'][Number(text)]); }
  }

  function remember(car, track) {
    storageSet(LAST_KEY, JSON.stringify({ who: chosen.charDef.id, car: car.id, track: track.id }));
  }
  // Повертає збережений вибір; false — ще не грали або запис зіпсований.
  function recall() {
    try {
      const last = JSON.parse(storageGet(LAST_KEY));
      const by = function (list, id) { return list.filter(function (x) { return x.id === id; })[0]; };
      const who = by(sprites.CHARACTERS, last.who), car = sprites.car(last.car), track = by(root.tracks.TRACKS, last.track);
      if (!who || !car || !track) return false;
      chosen.charDef = who; chosen.carDef = car; chosen.trackDef = track;
      return true;
    } catch (e) { return false; }
  }

  function showMenu() {
    if (updateReady) { location.reload(); return; }
    menuOpen = true;
    const again = recall();
    screens.show('menu', { next: again && { track: chosen.trackDef, level: progress.races + 1 }, car: again && chosen.carDef, driver: again && chosen.charDef });
  }

  // Спершу дрон показує, що чекає на трасі; дотик його пропускає.
  function startRace(queue) {
    remember(chosen.carDef, chosen.trackDef);
    screens.hide();
    learning.merge(progress, storageGet(PROGRESS_KEY));
    r = race.create({
      canvas: canvas,
      trackDef: chosen.trackDef,
      playerChar: chosen.charDef,
      carDef: chosen.carDef,
      opponents: pickOpponents(),
      shortTrack: isTestMode(),
      power: race.powerOf(chosen.carDef),
      rounds: 2
    });
    ctrl = events.createController(r, progress, ui, Math.random);
    r.onFinish = onRaceFinish;
    // Переносимо поточний стан керування у нову гонку (напр. дитина тримає стрілку
    // на екрані «Ще раз!»), інакше кермо мовчить до наступного натискання.
    r.setKeys(keys.left, keys.right);
    steerId = null;
    r.setPointerX(null);
    screens.showHUD();
    screens.updateHUD({ stars: progress.stars, turbo: 0 });
    countdown = isTestMode() ? 0 : COUNT_STEP * 4;
    countShown = '';
    if (!isTestMode()) {
      r.startIntro();
      introOn = true;
      audio.scene('drone', 3);
      screens.showGoal(learning.goal(ctrl.mission), 'Рівень ' + (progress.races + 1), race.POWERS[r.power]);
    } else audio.startEngine(chosen.carDef.id);
    audio.playMusic(chosen.trackDef.id);
    ctrl.announce(queue === true);
  }

  function stopRace() {
    audio.stopEngine();
    audio.playMusic(null);
    screens.hideTask();
    screens.hidePrompt();
    screens.hideGoal();
    screens.hideToast();
    screens.showCount(null);
    screens.hideHUD();
    countdown = 0;
    introOn = false;
    r = null;
    if (finishTimer !== null) {
      clearTimeout(finishTimer);
      finishTimer = null;
    }
  }

  function onRaceFinish() {
    audio.stopEngine();
    audio.playMusic(null);
    audio.sfx('win');
    audio.sfx('cheer');
    audio.speak('Фініш! Перемога!');
    screens.hidePrompt();
    r.confetti();
    // Нагороду записуємо одразу: гру можуть закрити, поки хаскі біжать назустріч.
    learning.merge(progress, storageGet(PROGRESS_KEY));
    if (root.stats) root.stats.level(chosen.carDef.label);
    const driven = chosen.carDef; // на фініші миємо чи гасимо вогонь машиною, якою щойно їхали
    const plan = root.bonus.plan(ctrl.mission, driven.id, learning.turn(progress));
    const gift = learning.awardGift(progress, driven.id);
    saveProgress();
    remember(sprites.car(gift.car), root.tracks.next(chosen.trackDef));
    finishTimer = setTimeout(function () {
      finishTimer = null;
      chosen.carDef = sprites.car(gift.car); // наступний рівень — уже на цій машині
      screens.hideToast();
      r = null; // зупиняємо оновлення завершеної гонки під непрозорим фініш-екраном
      screens.hideHUD();
      screens.show('bonus', { plan: plan, car: driven, driver: chosen.charDef, track: chosen.trackDef, onDone: function (won) {
        if (won) { learning.awardStar(progress); saveProgress(); }
        showFinish(gift);
      } });
    }, race.DOGS_TIME * 1000);
  }

  function showFinish(gift) {
    screens.show('finish', {
      stars: progress.stars,
      word: ctrl.mission.word,
      sticker: gift.sticker,
      car: chosen.carDef,
      level: progress.races + 1,
      track: root.tracks.next(chosen.trackDef)
    });
  }

  function initScreens() {
    screens.init({
      onPlay: function () {
        audio.init();
        menuOpen = false;
        if (recall()) startRace(); else screens.show('player');
      },
      onChoose: function () {
        audio.init();
        menuOpen = false;
        screens.show('player');
      },
      onAlbum: function () {
        audio.init();
        menuOpen = false;
        screens.show('album', { stickers: progress.stickers });
      },
      onPlayerPicked: function (charDef) {
        chosen.charDef = charDef;
        screens.show('car', { cars: progress.cars, queue: true });
      },
      onCarPicked: function (carDef) {
        chosen.carDef = carDef;
        screens.show('track', { queue: true });
      },
      onTrackPicked: function (trackDef) {
        chosen.trackDef = trackDef;
        startRace(true);
      },
      onNextLevel: function (trackDef) {
        chosen.trackDef = trackDef;
        startRace();
      },
      onOtherTrack: function () {
        stopRace();
        screens.show('track');
      },
      onHome: function () {
        stopRace();
        showMenu();
      },
      onTurbo: function () { if (ctrl && r) ctrl.turbo(); },
      onMuteToggle: function () {
        // 🔊 усе → 🔉 без музики → 🔇 тиша → знову 🔊
        const next = audio.isMuted() ? [false, true] : audio.isMusicOn() ? [false, false] : [true, false];
        audio.setMusic(next[1]);
        audio.setMuted(next[0]);
        storageSet(MUTED_KEY, next[0] ? '1' : '0');
        storageSet(MUSIC_KEY, next[1] ? '1' : '0');
      }
    });
  }

  function pointerRatio(e) {
    return utils.clamp(e.clientX / window.innerWidth, 0, 1);
  }

  function initInput() {
    canvas.addEventListener('pointerdown', function (e) {
      if (r) r.skipIntro();
      if (r && r.tap(pointerRatio(e), e.clientY / window.innerHeight)) { // влучив у зірку чи НЛО в небі
        skyId = e.pointerId;
        skyTimer = setTimeout(function () { // палець лишився на екрані — отже, хоче кермувати
          if (skyId !== null && steerId === null && r) { steerId = skyId; r.setPointerX(pointerRatio(e)); }
          skyId = null;
        }, 300);
        return;
      }
      if (steerId !== null) return;
      steerId = e.pointerId;
      if (r) r.setPointerX(pointerRatio(e));
    });
    window.addEventListener('pointermove', function (e) {
      if (e.pointerId === steerId && r) r.setPointerX(pointerRatio(e));
    });
    function release(e) {
      if (e.type === 'blur' || e.pointerId === skyId) { clearTimeout(skyTimer); skyId = null; }
      if (e.type !== 'blur' && e.pointerId !== steerId) return;
      steerId = null;
      if (r) r.setPointerX(null);
    }
    ['pointerup', 'pointercancel', 'blur'].forEach(function (n) { window.addEventListener(n, release); });
    ['pointerdown', 'pointerup', 'touchend', 'keydown'].forEach(function (n) {
      window.addEventListener(n, function () { audio.wake(); }, true);
    });
    canvas.addEventListener('touchstart', function (e) {
      e.preventDefault();
    }, { passive: false });
    // iPhone не зважає на user-scalable=no: щипок і довгий дотик вимикаємо самі
    document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
    document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    window.addEventListener('keydown', function (e) { setKey(e, true); });
    window.addEventListener('keyup', function (e) { setKey(e, false); });
  }

  function setKey(e, down) {
    if (e.code === 'Space' && down && !e.repeat && ctrl && r) { ctrl.turbo(); return; }
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = down;
    else if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = down;
    else return;
    if (r && down) r.skipIntro();
    if (r) r.setKeys(keys.left, keys.right);
  }

  function registerServiceWorker() {
    if (root.stats) root.stats.onClose = function () { if (updateReady && menuOpen) location.reload(); };
    if (!location.protocol.startsWith('http')) return;
    if (!('serviceWorker' in navigator)) return;
    // Нова версія гри вже завантажилась у кеш: у меню оновлюємось одразу, а посеред
    // гонки чекаємо, поки дитина повернеться в меню. Раніше показувалась стара версія.
    const hadOldVersion = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (!hadOldVersion || updateReady) return;
      updateReady = true;
      if (menuOpen && !(root.stats && root.stats.isOpen())) location.reload();
    });
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(function () {
        /* без офлайн-режиму гра теж працює */
      });
    });
  }

  function frame(ts) {
    requestAnimationFrame(frame); // першим: один збій кадру не зупиняє гру
    const dt = utils.clamp((ts - lastTime) / 1000, 0, 0.05);
    lastTime = ts;
    if (canvas.style.width !== window.innerWidth + 'px' || canvas.style.height !== window.innerHeight + 'px') resize(); // iPhone після повороту повідомляє розмір із запізненням
    if (r) {
      if (introOn && !r.intro) { // дрон долетів або його пропустили дотиком
        introOn = false;
        audio.stopScenes();
        screens.hideGoal();
        audio.startEngine(chosen.carDef.id);
      }
      if (r.intro) r.idle(dt);
      else if (countdown > 0) { r.idle(dt); tickCountdown(dt); }
      else {
        r.update(dt); // r.update вже модулює звук двигуна — тут не дублюємо
        if (r) screens.updateHUD({ distance: r.carZ() / r.length });
      }
      if (r) r.draw();
    } else {
      drawBackdrop();
    }
  }

  function boot() {
    canvas = document.getElementById('game');
    resize();
    window.addEventListener('resize', resize);
    const saved = storageGet(PROGRESS_KEY);
    progress = learning.deserialize(saved);
    if (!saved) progress.cars = learning.deserialize(storageGet(OLD_KEY)).cars;
    audio.setMusic(storageGet(MUSIC_KEY) !== '0');
    audio.setMuted(storageGet(MUTED_KEY) === '1');
    initScreens();
    initInput();
    showMenu();
    registerServiceWorker();
    document.addEventListener('visibilitychange', function () { audio.setHidden(document.hidden); });
    requestAnimationFrame(frame);
  }

  // Файл міг дійти обірваним: тоді помилки мережі немає, але й модуля теж.
  const ready = utils && learning && root.music && audio && sprites && root.road && root.tracks && root.worlds && race && root.toys && events && screens;
  if (typeof document !== 'undefined') {
    if (ready && !(root.isLost && root.isLost())) boot();
    else if (root.fileLost) root.fileLost();
  }

  main.peek = function () { return { r: r, ctrl: ctrl, progress: progress, countdown: countdown }; };
  root.main = main;
  if (typeof module !== 'undefined' && module.exports) module.exports = main;
})(typeof window !== 'undefined' ? (window.RG = window.RG || {}) : {});
