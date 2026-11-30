// ---------- playtime: post-scene sandbox, configured per gag ----------
// The interaction engine lives in sandbox.js — shared with the classroom.
// This file decides WHAT rains in: the word's item, a sparkle star, plus
// gag-specific extras so every scene's playtime matches its story.
import { startSandbox } from './sandbox.js';

const FOOD = new Set(('🍎🍌🥭🍇🍊🍉🍓🍑🍒🍍🥝🌽🍕🍩🍪🧁🍰🍬🍦🍔🍟🥕🍅🧀🍞🍿').split('').concat(['\u{1f35c}']));
const STAR = '\u2b50';
const BALL_REST = 0.78; // properly bouncy

// gag -> extra throwable toys that fit the story. Everything is cosmetic
// emoji physics props; the islamic pack stays gentle (stars, moons, light).
const GAG_EXTRAS = {
  // abc & food words: extra snacks to juggle, throw and feed
  munch:     [{ emoji: '🍪', food: true }, { emoji: '🧁', food: true }, { emoji: '🍩', food: true }],
  // corn rain / umbrella / bubbles
  rain:      [{ emoji: '🎈', float: true }, { emoji: '💧' }, { emoji: '🫧' }],
  // wheeled things: balls to throw while the vehicle toy is the star
  ride:      [{ emoji: '⚽', rest: BALL_REST }, { emoji: '🎈', float: true }],
  // animals chase balls — proper bouncy ones
  chase:     [{ emoji: '⚽', rest: BALL_REST }, { emoji: '🏀', rest: BALL_REST }, { emoji: '🎾', rest: BALL_REST }],
  // hats on heads — crowns and caps to land on kids
  hat:       [{ emoji: '👑' }, { emoji: '🎩' }, { emoji: '🧢' }],
  // things that fly
  launch:    [{ emoji: '🚀' }, { emoji: '🎈', float: true }],
  // hiding games: balloons and stars
  peekaboo:  [{ emoji: '🎈', float: true }, { emoji: '🎈', float: true }],
  // dancing: music in the air
  dance:     [{ emoji: '🎵', musical: true }, { emoji: '🎈', float: true }, { emoji: '🥁', musical: true }],
  // painting: the tools become the toys
  paint:     [{ emoji: '🖍️' }, { emoji: '🎨' }, { emoji: '🖌️' }],
  // elephant sneeze: tissues and wind
  sneeze:    [{ emoji: '💨' }, { emoji: '🤧' }],
  // building blocks — the stack itself is the toy
  stack:     [{ emoji: '📦' }, { emoji: '🧱' }, { emoji: '📦' }],
  // balloons! they really float now
  balloon:   [{ emoji: '🎈', float: true }, { emoji: '🎈', float: true }, { emoji: '🎈', float: true }],
  // spidey: webs and spiders
  hero:      [{ emoji: '🕸️' }, { emoji: '🕷️' }],
  // feelings: extra faces to throw
  face:      [{ emoji: '😊' }, { emoji: '😜' }, { emoji: '🎈', float: true }],
  // juggling: more things to juggle
  juggle:    [{ emoji: '⚽', rest: BALL_REST }, { emoji: '🎾', rest: BALL_REST }],
  // THE slip gag: bananas are genuinely slippery — run over them and whoops!
  slip:      [{ emoji: '🍌', food: true, slip: true }, { emoji: '🍌', food: true, slip: true }, { emoji: '🍌', food: true, slip: true }],
  // water play
  splash:    [{ emoji: '💧' }, { emoji: '🐟' }, { emoji: '🫧' }],
  // vehicles: balls bounce across the road
  vroom:     [{ emoji: '🏀', rest: BALL_REST }, { emoji: '🚦' }],
  // music words: every prop is an instrument — tap them for notes
  music:     [{ emoji: '🥁', musical: true }, { emoji: '🎸', musical: true }, { emoji: '🎵', musical: true }],
  // ---- My Deen: gentle, respectful — moons, stars, lanterns, gifts ----
  creation:  [{ emoji: '🌙' }, { emoji: '💫' }],
  bismillah: [{ emoji: '🌙' }, { emoji: '💫' }],
  thanks:    [{ emoji: '🌙' }, { emoji: '💫' }],
  salam:     [{ emoji: '🌙' }, { emoji: '🎈', float: true }],
  masjid:    [{ emoji: '🌙' }, { emoji: '💫' }],
  glow:      [{ emoji: '💫' }, { emoji: '🌙' }],
  dua:       [{ emoji: '🌙' }, { emoji: '💫' }],
  wudu:      [{ emoji: '💧' }, { emoji: '🫧' }],
  salah:     [{ emoji: '🌙' }, { emoji: '💫' }],
  ramadan:   [{ emoji: '🏮' }, { emoji: '🌙' }],
  eid:       [{ emoji: '🎈', float: true }, { emoji: '🎁' }, { emoji: '🎈', float: true }],
  share:     [{ emoji: '🎁' }, { emoji: '🎁' }],
  garden:    [{ emoji: '🌸' }, { emoji: '🌷' }, { emoji: '🌙' }],
  inshallah: [{ emoji: '🌙' }, { emoji: '💫' }],
  mashallah: [{ emoji: '🌙' }, { emoji: '💫' }],
  // growing big: mushrooms!
  giant:     [{ emoji: '🍄' }, { emoji: '🍄' }],
  // ---- family ----
  boss:      [{ emoji: '👑' }, { emoji: '👑' }, { emoji: '⚽', rest: BALL_REST }],
  wildcard:  [{ emoji: '🃏' }, { emoji: '⚽', rest: BALL_REST }, { emoji: '🎈', float: true }],
  nawab:     [{ emoji: '👑' }, { emoji: '🪭' }],
  diva:      [{ emoji: '🎀' }, { emoji: '💄' }, { emoji: '💅' }],
  princess:  [{ emoji: '👑' }, { emoji: '🎀' }, { emoji: '🎈', float: true }],
};

export function startPlaytime(stageEl, { word, kids, playSfx, onInteract }) {
  const isFood = FOOD.has(word.emoji);
  // two of the word's item plus a star, then the gag's thematic extras
  const drops = [
    { emoji: word.emoji, food: isFood },
    { emoji: word.emoji, food: isFood },
    { emoji: STAR, star: true },
    ...(GAG_EXTRAS[word.gag] || []),
  ];
  return startSandbox(stageEl, { kids, playSfx, onInteract, drops });
}
