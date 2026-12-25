(function (root) {
  'use strict';
  const utils = (typeof require !== 'undefined') ? require('./utils.js') : root.utils;
  const learning = {};

  // Спершу 16 найуживаніших літер, далі рідкісні.
  learning.POPULAR = 'ОАМТНРСІКЛПЕВИДУ'.split('');
  learning.LETTERS = learning.POPULAR.concat('ЯЗЬБГЧЙХЖШЮЦЄЇЩФҐ'.split(''));

  // Слова-місії з картинкою; третє — ключ запису, якщо він без знака оклику.
  learning.WORDS = [
    ['СОВА', '🦉'], ['ВОВК', '🐺'], ['СЛОН', '🐘'], ['ВОДА', '💧'], ['МОРЕ', '🌊', 'Море'], ['МАЯК', '🗼', 'Маяк'], ['ГОРИ', '⛰️', 'Гори'], ['ЗИМА', '❄️'], ['ДЖИП', '🚙', 'Джип'],
    ['ЛІТАК', '✈️'], ['КАВУН', '🍉'], ['ЛИМОН', '🍋'], ['АКУЛА', '🦈'], ['ТАКСІ', '🚕', 'Таксі'], ['ПОТЯГ', '🚂', 'Потяг'], ['КАТЕР', '🚤', 'Катер'], ['МІСТО', '🏙️', 'Місто'], ['ПЕСИК', '🐶', 'Песик'], ['КОТИК', '🐱', 'Котик'],
    ['РАКЕТА', '🚀'], ['КОРОВА', '🐮'], ['ДЕРЕВО', '🌳'], ['ЗАЙЧИК', '🐰', 'Зайчик']
  ];
  learning.wordKey = function (w) { return w[2] || w[0][0] + w[0].slice(1).toLowerCase() + '!'; };

  learning.MAX_LEVEL = { letters: 3, numbers: 5, math: 5 };

  learning.createProgress = function () {
    return {
      v: 1,
      letters: { level: 0, streak: 0 },
      numbers: { level: 0, streak: 0 },
      math:    { level: 0, streak: 0 },
      stars: 0,
      stickers: [],
      cars: [],     // машини, виграні на фініші
      races: 0      // скільки гонок доїхав; наступний рівень = races + 1
    };
  };

  // --- завдання ---
  // Схожі, але хибні числа: сусідні, через десяток, на крок убік.
  function near(v, step, count, rng) {
    const s = Math.abs(step);
    const list = [v + 1, v - 1, v + 2, v - 2].concat(s > 2 ? [v + s - 1, v - s + 1] : [], v > 12 ? [v - 10, v + 10] : []);
    const seen = {};
    return utils.shuffle(list, rng).filter(function (x) {
      if (x < 1 || x > 50 || x === v || seen[x]) return false;
      seen[x] = true;
      return true;
    }).slice(0, count);
  }
  function options(right, wrong, rng) {
    return utils.shuffle([{ text: String(right), correct: true }].concat(wrong.map(function (w) {
      return { text: String(w), correct: false };
    })), rng);
  }
  function letterWrong(word, count, rng) {
    return utils.shuffle(learning.POPULAR.concat(['Я', 'З', 'Б', 'Г', 'Ч']).filter(function (c) { return word.indexOf(c) < 0; }), rng).slice(0, count);
  }

  // Приклад: level 0 — у межах 10, далі до 20, «3 + ? = 12» і три доданки.
  learning.makeSum = function (level, rng) {
    const top = [10, 12, 15, 18, 20, 20][level];
    const kinds = [['plus', 'plus', 'minus'], ['plus', 'minus'], ['plus', 'minus', 'gap'], ['plus', 'minus', 'gap'], ['plus', 'minus', 'gap', 'three'], ['minus', 'gap', 'three']][level];
    const kind = utils.pick(kinds, rng);
    let prompt, right, say = 'Скільки буде';
    if (kind === 'minus') {
      const a = utils.randInt(5, top, rng), b = utils.randInt(2, Math.min(9, a - 1), rng);
      prompt = a + ' − ' + b + ' = ?'; right = a - b;
      if (a <= 10) say = 'Скільки буде ' + a + ' мінус ' + b + '?';
    } else if (kind === 'three') {
      const a = utils.randInt(2, 8, rng), b = utils.randInt(2, 7, rng), c = utils.randInt(1, 5, rng);
      prompt = a + ' + ' + b + ' + ' + c + ' = ?'; right = a + b + c;
    } else {
      const a = utils.randInt(2, 9, rng), b = utils.randInt(1, Math.min(9, top - a), rng);
      if (kind === 'gap') { prompt = a + ' + ? = ' + (a + b); right = b; say = 'Ой! Цифра загубилась! Яка це цифра?'; }
      else { prompt = a + ' + ' + b + ' = ?'; right = a + b; say = 'Скільки буде ' + a + ' плюс ' + b + '?'; }
    }
    return { kind: 'math', skill: 'math', prompt: prompt, say: say, visual: null, options: options(right, near(right, 1, 2, rng), rng) };
  };

  // Слово, якому бракує однієї літери.
  learning.makeMissing = function (level, rng, not) {
    const list = learning.WORDS.filter(function (w) { return w !== not && w[0].length <= 4 + level; });
    const w = utils.pick(list, rng), at = level ? utils.randInt(0, w[0].length - 1, rng) : 0, right = w[0][at];
    return {
      kind: 'letter', skill: 'letters', word: w, at: at,
      prompt: w[1] + ' ' + w[0].slice(0, at) + '_' + w[0].slice(at + 1),
      say: at ? 'Склади слово!' : 'Яка перша літера?', visual: null,
      options: options(right, letterWrong(w[0], 2, rng), rng)
    };
  };

  // Скільки буде рядів чисел: крок росте з рівнем.
  const STEPS = learning.STEPS = [[2, 10, 5], [2, 5, -1, 10], [-1, 3, -2, 5], [3, -5, -10, -2], [4, 3, -3, -5], [4, 6, -4, -3, 7]];
  function chain(level, rng, len) {
    const steps = STEPS[level].filter(function (s) { return Math.abs(s) * (len - 1) < 50; });
    const step = utils.pick(steps, rng), s = Math.abs(step), span = s * (len - 1), grid = s >= 5 && s !== 6 && s !== 7 ? s : 1;
    let first = step > 0 ? utils.randInt(1, Math.floor((50 - span) / grid), rng) * grid
      : span + utils.randInt(1, Math.floor((50 - span) / grid), rng) * grid;
    if (s === 2 && level < 3) first = Math.max(step > 0 ? 2 : span + 2, first - first % 2);
    if (level === 0 && s === 2) first = Math.min(first, 10);
    const out = [];
    for (let i = 0; i < len; i++) out.push(first + step * i);
    return { step: step, list: out };
  }

  // --- Місія на всю гонку: шестеро воріт складають одне слово, ряд чисел або серію прикладів. ---
  learning.MISSIONS = ['word', 'steps', 'missing', 'sums'];
  const GATES = 6;
  learning.makeMission = function (progress, rng) {
    rng = rng || Math.random;
    const kind = learning.MISSIONS[progress.races % learning.MISSIONS.length];
    const m = { kind: kind, i: 0, slots: [], pic: '', tasks: [], word: null };
    if (kind === 'word') {
      const len = Math.min(6, 4 + progress.letters.level);
      const fit = learning.WORDS.filter(function (w) { return w[0].length === len; });
      const w = m.word = fit[Math.floor(progress.races / learning.MISSIONS.length) % fit.length];
      m.pic = w[1];
      w[0].split('').forEach(function (ch) {
        m.slots.push('');
        m.tasks.push({ kind: 'letter', skill: 'letters', slot: m.slots.length - 1, prompt: '', say: m.tasks.length ? '' : 'Склади слово!', options: options(ch, letterWrong(w[0], 2, rng), rng) });
      });
    } else if (kind === 'steps') {
      const c = chain(progress.numbers.level, rng, Math.abs(STEPS[progress.numbers.level][0]) > 5 ? 5 : 6);
      m.step = c.step;
      c.list.forEach(function (v, i) {
        m.slots.push(i < 2 ? String(v) : '');
        if (i > 1) m.tasks.push({ kind: 'number', skill: 'numbers', slot: i, prompt: '', say: i === 2 ? 'Яка цифра йде далі?' : 'Далі йде...', options: options(v, near(v, c.step, 2, rng), rng) });
      });
    }
    // Решта воріт — приклади або слова з пропущеною літерою.
    let last = null;
    while (m.tasks.length < GATES) {
      const t = kind === 'missing' || (kind === 'steps' && m.tasks.length % 2) ? learning.makeMissing(progress.letters.level, rng, last) : learning.makeSum(progress.math.level, rng);
      last = t.word || last;
      m.tasks.push(t);
    }
    return m;
  };
  learning.rightOf = function (task) { return task.options.filter(function (o) { return o.correct; })[0].text; };
  // Що показує смужка місії: ряд клітинок або приклад.
  learning.missionBar = function (m, task) {
    if (task && task.slot === undefined) return { pic: '', text: task.prompt, slots: null, now: -1 };
    return { pic: m.pic, text: '', slots: m.slots.slice(), now: task ? task.slot : -1 };
  };

  learning.makeStopTask = function (progress, context, rng) {
    rng = rng || Math.random;
    if (context === 'police') return learning.makeMissing(progress.letters.level, rng);
    const level = progress.math.level;
    if (context === 'train') { // порахувати вагони, що проїхали, і додати ще
      const n = utils.randInt(4, 6 + Math.min(4, level), rng), more = level ? utils.randInt(1, Math.min(9, 2 + level), rng) : 0;
      return {
        kind: 'count', skill: 'numbers', more: more,
        prompt: more ? '🚃 + ' + more + ' = ?' : 'Скільки вагонів у потяга?', say: 'Скільки вагонів у потяга?',
        visual: { emoji: '🚃', count: n }, options: options(n + more, near(n + more, 1, 2, rng), rng)
      };
    }
    if (rng() < 0.5) return learning.makeSum(level, rng);
    const n = utils.randInt(5, 9, rng), less = utils.randInt(1, 3 + Math.min(1, level), rng);
    return {
      kind: 'count', skill: 'numbers', more: -less,
      prompt: '🚧 − ' + less + ' = ?', say: 'Скільки конусів на дорозі?',
      visual: { emoji: '🚧', count: n }, options: options(n - less, near(n - less, 1, 2, rng), rng)
    };
  };

  learning.applyAnswer = function (progress, skill, correct) {
    const s = progress[skill];
    if (correct) {
      s.streak = s.streak < 0 ? 1 : s.streak + 1;
      if (s.streak >= 3) {
        if (s.level < learning.MAX_LEVEL[skill]) s.level++;
        s.streak = 0;
      }
    } else {
      s.streak = s.streak > 0 ? -1 : s.streak - 1;
      if (s.streak <= -2) {
        if (s.level > 0) s.level--;
        s.streak = 0;
      }
    }
  };

  learning.STICKERS = [
    { id: 'race',       emoji: '🏎️', label: 'Гоночна машинка' },
    { id: 'jeep',       emoji: '🚙', label: 'Джип' },
    { id: 'taxi',       emoji: '🚕', label: 'Таксі' },
    { id: 'police',     emoji: '🚓', label: 'Поліцейська машина' },
    { id: 'fire',       emoji: '🚒', label: 'Пожежна машина' },
    { id: 'tractor',    emoji: '🚜', label: 'Трактор' },
    { id: 'train',      emoji: '🚂', label: 'Потяг' },
    { id: 'wagon',      emoji: '🚃', label: 'Вагончик' },
    { id: 'bus',        emoji: '🚌', label: 'Автобус' },
    { id: 'truck',      emoji: '🚚', label: 'Вантажівка' },
    { id: 'heli',       emoji: '🚁', label: 'Гелікоптер' },
    { id: 'plane',      emoji: '✈️', label: 'Літак' },
    { id: 'rocket',     emoji: '🚀', label: 'Ракета' },
    { id: 'sail',       emoji: '⛵', label: 'Вітрильник' },
    { id: 'boat',       emoji: '🚤', label: 'Катер' },
    { id: 'lighthouse', emoji: '🗼', label: 'Маяк' },
    { id: 'dog',        emoji: '🐶', label: 'Песик' },
    { id: 'cat',        emoji: '🐱', label: 'Котик' },
    { id: 'fox',        emoji: '🦊', label: 'Лисичка' },
    { id: 'bear',       emoji: '🐻', label: 'Ведмедик' },
    { id: 'bunny',      emoji: '🐰', label: 'Зайчик' },
    { id: 'lion',       emoji: '🦁', label: 'Левеня' },
    { id: 'turtle',     emoji: '🐢', label: 'Черепашка' },
    { id: 'dolphin',    emoji: '🐬', label: 'Дельфін' }
  ];

  learning.awardStar = function (progress) {
    progress.stars++;
  };

  learning.awardSticker = function (progress) {
    for (let i = 0; i < learning.STICKERS.length; i++) {
      const st = learning.STICKERS[i];
      if (progress.stickers.indexOf(st.id) < 0) {
        progress.stickers.push(st.id);
        return st;
      }
    }
    return null;
  };

  // Кожен фініш дає машину для наступного рівня: спершу ще не виграні, а коли всі
  // вже в гаражі — наступну по колу після тієї, на якій їхали, і до неї наліпку.
  learning.GIFT_CARS = ['moto', 'police', 'fire', 'tractor'];
  learning.CAR_ORDER = ['race', 'jeep', 'buggy', 'pickup', 'cabrio', 'bolid'].concat(learning.GIFT_CARS);
  learning.awardGift = function (progress, carId) {
    progress.races++;
    const won = learning.GIFT_CARS.filter(function (id) { return progress.cars.indexOf(id) < 0; })[0];
    if (won) {
      progress.cars.push(won);
      return { car: won, sticker: null };
    }
    const order = learning.CAR_ORDER;
    return { car: order[(order.indexOf(carId) + 1) % order.length], sticker: learning.awardSticker(progress) };
  };

  // Те саме збереження могла змінити інша вкладка: нічого заробленого не губимо.
  // Об'єкт лишається той самий, бо на нього посилається контролер подій.
  learning.merge = function (progress, str) {
    const other = learning.deserialize(str);
    if (other.races > progress.races) {
      ['letters', 'numbers', 'math'].forEach(function (k) { Object.assign(progress[k], other[k]); });
    }
    progress.races = Math.max(progress.races, other.races);
    progress.stars = Math.max(progress.stars, other.stars);
    progress.cars = learning.GIFT_CARS.filter(function (id) { return progress.cars.indexOf(id) >= 0 || other.cars.indexOf(id) >= 0; });
    other.stickers.forEach(function (id) { if (progress.stickers.indexOf(id) < 0) progress.stickers.push(id); });
    return progress;
  };

  learning.serialize = function (progress) {
    return JSON.stringify(progress);
  };

  learning.deserialize = function (str) {
    const fresh = learning.createProgress();
    if (!str) return fresh;
    try {
      const data = JSON.parse(str);
      if (!data || typeof data !== 'object') return fresh;
      ['letters', 'numbers', 'math'].forEach(function (skill) {
        const s = data[skill];
        if (s && typeof s.level === 'number' && typeof s.streak === 'number') {
          fresh[skill].level = utils.clamp(Math.round(s.level), 0, learning.MAX_LEVEL[skill]);
          fresh[skill].streak = Math.round(s.streak);
        }
      });
      if (typeof data.stars === 'number' && data.stars >= 0) fresh.stars = Math.round(data.stars);
      if (Array.isArray(data.stickers)) {
        fresh.stickers = data.stickers.filter(function (id) { return typeof id === 'string'; });
      }
      if (Array.isArray(data.cars)) {
        fresh.cars = learning.GIFT_CARS.filter(function (id) { return data.cars.indexOf(id) >= 0; });
      }
      // Старе збереження гонок не рахувало, але за кожну давало машину або наліпку.
      fresh.races = typeof data.races === 'number' && data.races >= 0
        ? Math.round(data.races) : fresh.cars.length + fresh.stickers.length;
      return fresh;
    } catch (e) {
      return fresh;
    }
  };

  root.learning = learning;
  if (typeof module !== 'undefined' && module.exports) module.exports = learning;
})(typeof window !== 'undefined' ? (window.RG = window.RG || {}) : {});
