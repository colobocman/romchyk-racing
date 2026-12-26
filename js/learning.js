(function (root) {
  'use strict';
  const utils = (typeof require !== 'undefined') ? require('./utils.js') : root.utils;
  const learning = {};

  // Спершу 16 найуживаніших літер, далі рідкісні.
  learning.POPULAR = 'ОАМТНРСІКЛПЕВИДУ'.split('');
  learning.LETTERS = learning.POPULAR.concat('ЯЗЬБГЧЙХЖШЮЦЄЇЩФҐ'.split(''));

  // Слова-місії з картинкою, від найрідніших до трохи довших: 3–4 літери, лише «РОМЧИК» довший.
  // Третє — ключ запису, якщо він без знака оклику.
  learning.WORDS = [
    ['ТАТО', '👨'], ['МАМА', '👩'], ['БАБА', '👵'], ['РОМЧИК', '👦'],
    ['КІТ', '🐱'], ['ДІМ', '🏠'], ['ПЕС', '🐶'], ['СИР', '🧀'], ['ЛЕВ', '🦁'], ['КИТ', '🐳'], ['НІС', '👃'], ['ЛИС', '🦊'],
    ['ВОДА', '💧'], ['СЛОН', '🐘'], ['СОВА', '🦉'], ['ЗИМА', '❄️'], ['ВОВК', '🐺'], ['МОРЕ', '🌊', 'Море'], ['ГОРИ', '⛰️', 'Гори'], ['ДЖИП', '🚙', 'Джип'],
    ['ДІД', '👴'], ['ОКО', '👁️'], ['РИБА', '🐟'], ['РУКА', '✋'], ['КОЗА', '🐐'], ['СУП', '🍲'], ['МЕД', '🍯'], ['ТОРТ', '🎂'], ['НОГА', '🦵'], ['ЗУБ', '🦷'],
    ['ЛІС', '🌲'], ['ГРИБ', '🍄'], ['РОЗА', '🌹'], ['СІК', '🧃'], ['КРАБ', '🦀'], ['БИК', '🐂'], ['ЧАЙ', '🍵'], ['МИША', '🐭'], ['МІСТ', '🌉'], ['ВУХО', '👂'],
    ['ЖАБА', '🐸'], ['ДИНЯ', '🍈'], ['ХЛІБ', '🍞'], ['ДОЩ', '🌧️'], ['КРАН', '🏗️'], ['ЛИСТ', '🍁'], ['КІНЬ', '🐴'], ['КЛЮЧ', '🔑'], ['ЇЖАК', '🦔']
  ];
  learning.wordKey = function (w) { return w[2] || w[0][0] + w[0].slice(1).toLowerCase() + '!'; };

  learning.MAX_LEVEL = { letters: 3, numbers: 5, math: 5 };

  learning.createProgress = function () {
    return {
      v: 2,
      start: 0,     // з якої гонки пішли нинішні правила: від неї рахуємо місії та слова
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
  // Схожі, але хибні числа: сусідні або на крок убік. До десяти — і варіанти до десяти.
  function near(v, step, count, rng) {
    const s = Math.abs(step), top = v <= 10 ? 10 : 50;
    const list = [v + 1, v - 1, v + 2, v - 2].concat(s > 2 ? [v + s - 1, v - s + 1] : []);
    const seen = {};
    return utils.shuffle(list, rng).filter(function (x) {
      if (x < 1 || x > top || x === v || seen[x]) return false;
      seen[x] = true;
      return true;
    }).slice(0, count);
  }
  function options(right, wrong, rng) {
    return utils.shuffle([{ text: String(right), correct: true }].concat(wrong.map(function (w) {
      return { text: String(w), correct: false };
    })), rng);
  }
  // Двійників не пропонуємо: КІТ і КИТ, ДІМ і ДИМ — обидва справжні слова.
  const TWIN = { 'І': 'И', 'И': 'І' };
  function letterWrong(word, count, rng) {
    return utils.shuffle(learning.POPULAR.concat(['Я', 'З', 'Б', 'Г', 'Ч']).filter(function (c) { return word.indexOf(c) < 0 && word.indexOf(TWIN[c]) < 0; }), rng).slice(0, count);
  }
  // На ходу спершу дві таблички, далі три.
  function wrongs(level) { return level ? 2 : 1; }

  // Приклади до 10: спершу по два числа, з рівня 3 — по три.
  const SUMS = [['plus'], ['plus', 'minus'], ['plus', 'minus', 'minus'], ['three', 'three', 'plus'], ['three', 'minus', 'gap'], ['three', 'mixed', 'three', 'gap']];
  learning.makeSum = function (level, rng, wrong) {
    const kind = utils.pick(SUMS[level], rng);
    let nums, signs = ['+'], right, gap = false;
    if (kind === 'minus') {
      const a = utils.randInt(level < 2 ? 3 : 5, 10, rng);
      nums = [a, utils.randInt(1, Math.min(a - 1, level < 2 ? 3 : 9), rng)]; signs = ['−'];
    } else if (kind === 'three') {
      const a = utils.randInt(1, 5, rng), b = utils.randInt(1, Math.min(4, 9 - a), rng);
      nums = [a, b, utils.randInt(1, Math.min(4, 10 - a - b), rng)]; signs = ['+', '+'];
    } else if (kind === 'mixed') {
      const a = utils.randInt(2, 6, rng), b = utils.randInt(2, 10 - a, rng);
      nums = [a, b, utils.randInt(1, Math.min(4, a + b - 1), rng)]; signs = ['+', '−'];
    } else {
      const top = level ? 10 : 6, a = utils.randInt(1, top - 1, rng);
      nums = [a, utils.randInt(1, top - a, rng)];
      gap = kind === 'gap';
    }
    const sum = nums.reduce(function (x, y, i) { return signs[i - 1] === '−' ? x - y : x + y; });
    right = gap ? nums[1] : sum;
    const words = nums.map(function (n, i) { return i ? (signs[i - 1] === '−' ? 'мінус ' : 'плюс ') + n : n; }).join(' ');
    return {
      kind: 'math', skill: 'math', visual: null,
      prompt: gap ? nums[0] + ' + ? = ' + sum : nums.map(function (n, i) { return i ? signs[i - 1] + ' ' + n : n; }).join(' ') + ' = ?',
      say: gap ? 'Ой! Цифра загубилась! Яка це цифра?' : 'Скільки буде ' + words + '?',
      options: options(right, near(right, 1, wrong || 2, rng), rng)
    };
  };

  const SHORT = learning.WORDS.filter(function (w) { return w[0].length <= 4; });
  // Слово, якому бракує однієї літери. word — саме це слово, інакше випадкове.
  learning.makeMissing = function (level, rng, not, wrong, word) {
    const list = SHORT.filter(function (w) { return w !== not; });
    const w = word || utils.pick(list, rng), at = level ? utils.randInt(0, w[0].length - 1, rng) : 0, right = w[0][at];
    return {
      kind: 'letter', skill: 'letters', word: w, at: at,
      prompt: w[1] + ' ' + w[0].slice(0, at) + '_' + w[0].slice(at + 1),
      say: at ? 'Якої літери бракує?' : 'Яка перша літера?', visual: null,
      options: options(right, letterWrong(w[0], wrong || 2, rng), rng)
    };
  };

  // Слово — і картинки на табличках. Поки читати важко, слово ще й звучить, а картинки не схожі за першою літерою.
  learning.makePicture = function (level, rng, word, wrong) {
    const others = utils.shuffle(SHORT.filter(function (w) { return w !== word && (level > 1 || w[0][0] !== word[0][0]); }), rng).slice(0, wrong);
    return {
      kind: 'picture', skill: 'letters', word: word, prompt: word[0] + ' ?', say: 'Прочитай слово!', visual: null,
      then: level < 3 ? learning.wordKey(word) : '',
      options: options(word[1], others.map(function (w) { return w[1]; }), rng)
    };
  };

  // Картинка й перша літера слова. Слово завжди звучить: літеру треба почути.
  learning.makeFirst = function (rng, word, wrong) {
    return {
      kind: 'letter', skill: 'letters', word: word, at: 0, prompt: word[1] + ' ?', say: 'Яка перша літера?', visual: null,
      then: learning.wordKey(word), options: options(word[0][0], letterWrong(word[0], wrong, rng), rng)
    };
  };

  // Полічити картинки у смужці: спершу до 5, далі до 10.
  const THINGS = ['🍎', '🐟', '🎈', '🚗', '🌼', '🍪'];
  learning.makeCount = function (level, rng, wrong, thing) {
    const n = utils.randInt(2 + Math.min(level, 2), [5, 7, 9][level] || 10, rng);
    return {
      kind: 'count', skill: 'numbers', prompt: '?', say: 'Скільки всього?', visual: null, items: { emoji: thing, n: n },
      options: options(n, near(n, 1, wrong, rng), rng)
    };
  };

  // Візерунок із картинок: червона, синя, червона, синя — а далі?
  const LOOKS = [['🔴', '🔵', '⭐'], ['🍎', '🍌', '🍇'], ['🐱', '🐶', '🐰'], ['🚗', '🚌', '🚒']];
  const REPEATS = [['01'], ['01', '001'], ['012', '001', '011']];
  learning.makePattern = function (level, rng, wrong, look) {
    const unit = utils.pick(REPEATS[Math.min(level, 2)], rng), three = utils.shuffle(look, rng);
    const show = unit.length === 2 ? utils.randInt(4, 5, rng) : 5;
    const at = function (i) { return three[unit[i % unit.length]]; };
    const row = [];
    for (let i = 0; i < show; i++) row.push(at(i));
    const right = at(show), rest = three.filter(function (x) { return x !== right; });
    // Спершу хибна картинка — та, що теж є у візерунку.
    rest.sort(function (a, b) { return row.indexOf(b) - row.indexOf(a) || 0; });
    return {
      kind: 'pattern', skill: 'numbers', prompt: row.join(' ') + ' ?', say: 'Продовж візерунок!', visual: null,
      options: options(right, rest.slice(0, wrong), rng)
    };
  };

  // Ряди чисел: до 10, і лише на останніх рівнях трохи далі. [крок, перше від, перше до, скільки чисел].
  const ROWS = [
    [[1, 1, 5, 6]],
    [[1, 1, 5, 6], [-1, 6, 10, 6]],
    [[2, 2, 2, 5], [-1, 6, 10, 6]],
    [[2, 1, 2, 5], [-2, 9, 10, 5]],
    [[-2, 9, 10, 5], [2, 1, 2, 5], [1, 5, 8, 6]],
    [[2, 2, 6, 6], [-2, 10, 14, 5], [1, 8, 12, 6], [5, 5, 5, 5]]
  ];
  function chain(level, rng) {
    const c = utils.pick(ROWS[level], rng), first = utils.randInt(c[1], c[2], rng), out = [];
    for (let i = 0; i < c[3]; i++) out.push(first + c[0] * i);
    return { step: c[0], list: out };
  }

  // --- Місія на всю гонку: один вид завдань, нічого не змішуємо. ---
  // Одинадцять у колі: з трьома зупинками, трьома розкладами іграшок і шістьма трасами щоразу складаються інакше.
  learning.MISSIONS = ['word', 'sums', 'picture', 'word', 'pattern', 'missing', 'word', 'count', 'sums', 'first', 'steps'];
  const SPELL = learning.MISSIONS.filter(function (k) { return k === 'word'; }).length;
  // Слова для коротких завдань ідуть по колу; кожен вид бере свою четвірку, тож вони довго не повторюються.
  const READING = ['picture', 'missing', 'first'];
  const TASKS = 4;
  const OPENING = { picture: 'Знайди картинку до слова!', count: 'Порахуймо разом!', pattern: 'Що буде далі?' };
  const GHOSTS = 4; // перші слова (ТАТО, МАМА, БАБА, РОМЧИК) завжди з блідою підказкою
  // Скільки гонок доїхали за нинішніми правилами.
  learning.turn = function (progress) { return Math.max(0, progress.races - (progress.start || 0)); };
  learning.makeMission = function (progress, rng) {
    rng = rng || Math.random;
    const turn = learning.turn(progress), per = learning.MISSIONS.length;
    const kind = learning.MISSIONS[turn % per];
    const m = { kind: kind, i: 0, slots: [], ghost: null, pic: '', tasks: [], word: null };
    const words = Math.floor(turn / per) * SPELL + learning.MISSIONS.slice(0, turn % per).filter(function (k) { return k === 'word'; }).length; // скільки слів уже складали
    if (kind === 'word') {
      const w = m.word = learning.WORDS[words % learning.WORDS.length], level = progress.letters.level;
      m.pic = w[1];
      if (!level || words < GHOSTS) m.ghost = w[0].split(''); // спершу слово видно блідим: треба знайти таку саму літеру
      w[0].split('').forEach(function (ch, i) {
        m.slots.push('');
        m.tasks.push({ kind: 'letter', skill: 'letters', slot: i, prompt: '', say: '', options: options(ch, letterWrong(w[0], wrongs(level), rng), rng) });
      });
    } else if (kind === 'steps') {
      const level = progress.numbers.level, c = chain(level, rng);
      m.step = c.step;
      c.list.forEach(function (v, i) {
        m.slots.push(i < 2 ? String(v) : '');
        if (i > 1) m.tasks.push({ kind: 'number', skill: 'numbers', slot: i, prompt: '', say: i === 2 ? 'Яка цифра йде далі?' : 'Далі йде...', options: options(v, near(v, c.step, wrongs(level), rng), rng) });
      });
    } else {
      const seen = {};
      const letters = progress.letters.level, numbers = progress.numbers.level, cycle = Math.floor(turn / per);
      while (m.tasks.length < TASKS) {
        const i = m.tasks.length;
        const w = SHORT[((cycle * READING.length + READING.indexOf(kind)) * TASKS + i) % SHORT.length];
        const t = kind === 'picture' ? learning.makePicture(letters, rng, w, wrongs(letters))
          : kind === 'first' ? learning.makeFirst(rng, w, wrongs(letters))
          : kind === 'count' ? learning.makeCount(numbers, rng, wrongs(numbers), THINGS[(cycle + i) % THINGS.length])
          : kind === 'pattern' ? learning.makePattern(numbers, rng, wrongs(numbers), LOOKS[i])
          : kind === 'missing' ? learning.makeMissing(letters, rng, null, wrongs(letters), w)
          : learning.makeSum(progress.math.level, rng, wrongs(progress.math.level));
        if (!i && OPENING[kind]) t.say = OPENING[kind];
        const key = t.word ? t.word[0] : t.items ? t.items.n : t.prompt;
        if (seen[key]) continue;
        seen[key] = true;
        m.tasks.push(t);
      }
    }
    return m;
  };
  // Картка перед стартом: що робимо в цій гонці.
  learning.goal = function (m) {
    if (m.kind === 'word') return { title: 'Склади слово', pic: m.pic, text: m.word[0] };
    if (m.kind === 'steps') return { title: 'Що йде далі?', pic: '🔢', text: m.slots[0] + ' ' + m.slots[1] + ' ?' };
    if (m.kind === 'missing') return { title: 'Знайди літеру', pic: '', text: m.tasks[0].prompt };
    if (m.kind === 'first') return { title: 'Перша літера', pic: '', text: m.tasks[0].prompt };
    if (m.kind === 'picture') return { title: 'Знайди картинку', pic: '', text: m.tasks[0].prompt };
    if (m.kind === 'pattern') return { title: 'Що буде далі?', pic: '', text: m.tasks[0].prompt };
    if (m.kind === 'count') return { title: 'Порахуй', pic: '', text: m.tasks[0].items.emoji + ' ?' };
    return { title: 'Порахуй', pic: '', text: m.tasks[0].prompt };
  };
  learning.rightOf = function (task) { return task.options.filter(function (o) { return o.correct; })[0].text; };
  // Що показує смужка місії: ряд клітинок або приклад.
  learning.missionBar = function (m, task) {
    if (task && task.slot === undefined) return { pic: '', text: task.prompt, items: task.items, slots: null, now: -1 };
    return { pic: m.pic, text: '', slots: m.slots.slice(), ghost: m.ghost, now: task ? task.slot : -1 };
  };

  learning.makeStopTask = function (progress, context, rng) {
    rng = rng || Math.random;
    const math = progress.math.level;
    if (context === 'police') return learning.makeMissing(progress.letters.level, rng);
    if (context === 'train') { // порахувати вагони, що проїхали, а далі ще й додати кілька
      const n = utils.randInt(3, 6, rng), more = math ? utils.randInt(1, Math.min(math + 1, 10 - n), rng) : 0;
      return {
        kind: 'count', skill: 'numbers', more: more,
        prompt: more ? '🚃 + ' + more + ' = ?' : 'Скільки вагонів у потяга?', say: 'Скільки вагонів у потяга?',
        visual: { emoji: '🚃', count: n }, options: options(n + more, near(n + more, 1, 2, rng), rng)
      };
    }
    if (rng() < 0.5) return learning.makeSum(math, rng);
    const n = utils.randInt(4, math ? 8 : 6, rng), less = math ? utils.randInt(1, 3, rng) : 0;
    if (!less) {
      return { kind: 'count', skill: 'numbers', more: 0, prompt: 'Скільки конусів?', say: 'Скільки конусів на дорозі?',
        visual: { emoji: '🚧', count: n }, options: options(n, near(n, 1, 2, rng), rng) };
    }
    return {
      kind: 'count', skill: 'numbers', more: -less,
      prompt: '🚧 − ' + less + ' = ?', say: 'Скільки конусів на дорозі?',
      visual: { emoji: '🚧', count: n }, options: options(n - less, near(n - less, 1, 2, rng), rng)
    };
  };

  const UP = 4; // стільки правильних поспіль — і трохи складніше
  learning.applyAnswer = function (progress, skill, correct) {
    const s = progress[skill];
    if (correct) {
      s.streak = s.streak < 0 ? 1 : s.streak + 1;
      if (s.streak >= UP) {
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
    if (other.races) progress.start = Math.min(progress.start, other.start);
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
      if (data.v === 2) fresh.start = utils.clamp(Math.round(Number(data.start) || 0), 0, fresh.races);
      else { // до цих правил рівень 5 означав числа до 50: зірки й машини лишаємо, а навчання починаємо з простого
        fresh.start = fresh.races;
        ['letters', 'numbers', 'math'].forEach(function (k) { fresh[k].level = fresh[k].streak = 0; });
      }
      return fresh;
    } catch (e) {
      return fresh;
    }
  };

  root.learning = learning;
  if (typeof module !== 'undefined' && module.exports) module.exports = learning;
})(typeof window !== 'undefined' ? (window.RG = window.RG || {}) : {});
