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
  munch:     [{ emoji: '🍪', food: true }, { emoji: '🧁', food: true }],
  giant:     [{ emoji: '🍄' }],
  rain:      [{ emoji: '💧' }, { emoji: '☔' }],
  ride:      [{ emoji: '⚽', rest: BALL_REST }],
  chase:     [{ emoji: '⚽', rest: BALL_REST }, { emoji: '🏀', rest: BALL_REST }],
  hat:       [{ emoji: '👑' }, { emoji: '🎩' }],
  launch:    [{ emoji: '🚀' }],
  peekaboo:  [{ emoji: '🎈' }],
  dance:     [{ emoji: '🎵' }, { emoji: '🎈' }],
  paint:     [{ emoji: '🖍️' }, { emoji: '🎨' }],
  sneeze:    [{ emoji: '💨' }],
  stack:     [{ emoji: '📦' }, { emoji: '🧱' }],
  balloon:   [{ emoji: '🎈' }, { emoji: '🎈' }],
  hero:      [{ emoji: '🕸️' }],
  face:      [{ emoji: '😊' }],
  juggle:    [{ emoji: '⚽', rest: BALL_REST }],
  slip:      [{ emoji: '🍌', food: true }, { emoji: '🍌', food: true }],
  splash:    [{ emoji: '💧' }, { emoji: '🐟' }],
  vroom:     [{ emoji: '🏀', rest: BALL_REST }],
  music:     [{ emoji: '🥁' }, { emoji: '🎵' }],
  creation:  [{ emoji: '🌙' }],
  bismillah: [{ emoji: '🌙' }],
  thanks:    [{ emoji: '🌙' }],
  salam:     [{ emoji: '🌙' }],
  masjid:    [{ emoji: '🌙' }],
  glow:      [{ emoji: '💫' }],
  dua:       [{ emoji: '🌙' }],
  wudu:      [{ emoji: '💧' }, { emoji: '💧' }],
  salah:     [{ emoji: '🌙' }],
  ramadan:   [{ emoji: '🌙' }, { emoji: '🏮' }],
  eid:       [{ emoji: '🎈' }, { emoji: '🎁' }],
  share:     [{ emoji: '🎁' }],
  garden:    [{ emoji: '🌸' }, { emoji: '🌙' }],
  inshallah: [{ emoji: '🌙' }],
  mashallah: [{ emoji: '🌙' }],
  boss:      [{ emoji: '👑' }, { emoji: '👑' }],
  wildcard:  [{ emoji: '🃏' }, { emoji: '⚽', rest: BALL_REST }],
  nawab:     [{ emoji: '👑' }],
  diva:      [{ emoji: '🎀' }, { emoji: '💄' }],
  princess:  [{ emoji: '👑' }, { emoji: '🎀' }],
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
