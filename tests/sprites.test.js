const { check, done } = require('./t.js');
const sprites = require('../js/sprites.js');

const HEX = /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/;

const chars = sprites.CHARACTERS;
check('CHARACTERS: 4 записи', Array.isArray(chars) && chars.length === 4);
check('CHARACTERS: унікальні id', new Set(chars.map(c => c.id)).size === 4);
check('CHARACTERS: точні id', chars.map(c => c.id).join(',') === 'romchyk,matviyko,andriyko,miya');
check('CHARACTERS: точні імена', chars.map(c => c.name).join(',') === 'Ромчик,Матвійко,Андрійко,Мія');
check('CHARACTERS: hair — hex', chars.every(c => HEX.test(c.hair)));
check('CHARACTERS: shirt — hex', chars.every(c => HEX.test(c.shirt)));
check('CHARACTERS: skin — hex', chars.every(c => HEX.test(c.skin)));
check('CHARACTERS: у Мії є бантик', HEX.test(chars[3].bow));

const cars = sprites.CAR_TYPES;
check('CAR_TYPES: 6 записів', Array.isArray(cars) && cars.length === 6);
check('CAR_TYPES: унікальні id', new Set(cars.map(c => c.id)).size === 6);
check('CAR_TYPES: точні id', cars.map(c => c.id).join(',') === 'race,jeep,buggy,pickup,cabrio,bolid');
check('CAR_TYPES: color — hex', cars.every(c => HEX.test(c.color)));
check('CAR_TYPES: accent — hex', cars.every(c => HEX.test(c.accent)));
check('CAR_TYPES: label не порожній', cars.every(c => typeof c.label === 'string' && c.label.length > 0));
const gifts = sprites.GIFT_CARS;
check('GIFT_CARS: порядок подарунків', gifts.map(c => c.id).join(',') === require('../js/learning.js').GIFT_CARS.join(','));
check('GIFT_CARS: кольори й назви', gifts.every(c => HEX.test(c.color) && HEX.test(c.accent) && c.label.length > 0));
check('GIFT_CARS: кожна має свою форму', new Set(gifts.map(c => c.shape)).size === 4);
check('sprites.car знаходить і звичайну, і подаровану', sprites.car('jeep') === cars[1] && sprites.car('moto') === gifts[0]);
const SHAPES = ['race', 'jeep', 'buggy', 'pickup', 'cabrio'];
check('CAR_TYPES: shape валідний', cars.every(c => SHAPES.indexOf(c.shape) !== -1));
check('CAR_TYPES: болід райдужний', cars[5].rainbow === true);
check('CAR_TYPES: решта не райдужні', cars.slice(0, 5).every(c => !c.rainbow));

function makeMockCtx() {
  const calls = {};
  const names = ['save', 'restore', 'translate', 'rotate', 'beginPath', 'closePath',
    'moveTo', 'lineTo', 'arcTo', 'arc', 'fill', 'stroke', 'fillRect', 'strokeRect',
    'fillText', 'drawImage', 'ellipse', 'scale'];
  const ctx = { calls: calls };
  names.forEach(function (n) {
    calls[n] = 0;
    ctx[n] = function () { calls[n]++; };
  });
  ctx.createLinearGradient = function () {
    calls.createLinearGradient = (calls.createLinearGradient || 0) + 1;
    return { addColorStop: function () {} };
  };
  return ctx;
}

cars.concat(gifts).forEach(function (car) {
  const ctx = makeMockCtx();
  let threw = false;
  try {
    sprites.drawCar(ctx, 100, 200, 80, car, { steer: 0.5, driver: chars[3], brake: true });
  } catch (e) { threw = true; }
  check('drawCar ' + car.id + ': не кидає', !threw);
  check('drawCar ' + car.id + ': малює (fill > 0)', ctx.calls.fill > 0);
  check('drawCar ' + car.id + ': save === restore', ctx.calls.save === ctx.calls.restore);
});

(function () {
  const ctx = makeMockCtx();
  let threw = false;
  try { sprites.drawCar(ctx, 50, 50, 40, cars[0]); } catch (e) { threw = true; }
  check('drawCar без opts: не кидає', !threw);
})();

