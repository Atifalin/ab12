import { gsap } from 'gsap';
import DATA from './packs.json';
import { makeKid, loadSprites } from './kids.js';
import { kidHeadSvg } from './kidArt.js';
import { playScene, STAGE_W, STAGE_H } from './scenes.js';
import { startPlaytime } from './playtime.js';
import { phaseClassroom } from './classroom.js';
import { playMusic, stopMusic, setMusicEnabled, loadMusic } from './music.js';
import { LETTER_SOUNDS, slug } from '../../content.js';
import { makeDraggable } from '../../core/drag.js';
import { makeSim } from './physics.js';
import { artHtml, setArt } from '../../core/art.js';
import { rand, rnd } from '../../core/util.js';
import { holdToActivate, toast } from '../../core/effects.js';
import { saveSettings } from '../../core/settings.js';
import { voiceBusy } from '../../core/voice.js';

// ---------- reader game flow ----------
const LS_KEY = 'ab12-reader';
const PACKS = DATA.packs;
const KIDS = DATA.kids;
const CHAIN = PACKS.filter((p) => p.id !== 'islam'); // unlock order (islam is always open)
const HEAD_DEFS = Object.fromEntries(KIDS.map((k) => [k.id, k]));
const PACK_WORDS = new Set();
PACKS.forEach((p) => p.words.forEach((w) => PACK_WORDS.add(slug(w.w))));

let root = null, ctx = null;
let timers = [], drags = [], rigged = [], gtls = [], scene = null, playtime = null;
let doneMap = {}, last = {};
let inputReady = false, wrong = 0, hintT = null, babbleT = null;
let sim = null, simBoundsFn = null;
addEventListener('resize', () => { if (simBoundsFn) simBoundsFn(); });
let cur = { pack: null, wi: 0 };
let musicWatch = null;

const T = (fn, ms) => { const t = setTimeout(fn, ms); timers.push(t); return t; };
const save = () => localStorage.setItem(LS_KEY, JSON.stringify({ done: doneMap, last }));
const doneSet = (p) => new Set(doneMap[p.id] || []);
const isDone = (p, w) => (doneMap[p.id] || []).includes(slug(w.w));
const markDone = (p, w) => {
  const l = doneMap[p.id] || (doneMap[p.id] = []);
  if (!l.includes(slug(w.w))) l.push(slug(w.w));
  last = { pack: p.id, word: slug(w.w) };
  save();
};
const packComplete = (p) => p.words.every((w) => isDone(p, w));
const isOpen = (p) => {
  if (ctx.modeSettings.unlockAll || p.open) return true;
  const i = CHAIN.indexOf(p);
  if (i <= 0) return true;
  return packComplete(CHAIN[i - 1]);
};
const prevInChain = (p) => { const i = CHAIN.indexOf(p); return i > 0 ? CHAIN[i - 1] : null; };
const nextUnfinished = (p) => p.words.findIndex((w) => !isDone(p, w));
const lettersOf = (w) => [...w.w].filter((c) => /[a-z]/i.test(c));
const sentText = (s) => s.replace(/[\[\]]/g, '');
const tilesOf = (w) => [...w.s.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1]);
const tileClip = (word) =>
  (PACK_WORDS.has(slug(word)) ? 'rw_' : 'rx_') + slug(word);
const wKey = (w) => 'rw_' + slug(w.w);
const sKey = (p, w) => 'rs_' + p.id + '_' + slug(w.w);

function letterClip(ch) {
  if (ctx.modeSettings.letters === 'names')
    return { text: ch.toUpperCase(), clip: 'letter_' + ch.toUpperCase() };
  return { text: LETTER_SOUNDS[ch.toLowerCase()] || ch, clip: 'snd_' + ch.toLowerCase() };
}
const sayLetter = (ch) => { const c = letterClip(ch); ctx.say(c.text, { clip: c.clip }); };
// the "hey! hey! hey!" creature babble — real clip, recordable in Studio (rl_<ch>)
const babbleLetter = (ch) => {
  if (ctx.modeSettings.letters === 'names')
    return ctx.say(ch.toUpperCase(), { clip: 'letter_' + ch.toUpperCase() });
  const s = LETTER_SOUNDS[ch.toLowerCase()] || ch;
  ctx.say(`${s}! ${s}! ${s}!`, { clip: 'rl_' + ch.toLowerCase() });
};
const sayWord = (w) => ctx.say((w.tts || w.w) + '!', { clip: wKey(w) });
const saySent = (p, w) => ctx.say(sentText(w.stts || w.s), { clip: sKey(p, w) });
const sayTile = (t) => ctx.say(t + '!', { clip: tileClip(t) });

function killPhase() {
  timers.forEach(clearTimeout); timers = [];
  if (hintT) { clearTimeout(hintT); hintT = null; }
  if (babbleT) { clearInterval(babbleT); babbleT = null; }
  if (sim) { sim.destroy(); sim = null; }
  simBoundsFn = null;
  drags.forEach((d) => d.destroy()); drags = [];
  rigged.forEach((k) => k.destroy()); rigged = [];
  if (playtime) { playtime.destroy(); playtime = null; }
  if (scene) { scene.destroy(); scene = null; }
  gtls.forEach((t) => t.kill()); gtls = [];
  root.querySelectorAll('*').forEach((n) => gsap.killTweensOf(n));
  playWord.typeLetter = null;
}

// sprite sheets (public/reader/sprites/<kid>-sheet.png) — optional, preloaded
// so makeKid can stay synchronous; missing sheets fall back to vector bodies
export async function loadSpriteSheets() {
  await Promise.all(KIDS.map((k) => loadSprites(k)));
}

// Head photos/neck points are live content (Studio editable), not pack data.
// A missing or invalid manifest deliberately means "all cartoon fallbacks".
export async function loadHeads() {
  let list = null;
  try {
    const r = await fetch('reader/heads/heads.json', { cache: 'no-store' });
    const j = await r.json();
    if (Array.isArray(j)) list = j;
  } catch { /* all-cartoon fallback below */ }
  for (const k of KIDS) {
    const h = list && list.find((x) => x && x.id === k.id);
    const okFile = h && (h.file === null || /^[a-z0-9-]+(?:~[0-9a-f]{6})?\.(?:webp|png)$/i.test(h.file || ''));
    const okNeck = h && Array.isArray(h.neck) && h.neck.length === 2
      && h.neck.every((n) => Number.isFinite(+n) && +n >= 0 && +n <= 1);
    k.name = h && typeof h.name === 'string' && h.name.trim() ? h.name.trim().slice(0, 30) : HEAD_DEFS[k.id].name;
    k.file = h && okFile ? h.file : null;
    k.neck = h && okNeck ? [+h.neck[0], +h.neck[1]] : [0.5, 0.92];
    k.scale = h && Number.isFinite(+h.scale) ? Math.max(0.5, Math.min(1.8, +h.scale)) : 1;
  }
}

const mk = (def) => { const k = makeKid(def); rigged.push(k); return k; };
const kidHeadArt = (id, alt = '') => {
  const d = KIDS.find((k) => k.id === id) || KIDS[0];
  return d.file ? `<img class="rd-pic-head" src="reader/heads/${d.file}" alt="${alt}" draggable="false">`
    : `<span class="rd-pic-head rd-pic-cartoon">${kidHeadSvg(d.id)}</span>`;
};
const talk = (el) => { const i = el.firstChild; if (!i) return; i.classList.add('talk'); setTimeout(() => i.classList.remove('talk'), 600); };
const kidEls = () => rigged.map((k) => k.el);

