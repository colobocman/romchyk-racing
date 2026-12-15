(function (root) {
  'use strict';
  const utils = (typeof require !== 'undefined') ? require('./utils.js') : root.utils;
  const road = (typeof require !== 'undefined') ? require('./road.js') : root.road;
  const sprites = (typeof require !== 'undefined') ? require('./sprites.js') : root.sprites;
  const audio = (typeof require !== 'undefined') ? require('./audio.js') : root.audio;
  const race = {};

  race.MAX_SPEED = road.SEG_LEN * 12;
  const ACCEL = race.MAX_SPEED / 3;

  race.rubberBand = function (playerZ, oppZ, base) {
    return base * utils.clamp(1 + (playerZ - oppZ) / 8000, 0.6, 1.15);
  };

  race.MAX_X = 1.15;        // далі узбіччя не пускаємо: там дерева й будинки
  race.BOOST = 1.3;         // турбо за правильну відповідь
  const RUNOFF = 33;        // 33*3 сегментів після фінішу, щоб дорога не обривалась перед очима

  // Розмір декорацій відносно одне одного: квітка не має бути завбільшки з дерево.
  const SCENERY_SCALE = {
    '🌲': 1.5, '🌳': 1.4, '🌴': 1.5, '🪨': 0.6, '🌼': 0.35, '🌺': 0.4, '🐚': 0.3, '⛱️': 0.8,
    '🏢': 2.4, '🏫': 2, '🏪': 1.7, '🏠': 1.6, '🚦': 0.9
  };

  function decorate(segments, scenery) {
    if (!scenery || scenery.length === 0) return;
    let i = utils.randInt(2, 4);
    while (i < segments.length) {
      [-1, 1].forEach(function (side) {
        const key = utils.pick(scenery);
        const scale = (SCENERY_SCALE[key] || 1) * (0.85 + Math.random() * 0.35);
        // Чим більший предмет, тим далі від дороги — щоб не наїжджав на узбіччя.
        segments[i].sprites.push({ key: key, offset: side * (1.28 + 0.2 * scale + Math.random() * 1.1), scale: scale });
      });
      i += utils.randInt(2, 4);
    }
  }

  // М'які перешкоди: кілька конусів прямо на дорозі (|offset| < 1), щоб
  // зіткнення (веселий звук + коротке сповільнення) траплялося в реальній грі.
  // Частки обрані подалі від воріт (GATE_FRACS в events.js) та сюжетних
  // зупинок (STOP_FRACS): на повних трасах відстань до будь-якої події
  // не менша за ~10 сегментів.
  race.CONE_FRACS = [0.15, 0.29, 0.45, 0.63, 0.76, 0.93];
  const CONE_LANES = [-0.6, 0, 0.6];

  function placeCones(segments, count) {
    for (let i = 0; i < race.CONE_FRACS.length; i++) {
      const idx = Math.min(Math.floor(race.CONE_FRACS[i] * count), count - 1);
      segments[idx].sprites.push({ key: '🚧', offset: CONE_LANES[i % CONE_LANES.length], scale: 1 });
    }
  }

  // Сюжетна сцена стоїть НА дорозі попереду: baseY — екранна висота дороги в цьому місці.
  function drawStopScene(ctx, w, h, scene, baseY) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    if (scene.type === 'train') {
      // Переїзд: рейки впоперек дороги, потяг і рівно scene.count вагонів.
      const u = Math.min(w * 0.96 / (scene.count + 1), h * 0.2, w * 0.24);
      ctx.fillStyle = '#8D6E63';
      ctx.fillRect(0, baseY - u * 0.05, w, u * 0.16);
      ctx.fillStyle = '#5D4037';
      for (let x = 0; x < w; x += u * 0.22) ctx.fillRect(x, baseY - u * 0.04, u * 0.08, u * 0.14);
      ctx.fillStyle = '#CFD8DC';
      ctx.fillRect(0, baseY - u * 0.02, w, Math.max(2, u * 0.03));
      ctx.fillRect(0, baseY + u * 0.06, w, Math.max(2, u * 0.03));
      const total = (scene.count + 1) * u;
      const p = utils.easeInOut(Math.min(scene.t / 2.2, 1));
      const left = utils.lerp(w + u, (w - total) / 2, p);
      sprites.drawLoco(ctx, left, baseY, u, scene.t);
      for (let i = 0; i < scene.count; i++) sprites.drawWagon(ctx, left + u * (i + 1), baseY, u, i);
      // Шлагбаум опускається ближче до нас, нижче коліс, тож вагонів не закриває.
      const by = baseY + u * 0.36;
      const arm = w * 0.34;
      const blink = Math.floor(scene.t * 3) % 2;
      [-1, 1].forEach(function (s, k) {
        const px = w / 2 + s * w * 0.4;
        ctx.fillStyle = '#ECEFF1';
        ctx.fillRect(px - u * 0.04, by - u * 0.22, u * 0.08, u * 0.42);
        ctx.fillStyle = blink === k ? '#FF1744' : '#7F0000';
        ctx.beginPath();
        ctx.arc(px, by - u * 0.26, u * 0.08, 0, Math.PI * 2);
        ctx.fill();
        ctx.save();
        ctx.translate(px, by);
        ctx.rotate(s * (1 - Math.min(scene.t, 1)) * 1.1);
        for (let i = 0; i < 6; i++) {
          ctx.fillStyle = i % 2 === 0 ? '#E53935' : '#FFFFFF';
          ctx.fillRect(s < 0 ? i * arm / 6 : -(i + 1) * arm / 6, -u * 0.04, arm / 6, u * 0.08);
        }
        ctx.restore();
      });
    } else if (scene.type === 'police') {
      // Поліцейський зупиняє нас жестом, поряд — машина з мигалками.
      const size = Math.round(Math.min(h * 0.22, w * 0.3));
      const drive = utils.easeInOut(Math.min(scene.t / 0.9, 1));
      const px = utils.lerp(w + size, w / 2 + size * 0.75, drive);
      ctx.font = size + 'px sans-serif';
      ctx.fillText('🚓', px, baseY + size * 0.1);
      ctx.font = Math.round(size * 0.8) + 'px sans-serif';
      ctx.fillText('👮', w / 2 - size * 0.45, baseY + size * 0.1);
      ctx.font = Math.round(size * 0.34) + 'px sans-serif';
      ctx.fillText('🛑', w / 2 - size * 1, baseY - size * 0.25 + Math.sin(scene.t * 5) * size * 0.04);
      const on = Math.floor(scene.t * 4) % 2 === 0;
      [['#2979FF', -0.1, on], ['#FF1744', 0.1, !on]].forEach(function (l) {
        ctx.globalAlpha = l[2] ? 0.9 : 0.25;
        ctx.fillStyle = l[0];
        ctx.beginPath();
        ctx.arc(px + l[1] * size, baseY - size * 0.62, size * 0.09, 0, Math.PI * 2);
        ctx.fill();
      });
    } else if (scene.type === 'roadwork') {
      // Трактор працює, а рівно scene.count конусів з'являються по черзі.
      const u = Math.min(w * 0.94 / (scene.count + 2.2), h * 0.15);
      const left = (w - u * (scene.count + 2)) / 2;
      ctx.fillStyle = '#6D4C41';
      ctx.fillRect(left, baseY - u * 0.02, u * (scene.count + 2), u * 0.12);
      ctx.font = Math.round(u * 1.8) + 'px sans-serif';
      ctx.fillText('🚜', left + u * 0.9, baseY + Math.sin(scene.t * 9) * u * 0.03);
      for (let i = 0; i < scene.count; i++) {
        const appear = utils.clamp(scene.t * 3 - i * 0.35, 0, 1);
        if (appear <= 0) continue;
        sprites.drawCone(ctx, left + u * (2.4 + i), baseY + u * 0.08 - (1 - appear) * u, u * 0.8);
      }
    }
    ctx.restore();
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
    const built = road.buildTrack({ layout: layout });
    const laps = built.segments.length; // сегментів до фінішної лінії
    road.addRoad(built.segments, RUNOFF, RUNOFF, RUNOFF, 0, 0);
    decorate(built.segments, trackDef.scenery);
    placeCones(built.segments, laps);
    built.segments[laps].sprites.push({ type: 'finish', offset: 0 });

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
      speedCap: 1, // біля воріт події просять їхати повільніше, щоб встигнути прочитати
      boostT: 0
    };
    // playerZ — це камера; сама машина їде на CAR_DZ попереду неї. Усі зіткнення,
    // ворота, зупинки й фініш рахуємо від машини — там, де дитина її бачить.
    r.carZ = function () { return r.playerZ + road.CAR_DZ; };
    r.boost = function (sec) { r.boostT = sec; };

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
    r.pause = function () { r.state = 'paused'; };
    r.resume = function () {
      if (r.state === 'paused') r.state = 'running';
      r.stopScene = null;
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
    function updateOpponents(dt) {
      const carZ = r.carZ();
      const left = r.length - carZ;
      bumpT = Math.max(0, bumpT - dt);
      for (let i = 0; i < r.opponents.length; i++) {
        const o = r.opponents[i];
        if (r.state !== 'paused') {
          // Суперники то виїжджають уперед, то відстають — є кого обганяти.
          // Перед фінішем пропускають дитину вперед: перемога завжди її.
          const want = left < 0.1 * r.length ? -6000 : 500 + 800 * i + 1700 * Math.sin(t * 0.22 + 1);
          const goal = race.rubberBand(carZ + want, o.z, 0.92 * race.MAX_SPEED);
          o.speed += utils.clamp(goal - o.speed, -2 * ACCEL * dt, 2 * ACCEL * dt);
          o.z += o.speed * dt;

          const dz = o.z - carZ;
          let goalLane = o.home;
          if (r.speedCap < 1 && dz > 0) goalLane = o.home < 0 ? -0.85 : 0.85; // звільняємо ворота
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
      }
    }

    r.update = function (dt) {
      t += dt;
      if (r.stopScene) r.stopScene.t += dt;
      r.boostT = Math.max(0, r.boostT - dt);
      if (r.state === 'running') {
        const boosting = r.boostT > 0;
        const max = race.MAX_SPEED * (boosting ? race.BOOST : r.speedCap);
        if (r.speed < max) r.speed = Math.min(max, r.speed + ACCEL * (boosting ? 3 : 1) * dt);
        else r.speed = Math.max(max, r.speed - ACCEL * dt);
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

      const cur = road.findSegment(r.segments, r.carZ());
      for (let i = 0; i < cur.sprites.length; i++) {
        const sp = cur.sprites[i];
        if (sp.key === '🚧' && !sp.hit && Math.abs(sp.offset) < 1 && Math.abs(r.playerX - sp.offset) < 0.3) {
          sp.hit = true;
          sp.hitAt = t; // конус смішно відлітає вгору
          sp.dir = r.playerX < sp.offset ? 1 : -1;
          r.speed *= 0.3;
          r.playerX = utils.clamp(r.playerX + (r.playerX < sp.offset ? -0.3 : 0.3), -race.MAX_X, race.MAX_X);
          if (audio.sfx) audio.sfx('crash');
        }
      }

      if (r.state === 'running' && r.carZ() >= r.length) {
        r.state = 'finished';
        if (r.onFinish) r.onFinish();
      }

      updateOpponents(dt);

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

    function drawRoadSprite(sp, seg, W, H) {
      const s = seg.p1.screen;
      const x = s.x + s.w * sp.offset;
      const near = seg.p1.camera.z;
      if (sp.type === 'sign' || sp.type === 'finish') {
        // Арка над головою м'яко зникає, коли камера проїжджає крізь неї.
        const fade = utils.clamp((near - 450) / 400, 0, 1);
        if (fade <= 0) return;
        const unit = s.scale * H / 2; // пікселів на світову одиницю по вертикалі
        ctx.globalAlpha = fade;
        if (sp.type === 'finish') {
          sprites.drawFinish(ctx, x, s.y, s.w, Math.max(unit * 1500, s.w * 0.55));
        } else {
          const bottom = Math.max(unit * 420, s.w * carScale(W, H) * 1.05);
          sprites.drawSign(ctx, x, s.y, s.w * sp.width, bottom, sp.key, sp.state);
        }
        ctx.globalAlpha = 1;
        return;
      }
      const w = s.w * 0.4 * (sp.scale || 1);
      if (sp.key === '🚧') {
        if (r.stopScene) return;
        const cw = s.w * 0.2;
        if (!sp.hit) { sprites.drawCone(ctx, x, s.y, cw); return; }
        const k = (t - sp.hitAt) / 0.8; // політ збитого конуса
        if (k > 1) return;
        ctx.save();
        ctx.translate(x + sp.dir * cw * 4 * k, s.y - cw * 6 * k * (1.2 - k));
        ctx.rotate(sp.dir * k * 9);
        sprites.drawCone(ctx, 0, cw / 2, cw);
        ctx.restore();
        return;
      }
      if (x + w / 2 < 0 || x - w / 2 > W) return;
      sprites.drawSprite(ctx, sprites.emoji(sp.key, w > 110 ? 256 : 128), x, s.y, w);
    }

    function drawOpponent(o, seg, W, H) {
      const k = (o.z - seg.index * road.SEG_LEN) / road.SEG_LEN;
      const a = seg.p1.screen;
      const b = seg.p2.screen;
      if (seg.p1.camera.z < 300) return;
      const half = utils.lerp(a.w, b.w, k);
      const x = utils.lerp(a.x, b.x, k) + half * o.x;
      const dz = o.z - r.playerZ;
      // Машина ліворуч від камери показує правий борт, на повороті — повертається разом із дорогою.
      const bearing = Math.atan2((x - W / 2) / (a.scale * W / 2), dz);
      const heading = Math.atan(seg.bend / road.SEG_LEN);
      sprites.drawCar(ctx, x, utils.lerp(a.y, b.y, k), half * carScale(W, H), o.carDef, {
        driver: o.charDef, steer: o.steer * 0.7, view: heading - bearing, brake: r.state === 'paused', t: t
      });
    }

    function drawPlayer(W, H) {
      const z = road.CAR_DZ;
      const half = road.camDepth / z * road.ROAD_WIDTH * W / 2;
      const y = H / 2 + road.camDepth / z * road.CAM_HEIGHT * H / 2;
      const bounce = r.speed > 0 ? Math.sin(t * 22) * H * 0.0015 * (Math.abs(r.playerX) > 1 ? 4 : 1) : 0;
      sprites.drawCar(ctx, W / 2, y + bounce, half * carScale(W, H), r.carDef, {
        driver: r.playerChar, steer: steer, brake: r.state === 'paused', boost: r.boostT > 0, t: t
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

    r.draw = function () {
      if (!ctx) return;
      const W = canvas.width;
      const H = canvas.height;
      if (!W || !H) return;
      const pal = trackDef.palette;
      const horizon = H / 2;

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
      ctx.fillStyle = pal.ground;
      ctx.fillRect(0, horizon, W, H - horizon);

      const baseSeg = road.findSegment(r.segments, r.playerZ);
      const basePercent = (r.playerZ % road.SEG_LEN) / road.SEG_LEN;
      const camY = road.camY(r.segments, r.playerZ);
      const camX = r.playerX * road.ROAD_WIDTH;
      let maxY = H;
      let x = 0;
      let dx = -(baseSeg.curve * basePercent);

      for (let n = 0; n < road.DRAW_DIST; n++) {
        const segIdx = baseSeg.index + n;
        if (segIdx >= r.segments.length) break; // не «загортаємо» трасу — дорога чесно закінчується
        const seg = r.segments[segIdx];
        road.project(seg.p1, camX - x, camY, r.playerZ, W, H);
        road.project(seg.p2, camX - x - dx, camY, r.playerZ, W, H);
        x += dx;
        dx += seg.curve;
        seg.bend = dx;
        seg.clip = maxY;
        if (seg.p1.camera.z <= road.camDepth || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxY) continue;
        const p1 = seg.p1.screen;
        const p2 = seg.p2.screen;
        const light = seg.color === 0;
        ctx.fillStyle = light ? pal.groundAlt : pal.ground;
        ctx.fillRect(0, p2.y, W, p1.y - p2.y);
        polygon(p1.x - p1.w - p1.w / 6, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - p2.w / 6, p2.y, light ? pal.rumbleA : pal.rumbleB);
        polygon(p1.x + p1.w + p1.w / 6, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x + p2.w + p2.w / 6, p2.y, light ? pal.rumbleA : pal.rumbleB);
        polygon(p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, light ? pal.road : pal.roadAlt);
        if (light) polygon(p1.x - p1.w / 32, p1.y, p1.x + p1.w / 32, p1.y, p2.x + p2.w / 32, p2.y, p2.x - p2.w / 32, p2.y, pal.lane);
        maxY = p2.y;
      }

      // Предмети від дальніх до ближніх; машина гравця — на своєму місці в цьому порядку.
      const carSeg = Math.floor(r.carZ() / road.SEG_LEN);
      const rivals = r.opponents.slice().sort(function (a, b) { return b.z - a.z; });
      for (let n = road.DRAW_DIST - 1; n >= 1; n--) {
        const segIdx = baseSeg.index + n;
        if (segIdx >= r.segments.length) continue;
        const seg = r.segments[segIdx];
        const mine = rivals.filter(function (o) { return Math.floor(o.z / road.SEG_LEN) === segIdx; });
        if (seg.clip > 0 && seg.p1.camera.z > 250 && (seg.sprites.length || mine.length)) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(0, 0, W, seg.clip); // ховаємо те, що за ближчим пагорбом
          ctx.clip();
          for (let i = 0; i < seg.sprites.length; i++) drawRoadSprite(seg.sprites[i], seg, W, H);
          for (let i = 0; i < mine.length; i++) drawOpponent(mine[i], seg, W, H);
          ctx.restore();
        }
        if (segIdx === carSeg) drawPlayer(W, H);
      }

      if (r.boostT > 0) drawSpeedLines(W, H);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        ctx.globalAlpha = Math.min(1, p.life);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
      ctx.globalAlpha = 1;

      if (r.stopScene) {
        const ahead = r.segments[Math.min(baseSeg.index + 24, r.segments.length - 1)].p1.screen.y;
        drawStopScene(ctx, W, H, r.stopScene, utils.clamp(ahead || 0, H * 0.4, H * 0.52));
      }
    };

    return r;
  };

  root.race = race;
  if (typeof module !== 'undefined' && module.exports) module.exports = race;
})(typeof window !== 'undefined' ? (window.RG = window.RG || {}) : {});
