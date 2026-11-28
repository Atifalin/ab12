import { audio } from '../../core/audio.js';
import { settings } from '../../core/settings.js';
import { onVoiceState } from '../../core/voice.js';

// ---------- reader background music ----------
// Tracks come from public/reader/music/music.json (editable in Studio); a
// missing/invalid manifest falls back to the three bundled files. Real songs
// play through WebAudio (element.volume is unreliable on iOS). Base gain
// ~0.22 * volume, ducked to 40% while a voice clip plays.
const FALLBACK = {
  tracks: [
    { id: 'carefree', file: 'carefree.m4a', use: 'menu' },
    { id: 'monkeys', file: 'monkeys.m4a', use: 'play' },
    { id: 'fluffing', file: 'fluffing.m4a', use: 'play' },
  ],
  packs: {},
};
const BASE = 0.22;
const nodes = {}; // track id -> { el, gain, src }
let manifest = FALLBACK;
let current = null;
let duck = false;
let enabled = true;

export async function loadMusic() {
  try {
    const r = await fetch('reader/music/music.json', { cache: 'no-store' });
    const m = await r.json();
    if (m && Array.isArray(m.tracks) && m.tracks.length) manifest = m;
  } catch { /* keep fallback */ }
}

const enabledTracks = (use) => manifest.tracks.filter((t) => t.use === use);
function pickTrack(kind, packId, seed = 0) {
  let list;
  if (kind === 'menu') list = enabledTracks('menu');
  else {
    const ids = (manifest.packs && manifest.packs[packId]) || [];
    const assigned = manifest.tracks.filter((t) => ids.includes(t.id) && t.use !== 'off');
    list = assigned.length ? assigned : enabledTracks('play');
  }
  if (!list.length) return null;
  return list[(kind === 'menu' ? Math.floor(Math.random() * list.length) : seed) % list.length];
}

function build(track) {
  if (nodes[track.id]) return nodes[track.id];
  const ac = audio();
  const el = new Audio('reader/music/' + track.file);
  el.loop = true;
  el.preload = 'auto';
  const src = ac.createMediaElementSource(el);
  const gain = ac.createGain();
  gain.gain.value = 0;
  src.connect(gain).connect(ac.destination);
  nodes[track.id] = { el, gain, src };
  return nodes[track.id];
}

const target = () => (enabled ? BASE * settings.volume * (duck ? 0.4 : 1) : 0);

function rampTo(n, v, t = 0.5) {
  const ac = audio();
  const g = n.gain.gain;
  g.cancelScheduledValues(ac.currentTime);
  g.setTargetAtTime(v, ac.currentTime, t / 3);
}

// kind: 'menu' (shelf/grid) | 'play' (puzzles/story); seed rotates per word
export function playMusic(kind, packId, seed = 0) {
  const track = pickTrack(kind, packId, seed);
  if (!track) return;
  if (current === track.id) { rampTo(nodes[track.id], target()); return; }
  const prev = current && nodes[current];
  current = track.id;
  const n = build(track);
  audio();
  n.el.play().catch(() => {});
  rampTo(n, target(), 0.6);
  if (prev) {
    rampTo(prev, 0, 0.5);
    setTimeout(() => prev.el.pause(), 800);
  }
}

export function duckNow() { if (current && nodes[current]) rampTo(nodes[current], target(), 0.18); }

onVoiceState((busy) => {
  duck = busy;
  duckNow();
});

export function stopMusic() {
  for (const id of Object.keys(nodes)) {
    rampTo(nodes[id], 0, 0.25);
    const n = nodes[id];
    setTimeout(() => { n.el.pause(); }, 400);
  }
  current = null;
}

export function setMusicEnabled(on) {
  enabled = on;
  if (!enabled) { stopMusic(); return; }
  if (current && nodes[current]) rampTo(nodes[current], target(), 0.3);
}