function musicFor(phase) {
  setMusicEnabled(!!ctx.modeSettings.music);
  if (!ctx.modeSettings.music) return;
  playMusic(phase === 'shelf' || phase === 'grid' ? 'menu' : 'play', cur && cur.pack && cur.pack.id, cur ? cur.wi || 0 : 0);
}

// ============================================================ classroom
function enterClassroom() {
  killPhase();
  cur = { pack: null, wi: 0 };
  playtime = phaseClassroom({
    root, ctx, mk, KIDS,
    onBack: () => showShelf(),
    music: () => {
      setMusicEnabled(!!ctx.modeSettings.music);
      if (ctx.modeSettings.music) playMusic('play', 'classroom', Math.floor(Math.random() * 7));
    },
  });
}

// ============================================================ pack shelf
function showShelf(quiet) {
  killPhase();
  cur = { pack: null, wi: 0 };
  if (!quiet) musicFor('shelf');
  root.innerHTML = `<div class="rd rd-shelf">
    <div class="rd-brand"><span class="rd-brand-t">Pick a pack!</span></div>
    <div class="rd-packs" id="rd-packs"></div>
    <div class="rd-peeks" id="rd-peeks"></div>
  </div>`;
  const wrap = root.querySelector('#rd-packs');
  // the classroom: free play with all five kids — always open, no progression
  const cl = document.createElement('button');
  cl.className = 'rd-pack rd-pack-classroom';
  cl.style.setProperty('--pc', '#4f8ef7');
  cl.innerHTML = `<div class="pk-art">🏫</div>
    <div class="pk-title">Classroom</div>
    <div class="pk-clsub">free play!</div>`;
  cl.addEventListener('click', () => { ctx.playSfx('fanfare'); enterClassroom(); });
  wrap.appendChild(cl);
  PACKS.forEach((p, i) => {
    const open = isOpen(p);
    const n = p.words.length;
    const dn = p.words.filter((w) => isDone(p, w)).length;
    const comp = dn === n;
    const b = document.createElement('button');
    b.className = 'rd-pack' + (open ? '' : ' locked') + (comp ? ' comp' : '');
    b.style.setProperty('--pc', p.color);
    b.innerHTML = `<div class="pk-art"></div>
      <div class="pk-title">${p.title}</div>
      <div class="pk-ring"><svg viewBox="0 0 40 40"><circle class="bg" cx="20" cy="20" r="16"/><circle class="fg" cx="20" cy="20" r="16" style="stroke-dashoffset:${100.5 * (1 - dn / n)}"/></svg><span>${dn}/${n}</span></div>
      ${comp ? '<div class="pk-badge">🏆</div>' : ''}
      ${open ? '' : '<div class="pk-lock">🔒</div>'}`;
    setArt(b.querySelector('.pk-art'), p.emoji);
    b.addEventListener('click', () => {
      if (open) { ctx.playSfx('pop'); showGrid(p); return; }
      b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake');
      ctx.playSfx('boing');
      const prev = prevInChain(p);
      ctx.say(`Finish ${prev ? prev.title : 'ABC'} first!`, {});
      const lk = b.querySelector('.pk-lock');
      gsap.fromTo(lk, { rotation: -14 }, { rotation: 14, duration: 0.09, yoyo: true, repeat: 5, onComplete: () => gsap.set(lk, { rotation: 0 }) });
    });
    wrap.appendChild(b);
  });
  const shelfIntro = gsap.from(wrap.children, { y: 60, opacity: 0, scale: 0.8, duration: 0.45, stagger: 0.07, ease: 'back.out(1.6)' });
  // Headless/background browsers can throttle rAF mid-intro; never leave the
  // strict shelf grid stuck scaled/translated because of the decorative entrance.
  T(() => { shelfIntro.kill(); gsap.set(wrap.children, { clearProps: 'transform,opacity' }); }, 1250);

  // grown-ups: hold 2s to unlock every pack (same as the Settings toggle)
  const grown = document.createElement('button');
  grown.className = 'rd-grown hold-ring';
  grown.setAttribute('aria-label', 'Unlock all packs');
  const grownLabel = () => { grown.innerHTML = (ctx.modeSettings.unlockAll ? '🔒 Lock again' : '🔓 Grown-ups')
    + '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17"/></svg>'; };
  grownLabel();
  holdToActivate(grown, 2000, () => {
    ctx.modeSettings.unlockAll = !ctx.modeSettings.unlockAll;
    saveSettings();
    grownLabel();
    if (ctx.modeSettings.unlockAll) {
      ctx.playSfx('fanfare');
      [...wrap.querySelectorAll('.rd-pack.locked')].forEach((b, i) => {
        b.classList.remove('locked');
        const lk = b.querySelector('.pk-lock');
        const r = b.getBoundingClientRect();
        T(() => {
          ctx.effects.sparkleBurst(r.left + r.width / 2, r.top + r.height * 0.4, 6);
          if (lk) gsap.to(lk, { scale: 0, rotation: 40, duration: 0.3, ease: 'back.in(2)', onComplete: () => lk.remove() });
          gsap.fromTo(b, { scale: 1 }, { scale: 1.06, duration: 0.12, yoyo: true, repeat: 1 });
        }, i * 90);
      });
    } else {
      ctx.playSfx('pop');
      T(() => showShelf(true), 300); // rebuild shows the real unlock chain again
    }
  }, () => toast('Hold to unlock all packs'));
  root.querySelector('.rd-shelf').appendChild(grown);

  }

// ============================================================ word grid
function showGrid(pack) {
  killPhase();
  cur.pack = pack; cur.wi = 0;
  musicFor('grid');
  const dn = pack.words.filter((w) => isDone(pack, w)).length;
  root.innerHTML = `<div class="rd rd-grid">
    <div class="rd-bar">
      <button class="rd-back" id="rd-back" aria-label="Back">◀</button>
      <div class="rd-ptitle" style="--pc:${pack.color}"><span class="pt-art"></span>${pack.title}</div>
      <div class="rd-pcount">${dn}/${pack.words.length}</div>
    </div>
    <div class="rd-bubs" id="rd-bubs"></div>
    <button class="rd-play" id="rd-play" aria-label="Play next word">▶</button>
  </div>`;
  setArt(root.querySelector('.pt-art'), pack.emoji);
  const bubs = root.querySelector('#rd-bubs');
  pack.words.forEach((w, i) => {
    const b = document.createElement('button');
    b.className = 'rd-bub' + (isDone(pack, w) ? ' done' : '');
    b.innerHTML = `<span class="bb-art"></span><span class="bb-w">${w.w}</span>${isDone(pack, w) ? '<span class="bb-star">⭐</span>' : ''}`;
    const art = b.querySelector('.bb-art');
    if (w.kid) art.innerHTML = kidHeadArt(w.kid, w.w);
    else setArt(art, w.emoji);
    b.addEventListener('click', () => { ctx.playSfx('pop'); playWord(pack, i, 'word'); });
    bubs.appendChild(b);
  });
  const first = nextUnfinished(pack);
  if (first >= 0) bubs.children[first].classList.add('next');
  gsap.from(bubs.children, { scale: 0, duration: 0.3, stagger: { each: 0.2 / pack.words.length }, ease: 'back.out(2)' });
  const play = root.querySelector('#rd-play');
  play.addEventListener('click', () => { play.blur(); ctx.playSfx('fanfare'); playWord(pack, first === -1 ? 0 : first, 'word'); });
  root.querySelector('#rd-back').addEventListener('click', () => { ctx.playSfx('pop'); showShelf(); });
}