// Записувач полігонів: перевіряємо геометрію, а не лише «щось намальовано».
function recordCar(car, opts) {
  const polys = [];
  let cur = null;
  const ctx = makeMockCtx();
  ctx.beginPath = function () { cur = []; };
  ctx.moveTo = ctx.lineTo = function (x, y) { cur.push([x, y]); };
  ctx.fill = function () { if (cur.length > 2) polys.push({ color: String(ctx.fillStyle), pts: cur }); };
  sprites.drawCar(ctx, 0, 0, 100, car, opts || {});
  return polys;
}
const geo = function (p) { return JSON.stringify(p.map(function (q) { return q.pts.map(function (a) { return a.map(Math.round); }); })); };
cars.concat(gifts).forEach(function (car) {
  const straight = recordCar(car, {});
  const right = recordCar(car, { steer: 1 });
  const left = recordCar(car, { steer: -1 });
  check('drawCar ' + car.id + ': у повороті силует інший', geo(straight) !== geo(right) && geo(left) !== geo(right));
  check('drawCar ' + car.id + ': у повороті видно борт (більше граней)', right.length > straight.length && left.length > straight.length);
  const all = right.concat(left, straight);
  check('drawCar ' + car.id + ': координати скінченні', all.every(function (p) {
    return p.pts.every(function (q) { return isFinite(q[0]) && isFinite(q[1]); });
  }));
});
check('drawCar bolid: щонайменше 6 кольорів веселки',
  ['rgb(', '#E53935', '#FB8C00', '#FDD835', '#43A047', '#1E88E5', '#8E24AA'].every(function (c) {
    return recordCar(cars[5]).some(function (p) { return p.color.indexOf(c) === 0; });
  }));
check('carYaw: праворуч > 0, ліворуч < 0', sprites.carYaw(1) > 0 && sprites.carYaw(-1) < 0 && sprites.carYaw(0) === 0);
check('carYaw: обмежений', Math.abs(sprites.carYaw(1, 9)) < 1 && Math.abs(sprites.carYaw(-1, -9)) < 1);

[['drawSign', [100, 200, 80, 40, 'М', 'active']], ['drawCone', [10, 10, 20]], ['drawFinish', [100, 200, 300, 150]],
  ['drawLoco', [0, 50, 40, 1]], ['drawWagon', [0, 50, 40, 12]]].forEach(function (c) {
  const ctx = makeMockCtx();
  let threw = false;
  try { sprites[c[0]].apply(null, [ctx].concat(c[1])); } catch (e) { threw = true; }
  check(c[0] + ': не кидає і малює', !threw && ctx.calls.fill + ctx.calls.fillRect > 0);
  check(c[0] + ': save === restore', ctx.calls.save === ctx.calls.restore);
});

sprites.HUSKIES.forEach(function (dog) {
  [{ run: 1 }, { sit: true, t: 1 }].forEach(function (o) {
    const ctx = makeMockCtx();
    sprites.drawHusky(ctx, 0, 0, 100, dog, o);
    check('drawHusky ' + dog.id + ': малює, save === restore', ctx.calls.fill > 10 && ctx.calls.save === ctx.calls.restore);
  });
});
[['drawDrone', [50, 50, 80, 1, 0.1]], ['drawStar', [50, 50, 20, 1]],
  ['drawRamp', [{ x: 0, y: 100, half: 50 }, { x: 0, y: 80, half: 40 }, 20, 1]]].forEach(function (c) {
  const ctx = makeMockCtx();
  sprites[c[0]].apply(null, [ctx].concat(c[1]));
  check(c[0] + ': малює, save === restore', ctx.calls.fill > 0 && ctx.calls.save === ctx.calls.restore);
});

chars.forEach(function (ch) {
  const ctx = makeMockCtx();
  let threw = false;
  try { sprites.drawCharacter(ctx, 60, 10, 100, ch); } catch (e) { threw = true; }
  check('drawCharacter ' + ch.id + ': не кидає', !threw);
  check('drawCharacter ' + ch.id + ': малює (arc і fill > 0)', ctx.calls.arc > 0 && ctx.calls.fill > 0);
});

(function () {
  const ctx = makeMockCtx();
  let threw = false;
  try { sprites.drawSprite(ctx, { width: 64, height: 32 }, 100, 200, 48); } catch (e) { threw = true; }
  check('drawSprite: не кидає', !threw);
  check('drawSprite: рівно один drawImage', ctx.calls.drawImage === 1);
})();

done();
