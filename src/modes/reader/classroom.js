// ---------- classroom: free-play sandbox with all five kids ----------
// A classroom scene with a real drawable blackboard (chalk palette, eraser),
// school props as physics toys, and all five kids wandering around, fully
// interactive through the shared sandbox engine (grab/throw/bonk/eat).
import { gsap } from 'gsap';
import { STAGE_W, STAGE_H, FLOOR } from './scenes.js';
import { startSandbox } from './sandbox.js';
import { rnd, rand } from '../../core/util.js';

const BALL = 0.78;
const CHALKS = [
  { id: 'white', color: '#f8f6f0' },
  { id: 'red', color: '#ff5a5a' },
  { id: 'blue', color: '#4f8ef7' },
  { id: 'yellow', color: '#ffd94a' },
  { id: 'green', color: '#6fd66f' },
  { id: 'pink', color: '#ff9ad5' },
];

// board geometry in logical stage coords — the canvas fills the frame inset
const BOARD = { x: 360, y: 115, w: 880, h: 310 };

export function phaseClassroom({ root, ctx, mk, KIDS, onBack, music }) {
  root.innerHTML = `<div class="rd rd-story rd-classroom">
    <div class="rd-stage-wrap" id="rd-wrap"><div class="rd-stage" id="rd-stage"></div></div>
  </div>`;
  const wrap = root.querySelector('#rd-wrap');
  const stage = root.querySelector('#rd-stage');

  // ---- the classroom itself: wall, floor, blackboard, window, clock ----
  const abcStrip = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((ch, i) =>
    `<span style="--h:${(i * 37) % 360}">${ch}</span>`).join('');
  stage.innerHTML = `
    <div class="sc-bg cl-bg">
      <div class="cl-wall"></div>
      <div class="cl-floor"></div>
      <div class="cl-abc">${abcStrip}</div>
      <div class="cl-window"><div class="cl-sun">☀️</div><div class="cl-sky"></div><div class="cl-curtain l"></div><div class="cl-curtain r"></div></div>
      <div class="cl-clock">🕒</div>
      <div class="cl-poster">ABC<div class="cl-poster-sub">is fun!</div></div>
      <div class="cl-board-frame">
        <div class="cl-board"></div>
        <div class="cl-tray"><i style="--c:#ff5a5a"></i><i style="--c:#f8f6f0"></i><i style="--c:#4f8ef7"></i><i style="--c:#ffd94a"></i></div>
      </div>
      <div class="cl-decor cl-d1">📚</div>
      <div class="cl-decor cl-d2">🪴</div>
    </div>
    <div class="sc-actors"></div>
    <div class="sc-fx"></div>`;
  const actors = stage.querySelector('.sc-actors');

  // the drawable canvas sits inside the board frame — pointer-events on
  // (the bg layer normally passes everything through)
  const cv = document.createElement('canvas');
  cv.className = 'cl-canvas';
  cv.width = BOARD.w; cv.height = BOARD.h;
  stage.querySelector('.cl-board-frame').appendChild(cv);
  const cx2d = cv.getContext('2d');
  cx2d.lineCap = 'round'; cx2d.lineJoin = 'round';

  // ---- chalk tray UI along the bottom foreground (inside the stage, so it
  // scales and positions perfectly on every screen) ----
  const trayUi = document.createElement('div');
  trayUi.className = 'cl-chalks';
  let tool = { color: CHALKS[1].color, erase: false };
  const chalkBtns = [];
  CHALKS.forEach((c) => {
    const b = document.createElement('button');
    b.className = 'cl-chalk';
    b.style.setProperty('--c', c.color);
    b.setAttribute('aria-label', c.id + ' chalk');
    b.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      tool = { color: c.color, erase: false };
      chalkBtns.forEach((x) => x.classList.remove('sel'));
      b.classList.add('sel');
      eraserB.classList.remove('sel');
      ctx.playSfx('pop');
    });
    chalkBtns.push(b);
    trayUi.appendChild(b);
  });
  const eraserB = document.createElement('button');
  eraserB.className = 'cl-chalk cl-eraser';
  eraserB.setAttribute('aria-label', 'eraser');
  eraserB.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    tool = { erase: true };
    chalkBtns.forEach((x) => x.classList.remove('sel'));
    eraserB.classList.add('sel');
    ctx.playSfx('pop');
  });
  trayUi.appendChild(eraserB);
  const clearB = document.createElement('button');
  clearB.className = 'cl-chalk cl-clear';
  clearB.textContent = '🗑️';
  clearB.setAttribute('aria-label', 'wipe board');
  clearB.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    ctx.playSfx('whoosh');
    gsap.to(cv, { opacity: 0, duration: 0.25, onComplete: () => {
      cx2d.clearRect(0, 0, cv.width, cv.height);
      gsap.to(cv, { opacity: 1, duration: 0.2 });
    } });
  });
  trayUi.appendChild(clearB);
  chalkBtns[1].classList.add('sel');
  stage.querySelector('.sc-fx').appendChild(trayUi);

  // ---- drawing ----
  let drawing = false, last = null;
  const toCv = (e) => {
    const r = cv.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (cv.width / r.width), y: (e.clientY - r.top) * (cv.height / r.height) };
  };
  const dDown = (e) => {
    e.preventDefault(); e.stopPropagation();
    try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    drawing = true;
    last = toCv(e);
    // a dot for single taps
    cx2d.globalCompositeOperation = tool.erase ? 'destination-out' : 'source-over';
    cx2d.strokeStyle = tool.color || '#fff';
    cx2d.lineWidth = tool.erase ? 46 : 9;
    cx2d.beginPath();
    cx2d.moveTo(last.x, last.y);
    cx2d.lineTo(last.x + 0.1, last.y + 0.1);
    cx2d.stroke();
  };
  const dMove = (e) => {
    if (!drawing) return;
    e.preventDefault();
    const p = toCv(e);
    cx2d.globalCompositeOperation = tool.erase ? 'destination-out' : 'source-over';
    cx2d.strokeStyle = tool.color || '#fff';
    // chalky texture: a bold core plus a faint wide halo
    cx2d.lineWidth = tool.erase ? 46 : 9;
    cx2d.beginPath(); cx2d.moveTo(last.x, last.y); cx2d.lineTo(p.x, p.y); cx2d.stroke();
    if (!tool.erase) {
      cx2d.globalAlpha = 0.25;
      cx2d.lineWidth = 15;
      cx2d.beginPath(); cx2d.moveTo(last.x, last.y); cx2d.lineTo(p.x, p.y); cx2d.stroke();
      cx2d.globalAlpha = 1;
    }
    last = p;
  };
  const dUp = () => { drawing = false; last = null; };
  cv.addEventListener('pointerdown', dDown);
  cv.addEventListener('pointermove', dMove);
  cv.addEventListener('pointerup', dUp);
  cv.addEventListener('pointercancel', dUp);

  // ---- the five kids run in and take their spots ----
  const spots = [130, 430, 730, 1030, 1330];
  const kids = KIDS.map((def, i) => {
    const k = mk(def);
    actors.appendChild(k.el);
    gsap.set(k.el, { x: i % 2 ? STAGE_W + 140 : -280, y: FLOOR - 260, opacity: 0 });
    return k;
  });
  kids.forEach((k) => { k.el.style.opacity = 1; });

  // ---- the shared sandbox: school props rain in, everything interactive ----
  const sandbox = startSandbox(stage, {
    kids,
    playSfx: ctx.playSfx,
    scale: 1.5,
    spots,
    drops: [
      { emoji: '⚽', rest: BALL, size: 120 },
      { emoji: '🏀', rest: BALL, size: 130 },
      { emoji: '🍎', food: true, size: 110 },
      { emoji: '📕', size: 120 },
      { emoji: '📘', size: 120 },
      { emoji: '✏️', size: 100 },
      { emoji: '🧸', size: 130 },
      { emoji: '🖍️', size: 100 },
      { emoji: '⭐', star: true, size: 120 },
      { emoji: '🎈', float: true, size: 120 },
    ],
  });

  // ---- wander AI: idle kids amble around, wave at each other, giggle ----
  let dead = false;
  const wanderT = setInterval(() => {
    if (dead) return;
    const idleKids = kids.filter((k) => k._st === 'idle');
    if (!idleKids.length || Math.random() < 0.3) return;
    const k = rand(idleKids);
    const kx = +gsap.getProperty(k.el, 'x') || 0;
    const tx = rnd(60 - extraW, STAGE_W - 220 + extraW);
    const dist = Math.abs(tx - kx);
    if (dist < 120) {
      // already there — just react in place
      k.pose(rand(['wave', 'laugh', 'cheer']));
      setTimeout(() => { if (!dead && k._st === 'idle') k.pose('idle'); }, 1200);
      return;
    }
    gsap.set(k.inner, { scaleX: tx < kx ? -1 : 1, transformOrigin: '50% 50%' });
    k.pose('run');
    gsap.to(k.el, {
      x: tx, duration: dist / rnd(260, 340), ease: 'none',
      onComplete: () => {
        if (dead || k._st !== 'idle') return;
        gsap.set(k.inner, { scaleX: 1 });
        if (Math.random() < 0.45) {
          k.pose(rand(['wave', 'laugh']));
          ctx.playSfx('giggle', { overlay: true });
          setTimeout(() => { if (!dead && k._st === 'idle') k.pose('idle'); }, 1300);
        } else {
          k.pose('idle');
        }
      },
    });
  }, 3400);

  // ---- fit + frame ----
  // the classroom is a wide diorama — always fit the whole thing in view
  // (cropping like the story scenes would cut off the board and the tray)
  let extraW = 0; // logical px of visible world beyond the stage, each side
  const fit = () => {
    const wr = wrap.getBoundingClientRect();
    const s = Math.min(wr.width / STAGE_W, wr.height / STAGE_H);
    stage.style.transform = `translate(-50%,-50%) scale(${s})`;
    // height-constrained (wide phones in landscape): the stage fills the
    // wrap exactly vertically, so extended walls line up with the real seam
    const wide = wr.width / STAGE_W > wr.height / STAGE_H;
    wrap.classList.toggle('cl-fill-x', wide);
    // dynamic walls: the world widens to whatever the screen really shows —
    // no invisible barriers at the stage edge, kids roam the whole classroom
    extraW = wide ? Math.max(0, (wr.width / s - STAGE_W) / 2) : 0;
    if (sandbox && sandbox.sim) {
      sandbox.sim.setBounds({ l: -extraW + 10, r: STAGE_W + extraW - 10, t: -1800, b: FLOOR + 24 });
    }
  };
  fit();
  requestAnimationFrame(fit);
  const ro = new ResizeObserver(fit);
  ro.observe(wrap);

  // ---- back button ----
  const back = document.createElement('button');
  back.className = 'rd-back cl-back';
  back.textContent = '◀';
  back.setAttribute('aria-label', 'Back to packs');
  back.addEventListener('click', () => { ctx.playSfx('pop'); onBack(); });
  root.querySelector('.rd-classroom').appendChild(back);

  if (music) music();
  ctx.playSfx('fanfare');

  return {
    destroy() {
      dead = true;
      clearInterval(wanderT);
      ro.disconnect();
      sandbox.destroy();
      cv.removeEventListener('pointerdown', dDown);
      cv.removeEventListener('pointermove', dMove);
      cv.removeEventListener('pointerup', dUp);
      cv.removeEventListener('pointercancel', dUp);
    },
  };
}