// ============================================================ word puzzle
// letters[] = { el, ch, slot, placed, tile }
function playWord(pack, wi, phase) {
  // scenes-only mode: skip both puzzles, go straight to the story —
  // goNext chains the next word's scene automatically
  if (phase === 'word' && ctx.modeSettings.scenesOnly) return phaseStory(pack, wi);
  killPhase();
  cur = { pack, wi };
  const w = pack.words[wi];
  musicFor('word');
  inputReady = false; wrong = 0;
  window.__readerInputReady = false;

  root.innerHTML = `<div class="rd rd-word">
    <div class="rd-bar">
      <button class="rd-back" id="rd-back" aria-label="Back">◀</button>
      <div class="rd-ptitle" style="--pc:${pack.color}"><span class="pt-art"></span>${pack.title}</div>
    </div>
    <div class="rd-pic" id="rd-pic"></div>
    <div class="rd-slots" id="rd-slots"></div>
    <div class="rd-field" id="rd-field"></div>
  </div>`;
  setArt(root.querySelector('.pt-art'), pack.emoji);
  const pic = root.querySelector('#rd-pic');
  if (w.kid) pic.innerHTML = kidHeadArt(w.kid, w.w);
  else setArt(pic, w.emoji);
  root.querySelector('#rd-back').addEventListener('click', () => { ctx.playSfx('pop'); showGrid(pack); });

  const slotsEl = root.querySelector('#rd-slots');
  const field = root.querySelector('#rd-field');
  const letters = lettersOf(w);
  const n = letters.length;
  const W = root.clientWidth || innerWidth, H = root.clientHeight || innerHeight;
  const gap = n > 9 ? 4 : 8;
  // long words always split into two centred rows (Alhamdulillah: 7 + 6)
  const rows2 = n > 8;
  const rowN = rows2 ? Math.ceil(n / 2) : n;
  const tile = Math.max(20, Math.min((W * 0.9 - (rowN - 1) * gap) / rowN - 6, rows2 ? H * 0.105 : H * 0.19, 190));
  slotsEl.style.gap = gap + 'px';
  if (rows2) {
    slotsEl.style.flexDirection = 'column'; slotsEl.style.alignItems = 'center';
    slotsEl.style.width = '100%'; slotsEl.style.gap = (gap + 4) + 'px';
  }
  // loose tiles get their own size: fit the floor zone in ≤2 layers (set after layout)
  let loose = tile;
  let rowEls = null;
  if (rows2) {
    const r1 = document.createElement('div'), r2 = document.createElement('div');
    r1.style.cssText = r2.style.cssText = `display:flex;justify-content:center;gap:${gap}px`;
    slotsEl.append(r1, r2);
    rowEls = [r1, r2];
  }
  const slotEls = letters.map((ch, i) => {
    const s = document.createElement('div');
    s.className = 'rl-slot';
    s.dataset.ch = ch.toLowerCase();
    s.style.width = tile + 'px';
    s.style.height = tile + 'px';
    s.style.fontSize = tile * 0.62 + 'px';
    s.textContent = ch.toUpperCase();
    (rowEls ? rowEls[i < rowN ? 0 : 1] : slotsEl).appendChild(s);
    return s;
  });

  // letter tiles start parked on their slots, looking assembled
  let slotRects = [];
  const tiles = letters.map((ch, i) => {
    const t = document.createElement('div');
    t.className = 'rl-tile';
    t.dataset.ch = ch.toLowerCase();
    t.style.width = tile + 'px';
    t.style.height = tile + 'px';
    t.style.fontSize = tile * 0.62 + 'px';
    t.style.setProperty('--lc', ['#ff5c8a', '#ff9f1c', '#ffd43b', '#4cd964', '#2fb8ff', '#9775fa'][(i + wi) % 6]);
    t.innerHTML = `<div class="rl-in"><span class="lt">${ch.toUpperCase()}</span><span class="eyes"><i></i><i></i></span><span class="mouth"></span></div>`;
    field.appendChild(t);
    return { el: t, ch: ch.toLowerCase(), slot: slotEls[i], placed: false };
  });
  requestAnimationFrame(() => {
    {
      // Loose tiles are sized from the real parking zone: two balanced layers
      // for 4+ letters, one layer for very short words. Width, height and the
      // ~140px desktop ideal are all honoured instead of the old tiny heuristic.
      const fr = field.getBoundingClientRect();
      const rows = n > 3 ? 2 : 1;
      const per = Math.ceil(n / rows);
      const gapX = Math.max(8, Math.min(18, W * 0.012));
      const gapY = Math.max(8, Math.min(14, H * 0.015));
      const maxSlotBot = Math.max(...slotEls.map((s) => s.getBoundingClientRect().bottom));
      const topStart = maxSlotBot - fr.top + 10;
      const floorY = Math.min(fr.height - 8, innerHeight * 0.94 - fr.top);
      const availH = Math.max(70, floorY - topStart);
      const widthFit = (fr.width * 0.88 - (per - 1) * gapX) / per / 1.12;
      const heightFit = (availH - (rows - 1) * gapY) / rows;
      const ideal = Math.max(54, Math.min(140, W * 0.11));
      loose = Math.floor(Math.max(26, Math.min(ideal, widthFit, heightFit)));
      tiles.forEach((t) => {
        t.el.style.width = loose + 'px'; t.el.style.height = loose + 'px';
        t.el.style.fontSize = loose * 0.62 + 'px';
      });
    }
    tiles.forEach(({ el, slot }) => {
      const sr = slot.getBoundingClientRect(), fr = field.getBoundingClientRect();
      el.style.left = (sr.left - fr.left) + 'px';
      el.style.top = (sr.top - fr.top) + 'px';
    });
    // cache pristine slot rects in field coords — measuring during gameplay
    // catches the hover scale-up transition mid-flight and oversizes tiles
    {
      const fr = field.getBoundingClientRect();
      slotRects = slotEls.map((s) => {
        const sr = s.getBoundingClientRect();
        return { x: sr.left - fr.left, y: sr.top - fr.top, w: sr.width, h: sr.height };
      });
    }
    if (phase === 'word') sayWord(w);
    T(() => (pack.id === 'islam' ? gentleIntro() : stampede(tiles, w)), phase === 'word' ? 1400 : 200);
  });

  // ---- stampede: kids run THROUGH the letter row; real contact -> impulse
  sim = makeSim();
  simBoundsFn = () => {
    const fr = field.getBoundingClientRect();
    // the whole screen is the physics world: letters can fly up into the slot
    // row, clatter off letters already locked there, and rain back down
    sim.setBounds({ l: 6, r: fr.width - 6, t: -fr.top,
      b: Math.min(fr.height - 10, innerHeight * 0.94 - fr.top) });
  };

  function spawnKidAt(def, x, y, s = 0.8) {
    const k = mk(def);
    field.appendChild(k.el);
    k.el.style.zIndex = 7; // kids in front of the tiles at contact
    gsap.set(k.el, { x, y, scale: s, transformOrigin: '50% 100%' });
    return k;
  }
  const kidPicks = () => [...KIDS].sort(() => Math.random() - 0.5);
  const floorY = () => field.clientHeight - 208;

  function dust(x, y) {
    const d = document.createElement('div');
    d.className = 'rd-dust';
    field.appendChild(d);
    gsap.set(d, { x, y });
    gsap.to(d, { scale: 3, opacity: 0, duration: 0.5, onComplete: () => d.remove() });
  }

  let tlStamp = null, inputOpened = false;
  // My Deen: no kicking, no stampede — the letters gently peel off the slots
  // one at a time and float down into the physics world. Calm and respectful.
  function gentleIntro() {
    simBoundsFn();
    inputOpened = true;
    ctx.playSfx('twinkle');
    tiles.forEach((t, i) => {
      T(() => {
        const r = t.el.getBoundingClientRect(), fr = field.getBoundingClientRect();
        sim.add(t.el, {
          x: r.left - fr.left, y: r.top - fr.top,
          vx: rnd(-40, 40), vy: 0, va: rnd(-1.5, 1.5),
        });
      }, 350 + i * 170);
    });
    sim.onSettled(finishOpen);
    T(finishOpen, tiles.length * 170 + 3200); // never leave input closed
  }

  function finishOpen() {
    // stampede kids have done their job — clear them out so they don't
    // linger frozen in mid-air around the puzzle
    rigged.forEach((k) => {
      if (!k.el || !field.contains(k.el)) return;
      gsap.to(k.el, { opacity: 0, duration: 0.35, onComplete: () => k.destroy() });
    });
    field.classList.add('live');
    inputReady = true;
    T(() => { window.__readerInputReady = true; }, 350);
    armHint();
  }
  function openInput() {
    if (inputOpened) return;
    inputOpened = true;
    sim.onSettled(finishOpen);
    T(finishOpen, 3200); // never let a physics edge case keep input closed
  }

  function stampede() {
    simBoundsFn();
    const fr = field.getBoundingClientRect();
    const r0 = slotEls[0].getBoundingClientRect();
    const rowBot = r0.bottom - fr.top;
    const kidS = Math.max(0.4, Math.min(1.4, (tile * 1.5) / 260)); // ~1.5x tile height
    const kidY = rowBot - 258; // feet right on the tiles' baseline
    const letterX = tiles.map((t) => (parseFloat(t.el.style.left) || 0) + tile / 2);
    const hit = new Set();
    tlStamp = gsap.timeline();
    tlStamp.timeScale(0.6); // leisurely chaos — kids readable, not a blur
    gtls.push(tlStamp);
    const pick = kidPicks();
    const v = Math.floor(Math.random() * 6);
    ctx.playSfx('whoosh');
    ctx.playSfx('giggle', { overlay: true });

    const knock = (t, dirX, pow = 1) => {
      const i = tiles.indexOf(t);
      if (hit.has(i) || t.placed) return;
      hit.add(i);
      const r = t.el.getBoundingClientRect(), fr2 = field.getBoundingClientRect();
      // impulses fan out: letters ahead fly forward, behind get kicked back —
      // keeps the scatter spread across the floor instead of heaping on a wall
      const cx = letterX[i];
      const side = cx < fr.width / 2 ? -1 : 1; // left-half letters fly left, right-half right
      sim.add(t.el, {
        x: r.left - fr2.left, y: r.top - fr2.top, r: loose * 0.46,
        vx: (side * rnd(320, 620) + dirX * rnd(90, 260)) * pow,
        vy: -rnd(340, 620) * pow, va: rnd(-4, 4),
      });
      const inn = t.el.firstChild;
      inn.classList.remove('scared');
      gsap.fromTo(inn, { scaleY: 0.55, scaleX: 1.3 }, { scaleY: 1, scaleX: 1, duration: 0.35, ease: 'back.out(2.5)' });
      dust(r.left - fr2.left + tile / 2, rowBot - 6);
      ctx.playSfx('bonk', { overlay: true });
    };
    // front = the sweeper's leading edge; a letter is hit the moment it's reached
    const sweeper = (frontX, dirX = 1, pow = 1) => {
      tiles.forEach((t, i) => {
        if (hit.has(i) || t.placed) return;
        if (dirX > 0 ? frontX >= letterX[i] : frontX <= letterX[i]) knock(t, dirX, pow);
        else if (dirX > 0 && frontX > letterX[i] - 150) t.el.firstChild.classList.add('scared');
      });
    };
    const runKid = (d, x0, x1, at, dur, pose = 'run', ease = 'power1.in') => {
      const k = spawnKidAt(d, x0, kidY, kidS);
      k.pose(pose);
      tlStamp.to(k.el, {
        x: x1, duration: dur, ease,
        onUpdate: () => sweeper(gsap.getProperty(k.el, 'x') + 80 + 70 * kidS),
      }, at);
      return k;
    };
    const propRun = (html, size, x0, x1, at, dur, ease, y) => {
      const prop = document.createElement('div');
      prop.className = 'rd-prop';
      prop.innerHTML = html;
      prop.style.zIndex = 7;
      field.appendChild(prop);
      gsap.set(prop, { x: x0, y, fontSize: size });
      tlStamp.to(prop, {
        x: x1, rotation: html === '⚽' ? 720 : 0, duration: dur, ease,
        onUpdate: () => sweeper(gsap.getProperty(prop, 'x') + size * 0.55),
      }, at);
      return prop;
    };

    switch (v) {
      case 0: { // conga line hops through the row
        pick.slice(0, 3).forEach((d, i) => {
          const k = spawnKidAt(d, -220 - i * 180, kidY, kidS);
          k.pose('cheer');
          tlStamp.to(k.el, { x: innerWidth + 300, duration: 1.9, ease: 'power1.inOut',
            onUpdate: () => sweeper(gsap.getProperty(k.el, 'x') + 80 + 70 * kidS) }, 0.05);
        });
        break;
      }
      case 1: { // rocket whooshes along the row, kid riding above it
        propRun('🚀', 90, -200, innerWidth + 300, 0.1, 1.15, 'power2.in', rowBot - 80);
        const k = spawnKidAt(pick[0], -260, kidY - 100, kidS);
        k.pose('carry');
        tlStamp.to(k.el, { x: innerWidth + 300, duration: 1.7, ease: 'power1.in' }, 0.2);
        tlStamp.call(() => ctx.playSfx('rocket'), null, 0.12);
        break;
      }
      case 2: { // tiptoe sneak, then grab-and-carry letters off overhead
        const k = spawnKidAt(pick[0], -220, kidY, kidS);
        k.pose('tiptoe');
        tlStamp.to(k.el, { x: letterX[0] - 190, duration: 1.4, ease: 'none' }, 0.1);
        tlStamp.add(() => k.pose('carry'));
        const carry = new Set();
        tlStamp.to(k.el, {
          x: innerWidth + 300, duration: 1.7, ease: 'power2.in',
          onUpdate: () => {
            const kx = gsap.getProperty(k.el, 'x') + 80 + 40 * kidS;
            const ky = kidY - 34;
            let li = 0;
            tiles.forEach((t, i) => {
              if (t.placed || hit.has(i)) return;
              if (kx >= letterX[i]) carry.add(i);
              if (!carry.has(i)) return;
              // letter rides in his hands overhead, then he lets go
              t.el.style.left = (kx - 60 + li * tile * 0.7) + 'px';
              t.el.style.top = (ky - tile - li * 4) + 'px';
              li++;
              if (kx > innerWidth * 0.55 + li * 110) {
                carry.delete(i); hit.add(i);
                sim.add(t.el, { x: parseFloat(t.el.style.left), y: parseFloat(t.el.style.top), r: tile * 0.46,
                  vx: rnd(450, 850), vy: -rnd(120, 420), va: rnd(-8, 8) });
              }
            });
          },
        }, '+=0.15');
        break;
      }
      case 3: { // giant ball rolls through the row, kid chasing behind
        const bs = Math.max(90, tile * 1.6);
        propRun('⚽', bs, -180, innerWidth + 300, 0.05, 1.3, 'power1.in', rowBot - bs * 0.9);
        const k = spawnKidAt(pick[0], -320, kidY, kidS);
        k.pose('run');
        tlStamp.to(k.el, { x: innerWidth + 300, duration: 1.6, ease: 'power1.in' }, 0.4);
        break;
      }
      case 4: { // kids parachute down ONTO the letters
        pick.slice(0, 2).forEach((d, i) => {
          const lx = letterX[Math.floor(letterX.length * (i ? 0.68 : 0.3))] || innerWidth / 2;
          const prop = document.createElement('div');
          prop.className = 'rd-prop';
          prop.innerHTML = '🪂';
          prop.style.zIndex = 7;
          field.appendChild(prop);
          gsap.set(prop, { x: lx - 20, y: -160, fontSize: 110 });
          const k = spawnKidAt(d, lx - 80, -300, kidS);
          tlStamp.to([prop, k.el], { y: `+=${kidY + 300}`, duration: 1.1, ease: 'bounce.out' }, 0.1 + i * 0.3)
            .to(prop, { opacity: 0, duration: 0.2 }, '>-0.1')
            .add(() => {
              k.pose('idle');
              tiles.forEach((t) => {
                const cx = (parseFloat(t.el.style.left) || 0) + tile / 2;
                if (Math.abs(cx - lx) < tile * 1.7) knock(t, cx < lx ? -1 : 1, 0.9);
              });
              dust(lx, rowBot - 4);
            }, '<')
            .to(k.el, { x: `+=${i ? 420 : -420}`, duration: 0.8, ease: 'power2.in', onStart: () => k.pose('run') }, '+=0.15');
        });
        break;
      }
      default: { // full-speed run-through with dust
        pick.slice(0, 3).forEach((d, i) => runKid(d, -220 - i * 190, innerWidth + 300, 0.05 + i * 0.1, 1.5));
      }
    }
    // anything still standing gets knocked as the last sweeper leaves
    tlStamp.call(() => { tiles.forEach((t) => { if (!t.placed) knock(t, 1, 0.8); }); });
    tlStamp.to({}, { duration: 0.3 });
    tlStamp.call(() => { field.querySelectorAll('.rd-prop').forEach((x) => x.remove()); openInput(); });
  }

  function armHint() {
    clearTimeout(hintT);
    hintT = setTimeout(() => {
      const t = tiles.find((x) => !x.placed);
      if (!t) return;
      sim.hop(t.el);
      t.el.firstChild.classList.add('jig'); setTimeout(() => t.el.firstChild.classList.remove('jig'), 500);
      t.slot.classList.add('pulse');
      armHint();
    }, 6000);
  }
  const poke = () => { armHint(); };

  tiles.forEach((t) => {
    t.el.addEventListener('click', () => {
      if (!inputReady || t.placed) return;
      ctx.audio();
      if (sim.bodies.some((b) => b.el === t.el)) sim.hop(t.el);
      else if (!t.el.classList.contains('held')) {
        // parked tiles aren't in the physics world — hop them visually
        gsap.fromTo(t.el, { yPercent: 0 }, { yPercent: -34, duration: 0.16, yoyo: true, repeat: 1, ease: 'power2.out' });
      }
      talk(t.el);
      babbleLetter(t.ch);
    });
    const stopBabble = () => { clearTimeout(t.babbleT); t.babbleT = null; };
    t.el.addEventListener('pointerup', stopBabble);
    t.el.addEventListener('pointercancel', stopBabble);
    const d = makeDraggable(t.el, {
      dropAnywhere: true, centreSnap: 0.6, padRatio: 0.35,
      zones: () => slotEls.filter((s) => !s.classList.contains('filled')),
      onPick: () => {
        if (!inputReady || t.placed) return;
        ctx.audio();
        gsap.killTweensOf(t.el);
        sim.grab(t.el);
        t.el.classList.add('held');
        talk(t.el);
        stopBabble();
        babbleLetter(t.ch);
        const again = () => { if (!voiceBusy()) babbleLetter(t.ch); t.babbleT = T(again, 1500); };
        t.babbleT = T(again, 1500); // T() chain — killed automatically on phase exit
        poke();
      },
      onMove: (el, x, y, zone) => {
        slotEls.forEach((s) => s.classList.toggle('hover', s === zone && s.dataset.ch === t.ch));
        // the held tile is a physical plough: it shoves loose letters aside
        const fr = field.getBoundingClientRect();
        sim.moveHeld(el, x - fr.left, y - fr.top);
      },
      onDrop: (el, zone, vel) => {
        clearTimeout(t.babbleT); t.babbleT = null;
        t.el.classList.remove('held');
        slotEls.forEach((s) => s.classList.remove('hover'));
        if (t.placed) return false;
        if (zone && zone.dataset.ch === t.ch) { lockLetter(t, zone); return true; }
        // released anywhere else: hand it back to the physics world with the
        // throw velocity — the sim owns the transform from here on
        el.style.transition = 'none';
        el.style.transform = 'none';
        sim.drop(el, vel ? vel.vx : 0, vel ? vel.vy : 0);
        wrong++;
        ctx.playSfx('boing');
        if (wrong >= 2) {
          const nx = tiles.find((x) => !x.placed);
          if (nx) nx.slot.classList.add('pulse');
        }
        poke();
        return true;
      },
    });
    t.drag = d;
    drags.push(d);
  });

  function lockLetter(t, slot) {
    t.placed = true;
    sim.remove(t.el);
    slot.classList.add('filled');
    slot.classList.remove('pulse');
    commitToSlot(t, slot);
    sayLetter(t.ch);
    ctx.playSfx('ding');
    const sr = slot.getBoundingClientRect();
    const cx = sr.left + sr.width / 2, cy = sr.top + sr.height / 2;
    ctx.effects.sparkleBurst(cx, cy, 5);
    t.el.classList.add('placed');
    T(() => checkWordDone(pack, wi, w, tiles), 420);
  }

  // Permanently seat a tile on its slot: the flight animates real layout
  // properties (left/top/width/height) — never transforms — so when it ends
  // the tile simply IS inside the slot. Nothing can spring it back to the
  // floor, and pointer-events are off so it can't be grabbed again.
  function commitToSlot(t, slot, instant = false) {
    const fr = field.getBoundingClientRect();
    const sr = slotRects[slotEls.indexOf(slot)];
    if (!sr) return;
    gsap.killTweensOf(t.el);
    // pin the current visual position into left/top with no transform first,
    // so the glide starts exactly where the letter looks right now
    const r = t.el.getBoundingClientRect();
    t.el.style.transition = 'none';
    t.el.style.transform = 'none';
    t.el.style.left = (r.left - fr.left) + 'px';
    t.el.style.top = (r.top - fr.top) + 'px';
    const target = { left: sr.x, top: sr.y };
    t.el.style.pointerEvents = 'none';
    const seat = () => {
      // seated letters become physical fixtures: loose letters bounce and
      // clatter off them, but they never budge themselves
      sim.addFixture(t.el, sr.x, sr.y, sr.w, sr.h);
    };
    if (instant) {
      gsap.set(t.el, { left: target.left, top: target.top, width: sr.w, height: sr.h, fontSize: sr.w * 0.62 });
      seat();
      return;
    }
    gsap.to(t.el, {
      left: target.left, top: target.top,
      width: sr.w, height: sr.h, fontSize: sr.w * 0.62,
      duration: 0.26, ease: 'back.out(1.5)',
      onComplete: seat,
    });
  }

  // ---------- typing places letters too
  playWord.typeLetter = (ch) => {
    if (!inputReady) return;
    const t = tiles.find((x) => !x.placed && x.ch === ch.toLowerCase());
    const slot = slotEls.find((s) => !s.classList.contains('filled') && s.dataset.ch === ch.toLowerCase());
    if (!t || !slot) { ctx.playSfx('boing'); return; }
    sim.remove(t.el);
    t._fly = true;
    t.placed = true;
    slot.classList.add('filled');
    commitToSlot(t, slot);
    sayLetter(t.ch);
    ctx.playSfx('ding');
    const sr = slot.getBoundingClientRect();
    ctx.effects.sparkleBurst(sr.left + sr.width / 2, sr.top + sr.height / 2, 5);
    t.el.classList.add('placed');
    T(() => checkWordDone(pack, wi, w, tiles), 500);
  };

  function checkWordDone() {
    if (!inputReady || tiles.some((t) => !t.placed)) return;
    inputReady = false;
    const sr = slotsEl.getBoundingClientRect();
    tiles.forEach((t, i) => {
      T(() => gsap.to(t.el, { y: '-=16', duration: 0.22, yoyo: true, repeat: 1, ease: 'sine.inOut' }), i * 90);
    });
    T(() => {
      sayWord(w);
      gsap.fromTo(pic, { scale: 1 }, { scale: 1.25, duration: 0.35, yoyo: true, repeat: 1, ease: 'back.out(2)' });
      ctx.effects.confettiBurst(root, sr.left + sr.width / 2, sr.top);
      ctx.playSfx('fanfare');
      const k = mk(rand(KIDS));
      field.appendChild(k.el);
      gsap.set(k.el, { x: -160, y: floorY(), scale: 0.8, transformOrigin: '50% 100%' });
      k.pose('cheer');
      gsap.to(k.el, { x: 90, duration: 0.6, ease: 'back.out(1.5)' });
    }, n * 90 + 500);
    T(() => phaseSentence(pack, wi), n * 90 + 2100);
  }
}

