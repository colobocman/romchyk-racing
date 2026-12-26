// Завдання на фініші: відповідає місії, завжди розв'язне, числа до 10.
const { check, done } = require('./t.js');
const bonus = require('../js/bonus.js');
const learning = require('../js/learning.js');

const seen = {};
let ok = true;
for (let k = 0; k < 600; k++) {
  const p = learning.createProgress();
  p.races = k % 44;
  const m = learning.makeMission(p);
  const car = ['race', 'fire', 'tractor'][k % 3];
  const plan = bonus.plan(m, car, learning.turn(p));
  seen[plan.kind] = true;
  if (plan.kind === 'picture') {
    ok = ok && (m.kind === 'word' || m.kind === 'first') && plan.cards.length === 3 && plan.cards.indexOf(plan.word) >= 0 &&
      new Set(plan.cards.map(function (w) { return w[1]; })).size === 3;
  } else if (plan.kind === 'letters') ok = ok && plan.letters.slice().sort().join('') === plan.word[0].split('').sort().join('');
  else if (plan.kind === 'count') {
    ok = ok && plan.n >= 5 && plan.n <= 8 && ['sums', 'steps', 'pattern'].indexOf(m.kind) >= 0 && (car !== 'fire' || plan.item === '🔥');
  } else ok = ok && plan.kind === 'wash' && ['missing', 'count'].indexOf(m.kind) >= 0;
}
check('завдання пасує до місії й розв\'язне', ok);
check('усі чотири завдання трапляються', ['picture', 'letters', 'count', 'wash'].every(function (k) { return seen[k]; }));

done();
