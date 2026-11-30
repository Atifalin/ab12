// ---------- room specifications for the playrooms sandbox ----------
// Each room: backdrop art (DOM inside .sc-bg), the props that rain in, and
// optional interactive zones (slide, seesaw) and extra UI builders (chalk
// board in the classroom). Art is emoji-forward, consistent with the reader.
import { rnd } from '../../core/util.js';

const BALL = 0.78;
const FOOD1 = (emoji) => ({ emoji, food: true, size: 105 });
const STAR = { emoji: '⭐', star: true, size: 115 };

export const ROOMS = [
  {
    id: 'classroom', title: 'Classroom', emoji: '🏫',
    bgClass: 'rm-classroom',
    drops: [
      { emoji: '⚽', rest: BALL, size: 120 },
      { emoji: '🏀', rest: BALL, size: 130 },
      { emoji: '🍎', food: true, size: 110 },
      { emoji: '📕', size: 120 },
      { emoji: '📘', size: 120 },
      { emoji: '✏️', size: 100 },
      { emoji: '🧸', size: 130 },
      { emoji: '🎈', float: true, size: 120 },
      STAR,
    ],
    chalkboard: true, // engine adds the drawable board + chalk tray
  },
  {
    id: 'kitchen', title: 'Kitchen', emoji: '🍳',
    bgClass: 'rm-kitchen',
    drops: [
      FOOD1('🍎'), FOOD1('🍌'), FOOD1('🍪'), FOOD1('🧁'), FOOD1('🍩'),
      { emoji: '🍲', size: 130 },
      { emoji: '🥛', food: true, size: 100 },
      STAR,
    ],
  },
  {
    id: 'fruitmarket', title: 'Fruit Market', emoji: '🍉',
    bgClass: 'rm-fruitmarket',
    drops: [
      FOOD1('🍎'), FOOD1('🍌'), FOOD1('🍉'), FOOD1('🍇'), FOOD1('🍊'),
      FOOD1('🍓'), FOOD1('🥭'), FOOD1('🍍'),
      STAR,
    ],
  },
  {
    id: 'colorsmarket', title: 'Colors Market', emoji: '🎨',
    bgClass: 'rm-colorsmarket',
    drops: [
      { emoji: '🖍️', size: 100 }, { emoji: '🖌️', size: 110 },
      { emoji: '🎨', size: 125 }, { emoji: '✏️', size: 100 },
      { emoji: '🎈', float: true, size: 115 }, { emoji: '🎈', float: true, size: 115 },
      { emoji: '🌈', size: 130 },
      STAR,
    ],
  },
  {
    id: 'fair', title: 'Fun Fair', emoji: '🎪',
    bgClass: 'rm-fair',
    drops: [
      { emoji: '🎈', float: true, size: 120 }, { emoji: '🎈', float: true, size: 120 },
      { emoji: '🎈', float: true, size: 120 },
      FOOD1('🍿'), FOOD1('🍬'), FOOD1('🍭'),
      { emoji: '🧸', size: 130 },
      { emoji: '⚽', rest: BALL, size: 115 },
      STAR,
    ],
    zones: [
      { type: 'bounce', x: 1140, y: 420, w: 260, h: 190, power: 380 },
    ],
  },
  {
    id: 'bedroom', title: 'Bedroom', emoji: '🛏️',
    bgClass: 'rm-bedroom',
    drops: [
      { emoji: '🧸', size: 135 }, { emoji: '🪆', size: 110 },
      { emoji: '🛏️', size: 140 }, // pillow-ish soft toy stand-in
      { emoji: '⚽', rest: BALL, size: 110 },
      { emoji: '📖', size: 115 },
      { emoji: '🎈', float: true, size: 110 },
      STAR,
    ],
    zones: [
      { type: 'bounce', x: 520, y: 330, w: 560, h: 240, power: 340 },
    ],
  },
  {
    id: 'playground', title: 'Playground', emoji: '🛝',
    bgClass: 'rm-playground',
    outdoor: true,
    drops: [
      { emoji: '⚽', rest: BALL, size: 120 },
      { emoji: '🏀', rest: BALL, size: 125 },
      { emoji: '🎾', rest: BALL, size: 100 },
      { emoji: '🎈', float: true, size: 115 },
      { emoji: '🧸', size: 125 },
      STAR,
    ],
    zones: [
      // slide structure on the right: platform zone at the top — a kid who
      // lands here rides the slide down to slideTo
      { type: 'slide', x: 1160, y: 170, w: 200, h: 150, slideTo: { x: 750 } },
      // seesaw left-centre: two seat zones, plank tilts with occupancy
      { type: 'seesaw', cx: 420, plankY: 592, half: 150 },
    ],
  },
];