// ============================================================ sentence puzzle
function phaseSentence(pack, wi) {
  killPhase();
  const w = pack.words[wi];
  musicFor('sentence');
  inputReady = false; wrong = 0;

  const tokens = sentText(w.s).split(/\s+/).filter(Boolean);
  const bracketed = tilesOf(w); // words that CAN be removed
  const single = ctx.modeSettings.sentence === '1';
  // words to remove: '1 word' -> only the target word; else all bracketed
  const remove = single ? [w.w] : bracketed;
  const norm = (s) => s.toLowerCase().replace(/[^a-z0-9']/gi, '');

  root.innerHTML = `<div class="rd rd-sent">
    <div class="rd-bar">
      <button class="rd-back" id="rd-back" aria-label="Back">◀</button>
      <div class="rd-pic sm" id="rd-pic"></div>
    </div>
    <div class="rds-sent" id="rds-sent"></div>
    <div class="rds-tray" id="rds-tray"></div>
    <div class="rds-field" id="rds-field"></div>
  </div>`;
  if (w.kid) root.querySelector('#rd-pic').innerHTML = kidHeadArt(w.kid, w.w);
  else setArt(root.querySelector('#rd-pic'), w.emoji);
  root.querySelector('#rd-back').addEventListener('click', () => { ctx.playSfx('pop'); playWord(pack, wi, 'word'); });

  const sentEl = root.querySelector('#rds-sent');
  const tray = root.querySelector('#rds-tray');
  const field = root.querySelector('#rds-field');

  // Build the sentence: every word is a span; removable ones are chips.
  // `seen` dedupes so only bracketed tokens are removed (by norm match).
  let removed = 0;
  const spans = tokens.map((tok) => {
    const s = document.createElement('span');
    const isRem = remove.some((r) => norm(r) === norm(tok));
    if (isRem) {
      removed++;
      s.className = 'rw-w hold';
      s.dataset.tok = norm(tok);
      s.textContent = tok;
      s.style.display = 'inline-block';
    } else {
      s.className = 'rw-w';
      s.textContent = tok;
    }
    sentEl.appendChild(s);
    return s;
  });

  requestAnimationFrame(() => {
    const fr = field.getBoundingClientRect();
    const holds = spans.filter((s) => s.classList.contains('hold'));
    // freeze each removable chip at its sentence position, then a kid
    // snatches them into the tray
    const chips = holds.map((s, i) => {
      const r = s.getBoundingClientRect();
      const c = document.createElement('div');
      c.className = 'rw-tile';
      c.dataset.tok = s.dataset.tok;
      c.innerHTML = `<span class="rw-in"></span>`;
      c.firstChild.textContent = s.textContent;
      c.style.left = (r.left - fr.left) + 'px';
      c.style.top = (r.top - fr.top) + 'px';
      c.style.width = r.width + 'px';
      c.style.height = r.height + 'px';
      field.appendChild(c);
      s.style.width = r.width + 'px';
      s.style.height = r.height + 'px';
      s.classList.add('gone');
      s.textContent = '';
      s.classList.add('blank');
      return { el: c, tok: s.dataset.tok, blank: s, placed: false };
    });
    const tl = gsap.timeline();
    gtls.push(tl);
    sim = makeSim();
    const finishSentenceInput = () => {
      field.classList.add('live');
      inputReady = true;
      armHint();
    };
    const trayR = tray.getBoundingClientRect();
    simBoundsFn = () => {
      const fr2 = field.getBoundingClientRect();
      sim.setBounds({ l: 6, r: fr2.width - 6,
        t: -fr2.top,
        b: Math.min(fr2.height - 8, Math.max(fr2.height * 0.2, trayR.bottom - fr2.top - 4)) });
    };
    simBoundsFn();
    if (pack.id === 'islam') {
      // My Deen: no snatching — the words gently peel off one at a time and
      // float down into the tray under real gravity
      ctx.playSfx('twinkle');
      chips.forEach((c, i) => {
        T(() => {
          sim.add(c.el, { x: parseFloat(c.el.style.left), y: parseFloat(c.el.style.top),
            vx: rnd(-35, 35), vy: 0, va: rnd(-1.5, 1.5) });
        }, 350 + i * 200);
      });
      sim.onSettled(finishSentenceInput);
      T(finishSentenceInput, chips.length * 200 + 3200);
    } else {
    tl.timeScale(0.7); // readable run-through, not a blur
    const chipX = chips.map((c) => (parseFloat(c.el.style.left) || 0) + c.el.offsetWidth / 2);
    const k = mk(rand(KIDS));
    field.appendChild(k.el);
    k.el.style.zIndex = 7;
    const sentBot = sentEl.getBoundingClientRect().bottom - fr.top;
    const kidS = Math.max(0.4, Math.min(1.3, (trayR.height * 1.4) / 260));
    gsap.set(k.el, { x: -200, y: sentBot - 252, scale: kidS, transformOrigin: '50% 100%' });
    k.pose('run');
    const grabbed = new Set();
    tl.to(k.el, {
      x: innerWidth + 260, duration: 1.4, ease: 'power1.in',
      onUpdate: () => {
        const front = gsap.getProperty(k.el, 'x') + 80 + 70 * kidS;
        chips.forEach((c, i) => {
          if (grabbed.has(i) || c.placed) return;
          if (front < chipX[i]) {
            if (front > chipX[i] - 120) c.el.classList.add('scared');
            return;
          }
          grabbed.add(i);
          c.el.classList.remove('scared');
          const r = c.el.getBoundingClientRect();
          sim.add(c.el, { x: r.left - fr.left, y: r.top - fr.top,
            r: Math.max(c.el.offsetWidth, c.el.offsetHeight) * 0.44,
            vx: rnd(500, 900), vy: -rnd(320, 680), va: rnd(-4, 4) });
          gsap.fromTo(c.el, { scaleY: 0.6, scaleX: 1.25 }, { scaleY: 1, scaleX: 1, duration: 0.3, ease: 'back.out(2)' });
          ctx.playSfx('bonk', { overlay: true });
        });
      },
    }, 0.3)
      .call(() => { ctx.playSfx('whoosh'); ctx.playSfx('giggle', { overlay: true }); }, null, 0.35);
    tl.call(() => {
      chips.forEach((c, i) => {
        if (!grabbed.has(i)) sim.add(c.el, { x: parseFloat(c.el.style.left), y: parseFloat(c.el.style.top),
          r: Math.max(c.el.offsetWidth, c.el.offsetHeight) * 0.44, vx: rnd(400, 700), vy: -rnd(200, 500), va: rnd(-4, 4) });
      });
      sim.onSettled(finishSentenceInput);
      T(finishSentenceInput, 2200);
    });
    tl.to({}, { duration: 0.4 });
    }

    function armHint() {
      clearTimeout(hintT);
      hintT = setTimeout(() => {
        const c = chips.find((x) => !x.placed);
        if (c) {
          sim.hop(c.el);
          c.blank.classList.add('pulse');
          armHint();
        }
      }, 6000);
    }

    chips.forEach((c) => {
      c.el.addEventListener('click', () => {
        if (!inputReady || c.placed) return;
        sim.hop(c.el);
        sayTile(c.tok === norm(w.w) ? w.w : c.tok);
      });
      drags.push(makeDraggable(c.el, {
        dropAnywhere: true, centreSnap: 0.6, padRatio: 0.35,
        zones: () => spans.filter((s) => s.classList.contains('blank') && !s.classList.contains('filled')),
        onPick: () => {
          if (!inputReady || c.placed) return;
          ctx.audio();
          gsap.killTweensOf(c.el);
          sim.grab(c.el);
          c.el.classList.add('held');
          sayTile(c.tok === norm(w.w) ? w.w : c.tok);
        },
        onMove: (el, x, y, zone) => {
          spans.forEach((s) => s.classList.toggle('hover', s === zone && s.dataset.tok === c.tok));
          const fr = field.getBoundingClientRect();
          sim.moveHeld(el, x - fr.left, y - fr.top);
        },
        onDrop: (el, zone, vel) => {
          c.el.classList.remove('held');
          spans.forEach((s) => s.classList.remove('hover'));
          if (c.placed) return false;
          if (zone && zone.dataset.tok === c.tok) {
            c.placed = true;
            c.el.classList.add('done');
            zone.classList.add('filled');
            zone.classList.remove('blank', 'gone', 'hold');
            zone.textContent = c.el.textContent;
            gsap.set(c.el, { opacity: 0 });
            c.el.style.pointerEvents = 'none';
            sim.remove(c.el);
            const r = zone.getBoundingClientRect();
            ctx.effects.sparkleBurst(r.left + r.width / 2, r.top + r.height / 2, 4);
            ctx.playSfx('ding');
            sayTile(c.tok === norm(w.w) ? w.w : c.tok);
            if (chips.every((x) => x.placed)) T(() => readAlong(pack, w, spans, () => phaseStory(pack, wi)), 700);
            return true;
          }
          // released on a wrong blank or empty space: back to the physics
          // world with the throw velocity — the sim owns the transform now
          el.style.transition = 'none';
          el.style.transform = 'none';
          sim.drop(el, vel ? vel.vx : 0, vel ? vel.vy : 0);
          ctx.playSfx('boing');
          return true;
        },
      }));
    });
  });
}

// ---------- read-along: sentence clip plays, words light up karaoke-style
function readAlong(pack, w, spans, next) {
  saySent(pack, w);
  const words = spans;
  const textDurs = words.map((s) => Math.max(2, (s.textContent || s.dataset.tok || '').length));
  // duration lookup via a media element — decodeAudioData can't read m4a/AAC
  // in Chrome, so the karaoke timing silently fell back to fixed per-word ms
  const clipDur = (url) => new Promise((res, rej) => {
    const a = new Audio();
    a.preload = 'metadata';
    a.onloadedmetadata = () => res(a.duration);
    a.onerror = () => rej(new Error('no clip'));
    a.src = url;
  });
  clipDur(`audio/${sKey(pack, w)}.m4a`)
    .then((dur) => {
      const total = dur * 0.92;
      let acc = 0;
      const sum = textDurs.reduce((a, b) => a + b, 0);
      words.forEach((s, i) => {
        T(() => { words.forEach((x) => x.classList.remove('lit')); s.classList.add('lit'); }, (acc / sum) * total * 1000 + 250);
        acc += textDurs[i];
      });
      T(next, total * 1000 + 900);
    })
    .catch(() => {
      words.forEach((s, i) => T(() => { words.forEach((x) => x.classList.remove('lit')); s.classList.add('lit'); }, 250 + i * 620));
      T(next, 250 + words.length * 620 + 900);
    });
}

// ============================================================ story scene
function phaseStory(pack, wi) {
  killPhase();
  inputReady = false;
  const w = pack.words[wi];
  musicFor('story');
  root.innerHTML = `<div class="rd rd-story">
    <div class="rd-stage-wrap" id="rd-wrap"><div class="rd-stage" id="rd-stage"></div></div>
    <div class="rd-cap" id="rd-cap"></div>
    <div class="rd-ctl" id="rd-ctl" hidden>
      <button class="rd-cbtn replay" id="rd-replay" aria-label="Replay">🔁</button>
      <button class="rd-cbtn next" id="rd-next" aria-label="Next">▶</button>
    </div>
  </div>`;
  const wrap = root.querySelector('#rd-wrap');
  const stage = root.querySelector('#rd-stage');
  const cap = root.querySelector('#rd-cap');
  const ctl = root.querySelector('#rd-ctl');
  cap.textContent = sentText(w.s);

  const fit = () => {
    const wr = wrap.getBoundingClientRect();
    const portrait = matchMedia('(max-width: 599px) and (orientation: portrait)').matches;
    // Portrait phones use a tall stage window and crop the wide scene sideways
    // (all gag action is staged near center); landscape/desktop use contain.
    const s = portrait ? Math.max(wr.width / STAGE_W, wr.height / STAGE_H) : Math.min(wr.width / STAGE_W, wr.height / STAGE_H);
    stage.style.transform = `translate(-50%,-50%) scale(${s})`;
  };
  fit();
  requestAnimationFrame(fit);

  let autoT = null;
  let ended = false;
  const start = () => {
    stage.innerHTML = '';
    if (scene) scene.destroy();
    scene = playScene(stage, { word: w, kids: KIDS, playSfx: ctx.playSfx });
    window.__readerScene = { timeline: scene.tl, duration: scene.tl.duration() };
    const at = parseFloat(new URLSearchParams(location.search).get('at') || 'NaN');
    if (!isNaN(at)) scene.tl.time(Math.max(0, Math.min(1, at)) * scene.tl.duration());
    scene.tl.eventCallback('onComplete', () => {
      ended = true;
      ctl.hidden = false;
      requestAnimationFrame(fit);
      gsap.from(ctl.children, { scale: 0, duration: 0.35, stagger: { each: 0.08 }, ease: 'back.out(2)' });
      // hand the stage over: props rain in, everything becomes throwable,
      // kids become bonkable — playtime ends when the user hits next/replay
      if (playtime) { playtime.destroy(); playtime = null; }
      T(() => {
        if (!ended) return;
        playtime = startPlaytime(stage, {
          word: w, kids: scene.kids, playSfx: ctx.playSfx,
          onInteract: () => clearTimeout(autoT),
        });
      }, 600);
    });
  };
  const goNext = () => {
    markDone(pack, w);
    if (packComplete(pack)) return phaseComplete(pack);
    const ni = nextUnfinished(pack);
    playWord(pack, ni === -1 ? (wi + 1) % pack.words.length : ni, 'word');
  };
  root.querySelector('#rd-next').addEventListener('click', (e) => { e.target.blur(); clearTimeout(autoT); ctx.playSfx('pop'); goNext(); });
  root.querySelector('#rd-replay').addEventListener('click', (e) => { e.target.blur(); clearTimeout(autoT); ctl.hidden = true; ctx.playSfx('pop');
    if (playtime) { playtime.destroy(); playtime = null; }
    start(); });
  // tapping kids/props after the skit → little reactions
  stage.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('.rk');
    if (!el || !scene) return;
    clearTimeout(autoT);
    const k = scene.kids.find((x) => x.el === el);
    if (k && (!k._st || k._st === 'idle' || k._st === 'sitting')) { const r = rand(['gasp', 'wave', 'cheer', 'gasp', 'laugh']); k.pose(r); ctx.playSfx(rand(['giggle', 'pop', 'boing'])); T(() => { if (!k._st || k._st === 'idle' || k._st === 'sitting') k.pose('idle'); }, 1100); }
  });
  start();
}

