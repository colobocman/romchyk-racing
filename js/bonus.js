// Завдання на фініші, своє для кожної місії: знайти картинку, скласти слово, порахувати, помити машинку.
// Програти не можна: помилка лише хитає картку, підказка приходить сама, а кнопка ▶ пропускає завдання.
(function (root) {
  'use strict';
  const node = typeof require !== 'undefined';
  const utils = node ? require('./utils.js') : root.utils;
  const learning = node ? require('./learning.js') : root.learning;
  const bonus = {};

  const HINT_AFTER = 5000; // стільки мовчки чекаємо, тоді показуємо, куди натиснути
  const DONE_WAIT = 2000;  // радість перед подарунком
  const SKIP_AFTER = 10000; // ▶ з'являється згодом, щоб його не натиснули першим
  const PRAISE = ['Чудово!', 'Молодець!', 'Супер!'];
  const DIRT = 9;          // плям на машині

  // Пожежна гасить, трактор збирає врожай, решта лускає кульки.
  const COUNT = {
    fire: { item: '🔥', done: '💧', say: 'Погаси вогонь!' },
    tractor: { item: '🥕', done: '🧺', say: 'Збери врожай!' },
    other: { item: '🎈', done: '💥', say: 'Порахуймо разом!' }
  };

  // Яке завдання після якої місії: на фініші робимо щось інше, ніж у дорозі.
  bonus.plan = function (mission, carId, races, rng) {
    rng = rng || Math.random;
    const word = mission.word || mission.tasks[0].word, kind = mission.kind;
    if (kind === 'first' || kind === 'word' && races % 2 === 0) {
      const wrong = utils.shuffle(learning.WORDS.filter(function (w) { return w[1] !== word[1]; }), rng).slice(0, 2);
      return { kind: 'picture', say: 'Знайди картинку до слова!', word: word, cards: utils.shuffle([word].concat(wrong), rng) };
    }
    if (kind === 'word' || kind === 'picture') {
      return { kind: 'letters', say: 'Склади слово!', word: word, letters: utils.shuffle(word[0].split(''), rng) };
    }
    if (kind === 'missing' || kind === 'count') return { kind: 'wash', say: 'Помий машинку!' };
    const look = COUNT[carId] || COUNT.other;
    return { kind: 'count', say: look.say, item: look.item, done: look.done, n: utils.randInt(5, 8, rng) };
  };

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function again(e, cls) { // запустити CSS-анімацію ще раз
    e.classList.remove(cls);
    void e.offsetWidth;
    e.classList.add(cls);
  }

  // Екран завдання. onDone(true) — виконано, onDone(false) — пропущено.
  bonus.build = function (plan, carDef, onDone) {
    const audio = root.audio;
    const s = el('div', 'screen screen-bonus');
    s.appendChild(el('h2', 'title', plan.say));
    const box = el('div', 'bonus-box bonus-' + plan.kind);
    s.appendChild(box);
    let over = false, timer = null, target = function () { return null; };

    function end(won) {
      if (over) return;
      over = true;
      clearTimeout(timer);
      if (won) {
        audio.sfx('gift');
        audio.speak(utils.pick(PRAISE), true);
        s.classList.add('won');
      }
      setTimeout(function () { if (s.isConnected) onDone(won); }, won ? DONE_WAIT : 0);
    }
    function wait() { // торкнулись — відлік до підказки починається знову
      clearTimeout(timer);
      s.querySelectorAll('.bonus-hint').forEach(function (e) { e.classList.remove('bonus-hint'); });
      timer = setTimeout(function () {
        const t = !over && target();
        if (t) t.classList.add('bonus-hint');
      }, HINT_AFTER);
    }
    function button(cls, text, onTap) {
      const b = el('button', cls, text);
      b.addEventListener('click', function () { if (!over && !b.disabled) { wait(); onTap(b); } });
      return b;
    }
    function wrong(b) { again(b, 'wiggle'); audio.sfx('wrong'); }

    const build = {
      picture: function () {
        box.appendChild(el('div', 'bonus-word', plan.word[0]));
        const row = el('div', 'bonus-row');
        plan.cards.forEach(function (w) {
          const b = button('bonus-card', w[1], function () {
            if (w !== plan.word) { wrong(b); b.disabled = true; return; }
            b.classList.add('right');
            audio.speak(learning.wordKey(w));
            end(true);
          });
          if (w === plan.word) target = function () { return b; };
          row.appendChild(b);
        });
        box.appendChild(row);
      },

      letters: function () {
        const top = el('div', 'bonus-row bonus-slots'), row = el('div', 'bonus-row');
        const slots = plan.word[0].split('').map(function (ch) { return top.appendChild(el('span', 'bonus-slot', ch)); });
        top.insertBefore(el('span', 'bonus-pic', plan.word[1]), top.firstChild);
        let at = 0;
        plan.letters.forEach(function (ch) {
          row.appendChild(button('bonus-letter', ch, function (b) {
            if (ch !== plan.word[0][at]) { wrong(b); return; }
            b.disabled = true;
            slots[at++].classList.add('full');
            if (at < slots.length) { audio.star(at); audio.speak(ch); return; }
            audio.speak(ch);
            audio.speak(learning.wordKey(plan.word), true);
            end(true);
          }));
        });
        target = function () {
          return Array.from(row.children).find(function (b) { return !b.disabled && b.textContent === plan.word[0][at]; });
        };
        box.appendChild(top);
        box.appendChild(row);
      },

      count: function () {
        const big = el('div', 'bonus-number', '0'), row = el('div', 'bonus-row');
        let got = 0;
        for (let i = 0; i < plan.n; i++) {
          const item = row.appendChild(button('bonus-item', plan.item, function (b) {
            b.disabled = true;
            b.textContent = plan.done;
            again(b, 'gone');
            big.textContent = ++got;
            again(big, 'pop');
            audio.star(got);
            audio.speak(got + '!');
            if (got === plan.n) end(true);
          }));
          item.style.animationDelay = (-0.37 * i) + 's'; // гойдаються врізнобій
          if (plan.item === '🎈') item.style.filter = 'hue-rotate(' + i * 75 + 'deg)';
        }
        target = function () { return row.querySelector('button:not(:disabled)'); };
        box.appendChild(big);
        box.appendChild(row);
      },

      wash: function () {
        const cv = el('canvas', 'bonus-wash');
        cv.width = 720; cv.height = 480;
        const ctx = cv.getContext('2d');
        const spots = [], bubbles = [];
        const moto = carDef.shape === 'moto'; // вузький, тож і плями ближче
        for (let i = 0; i < DIRT; i++) { // три ряди плям по кузову
          spots.push({ x: 360 + (i % 3 - 1) * (moto ? 70 : 130) + utils.randInt(-22, 22), y: 190 + Math.floor(i / 3) * 80 + utils.randInt(-14, 14), r: utils.randInt(34, 46), life: 1 });
        }
        let last = null, seen = 0, idle = 0, clean = 0, sponge = { x: 360, y: 240 };
        function rub(e, strength) {
          if (over) return;
          const b = cv.getBoundingClientRect(), k = cv.width / b.width;
          const x = (e.clientX - b.left) * k, y = (e.clientY - b.top) * k;
          const moved = last ? Math.min(60, Math.hypot(x - last.x, y - last.y)) / 90 : 0;
          last = sponge = { x: x, y: y };
          idle = 0;
          wait();
          let hit = false;
          spots.forEach(function (d) {
            if (d.life <= 0 || Math.hypot(d.x - x, d.y - y) > d.r + 34) return;
            hit = true;
            d.life -= strength + moved;
            if (d.life <= 0) audio.star(++seen);
          });
          if (hit && bubbles.length < 60) bubbles.push({ x: x + utils.randInt(-30, 30), y: y + utils.randInt(-24, 24), r: utils.randInt(8, 22), t: 0 });
          if (spots.every(function (d) { return d.life <= 0; })) { audio.sfx('honk'); end(true); }
        }
        cv.addEventListener('pointerdown', function (e) { e.preventDefault(); last = null; audio.sfx('splash'); rub(e, 0.5); });
        cv.addEventListener('pointermove', function (e) { if (e.buttons || e.pointerType === 'touch') rub(e, 0); });
        // Поки не торкаються, губка сама показує, як терти найближчу пляму.
        function show() {
          idle += 1 / 60;
          const d = spots.find(function (q) { return q.life > 0; });
          if (idle < 1.5 && last || !d) return;
          const a = idle * 5;
          sponge.x += (d.x + Math.sin(a) * 44 - sponge.x) * 0.14;
          sponge.y += (d.y + Math.sin(a * 0.5) * 12 - sponge.y) * 0.14;
        }
        let start = null;
        (function frame(ts) {
          if (start !== null && !cv.isConnected) return;
          if (start === null && ts) start = ts;
          const t = ts && start ? (ts - start) / 1000 : 0;
          ctx.clearRect(0, 0, cv.width, cv.height);
          if (over) clean += 1 / 60;
          root.sprites.drawCar(ctx, 360, 440 - Math.abs(Math.sin(clean * 6)) * 36 * Math.max(0, 1 - clean / 1.6), moto ? 340 : 420, carDef, { view: 0.7, t: t });
          spots.forEach(function (d) {
            if (d.life <= 0) return;
            ctx.globalAlpha = 0.35 + 0.6 * d.life;
            ctx.fillStyle = '#6D4C41';
            for (let i = 0; i < 5; i++) {
              const a = i * 1.26 + d.r;
              ctx.beginPath(); ctx.arc(d.x + Math.cos(a) * d.r * 0.5, d.y + Math.sin(a) * d.r * 0.4, d.r * 0.55, 0, Math.PI * 2); ctx.fill();
            }
          });
          ctx.globalAlpha = 1;
          for (let i = bubbles.length - 1; i >= 0; i--) {
            const b = bubbles[i];
            b.t += 1 / 60;
            if (b.t > 0.9) { bubbles.splice(i, 1); continue; }
            ctx.globalAlpha = 1 - b.t / 0.9;
            ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = '#4FC3F7'; ctx.lineWidth = 3;
            ctx.beginPath(); ctx.arc(b.x, b.y - b.t * 50, b.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          }
          ctx.globalAlpha = 1;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          if (over && clean) { // чиста машина сяє
            [[190, 170], [350, 110], [540, 180], [250, 330], [480, 320]].forEach(function (p, i) {
              ctx.font = Math.round(70 * Math.abs(Math.sin(clean * 4 + i * 1.3))) + 1 + 'px sans-serif';
              ctx.fillText('✨', p[0], p[1]);
            });
          } else {
            show();
            ctx.font = '104px sans-serif';
            ctx.fillText('🧽', sponge.x, sponge.y + 6);
          }
          requestAnimationFrame(frame);
        })(0);
        box.appendChild(cv);
      }
    };
    build[plan.kind]();

    const skip = el('button', 'btn bonus-skip late', '▶');
    setTimeout(function () { skip.classList.remove('late'); }, SKIP_AFTER);
    skip.setAttribute('aria-label', 'Далі');
    skip.addEventListener('click', function () { audio.sfx('click'); end(false); });
    s.appendChild(skip);
    audio.speak(plan.say, true);
    wait();
    return s;
  };

  root.bonus = bonus;
  if (typeof module !== 'undefined' && module.exports) module.exports = bonus;
})(typeof window !== 'undefined' ? (window.RG = window.RG || {}) : {});
