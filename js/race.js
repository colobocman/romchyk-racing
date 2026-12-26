(function (root) {
  'use strict';
  const utils = (typeof require !== 'undefined') ? require('./utils.js') : root.utils;
  const road = (typeof require !== 'undefined') ? require('./road.js') : root.road;
  const sprites = (typeof require !== 'undefined') ? require('./sprites.js') : root.sprites;
  const audio = (typeof require !== 'undefined') ? require('./audio.js') : root.audio;
  const worlds = (typeof require !== 'undefined') ? require('./worlds.js') : root.worlds;
  const race = {};

  race.MAX_SPEED = road.SEG_LEN * 20;
  const ACCEL = race.MAX_SPEED / 2;

  race.rubberBand = function (playerZ, oppZ, base) {
    return base * utils.clamp(1 + (playerZ - oppZ) / 8000, 0.6, 1.15);
  };

  race.MAX_X = 1.15;        // далі узбіччя не пускаємо: там дерева й будинки
  race.BOOST = 1.35;        // турбо за правильну відповідь

  // У кожної машини своя сила: видно її й на картці, і в їзді.
  race.POWERS = {
    fast: { icon: '⚡', text: 'Сильне турбо' }, jump: { icon: '🦘', text: 'Високо стрибає' }, magnet: { icon: '🧲', text: 'Притягує зірки' },
    strong: { icon: '💪', text: 'Нічого не боїться' }, siren: { icon: '🚨', text: 'Їй дають дорогу' }
  };
  const CAR_POWER = { race: 'fast', bolid: 'fast', moto: 'jump', buggy: 'jump', cabrio: 'magnet', pickup: 'magnet', jeep: 'strong', fire: 'strong', tractor: 'strong', police: 'siren' };
  race.powerOf = function (car) { return CAR_POWER[car.id]; };

  const RUNOFF = 33;        // 33*3 сегментів після фінішу, щоб дорога не обривалась перед очима

  // Розмір декорацій відносно одне одного: квітка не має бути завбільшки з дерево.
  const SCENERY_SCALE = {
    '🌲': 1.5, '🌳': 1.4, '🌴': 1.5, '🪨': 0.6, '🌼': 0.35, '🌺': 0.4, '🐚': 0.3, '⛱️': 0.8,
    '🏢': 2.4, '🏫': 2, '🏪': 1.7, '🏠': 1.6, '🚦': 0.9
  };

  function decorate(segments, def, rng) {
    const scenery = def.scenery;
    if (!scenery || scenery.length === 0) return;
    const gap = def.gap || [2, 4];
    const last = {}; // двох однакових поспіль на одному боці не ставимо, хіба що дерева
    let i = utils.randInt(gap[0], gap[1], rng);
    while (i < segments.length) {
      [-1, 1].forEach(function (side) {
        let key = utils.pick(scenery, rng);
        if (def.world && key === last[side]) key = utils.pick(scenery, rng);
        last[side] = key;
        const scale = (worlds.has(key) ? worlds.scale(key) : SCENERY_SCALE[key] || 1) * (0.85 + rng() * 0.35);
        // Чим більший предмет, тим далі від дороги — щоб не наїжджав на узбіччя.
        segments[i].sprites.push({ key: key, offset: side * (1.28 + 0.2 * scale + rng() * (def.spread || 1.1)), scale: scale });
      });
      i += utils.randInt(gap[0], gap[1], rng);
    }
  }

  // Стовпчики, ліхтарі й маячки стоять рівним рядом: парами або по черзі ліворуч і праворуч.
  function placePosts(segments, posts) {
    (posts || []).forEach(function (p) {
      for (let i = 6, n = 0; i < segments.length; i += p.every, n++) {
        (p.pair ? [-1, 1] : [n % 2 ? 1 : -1]).forEach(function (side) {
          segments[i].sprites.push({ key: p.key, offset: side * p.offset, scale: worlds.scale(p.key), pool: !!p.pool });
        });
      }
    });
  }

  // --- Сюжетні зупинки: сцена стоїть у світі, на своєму сегменті дороги. ---
  // Здалеку її видно маленькою, а машина спиняється за road.STOP_GAP до неї.
  const BRAKE = race.MAX_SPEED * 0.7;
  const VIEW = road.STOP_GAP + road.CAR_DZ; // від камери до сцени, коли машина стоїть

  // Скільки відчиняється дорога після відповіді: 0 — закрито, 1 — вільно.
  race.openness = function (scene) {
    return scene.open === null ? 0 : utils.clamp(scene.open / 0.9, 0, 1);
  };

  // Де паровоз відносно середини дороги, у вагонах (додатне — праворуч).
  // О scene.lead він посередині, а далі щокроку scene.step — наступний вагон.
  race.trainPos = function (scene) {
    const k = (scene.t - scene.lead) / scene.step;
    const tail = scene.count + 0.4;
    return -(k <= tail ? k : k + (k - tail) * (k - tail) * 1.2); // порахували всіх — потяг набирає хід
  };

  // g: x, y — середина дороги на екрані; half — її півширина; u — «метр» сцени в px;
  // near(dz) — та сама точка на dz ближче до камери; fade — прозорість поблизу камери.
  function drawTrainScene(ctx, W, g, scene, t) {
    const far = g.near(-170);
    ctx.fillStyle = '#A1887F'; // насип і шпали
    ctx.fillRect(0, far.y - g.u * 0.02, W, g.y - far.y + g.u * 0.05);
    ctx.fillStyle = '#5D4037';
    const gap = g.u * 0.16;
    for (let x = g.x % gap - gap; x < W; x += gap) ctx.fillRect(x, far.y - g.u * 0.01, gap * 0.45, g.y - far.y + g.u * 0.03);
    ctx.fillStyle = '#6D4C41'; // настил, яким машини переїжджають колію
    ctx.fillRect(g.x - g.half, far.y - g.u * 0.01, g.half * 2, g.y - far.y + g.u * 0.03);
    ctx.fillStyle = '#ECEFF1';
    ctx.fillRect(0, far.y, W, Math.max(1.5, g.u * 0.018));
    ctx.fillRect(0, g.y - g.u * 0.005, W, Math.max(1.5, g.u * 0.022));

    if (scene.active) {
      const pos = race.trainPos(scene);
      const base = g.y + g.u * 0.01;
      const roll = pos * 9;
      for (let i = scene.count; i >= 0; i--) {
        const x = g.x + (pos + i - 0.5) * g.u;
        if (x > W || x < -g.u) continue;
        if (i === 0) sprites.drawLoco(ctx, x, base, g.u, t, roll);
        else sprites.drawWagon(ctx, x, base, g.u, i - 1, roll);
      }
      // Порахований вагон везе над собою своє число.
      const n = scene.counted || 0;
      if (n > 0 && n <= scene.count) {
        const age = scene.t - (scene.lead + n * scene.step);
        const size = g.u * 0.37 * (1 + 0.5 * Math.max(0, 1 - age / 0.2));
        // На низькому екрані число опускаємо на дах вагона, щоб його не ховав лічильник зірок.
        sprites.drawBoard(ctx, g.x + (pos + n) * g.u, Math.max(base - g.u * 0.78, ctx.canvas.height * 0.17 + size), size, String(n));
      }
    }

    // Шлагбауми й ліхтарі — з нашого боку колії.
    const b = g.near(260);
    const down = scene.active ? utils.easeInOut(utils.clamp(scene.t / 1.1, 0, 1)) * (1 - race.openness(scene)) : 0;
    const blink = scene.active && scene.open === null ? Math.floor(t * 3) % 2 : -1;
    ctx.globalAlpha = g.fade;
    [-1, 1].forEach(function (s, k) {
      const px = b.x + s * b.half * 1.12;
      const ph = b.u * 0.56;
      ctx.fillStyle = '#ECEFF1';
      ctx.fillRect(px - b.u * 0.025, b.y - ph, b.u * 0.05, ph);
      ctx.fillStyle = '#E53935';
      ctx.fillRect(px - b.u * 0.025, b.y - ph * 0.75, b.u * 0.05, ph * 0.12);
      ctx.fillStyle = '#263238';
      ctx.beginPath(); ctx.arc(px, b.y - ph, b.u * 0.085, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = blink === k ? '#FF1744' : '#7F0000';
      ctx.beginPath(); ctx.arc(px, b.y - ph, b.u * 0.06, 0, Math.PI * 2); ctx.fill();
      if (blink === k) {
        ctx.fillStyle = 'rgba(255,23,68,0.3)';
        ctx.beginPath(); ctx.arc(px, b.y - ph, b.u * 0.14, 0, Math.PI * 2); ctx.fill();
      }
      const arm = b.half * 1.06;
      ctx.save();
      ctx.translate(px, b.y - b.u * 0.17);
      ctx.rotate(s * (1 - down) * 1.35);
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#E53935' : '#FFFFFF';
        ctx.fillRect(s < 0 ? i * arm / 8 : -(i + 1) * arm / 8, -b.u * 0.028, arm / 8 + 0.5, b.u * 0.056);
      }
      ctx.restore();
    });
  }

  function drawPoliceScene(ctx, W, g, scene, t, carW) {
    const open = race.openness(scene);
    // Машина стоїть упоперек правої смуги; після відповіді вона їде поперед нас (r.escort).
    if (scene.open === null) {
      sprites.drawCar(ctx, g.x + g.half * 0.55, g.y, carW * 1.15, sprites.POLICE_CAR, { view: -0.8, t: t });
    }
    sprites.drawOfficer(ctx, g.x - g.half * utils.lerp(0.3, 1.3, utils.easeInOut(open)), g.near(60).y,
      g.u * 0.86, scene.text || '', scene.open === null ? 0 : 1, t);
  }

  function drawRoadworkScene(ctx, W, g, scene, t) {
    const open = race.openness(scene);
    const away = utils.easeInOut(open) * g.half * 1.7;
    ctx.fillStyle = '#4E342E'; // розкопана яма, яку засипають, щойно дорогу відкрито
    ctx.globalAlpha = g.fade * (1 - open);
    ctx.beginPath(); ctx.ellipse(g.x - g.half * 0.25, g.near(-40).y, g.half * 0.4, g.u * 0.035, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = g.fade;
    const back = g.near(-160);
    sprites.drawDigger(ctx, back.x + back.half * 0.4 + away, back.y, back.u * 0.72, t, scene.open === null ? t * 0.45 : 0.25);
    sprites.drawWorkSign(ctx, g.x - g.half * 1.18, g.y, g.u * 0.62);
    // Рівно scene.count конусів упоперек дороги: з'являються по одному, потім розлітаються на узбіччя.
    const f = g.near(170);
    const n = scene.active ? scene.count : 0;
    const span = Math.min(f.half * 2.3, f.half * 0.52 * n);
    const cw = Math.min(span / Math.max(1, n) * 0.86, f.u * 0.36);
    for (let i = 0; i < n; i++) {
      const born = utils.clamp((scene.t - scene.lead - i * scene.step) / 0.25, 0, 1);
      if (born <= 0) continue;
      const lane = (i + 0.5) / n - 0.5;
      const side = lane < 0 ? -1 : 1;
      const hop = scene.counted === i + 1 && scene.open === null ? Math.abs(Math.sin(scene.t * 9)) * cw * 0.35 : 0;
      const x = f.x + lane * span + side * open * f.half * 1.5;
      const y = f.y - (1 - born) * f.u * 0.6 - hop - Math.sin(open * Math.PI) * f.u * 0.35;
      sprites.drawCone(ctx, x, y, cw);
      if (scene.counted === i + 1 && scene.recount && scene.open === null) {
        sprites.drawBoard(ctx, x, y - cw * 1.25, Math.max(cw * 0.95, f.u * 0.22), String(i + 1));
      }
    }
  }

  // Стрибок із трампліна: скільки секунд і як високо (світові одиниці).
  const JUMP_SEC = 1.25;
  const JUMP_H = 640;
  const RAMP_HALF = 0.36;   // півширина трампліна, частка півширини дороги
  const MEGA_SEC = 2.4;     // великий трамплін: летимо над усіма
  const MEGA_H = 1250;
  function jumpHeight(age, sec, h) {
    const k = age / (sec || JUMP_SEC);
    return k <= 0 || k >= 1 ? 0 : 4 * (h || JUMP_H) * k * (1 - k);
  }

  const INTRO_SEC = 3.2;    // проліт дрона
  const INTRO_SEGS = 135;   // скільки сегментів він пролітає
  race.DOGS_TIME = 4;       // за скільки секунд після фінішу хаскі вже в машині
  const DOG_RUN = 2;
  const DOG_HOP = 0.55;

  // Глядачі й звірята обабіч фінішу: махають прапорцями, поки машина котиться до них.
  const FANS = ['🐻', '🐰', '🐼', '🦊', '🐸', '🐯', '🐮', '🐷', '🐨', '🦁', '🐵', '🐱'];
  function placeCrowd(segments, laps) {
    for (let i = Math.max(0, laps - 10); i < Math.min(segments.length, laps + 60); i++) {
      const seg = segments[i], n = i - laps + 10;
      seg.sprites = seg.sprites.filter(function (s) { return !(Math.abs(s.offset) > 1 && Math.abs(s.offset) < 2.6); });
      if (n % 2) continue;
      [-1, 1].forEach(function (side, k) {
        seg.sprites.push({ type: 'fan', key: FANS[(n / 2 * 5 + k * 7) % FANS.length], n: n + k, offset: side * (n % 4 ? 1.62 : 1.3) });
      });
    }
  }

  race.create = function (opts) {
    const canvas = opts.canvas;
    const ctx = (canvas && canvas.getContext) ? canvas.getContext('2d') : null;
    const trackDef = opts.trackDef;
    let layout = trackDef.layout;
    if (opts.shortTrack) {
      const cut = [];
      let count = 0;
      for (let i = 0; i < layout.length && count < 80; i++) {
        cut.push(layout[i]);
        count += layout[i][1] * 3;
      }
      layout = cut;
    }
    // rounds: 2 — та сама траса двічі поспіль: на такій швидкості одного разу замало.
    if (opts.rounds > 1 && !opts.shortTrack) layout = layout.concat(layout);
    const built = road.buildTrack({ layout: layout });
    const laps = built.segments.length; // сегментів до фінішної лінії
    road.addRoad(built.segments, RUNOFF, RUNOFF, RUNOFF, 0, 0);
    decorate(built.segments, trackDef, opts.rng || Math.random);
    placePosts(built.segments, trackDef.posts);
    built.segments[laps].sprites.push({ type: 'finish', offset: 0 });
    placeCrowd(built.segments, laps);

    const lanes = [-0.5, 0, 0.5];
    const r = {
      playerZ: 0, playerX: 0, speed: 0, state: 'running',
      segments: built.segments, length: built.length,
      opponents: (opts.opponents || []).map(function (o, i) {
        return { z: road.CAR_DZ + 700 * (i + 1), x: lanes[i % 3], lane: lanes[i % 3], home: lanes[i % 3], steer: 0,
          phase: i * 2.1, speed: 0, charDef: o.charDef, carDef: o.carDef };
      }),
      stars: 0, trackDef: trackDef, playerChar: opts.playerChar, carDef: opts.carDef,
      stopScene: null, onTick: null, onFinish: null,
      scenes: [],     // сцени зупинок: події додають їх на свої сегменти
      stopZ: null,    // де машина має спинитись перед сценою
      escort: null,   // поліцейська машина, що їде попереду
      ramps: [],      // {z, x}: трампліни
      pads: [],       // {z, x}: стрілки-прискорювачі
      arches: [], patches: [],
      onPass: null, onSmash: null, onMega: null, onPatch: null,
      lift: 0,        // висота машини над дорогою
      onStar: null,   // (котра в доріжці, чи доріжку зібрано всю)
      intro: null,    // проліт дрона перед стартом
      dogs: [],       // хаскі на фініші
      speedCap: 1, // біля воріт події просять їхати повільніше, щоб встигнути прочитати
      boostT: 0
    };
    // playerZ — це камера; сама машина їде на CAR_DZ попереду неї. Усі зіткнення,
    // ворота, зупинки й фініш рахуємо від машини — там, де дитина її бачить.
    r.carZ = function () { return r.playerZ + road.CAR_DZ; };
    r.boost = function (sec) { r.boostT = Math.max(r.boostT, sec * (r.power === 'fast' ? 1.35 : 1)); };
    // За скільки до stopZ треба почати гальмувати, щоб зупинка вийшла м'якою.
    r.brakeDistance = function () { return r.speed * r.speed / (2 * BRAKE); };
    r.sendEscort = function (z) {
      r.escort = { z: z, lane: 0.55, x: 0.55, steer: 0, phase: 0, t: 0, speed: Math.max(r.speed, 600),
        charDef: sprites.POLICE_DRIVER, carDef: sprites.POLICE_CAR };
    };

    r.power = opts.power || null;
    // У космосі легше підлетіти, а стрибучі машини летять вище всюди.
    const spring = (trackDef.gravity || 1) * (r.power === 'jump' ? 1.25 : 1);
    r.addRamp = function (segIdx, x, mega) {
      r.segments[segIdx].sprites.push({ type: 'ramp', offset: x, mega: !!mega });
      r.ramps.push({ z: segIdx * road.SEG_LEN, x: x, mega: !!mega, sec: mega ? MEGA_SEC : JUMP_SEC * spring, h: mega ? MEGA_H : JUMP_H * spring });
    };
    // Як високо летітиме машина за d сегментів після трампліна: там і висять зірки.
    r.arc = function (d, mega) {
      return jumpHeight(d / (mega ? 26 : 20), mega ? MEGA_SEC : JUMP_SEC * spring, mega ? MEGA_H : JUMP_H * spring) * 0.85;
    };
    // Тунель чи світляні арки: count штук через step сегментів, проїхати можна будь-де.
    r.addArches = function (segIdx, style, count, step) {
      for (let i = Math.max(0, segIdx - 5); i <= segIdx + count * step; i++) { // дерева не мають стирчати зі стін
        r.segments[i].sprites = r.segments[i].sprites.filter(function (s) { return !(Math.abs(s.offset) > 1); });
      }
      for (let i = 0; i < count; i++) {
        r.segments[segIdx + i * step].sprites.push({ type: 'arch', style: style, offset: 0, n: i });
        r.arches.push({ z: (segIdx + i * step) * road.SEG_LEN, n: i, style: style });
      }
    };
    // Калюжа чи лід: не заважають, лише веселять.
    r.addPatch = function (segIdx, x, style) {
      r.segments[segIdx].sprites.push({ type: 'patch', style: style, offset: x });
      r.patches.push({ z: segIdx * road.SEG_LEN, x: x, style: style });
    };

    r.addPad = function (segIdx, x) {
      r.segments[segIdx].sprites.push({ type: 'pad', offset: x });
      r.pads.push({ z: segIdx * road.SEG_LEN, x: x });
    };
    r.addCone = function (segIdx, x) { r.segments[segIdx].sprites.push({ key: '🚧', kind: trackDef.bump || 'cone', offset: x, scale: 1 }); };

    const world = worlds.create(trackDef, r); // свій світ траси або null
    r.world = world;

    let air = null;       // політ: {t, sec, h}
    let draft = 0;        // скільки секунд їдемо у сліді за суперником
    let wobble = 0;       // 1..0: машину крутить на льоду чи в калюжі
    let landT = 1;        // скільки минуло від приземлення
    let peek = 0;         // 0..1: на зупинці камера наїжджає вперед, щоб машина не затуляла сцену
    let surge = 0;        // 0..1: турбо — світ «налітає» на камеру
    let flash = 0;        // білий спалах, коли камера переходить від дрона до машини

    r.startIntro = function () {
      const last = r.length / road.SEG_LEN;
      // Летимо над першою зупинкою: видно потяг, поліцію чи екскаватор, які чекають попереду.
      const first = r.segments.filter(function (s) { return s.sprites.some(function (p) { return p.type === 'scene'; }); })[0];
      const from = utils.clamp((first ? first.index : last * 0.4) - INTRO_SEGS * 0.55, 0, Math.max(0, last - INTRO_SEGS - 5));
      r.intro = { t: 0, from: from * road.SEG_LEN, z: from * road.SEG_LEN, x: 0, h: 0 };
      flyIntro(0);
    };
    r.skipIntro = function () {
      if (!r.intro) return;
      r.intro = null;
      flash = 1;
    };
    function flyIntro(dt) {
      const d = r.intro;
      d.t += dt;
      const k = d.t / INTRO_SEC;
      if (k >= 1) { r.skipIntro(); return; }
      const span = Math.min(INTRO_SEGS * road.SEG_LEN, r.length - d.from - 10 * road.SEG_LEN);
      d.z = d.from + span * k;
      d.x = 0.55 * Math.sin(k * 7);
      d.h = 1500 + 900 * Math.sin(Math.PI * k);
    }
    // Гонка ще не почалась: летить дрон або йде відлік.
    r.idle = function (dt) {
      t += dt;
      flash = Math.max(0, flash - dt * 2.5);
      if (r.intro) flyIntro(dt);
    };
    // Дотик по сюрпризу (падаюча зірка, НЛО, пінгвін): іскри. Повертає true, лише коли він
    // у небі: такий дотик — не кермо. x, y — частки екрана.
    r.tap = function (x, y) {
      if (!world || !canvas) return false;
      const hit = world.tap(x * canvas.width, y * canvas.height, Math.min(canvas.width, canvas.height) * 0.13);
      if (!hit) return false;
      starBurst(hit.x, hit.y);
      if (audio.sfx) audio.sfx('gift');
      return y < 0.45;
    };

    let pointerX = null;
    let keyLeft = false;
    let keyRight = false;
    let steer = 0;
    let t = 0;
    let bgShift = 0;
    let particles = [];
    let bumpT = 0;

    r.setPointerX = function (xNorm) { pointerX = xNorm; };
    r.setKeys = function (left, right) { keyLeft = !!left; keyRight = !!right; };
    let brake = 0;
    // stopZ — де саме спинитись; без нього машина просто швидко гальмує.
    r.pause = function (stopZ) {
      r.state = 'paused';
      r.stopZ = typeof stopZ === 'number' ? stopZ : null;
      r.boostT = 0;
      if (r.stopZ !== null) brake = r.speed * r.speed / (2 * Math.max(200, r.stopZ - r.carZ()));
    };
    r.resume = function () {
      if (r.state === 'paused') r.state = 'running';
      r.stopScene = null;
      r.stopZ = null;
    };
    r.confetti = function () {
      const w = canvas ? canvas.width : 800;
      const h = canvas ? canvas.height : 600;
      const colors = ['#E53935', '#FDD835', '#43A047', '#1E88E5', '#8E24AA', '#F06292'];
      for (let i = 0; i < 80; i++) {
        particles.push({
          x: w / 2 + (Math.random() - 0.5) * w * 0.3, y: h * 0.3,
          vx: (Math.random() - 0.5) * w * 0.6, vy: -Math.random() * h * 0.5,
          size: 4 + Math.random() * 6, color: colors[i % colors.length], life: 1.5 + Math.random()
        });
      }
    };
    // Поки ми стоїмо перед сценою, двоє сусідів чекають обабіч, а хто встиг проїхати — їде далі.
    function queueOpponent(o, slot, dt) {
      // Перед ремонтом сусіди стають позаду нас, щоб не затуляти конуси, які треба рахувати;
      // хто вже не встигає там загальмувати — проїжджає, поки дорогу не перекрили.
      const cones = r.stopScene && r.stopScene.type === 'roadwork';
      const spots = cones ? [-1500, -1600, -1700] : [330, 420, -1500]; // -1500 — уже за камерою
      const ahead = cones ? o.z + o.speed * o.speed / (8 * ACCEL) > r.stopZ - 200 : o.z > r.stopZ + road.STOP_GAP - 500;
      const goal = ahead ? race.MAX_SPEED * 0.9
        : utils.clamp((r.stopZ + spots[slot] - o.z) * 2, 0, race.MAX_SPEED);
      o.speed += utils.clamp(goal - o.speed, -4 * ACCEL * dt, 2 * ACCEL * dt);
      o.z += o.speed * dt;
      const lane = ahead ? o.home : [-0.72, 0.72, 0][slot];
      const step = utils.clamp(lane - o.lane, -1.4 * dt, 1.4 * dt);
      o.lane += step;
      o.steer += (utils.clamp(step / Math.max(dt, 1e-6) / 1.4, -1, 1) - o.steer) * Math.min(1, dt * 5);
    }

    function sparkle(n, color) { // іскри навколо машини
      const w = canvas ? canvas.width : 800;
      const h = canvas ? canvas.height : 600;
      const y = h / 2 + road.camDepth / road.CAR_DZ * (road.CAM_HEIGHT - r.lift * 0.6) * h / 2;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        particles.push({
          x: w / 2 + Math.cos(a) * w * 0.05, y: y - h * 0.08, vx: Math.cos(a) * w * 0.25, vy: Math.sin(a) * h * 0.3 - h * 0.25,
          size: Math.max(3, h * 0.009) * (0.6 + Math.random()), color: color, life: 0.45 + Math.random() * 0.3
        });
      }
    }

    function starBurst(x, y) { // салют із зірочок навколо сюрпризу
      const m = Math.min(canvas.width, canvas.height);
      const colors = ['#FFEB3B', '#FF80AB', '#80DEEA', '#FFFFFF', '#B9F6CA'];
      for (let i = 0; i < 26; i++) {
        const a = i / 26 * Math.PI * 2;
        const v = m * (0.25 + 0.55 * Math.random());
        particles.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - m * 0.25,
          size: m * (0.012 + 0.014 * Math.random()), color: colors[i % colors.length], life: 0.9 + Math.random() * 0.6, star: true });
      }
    }

    // Чи заїхав хтось цього кадру на трамплін.
    function rampHit(from, to, x) {
      return r.ramps.filter(function (p) { return p.z >= from && p.z < to && Math.abs(x - p.x) < RAMP_HALF * (p.mega ? 1.5 : 1) + 0.14; })[0];
    }

    function updateJump(dt, from) {
      landT += dt;
      const ramp = air === null && r.state === 'running' && rampHit(from, r.carZ(), r.playerX);
      if (air !== null) {
        air.t += dt;
        if (air.t >= air.sec) {
          air = null;
          landT = 0;
          sparkle(14, '#D7CCC8');
          if (audio.sfx) audio.sfx('land');
        }
      } else if (ramp) {
        air = { t: 0, sec: ramp.sec, h: ramp.h };
        if (audio.sfx) audio.sfx('jump');
        if (ramp.mega) {
          r.boost(MEGA_SEC);
          if (r.onMega) r.onMega();
        }
      }
      r.lift = air === null ? 0 : jumpHeight(air.t, air.sec, air.h);
    }

    function takeSpecials(from) {
      const to = r.carZ();
      r.arches.forEach(function (a) {
        if (a.z < from || a.z >= to) return;
        if (a.style !== 'ring') { if (a.n === 0 && audio.sfx) audio.sfx('tunnel'); return; }
        if (a.n === 0) r.boost(1.4);
        sparkle(6, '#80DEEA');
        if (audio.star) audio.star(a.n + 1); // кожна арка дзвенить нотою вище
      });
      r.patches.forEach(function (p) {
        if (p.z < from || p.z >= to || r.lift > 60 || Math.abs(r.playerX - p.x) > 0.45) return;
        wobble = 1;
        sparkle(16, p.style === 'ice' ? '#FFFFFF' : '#81D4FA');
        if (p.style === 'ice') r.boost(0.8);
        if (audio.sfx) audio.sfx(p.style === 'ice' ? 'ice' : 'splash');
        if (r.onPatch) r.onPatch(p.style);
      });
    }

    // Їдемо слідом за суперником — вітру немає, машина розганяється сама й обганяє.
    function chase(dt) {
      const z = r.carZ();
      const behind = r.boostT <= 0 && r.speedCap === 1 && r.opponents.some(function (o) { return o.z - z > 300 && o.z - z < 2000 && Math.abs(o.lane - r.playerX) < 0.28; });
      draft = behind ? draft + dt : Math.max(0, draft - dt);
      if (draft > 0.7) {
        draft = 0;
        r.boost(1.2);
        if (audio.sfx) audio.sfx('pad');
      }
      r.opponents.forEach(function (o) {
        const dz = o.z - z;
        if (dz > 200) o.front = true;
        else if (dz < -200 && o.front) { o.front = false; if (r.onPass) r.onPass(o); }
      });
    }

    function takePads(from) {
      const to = r.carZ();
      if (r.lift > 60 || !r.pads.some(function (p) { return p.z >= from && p.z < to && Math.abs(r.playerX - p.x) < 0.42; })) return;
      r.boost(1.1);
      sparkle(8, '#4DF0FF');
      if (audio.sfx) audio.sfx('pad');
    }

    function takeStars(from) {
      const last = Math.floor(r.carZ() / road.SEG_LEN);
      for (let i = Math.floor(from / road.SEG_LEN); i <= last; i++) {
        const list = r.segments[i] ? r.segments[i].sprites : [];
        for (let k = 0; k < list.length; k++) {
          const s = list[k];
          if (s.type !== 'star' || s.got || (i + 0.5) * road.SEG_LEN > r.carZ() + road.SEG_LEN) continue;
          const reach = r.power === 'magnet' ? 1.1 : s.h ? 0.5 : 0.34; // у польоті кермувати важко, тож зірки там ближчі
          if (Math.abs(r.playerX - s.offset) > reach || (s.h ? r.lift < 200 : r.lift > 260)) continue;
          s.got = true;
          s.line.got++;
          sparkle(5, '#FFEB3B');
          if (r.onStar) r.onStar(s.line.got, s.line.got === s.line.size);
        }
      }
    }

    // Радість на фініші: машина виляє й підскакує, конфеті летить тричі. Далі застрибують хаскі.
    const PARTY = 2.1;
    let party = null;
    function celebrate(dt) {
      if (party === null) return;
      const was = party;
      party += dt;
      [0.8, 1.6].forEach(function (at) { if (was < at && party >= at) r.confetti(); });
    }

    // Після фінішу хаскі біжать назустріч і застрибують у машину.
    function releaseDogs() {
      r.dogs = sprites.HUSKIES.map(function (dog, i) {
        return { dog: dog, side: i ? 1 : -1, wait: i * 0.35, t: 0, far: 5200, z: r.carZ() + 5200, x: 0, hop: 0, home: false };
      });
    }
    function updateDogs(dt) {
      r.dogs.forEach(function (d, i) {
        d.t += dt;
        const k = utils.clamp((d.t - d.wait) / DOG_RUN, 0, 1);
        d.z = r.carZ() + utils.lerp(d.far, 40, k);
        d.x = utils.clamp(r.playerX, -0.7, 0.7) + d.side * utils.lerp(0.62, 0.3, k) + 0.05 * Math.sin(d.t * 5 + i * 2);
        const hop = utils.clamp((d.t - d.wait - DOG_RUN) / DOG_HOP, 0, 1);
        if (hop > 0 && d.hop === 0 && audio.sfx) audio.sfx('jump');
        d.hop = hop;
        if (hop >= 1 && !d.home) {
          d.home = true;
          sparkle(10, '#F06292');
          if (audio.sfx) audio.sfx('pop');
          if (audio.bark) audio.bark(i);
        }
      });
    }

    // Суперник теж підлітає на трампліні.
    function hopOpponent(o, from, dt) {
      if (o.air === undefined) o.air = null;
      if (o.air !== null) { o.air += dt; if (o.air >= JUMP_SEC) o.air = null; }
      else if (o.speed > 0 && rampHit(from, o.z, o.lane)) o.air = 0;
      o.lift = o.air === null ? 0 : jumpHeight(o.air);
    }

    function updateEscort(dt) {
      const e = r.escort;
      if (!e) return;
      e.t += dt;
      // П'ять секунд веде нас, потім мчить уперед за обрій.
      const goal = e.t < 5 ? utils.clamp((r.carZ() + 1700 - e.z) * 2 + r.speed, 0, race.MAX_SPEED * 1.25) : race.MAX_SPEED * 1.6;
      e.speed += utils.clamp(goal - e.speed, -3 * ACCEL * dt, 3 * ACCEL * dt);
      const from = e.z;
      e.z += e.speed * dt;
      const lane = e.t < 5 ? 0.35 * Math.sin(e.t * 1.6) : 0.5;
      const step = utils.clamp(lane - e.lane, -0.8 * dt, 0.8 * dt);
      e.lane += step;
      e.x = e.lane;
      hopOpponent(e, from, dt);
      e.steer += (utils.clamp(step / Math.max(dt, 1e-6) / 0.8, -1, 1) - e.steer) * Math.min(1, dt * 5);
      if (e.z > r.playerZ + road.DRAW_DIST * road.SEG_LEN || e.t > 15 || e.z > (r.segments.length - 3) * road.SEG_LEN) r.escort = null;
    }

    function updateOpponents(dt) {
      const carZ = r.carZ();
      const left = r.length - carZ;
      bumpT = Math.max(0, bumpT - dt);
      for (let i = 0; i < r.opponents.length; i++) {
        const o = r.opponents[i];
        const from = o.z;
        if (r.state === 'paused' && r.stopZ !== null) queueOpponent(o, i % 3, dt);
        else if (r.state !== 'paused') {
          // Суперники то виїжджають уперед, то відстають — є кого обганяти.
          // Перед фінішем пропускають дитину вперед: перемога завжди її.
          // Найвпертіший змагається мало не до самої лінії.
          const want = left < (i === 0 ? 0.045 : 0.1) * r.length ? -6000 : -900 + 800 * i + 1600 * Math.sin(t * 0.22 + 1 + i * 0.5);
          const goal = race.rubberBand(carZ + want, o.z, 0.92 * race.MAX_SPEED);
          o.speed += utils.clamp(goal - o.speed, -2 * ACCEL * dt, 2 * ACCEL * dt);
          o.z += o.speed * dt;

          const dz = o.z - carZ;
          let goalLane = o.home;
          if (r.power === 'siren' && r.boostT > 0 && dz > -400) goalLane = o.lane < 0 ? -0.9 : 0.9; // сирена: розступаються
          else if (r.speedCap < 1 && dz > 0) goalLane = o.home < 0 ? -0.85 : 0.85; // звільняємо ворота
          else if (Math.abs(dz) < 700 && Math.abs(goalLane - r.playerX) < 0.5) goalLane = r.playerX > 0 ? -0.55 : 0.55;
          const step = utils.clamp(goalLane - o.lane, -0.7 * dt, 0.7 * dt);
          o.lane += step;
          // Легкий «бум»: суперник відскакує, гравець не страждає.
          const dx = o.lane - r.playerX;
          if (Math.abs(dz) < 260 && Math.abs(dx) < 0.3) {
            o.lane += (dx < 0 ? -1 : 1) * 1.6 * dt;
            if (bumpT === 0 && r.state === 'running') {
              bumpT = 1.5;
              if (audio.sfx) audio.sfx('honk');
            }
          }
          o.lane = utils.clamp(o.lane, -0.95, 0.95);
          o.steer += (utils.clamp(step / Math.max(dt, 1e-6) / 0.7, -1, 1) - o.steer) * Math.min(1, dt * 5);
        }
        o.x = o.lane + 0.04 * Math.sin(t + o.phase);
        hopOpponent(o, from, dt);
      }
    }

    r.update = function (dt) {
      t += dt;
      flash = Math.max(0, flash - dt * 2.5);
      const fromZ = r.carZ();
      const wantPeek = r.stopZ !== null && r.stopZ - fromZ < 700 ? 1 : 0;
      peek += utils.clamp(wantPeek - peek, -1.6 * dt, 1.6 * dt);
      if (r.stopScene) r.stopScene.t += dt;
      r.scenes.forEach(function (s) { if (s.open !== null) s.open += dt; });
      r.boostT = Math.max(0, r.boostT - dt);
      surge += utils.clamp((r.boostT > 0 ? 1 : 0) - surge, -1.6 * dt, 4 * dt);
      if (r.state === 'running') {
        const boosting = r.boostT > 0;
        const max = race.MAX_SPEED * (boosting ? race.BOOST * (r.power === 'fast' ? 1.08 : 1) : r.speedCap);
        if (r.speed < max) r.speed = Math.min(max, r.speed + ACCEL * (boosting ? 3 : 1) * dt);
        else r.speed = Math.max(max, r.speed - ACCEL * dt);
      } else if (r.stopZ !== null) {
        // Рівномірне гальмування рівно до сцени.
        const left = r.stopZ - r.carZ();
        r.speed = left <= 1 ? 0 : Math.min(r.speed, Math.max(60, Math.sqrt(2 * brake * left)));
      } else {
        // На зупинці гальмуємо швидко, після фінішу плавно котимось далі під аркою.
        r.speed = Math.max(0, r.speed - ACCEL * (r.state === 'finished' ? 0.8 : 3) * dt);
      }

      const seg = road.findSegment(r.segments, r.carZ());
      let move = 0;
      if (r.state === 'running') {
        if (pointerX !== null) {
          const step = 3.5 * dt;
          move = utils.clamp((pointerX * 2 - 1) * 1.1 - r.playerX, -step, step);
        } else {
          if (keyLeft) move -= 1.8 * dt;
          if (keyRight) move += 1.8 * dt;
        }
      }
      // Чекаємо посередині дороги, щоб усю сцену було видно.
      if (r.stopZ !== null) move = utils.clamp(-r.playerX, -0.9 * dt, 0.9 * dt) * Math.min(1, r.speed / 400);
      const before = r.playerX;
      r.playerX += move;
      // Дуже м'яке знесення в повороті: його видно, але маленьку дитину не викидає з дороги.
      r.playerX -= dt * 0.07 * (r.speed / race.MAX_SPEED) * seg.curve;
      r.playerX = utils.clamp(r.playerX, -race.MAX_X, race.MAX_X);
      // Куди повернута машина: рух убік + сам поворот дороги.
      const ratio = r.speed / race.MAX_SPEED;
      const sideways = dt > 0 && Math.abs(r.playerX - before) > 1e-6 ? move / dt / 1.8 : 0;
      const steerGoal = utils.clamp(utils.clamp(sideways, -1, 1) * 0.85 + seg.curve / 6 * 0.55 * Math.min(1, ratio), -1, 1);
      steer += (steerGoal - steer) * Math.min(1, dt * 7);
      r.steer = steer;
      bgShift += seg.curve * ratio * dt * 60;

      r.playerZ = Math.min(r.playerZ + r.speed * dt, (r.segments.length - 4) * road.SEG_LEN - road.CAR_DZ);
      if (r.stopZ !== null) r.playerZ = Math.min(r.playerZ, Math.max(r.stopZ - road.CAR_DZ, r.playerZ - r.speed * dt));

      updateJump(dt, fromZ);
      if (r.state === 'running') { takeStars(fromZ); takePads(fromZ); takeSpecials(fromZ); chase(dt); }
      wobble = Math.max(0, wobble - dt * 1.1);

      const cur = road.findSegment(r.segments, r.carZ());
      for (let i = 0; i < cur.sprites.length; i++) {
        const sp = cur.sprites[i];
        if (sp.key === '🚧' && !sp.hit && r.lift < 120 && Math.abs(sp.offset) < 1 && Math.abs(r.playerX - sp.offset) < 0.3) {
          sp.hit = true;
          sp.hitAt = t; // конус смішно відлітає вгору
          sp.dir = r.playerX < sp.offset ? 1 : -1;
          if (r.power === 'strong') { if (r.onSmash) r.onSmash(); } // цим машинам перешкоди байдужі
          else r.speed *= (sp.kind || 'cone') === 'cone' ? 0.6 : 0.8;
          sparkle(8, { snow: '#FFFFFF', box: '#D7A86E', ball: '#FFEB3B' }[sp.kind] || '#FFAB40');
          if (r.power !== 'strong') r.playerX = utils.clamp(r.playerX + (r.playerX < sp.offset ? -0.3 : 0.3), -race.MAX_X, race.MAX_X);
          if (audio.sfx) audio.sfx(sp.kind === 'ball' ? 'jump' : 'crash');
        }
      }

      if (r.state === 'running' && r.carZ() >= r.length) {
        r.state = 'finished';
        releaseDogs();
        party = 0;
        if (r.onFinish) r.onFinish();
      }

      updateOpponents(dt);
      updateEscort(dt);
      updateDogs(dt);
      celebrate(dt);
      if (world) world.update(dt, r.carZ());

      const alive = [];
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.life -= dt;
        p.vy += 500 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.life > 0) alive.push(p);
      }
      particles = alive;

      if (audio.engine) audio.engine(r.speed / race.MAX_SPEED);
      if (r.onTick) r.onTick(r, dt);
    };
    function polygon(x1, y1, x2, y2, x3, y3, x4, y4, color) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
      ctx.closePath();
      ctx.fill();
    }

    // Псевдовипадкове, але стале число для i-го елемента тла (вершини, будинку).
    function noise(i) {
      const v = Math.sin(i * 127.1 + 11.7) * 43758.5453;
      return v - Math.floor(v);
    }

    // Малює повторювані елементи тла з паралаксом: fn(індекс, лівий край).
    function parallax(step, shift, W, fn) {
      const first = Math.floor(shift / step) - 1;
      for (let i = first; i * step - shift < W + step; i++) fn(i, i * step - shift);
    }

    function drawPeaks(pal, horizon, W, H, shift) {
      const span = Math.max(W * 0.16, H * 0.2);
      parallax(span, shift * 0.3, W, function (i, x) {
        const h = H * (0.14 + 0.13 * noise(i));
        const cx = x + span / 2;
        const hw = span * 0.95;
        ctx.fillStyle = pal.hillFar;
        ctx.beginPath();
        ctx.moveTo(cx - hw, horizon + 2); ctx.lineTo(cx, horizon - h); ctx.lineTo(cx + hw, horizon + 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF'; // снігова шапка із зубчиками
        ctx.beginPath();
        ctx.moveTo(cx, horizon - h);
        ctx.lineTo(cx + hw * 0.3, horizon - h * 0.7);
        ctx.lineTo(cx + hw * 0.12, horizon - h * 0.76);
        ctx.lineTo(cx, horizon - h * 0.64);
        ctx.lineTo(cx - hw * 0.12, horizon - h * 0.76);
        ctx.lineTo(cx - hw * 0.3, horizon - h * 0.7);
        ctx.fill();
      });
      ctx.fillStyle = pal.hillNear;
      ctx.beginPath();
      ctx.moveTo(0, horizon + 2);
      for (let x = 0; x <= W + 12; x += 12) {
        ctx.lineTo(x, horizon - H * 0.03 - H * 0.035 * (1 + Math.sin((x + shift * 0.6) / W * 9)));
      }
      ctx.lineTo(W, horizon + 2);
      ctx.fill();
    }

    function drawSea(pal, horizon, W, H, shift) {
      const top = horizon - H * 0.09;
      ctx.fillStyle = pal.hillFar;
      ctx.fillRect(0, top, W, horizon - top + 2);
      ctx.fillStyle = pal.hillNear;
      ctx.fillRect(0, top + (horizon - top) * 0.55, W, (horizon - top) * 0.45 + 2);
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; // відблиски на хвилях
      parallax(W * 0.09, shift * 0.3, W, function (i, x) {
        const y = top + (horizon - top) * (0.15 + 0.75 * noise(i));
        ctx.fillRect(x + Math.sin(t * 1.5 + i) * W * 0.01, y, W * 0.035, Math.max(1, H * 0.003));
      });
      parallax(W * 1.7, shift * 0.3, W, function (i, x) { // маяк на острівці
        const lx = x + W * 0.35;
        const lh = H * 0.17;
        const lw = lh * 0.2;
        ctx.fillStyle = '#8D6E63';
        ctx.beginPath();
        ctx.ellipse(lx, horizon - H * 0.035, lw * 2.2, H * 0.016, 0, 0, Math.PI * 2);
        ctx.fill();
        for (let k = 0; k < 5; k++) {
          ctx.fillStyle = k % 2 ? '#FFFFFF' : '#E53935';
          ctx.fillRect(lx - lw / 2, horizon - H * 0.04 - lh * 0.16 * (k + 1), lw, lh * 0.16 + 1);
        }
        ctx.fillStyle = Math.sin(t * 3) > 0 ? '#FFF59D' : '#FFC107';
        ctx.fillRect(lx - lw * 0.35, horizon - H * 0.04 - lh * 0.95, lw * 0.7, lh * 0.15);
        ctx.fillStyle = '#37474F';
        ctx.beginPath();
        ctx.moveTo(lx - lw * 0.6, horizon - H * 0.04 - lh * 0.95);
        ctx.lineTo(lx, horizon - H * 0.04 - lh * 1.15);
        ctx.lineTo(lx + lw * 0.6, horizon - H * 0.04 - lh * 0.95);
        ctx.fill();
      });
      ctx.strokeStyle = '#FFFFFF'; // чайки махають крилами
      ctx.lineWidth = Math.max(1.5, H * 0.004);
      for (let i = 0; i < 4; i++) {
        const gx = ((i * 0.31 * W + t * W * 0.03) % (W * 1.2)) - W * 0.1;
        const gy = horizon * (0.45 + 0.1 * Math.sin(i * 2 + t * 0.6));
        const wing = Math.min(W, H) * 0.02;
        const flap = Math.sin(t * 6 + i * 2) * wing * 0.5;
        ctx.beginPath();
        ctx.moveTo(gx - wing, gy - flap); ctx.lineTo(gx, gy); ctx.lineTo(gx + wing, gy - flap);
        ctx.stroke();
      }
    }

    function drawSkyline(pal, horizon, W, H, shift) {
      [[0.3, pal.hillFar, 0.2, 0.06], [0.6, pal.hillNear, 0.13, 0.05]].forEach(function (layer, li) {
        const bw = Math.max(W * layer[3], H * 0.055);
        parallax(bw, shift * layer[0], W, function (i, x) {
          const h = H * layer[2] * (0.45 + 0.55 * noise(i + li * 50));
          ctx.fillStyle = layer[1];
          ctx.fillRect(x, horizon - h, bw * 0.92, h + 2);
          ctx.fillStyle = 'rgba(255,249,196,0.75)';
          const rows = Math.floor(h / (bw * 0.36));
          for (let k = 0; k < rows; k++) {
            if (noise(i * 7 + k) > 0.35) ctx.fillRect(x + bw * 0.18, horizon - h + bw * (0.14 + 0.36 * k), bw * 0.18, bw * 0.18);
            if (noise(i * 13 + k) > 0.35) ctx.fillRect(x + bw * 0.55, horizon - h + bw * (0.14 + 0.36 * k), bw * 0.18, bw * 0.18);
          }
        });
      });
    }
    const BACKGROUNDS = { peaks: drawPeaks, sea: drawSea, skyline: drawSkyline };

    function drawFarTrain(horizon, W, H) {
      const u = Math.max(W * 0.04, H * 0.035);
      const x = W + u - ((t * W * 0.05) % (W + u * 8));
      const y = horizon - H * 0.012;
      ctx.fillStyle = '#6D4C41';
      ctx.fillRect(0, y, W, Math.max(2, H * 0.005));
      sprites.drawLoco(ctx, x, y, u, t);
      for (let i = 1; i < 5; i++) sprites.drawWagon(ctx, x + u * i, y, u, i);
    }

    // Частка ширини дороги, яку займає машина: на вузькому телефоні більша.
    function carScale(W, H) {
      return utils.lerp(0.27, 0.185, utils.clamp(W / H - 0.6, 0, 1));
    }

    // Та сама точка дороги, що й сегмент, але на dz ближче до камери.
    function nearOf(seg, W, H) {
      const camY = seg.p1.camera.y;
      const camZ = seg.p1.camera.z;
      const roadX = seg.p1.screen.x - W / 2;
      return function (dz) {
        const z = Math.max(150, camZ - dz);
        const k = road.camDepth / z;
        return { x: W / 2 + roadX * camZ / z, y: H / 2 - k * camY * H / 2, half: k * road.ROAD_WIDTH * W / 2,
          u: Math.min(W, H) * 0.5 * VIEW / z };
      };
    }

    function drawScene(scene, seg, W, H) {
      const camZ = seg.p1.camera.z;
      const near = nearOf(seg, W, H);
      const g = near(0);
      g.near = near;
      g.fade = utils.clamp((camZ - 500) / 400, 0, 1);
      ctx.save();
      ctx.globalAlpha = g.fade;
      if (scene.type === 'train') { ctx.globalAlpha = 1; drawTrainScene(ctx, W, g, scene, t); }
      else if (g.fade <= 0) { ctx.restore(); return; }
      else if (scene.type === 'police') drawPoliceScene(ctx, W, g, scene, t, g.half * carScale(W, H) * 1.25);
      else drawRoadworkScene(ctx, W, g, scene, t);
      ctx.restore();
    }

    function drawRoadSprite(sp, seg, W, H) {
      if (sp.type === 'scene') { drawScene(sp.scene, seg, W, H); return; }
      const s = seg.p1.screen;
      const x = s.x + s.w * sp.offset;
      const near = seg.p1.camera.z;
      if (sp.type === 'star') {
        if (sp.got || r.stopScene) return;
        const fade = utils.clamp((near - 350) / 350, 0, 1);
        if (fade <= 0) return;
        const size = s.w * 0.06;
        // Магніт: зірка сама пливе до машини.
        const pull = r.power === 'magnet' ? utils.clamp((3200 - near) / 2000, 0, 1) : 0;
        ctx.globalAlpha = fade;
        sprites.drawStar(ctx, s.x + s.w * utils.lerp(sp.offset, r.playerX, pull * (Math.abs(sp.offset - r.playerX) < 1.1 ? 1 : 0)), s.y - s.scale * H / 2 * (sp.h * 0.92 + 40) - size * 1.3, size, t + seg.index * 0.12);
        ctx.globalAlpha = 1;
        return;
      }
      if (sp.type === 'ramp') {
        const fade = utils.clamp((near - 420) / 300, 0, 1);
        if (fade <= 0) return;
        const at = nearOf(seg, W, H);
        const a = at(0);
        const b = at(-420);
        const rh = RAMP_HALF * (sp.mega ? 1.5 : 1);
        ctx.globalAlpha = fade;
        sprites.drawRamp(ctx, { x: a.x + a.half * sp.offset, y: a.y, half: a.half * rh },
          { x: b.x + b.half * sp.offset, y: b.y, half: b.half * rh }, b.half * (sp.mega ? 0.34 : 0.24), t, sp.mega);
        ctx.globalAlpha = 1;
        return;
      }
      if (sp.type === 'fan') {
        if (near < 350 || x < -s.w * 0.2 || x > W + s.w * 0.2) return;
        sprites.drawFan(ctx, sp.key, x, s.y, s.w * 0.26, sp.n, t);
        return;
      }
      if (sp.type === 'arch') {
        sprites.drawArch(ctx, sp.style, s.x, s.y, s.w, s.scale * H / 2, sp.n, t);
        return;
      }
      if (sp.type === 'patch') {
        const at = nearOf(seg, W, H), a = at(0), b = at(-520);
        ctx.globalAlpha = utils.clamp((near - 300) / 300, 0, 1);
        sprites.drawPatch(ctx, sp.style, (a.x + a.half * sp.offset + b.x + b.half * sp.offset) / 2, (a.y + b.y) / 2, (a.half + b.half) / 2 * 0.42, Math.max(2, (a.y - b.y) / 2));
        ctx.globalAlpha = 1;
        return;
      }
      if (sp.type === 'pad') {
        const at = nearOf(seg, W, H);
        ctx.globalAlpha = utils.clamp((near - 350) / 300, 0, 1);
        for (let k = 0; k < 3; k++) { // три стрілки, вогник біжить уперед
          const a = at(-k * 230), m = at(-k * 230 - 150), b = at(-k * 230 - 300);
          const hw = 0.27;
          ctx.fillStyle = Math.floor(t * 9) % 3 === k ? '#FFFFFF' : '#18E0FF';
          ctx.beginPath();
          ctx.moveTo(a.x + a.half * (sp.offset - hw), a.y); ctx.lineTo(m.x + m.half * sp.offset, m.y); ctx.lineTo(a.x + a.half * (sp.offset + hw), a.y);
          ctx.lineTo(m.x + m.half * (sp.offset + hw), m.y); ctx.lineTo(b.x + b.half * sp.offset, b.y); ctx.lineTo(m.x + m.half * (sp.offset - hw), m.y);
          ctx.closePath(); ctx.fill();
        }
        ctx.globalAlpha = 1;
        return;
      }
      if (sp.type === 'sign' || sp.type === 'finish') {
        // Арка над головою м'яко зникає, коли камера проїжджає крізь неї.
        const fade = utils.clamp((near - 450) / 400, 0, 1);
        if (fade <= 0) return;
        const unit = s.scale * H / 2; // пікселів на світову одиницю по вертикалі
        ctx.globalAlpha = fade;
        if (sp.type === 'finish') {
          sprites.drawFinish(ctx, x, s.y, s.w, Math.max(unit * 1500, s.w * 0.55));
        } else {
          // Здалеку табличка більша за справжню, щоб літеру було видно раніше; зблизька — точно над смугою.
          const big = 1 + (W < H ? 1.1 : 0.6) * utils.clamp((near - 2500) / 6500, 0, 1);
          const bottom = Math.max(unit * 420, s.w * carScale(W, H) * 1.05);
          sprites.drawSign(ctx, s.x + s.w * sp.offset * big, s.y, s.w * sp.width * big, bottom, sp.key, sp.state);
        }
        ctx.globalAlpha = 1;
        return;
      }
      const w = s.w * 0.4 * (sp.scale || 1);
      if (sp.pool && s.w > W * 0.09) { // світло ліхтаря на дорозі
        const pw = s.w * 1.7;
        ctx.drawImage(worlds.sprite('pool', 256), s.x + s.w * sp.offset * 0.45 - pw / 2, s.y - pw * 0.1, pw, pw * 0.105);
      }
      if (sp.key === '🚧') {
        if (r.stopScene) return;
        const cw = s.w * 0.2;
        if (!sp.hit) { sprites.drawBump(ctx, sp.kind, x, s.y, cw); return; }
        const k = (t - sp.hitAt) / 0.8; // політ збитого конуса
        if (k > 1) return;
        ctx.save();
        ctx.translate(x + sp.dir * cw * 4 * k, s.y - cw * 6 * k * (1.2 - k));
        ctx.rotate(sp.dir * k * 9);
        sprites.drawBump(ctx, sp.kind, 0, cw / 2, cw);
        ctx.restore();
        return;
      }
      if (x + w / 2 < 0 || x - w / 2 > W) return;
      if (worlds.has(sp.key)) { worlds.drawSprite(ctx, sp.key, x, s.y, w, t, seg.index, sp.offset); return; }
      sprites.drawSprite(ctx, sprites.emoji(sp.key, w > 110 ? 256 : 128), x, s.y, w);
    }

    function dogHeight(half, W, H) { return half * carScale(W, H) * 0.62; }

    function drawOpponent(o, seg, W, H) {
      const k = (o.z - seg.index * road.SEG_LEN) / road.SEG_LEN;
      const a = seg.p1.screen;
      const b = seg.p2.screen;
      if (seg.p1.camera.z < 300) return;
      const half = utils.lerp(a.w, b.w, k);
      const x = utils.lerp(a.x, b.x, k) + half * o.x;
      if (o.dog) {
        sprites.drawHusky(ctx, x, utils.lerp(a.y, b.y, k), dogHeight(half, W, H), o.dog, { run: o.t * 15 + o.side, t: o.t });
        return;
      }
      if (o.show) { // сюрприз траси
        world.drawMover(ctx, o, x, utils.lerp(a.y, b.y, k), a.scale * H / 2, o.z - r.playerZ, W, H, t);
        return;
      }
      const dz = o.z - r.playerZ;
      // Машина ліворуч від камери показує правий борт, на повороті — повертається разом із дорогою.
      const bearing = Math.atan2((x - W / 2) / (a.scale * W / 2), dz);
      const heading = Math.atan(seg.bend / road.SEG_LEN);
      // Хто відстав і опинився між камерою та нами, той тане, а не затуляє дорогу.
      const fade = utils.clamp((dz - 420) / 320, 0, 1);
      if (fade <= 0) return;
      ctx.globalAlpha = fade;
      sprites.drawCar(ctx, x, utils.lerp(a.y, b.y, k), half * carScale(W, H), o.carDef, {
        driver: o.charDef, steer: o.steer * 0.7, view: heading - bearing, lift: (o.lift || 0) * a.scale * H / 2, brake: r.state === 'paused' && o !== r.escort, night: trackDef.headlights, t: t
      });
      ctx.globalAlpha = 1;
    }

    function drawPlayer(W, H) {
      const z = road.CAR_DZ;
      const half = road.camDepth / z * road.ROAD_WIDTH * W / 2;
      const unit = road.camDepth / z * H / 2;
      const w = half * carScale(W, H);
      const ground = H / 2 + unit * (road.CAM_HEIGHT + r.lift * CAM_FOLLOW);
      // Конуси й поліцейський стоять вище за SCENE_LINE екрана: туди машина на зупинці не дістає.
      const y = ground + utils.easeInOut(peek) * Math.max(0, SCENE_LINE * H - (ground - sprites.carTop(r.carDef) * w));
      const squash = landT < 0.35 ? Math.sin(landT / 0.35 * Math.PI) * w * 0.05 : 0; // присіла після стрибка
      const bounce = squash + (r.speed > 0 ? Math.sin(t * 22) * H * 0.0015 * (Math.abs(r.playerX) > 1 ? 4 : 1) : 0);
      const joy = party === null ? 0 : utils.clamp(1 - party / PARTY, 0, 1);
      const twist = joy && Math.sin(party * 6) * 0.95 * Math.min(1, joy * 3);
      const skip = joy && Math.abs(Math.sin(party * 6)) * w * 0.16 * joy;
      sprites.drawCar(ctx, W / 2, y + bounce, w, r.carDef, {
        driver: r.playerChar, steer: steer, view: Math.sin((1 - wobble) * 14) * 0.9 * wobble + twist, brake: r.state === 'paused', boost: r.boostT > 0, night: trackDef.headlights, t: t, lift: r.lift * unit + skip
      });
      const seat = sprites.seat(r.carDef);
      r.dogs.forEach(function (d) { // хаскі стрибає з дороги на своє місце
        if (d.hop <= 0) return;
        const k = utils.easeInOut(d.hop);
        const fromX = W / 2 + half * (d.x - r.playerX);
        const h = dogHeight(half, W, H);
        sprites.drawHusky(ctx, utils.lerp(fromX, W / 2 + d.side * seat.x * w, k),
          y + bounce - utils.lerp(0, seat.y * w, k) - Math.sin(Math.PI * d.hop) * h * 0.9, h, d.dog,
          { sit: d.home, run: 1.3, t: t, shadow: seat.y === 0 && d.home });
      });
    }

    function drawSpeedLines(W, H) {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = Math.max(2, W * 0.003);
      for (let i = 0; i < 18; i++) {
        const a = i / 18 * Math.PI * 2 + 0.17;
        const k = (t * 3 + noise(i)) % 1;
        const from = 0.45 + 0.4 * k;
        ctx.beginPath();
        ctx.moveTo(W / 2 + Math.cos(a) * W * from, H / 2 + Math.sin(a) * H * from);
        ctx.lineTo(W / 2 + Math.cos(a) * W * (from + 0.12), H / 2 + Math.sin(a) * H * (from + 0.12));
        ctx.stroke();
      }
    }

    // Порошинки обабіч дороги в космосі: без землі саме вони показують швидкість.
    function spaceDust(p, i, H) {
      const size = Math.max(1, Math.min(H * 0.008, p.w * 0.012));
      ctx.fillStyle = i % 2 ? '#FFFFFF' : '#9FE8FF';
      for (let k = 0; k < 4; k++) {
        ctx.fillRect(p.x + p.w * (k % 2 ? 1 : -1) * (1.6 + 5 * noise(i * 3 + k)), p.y - p.scale * H * 180 * noise(i + k * 9), size, size);
      }
    }

    // Світло фар на дорозі: d — скільки сегментів попереду машини. Прямий промінь, що згасає.
    const BEAM = 26;
    function headlight(p1, p2, d, W) {
      if (d < 0 || d > BEAM) return;
      const color = 'rgba(255,240,170,' + (0.17 * (1 - d / BEAM)).toFixed(3) + ')';
      for (let k = 1; k > 0.3; k -= 0.2) { // вужчі шари поверх ширших: край м'який
        const h1 = p1.w * (0.08 + 0.05 * d) * k;
        const h2 = p2.w * (0.08 + 0.05 * (d + 1)) * k;
        polygon(W / 2 - h1, p1.y, W / 2 + h1, p1.y, W / 2 + h2, p2.y, W / 2 - h2, p2.y, color);
      }
    }

    const WEATHER_AT = 26; // ближче за стільки сегментів сніг уже нічого не закриває
    const SCENE_LINE = 0.75;
    const CAM_FOLLOW = 0.4; // у стрибку камера трохи піднімається за машиною

    r.draw = function () {
      if (!ctx) return;
      const W = canvas.width;
      const H = canvas.height;
      if (!W || !H) return;
      const pal = trackDef.palette;
      const horizon = H / 2;
      ctx.save();
      if (surge > 0) {
        const zoom = 1 + 0.09 * utils.easeInOut(surge);
        ctx.translate(W / 2, H * 0.62); ctx.scale(zoom, zoom); ctx.translate(-W / 2, -H * 0.62);
      }

      if (world) world.drawSky(ctx, W, H, bgShift * W / 900, t, !!r.stopScene);
      else {
        const sky = ctx.createLinearGradient(0, 0, 0, horizon);
        sky.addColorStop(0, pal.skyTop);
        sky.addColorStop(1, pal.skyBottom);
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, H);

        const cloud = sprites.emoji('☁️', 128);
        const cloudW = Math.max(W * 0.08, H * 0.08);
        for (let i = 0; i < 4; i++) {
          const span = W + cloudW * 2;
          const cx = ((((i * 0.27 + 0.1) * W + t * 10 - bgShift * 0.1) % span) + span) % span - cloudW;
          sprites.drawSprite(ctx, cloud, cx, horizon * (0.3 + 0.15 * (i % 2)), cloudW);
        }
        (BACKGROUNDS[trackDef.bg] || drawPeaks)(pal, horizon, W, H, bgShift * W / 900);
      }
      // Під час запитання на екрані лише те, що треба рахувати: без зайвого потяга й конусів.
      if (trackDef.bgTrain && !r.stopScene) drawFarTrain(horizon, W, H);
      if (trackDef.bgBoats) {
        const boats = ['⛵', '🚤', '⛵'];
        const bw = Math.max(W * 0.04, H * 0.04);
        for (let i = 0; i < boats.length; i++) {
          sprites.drawSprite(ctx, sprites.emoji(boats[i], 128), (0.15 + 0.33 * i) * W,
            horizon - H * 0.02 + Math.sin(t * 2 + i * 1.7) * H * 0.004, bw);
        }
      }

      // Базова заливка землі під горизонтом — щоб за краєм дороги не проступало небо.
      const floating = !!world && world.whole; // у космосі землі немає: дорога ширяє
      if (!floating) {
        ctx.fillStyle = pal.ground;
        ctx.fillRect(0, horizon, W, H - horizon);
      }

      const fly = r.intro; // камера дрона або камера за машиною
      const camZ = fly ? fly.z : r.playerZ;
      const baseSeg = road.findSegment(r.segments, camZ);
      const basePercent = (camZ % road.SEG_LEN) / road.SEG_LEN;
      const camY = fly ? smoothY(camZ) + road.CAM_HEIGHT + fly.h : road.camY(r.segments, camZ) + r.lift * CAM_FOLLOW;
      const camX = (fly ? fly.x : r.playerX) * road.ROAD_WIDTH;
      let maxY = H;
      const beam = [];
      let x = 0;
      let dx = -(baseSeg.curve * basePercent);

      for (let n = 0; n < road.DRAW_DIST; n++) {
        const segIdx = baseSeg.index + n;
        if (segIdx >= r.segments.length) break; // не «загортаємо» трасу — дорога чесно закінчується
        const seg = r.segments[segIdx];
        road.project(seg.p1, camX - x, camY, camZ, W, H);
        road.project(seg.p2, camX - x - dx, camY, camZ, W, H);
        x += dx;
        dx += seg.curve;
        seg.bend = dx;
        seg.clip = maxY;
        if (seg.p1.camera.z <= road.camDepth || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxY) continue;
        const p1 = seg.p1.screen;
        const p2 = seg.p2.screen;
        const lap = surge > 0 ? 1 : 0;   // коли світ збільшено, смуги мають перекриватись, інакше між ними щілини:
        const under = p1.y + lap, low = under + lap; // дорога заходить далі за землю
        const light = seg.color === 0;
        if (!floating) {
          ctx.fillStyle = light ? pal.groundAlt : pal.ground;
          ctx.fillRect(0, p2.y, W, under - p2.y);
        } else if (segIdx % 3 === 0) spaceDust(p1, segIdx, H);
        if (trackDef.glow) polygon(p1.x - p1.w * 1.32, under, p1.x + p1.w * 1.32, under, p2.x + p2.w * 1.32, p2.y, p2.x - p2.w * 1.32, p2.y, trackDef.glow);
        polygon(p1.x - p1.w - p1.w / 6, low, p1.x - p1.w, low, p2.x - p2.w, p2.y, p2.x - p2.w - p2.w / 6, p2.y, light ? pal.rumbleA : pal.rumbleB);
        polygon(p1.x + p1.w + p1.w / 6, low, p1.x + p1.w, low, p2.x + p2.w, p2.y, p2.x + p2.w + p2.w / 6, p2.y, light ? pal.rumbleA : pal.rumbleB);
        const rainbow = trackDef.rainbow; // райдужна дорога: кольори плавно міняються вздовж
        polygon(p1.x - p1.w, low, p1.x + p1.w, low, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y,
          rainbow ? rainbow[Math.floor(segIdx / road.RUMBLE) % rainbow.length] : light ? pal.road : pal.roadAlt);
        if (trackDef.headlights && !fly) beam.push([p1, p2, segIdx - r.carZ() / road.SEG_LEN]);
        if (light) polygon(p1.x - p1.w / 32, low, p1.x + p1.w / 32, low, p2.x + p2.w / 32, p2.y, p2.x - p2.w / 32, p2.y, pal.lane);
        maxY = p2.y;
      }

      beam.forEach(function (b) { headlight(b[0], b[1], b[2], W); }); // поверх готової дороги, щоб смуги його не перекривали

      // Предмети від дальніх до ближніх; машина гравця — на своєму місці в цьому порядку.
      const carSeg = Math.floor(r.carZ() / road.SEG_LEN);
      const rivals = fly ? [] : r.opponents.concat(r.escort || [], world ? world.movers() : [], r.dogs.filter(function (d) { return d.hop <= 0; })).sort(function (a, b) { return b.z - a.z; });
      for (let n = road.DRAW_DIST - 1; n >= 1; n--) {
        if (n === WEATHER_AT && world) world.drawWeather(ctx, W, H, t, bgShift * W / 900);
        const segIdx = baseSeg.index + n;
        if (segIdx >= r.segments.length) continue;
        const seg = r.segments[segIdx];
        const mine = rivals.filter(function (o) { return Math.floor(o.z / road.SEG_LEN) === segIdx; });
        if (seg.clip > 0 && seg.p1.camera.z > 250 && (seg.sprites.length || mine.length)) {
          const scene = seg.sprites.filter(function (s) { return s.type === 'scene'; })[0];
          ctx.save();
          ctx.beginPath();
          // Ховаємо те, що за ближчим пагорбом. Шлагбаум і конуси стоять трохи ближче
          // за свій сегмент, тож сцену на видноті не обрізаємо.
          ctx.rect(0, 0, W, scene && seg.p1.screen.y <= seg.clip + 2 ? H : seg.clip);
          ctx.clip();
          for (let i = 0; i < seg.sprites.length; i++) drawRoadSprite(seg.sprites[i], seg, W, H);
          for (let i = 0; i < mine.length; i++) drawOpponent(mine[i], seg, W, H);
          ctx.restore();
        }
        if (segIdx === carSeg && !fly && !r.hidden) drawPlayer(W, H);
      }

      ctx.restore();
      if (r.boostT > 0) drawSpeedLines(W, H);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        ctx.globalAlpha = Math.min(1, p.life);
        if (p.star) { sprites.drawStar(ctx, p.x, p.y, p.size * 1.6, t); continue; }
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
      ctx.globalAlpha = 1;
      if (fly) {
        const k = fly.t / INTRO_SEC;
        const dw = Math.min(W, H) * 0.42;
        sprites.drawDrone(ctx, W / 2 + Math.sin(k * 7 + 0.9) * W * 0.12, H * 0.36 + Math.sin(t * 5) * H * 0.012, dw, t, Math.cos(k * 7 + 0.9) * 0.16);
      }
      const white = Math.max(flash, fly ? 1 - (INTRO_SEC - fly.t) / 0.2 : 0);
      if (white > 0) {
        ctx.fillStyle = 'rgba(255,255,255,' + Math.min(1, white).toFixed(3) + ')';
        ctx.fillRect(0, 0, W, H);
      }
    };
    // Дрон не повторює кожен горбик, а пливе над ними.
    function smoothY(z) {
      let y = 0;
      for (let i = 0; i < 9; i++) y += road.yAt(r.segments, z + i * 3 * road.SEG_LEN);
      return y / 9;
    }

    return r;
  };

  root.race = race;
  if (typeof module !== 'undefined' && module.exports) module.exports = race;
})(typeof window !== 'undefined' ? (window.RG = window.RG || {}) : {});