// ============================================================ pack complete
function phaseComplete(pack) {
  killPhase();
  musicFor('shelf');
  const next = ctx.modeSettings.unlockAll ? null : prevChainNext(pack);
  root.innerHTML = `<div class="rd rd-done">
    <div class="rd-crowd" id="rd-crowd"></div>
    <div class="rd-trophy">🏆</div>
    <div class="rd-dtitle">You finished ${pack.title}!</div>
    <div class="rd-unlock" id="rd-unlock" hidden></div>
    <button class="rd-cbtn next" id="rd-home" aria-label="Back to packs">▶</button>
  </div>`;
  const crowd = root.querySelector('#rd-crowd');
  const crowdScale = innerWidth < 600 ? 0.36 : (innerHeight < 480 ? 0.45 : 0.72);
  // Keep all five bodies inside the safe width and clear of the round next
  // button (the x coordinate is the unscaled rig's left edge; its visual
  // centre stays at x+80 because scaling is anchored at bottom-centre).
  const leftSafe = innerWidth < 600 ? 35 : 90;
  const rightSafe = innerWidth < 600 ? 130 : 250;
  const step = Math.max(52, (innerWidth - leftSafe - rightSafe) / Math.max(1, KIDS.length - 1));
  KIDS.forEach((d, i) => {
    const k = mk(d);
    crowd.appendChild(k.el);
    gsap.set(k.el, { x: leftSafe + step * i - 80, y: innerHeight < 480 ? -245 : -285, scale: crowdScale, transformOrigin: '50% 100%' });
    T(() => k.pose('cheer'), i * 120);
  });
  const trophy = root.querySelector('.rd-trophy');
  gsap.from(trophy, { scale: 0, rotation: -30, duration: 0.7, ease: 'back.out(2)' });
  ctx.playSfx('fanfare');
  ctx.say('You did it!', { clip: 'cheer_' + Math.floor(Math.random() * 8) });
  const conf = () => {
    for (let i = 0; i < 4; i++) ctx.effects.confettiBurst(root, innerWidth * (0.2 + i * 0.2), 40);
  };
  conf(); T(conf, 700); T(conf, 1400);

  function prevChainNext(p) {
    const i = CHAIN.indexOf(p);
    return i >= 0 && i < CHAIN.length - 1 ? CHAIN[i + 1] : null;
  }
  if (next) {
    const un = root.querySelector('#rd-unlock');
    un.hidden = false;
    un.innerHTML = `<div class="rd-pack unlock-card" style="--pc:${next.color}">
      <div class="pk-art"></div><div class="pk-title">${next.title}</div><div class="pk-lock pop">🔓</div></div>
      <div class="rd-unlock-t">New pack unlocked!</div>`;
    setArt(un.querySelector('.pk-art'), next.emoji);
    const card = un.querySelector('.unlock-card');
    const cardDrop = gsap.from(card, { y: -innerHeight, rotation: -20, duration: 0.9, ease: 'bounce.out', delay: 1.8 });
    // As with the shelf, decorative rAF-driven entrances must not leave the
    // unlock card invisible in throttled/headless browsers.
    T(() => { cardDrop.kill(); gsap.set(card, { clearProps: 'transform' }); }, 2850);
    const lock = un.querySelector('.pk-lock');
    const lockPop = gsap.fromTo(lock, { scale: 0 }, { scale: 1.3, duration: 0.4, delay: 2.6, ease: 'back.out(3)', onStart: () => ctx.playSfx('ding') });
    T(() => { lockPop.kill(); gsap.set(lock, { clearProps: 'transform' }); }, 3150);
    ctx.say(`New pack! ${next.title}!`, { queue: true });
  }
  root.querySelector('#rd-home').addEventListener('click', () => { ctx.playSfx('pop'); showShelf(); });
  T(showShelf, next ? 5200 : 3400);
}

