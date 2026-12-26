(function (root) {
  'use strict';
  const tracks = {};

  // Кожен елемент layout розгортається у road.buildTrack (Task 5):
  //   ['straight', n]        -> 3n сегментів прямої
  //   ['curve', n, c]        -> 3n сегментів повороту сили c
  //   ['hill', n, h]         -> 3n сегментів зі зміною висоти h * SEG_LEN
  //   ['curvyhill', n, c, h] -> поворот і пагорб одночасно
  // special — чим траса дивує в дорозі, bump — що на ній можна збити, gravity — наскільки легше стрибати.
  // Сумарна висота кожної траси зведена до нуля (фініш на рівні старту).
  tracks.TRACKS = [
    {
      id: 'mountains',
      special: 'rock', bump: 'cone',
      name: 'Гори',
      emoji: '🏔️',
      palette: {
        skyTop: '#4FC3F7', skyBottom: '#B3E5FC',
        hillFar: '#B0BEC5', hillNear: '#81C784',
        ground: '#66BB6A', groundAlt: '#5DAF61',
        road: '#6B6B6B', roadAlt: '#646464',
        rumbleA: '#FFFFFF', rumbleB: '#E53935',
        lane: '#FFFFFF'
      },
      scenery: ['🌲', '🌲', '🌲', '🌳', '🌲', '🪨', '🌲', '🌼'],
      bg: 'peaks',     // засніжені вершини на обрії
      bgTrain: true,   // потяг на віадуку в паралаксі
      bgBoats: false,
      // Серпантин: часті повороти ±4..6, пагорби ±4..8: нахил до 0.45, щоб дорога
      // не ставала стіною й не ховала ворота з буквами. Разом 501 сегмент.
      layout: [
        ['straight', 12],
        ['curve', 9, 4],
        ['hill', 10, 6],
        ['curve', 9, -5],
        ['curvyhill', 10, 5, 4],
        ['curve', 8, -6],
        ['hill', 10, -8],
        ['curve', 9, 6],
        ['straight', 8],
        ['curvyhill', 10, -4, 7],
        ['curve', 9, 5],
        ['hill', 10, -5],
        ['curve', 9, -6],
        ['curvyhill', 10, 6, -8],
        ['curve', 8, -4],
        ['hill', 8, 4],
        ['curve', 8, 5],
        ['straight', 10]
      ]
    },
    {
      id: 'sea',
      special: 'puddle', bump: 'ball',
      name: 'Море',
      emoji: '🌊',
      palette: {
        skyTop: '#29B6F6', skyBottom: '#B3E5FC',
        hillFar: '#0277BD', hillNear: '#4FC3F7',
        ground: '#FFE082', groundAlt: '#F7D670',
        road: '#8D8D8D', roadAlt: '#858585',
        rumbleA: '#FFFFFF', rumbleB: '#039BE5',
        lane: '#FFFFFF'
      },
      scenery: ['🌴', '🌴', '🌴', '⛱️', '🌴', '🐚', '🌺', '🌴'],
      bg: 'sea',       // смуга моря з маяком і чайками
      bgTrain: false,
      bgBoats: true,   // кораблики гойдаються в паралаксі
      // Узбережжя: довгі плавні повороти ±2..3, два ледь помітні пагорби ±3.
      // Разом 498 сегментів.
      layout: [
        ['straight', 15],
        ['curve', 15, 2],
        ['straight', 8],
        ['curve', 15, -3],
        ['straight', 10],
        ['curve', 18, 2],
        ['hill', 8, 3],
        ['curve', 15, -2],
        ['straight', 12],
        ['curve', 16, 3],
        ['hill', 8, -3],
        ['curve', 14, -2],
        ['straight', 12]
      ]
    },
    {
      id: 'city',
      special: 'bridge', bump: 'box',
      name: 'Місто',
      emoji: '🏙️',
      palette: {
        skyTop: '#64B5F6', skyBottom: '#E1F5FE',
        hillFar: '#9FA8DA', hillNear: '#7986CB',
        ground: '#A5A5A5', groundAlt: '#9B9B9B',
        road: '#5F5F5F', roadAlt: '#585858',
        rumbleA: '#FFFFFF', rumbleB: '#FDD835',
        lane: '#FFEE58'
      },
      scenery: ['🏢', '🏠', '🏢', '🚦', '🌳', '🏪', '🏢', '🏫', '🌳'],
      bg: 'skyline',   // силует багатоповерхівок
      bgTrain: true,   // потяг біля вокзалу в паралаксі
      bgBoats: false,
      // Місто: довгі прямі та короткі "прямокутні" повороти ±5..6, рівнина.
      // Разом 462 сегменти.
      layout: [
        ['straight', 18],
        ['curve', 6, 6],
        ['straight', 14],
        ['curve', 6, -6],
        ['straight', 12],
        ['curve', 6, -5],
        ['straight', 16],
        ['curve', 6, 6],
        ['straight', 10],
        ['curve', 6, 5],
        ['straight', 14],
        ['curve', 6, -6],
        ['straight', 12],
        ['curve', 6, 5],
        ['straight', 16]
      ]
    },
    // Далі — траси зі своїм світом: небо, узбіччя й сюрпризи малює worlds.js.
    // posts — однакові стовпчики обабіч: [ключ, через скільки сегментів, відстань, по черзі чи парами].
    {
      id: 'winter',
      special: 'ice', bump: 'snow',
      name: 'Зима',
      emoji: '⛄',
      world: 'winter',
      palette: {
        skyTop: '#5B9BE0', skyBottom: '#FFC3A0',
        hillFar: '#A8B9E4', hillNear: '#CFE0F5',
        ground: '#F6FAFF', groundAlt: '#E4EFFB',
        road: '#7F93AD', roadAlt: '#788CA6',
        rumbleA: '#4FA8E8', rumbleB: '#E53935',
        lane: '#FFFFFF'
      },
      scenery: ['fir', 'firs', 'fir', 'snowman', 'firs', 'tree', 'fir', 'penguins', 'firs', 'drift', 'igloo', 'fir', 'lake', 'drift'],
      gap: [5, 10],
      spread: 1.7,
      posts: [{ key: 'cane', every: 24, offset: 1.42, pair: true }],
      bgTrain: false,
      bgBoats: false,
      // Снігові гірки: м'які повороти ±3..4 і хвилясті пагорби ±3..6. Разом 501 сегмент.
      layout: [
        ['straight', 12],
        ['curvyhill', 11, 3, 4],
        ['curve', 10, -4],
        ['hill', 10, -5],
        ['curve', 11, 3],
        ['straight', 8],
        ['curvyhill', 12, -3, 6],
        ['curve', 10, 4],
        ['hill', 10, -4],
        ['curve', 10, -3],
        ['straight', 9],
        ['curvyhill', 12, 4, 4],
        ['curve', 10, -4],
        ['hill', 11, -5],
        ['curve', 11, 3],
        ['straight', 10]
      ]
    },
    {
      id: 'night',
      special: 'ring', bump: 'cone',
      name: 'Ніч',
      emoji: '🌙',
      world: 'night',
      palette: {
        skyTop: '#0C1445', skyBottom: '#8A62AE',
        hillFar: '#39428F', hillNear: '#232B66',
        ground: '#27466E', groundAlt: '#2B4D78',
        road: '#50577F', roadAlt: '#4A5178',
        rumbleA: '#FFD54F', rumbleB: '#FFFFFF',
        lane: '#FFF3B0'
      },
      scenery: ['house', 'nightfir', 'nighttree', 'house', 'nightfir', 'owl', 'tower', 'nighttree', 'tent', 'nightfir'],
      gap: [6, 10],
      spread: 1.6,
      posts: [{ key: 'lamp', every: 20, offset: 1.3, pool: true }, { key: 'post', every: 10, offset: 1.23, pair: true }],
      headlights: true,
      bgTrain: true,
      bgBoats: false,
      // Нічна прогулянка: довгі плавні дуги ±3..4 і один невисокий пагорб. Разом 498 сегментів.
      layout: [
        ['straight', 14],
        ['curve', 16, 3],
        ['straight', 9],
        ['curve', 16, -4],
        ['hill', 10, 4],
        ['curve', 14, 3],
        ['straight', 12],
        ['curve', 16, -3],
        ['hill', 10, -4],
        ['curve', 16, 4],
        ['straight', 9],
        ['curve', 14, -3],
        ['straight', 10]
      ]
    },
    {
      id: 'space',
      special: 'ring', bump: 'ball', gravity: 1.25,
      name: 'Космос',
      emoji: '🚀',
      world: 'space',
      palette: {
        skyTop: '#150C42', skyBottom: '#3A1B7A',
        hillFar: '#5B3FA8', hillNear: '#7E57C2',
        ground: '#2B2583', groundAlt: '#32298F',
        road: '#4B4FA6', roadAlt: '#43479B',
        rumbleA: '#4DF0FF', rumbleB: '#FF6FD8',
        lane: '#FFF59D'
      },
      scenery: ['saturn', 'crystal', 'alien', 'earth', 'satellite', 'candy', 'astronaut', 'crystal', 'moon', 'alien'],
      gap: [10, 15],
      spread: 2.6,
      posts: [{ key: 'beacon', every: 18, offset: 1.3, pair: true }],
      glow: 'rgba(120,190,255,0.28)', // світляна облямівка дороги
      rainbow: ['#4A55B8', '#5B4FC0', '#7449BE', '#8E47B4', '#A1489F', '#8E47B4', '#7449BE', '#5B4FC0', '#4A55B8', '#3B66BE', '#2F7DBB', '#3B66BE'],
      bgTrain: false,
      bgBoats: false,
      // Космічні гірки: широкі дуги ±4..5 і найбільші хвилі ±5..7. Разом 504 сегменти.
      layout: [
        ['straight', 12],
        ['curvyhill', 13, 4, 6],
        ['curve', 11, -5],
        ['curvyhill', 13, 4, -7],
        ['straight', 9],
        ['curve', 12, -4],
        ['hill', 12, 6],
        ['curve', 12, 5],
        ['curvyhill', 13, -4, -5],
        ['straight', 9],
        ['curvyhill', 13, 5, 6],
        ['curve', 12, -5],
        ['hill', 12, -6],
        ['curve', 9, 4],
        ['straight', 6]
      ]
    }
  ];

  // Траса наступного рівня: по колу.
  tracks.next = function (track) {
    return tracks.TRACKS[(tracks.TRACKS.indexOf(track) + 1) % tracks.TRACKS.length];
  };

  root.tracks = tracks;
  if (typeof module !== 'undefined' && module.exports) module.exports = tracks;
})(typeof window !== 'undefined' ? (window.RG = window.RG || {}) : {});