// ============================================================ entry points
export function enter(rootEl, c) {
  root = rootEl; ctx = c;
  try {
    const j = JSON.parse(localStorage.getItem(LS_KEY) || '{}');
    doneMap = j.done || {}; last = j.last || {};
  } catch (e) { doneMap = {}; last = {}; }
  setMusicEnabled(!!ctx.modeSettings.music);
  musicWatch = setInterval(() => setMusicEnabled(!!ctx.modeSettings.music), 800);

  // dev hook: ?reader=<packId>:<slug>:<phase>
  const hook = new URLSearchParams(location.search).get('reader');
  const pack = (id) => PACKS.find((p) => p.id === id) || PACKS[0];
  if (hook) {
    const [pid, wslug, ph] = hook.split(':');
    if (ph === 'shelf' || hook === 'shelf') return showShelf();
    if (hook === 'classroom' || pid === 'classroom') return enterClassroom();
    const p = pack(pid);
    const wi = Math.max(0, p.words.findIndex((w) => slug(w.w) === slug(wslug || '')));
    if (ph === 'grid') return showGrid(p);
    if (ph === 'complete') { p.words.forEach((w) => markDone(p, w)); return phaseComplete(p); }
    if (ph === 'sentence') { cur = { pack: p, wi }; return phaseSentence(p, wi); }
    if (ph === 'story') { cur = { pack: p, wi }; return phaseStory(p, wi); }
    return playWord(p, wi, 'word');
  }
  showShelf();
}

export function destroy() {
  clearInterval(musicWatch); musicWatch = null;
  killPhase();
  stopMusic();
  if (root) root.innerHTML = '';
}
export function suspend() {
  if (!root) return;
  clearInterval(musicWatch); musicWatch = null;
  killPhase();
  stopMusic();
  showShelf(true);
}
export function onKey(e) {
  if (!root) return;
  const ch = e.key;
  if (/^[a-zA-Z]$/.test(ch) && playWord.typeLetter) playWord.typeLetter(ch);
  else if (ch === 'Escape') { const b = root.querySelector('#rd-back'); if (b) b.click(); else showShelf(); }
  else if (ch === 'Enter' || ch === ' ') {
    const n = root.querySelector('#rd-next:not([hidden])') || root.querySelector('#rd-play') || root.querySelector('#rd-home');
    if (n && !n.closest('[hidden]')) n.click();
  }
}

export { loadMusic } from './music.js';
