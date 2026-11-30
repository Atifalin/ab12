// ---------- playrooms: the free-play sandbox as its own mode ----------
// All five kids, seven themed rooms, one shared physics engine. Rooms are
// data-driven (rooms.js); the engine owns the stage shell, dynamic walls,
// wander AI, room picker, interactive zones (slide, seesaw), the classroom
// chalkboard, and the photo booth.
import { gsap } from 'gsap';
import html2canvas from 'html2canvas';
import { STAGE_W, STAGE_H, FLOOR } from '../reader/scenes.js';
import { startSandbox } from '../reader/sandbox.js';
import { makeKid, listCostumes, currentCostume, setCostume } from '../reader/kids.js';
import { playMusic, setMusicEnabled } from '../reader/music.js';
import { rnd, rand } from '../../core/util.js';
import { ROOMS } from './rooms.js';
import { spriteCachePeek } from '../reader/kids.js';

const CHALKS = [
  { id: 'white', color: '#f8f6f0' }, { id: 'red', color: '#ff5a5a' },
  { id: 'blue', color: '#4f8ef7' }, { id: 'yellow', color: '#ffd94a' },
  { id: 'green', color: '#6fd66f' }, { id: 'pink', color: '#ff9ad5' },
];
const BOARD = { x: 360, y: 115, w: 880, h: 310 };

export function playroomsEnter(rootEl, ctx) {
  let dead = false;
  let sandbox = null;
  let wanderT = null;
  let zoneT = null;
  let ro = null;
  let room = ROOMS[0];
  let kids = [];
  let extraW = 0;
  let riding = new Set(); // kids currently on the slide — don't re-trigger

  rootEl.innerHTML = `<div class="pr-root">
    <div class="pr-stage-wrap" id="pr-wrap"><div class="pr-stage rd-stage" id="pr-stage"></div></div>
  </div>`;
  const wrap = rootEl.querySelector('#pr-wrap');
  const stage = rootEl.querySelector('#pr-stage');

  // ---------- fit + dynamic walls (same seam-aligned trick as before) ----------
  const fit = () => {
    const wr = wrap.getBoundingClientRect();
    const s = Math.min(wr.width / STAGE_W, wr.height / STAGE_H);
    stage.style.transform = `translate(-50%,-50%) scale(${s})`;
    const wide = wr.width / STAGE_W > wr.height / STAGE_H;
    wrap.classList.toggle('cl-fill-x', wide);
    extraW = wide ? Math.max(0, (wr.width / s - STAGE_W) / 2) : 0;
    if (sandbox && sandbox.sim) {
      sandbox.sim.setBounds({ l: -extraW + 10, r: STAGE_W + extraW - 10, t: -1800, b: FLOOR + 24 });
    }
  };

  // ---------- room chrome: back, picker, camera ----------
  const chrome = document.createElement('div');
  chrome.className = 'pr-chrome';
  chrome.innerHTML = `<div class="pr-picker">${ROOMS.map((r) =>
      `<button class="pr-room-btn" data-r="${r.id}" aria-label="${r.title}">${r.emoji}</button>`).join('')}</div>
    <button class="pr-cam" aria-label="Photo booth">📸</button>
    <button class="pr-style" aria-label="Dress up">👕</button>`;
  rootEl.querySelector('.pr-root').appendChild(chrome);
  chrome.querySelectorAll('.pr-room-btn').forEach((b) => {
    b.addEventListener('click', () => {
      const r = ROOMS.find((x) => x.id === b.dataset.r);
      if (!r || r === room) return;
      ctx.playSfx('pop');
      switchRoom(r);
    });
  });
  chrome.querySelector('.pr-cam').addEventListener('click', () => photoBooth());
  chrome.querySelector('.pr-style').addEventListener('click', () => stylePicker());

  // ---------- photo booth ----------
  async function photoBooth() {
    ctx.playSfx('snap');
    stage.classList.add('pr-flash');
    setTimeout(() => stage.classList.remove('pr-flash'), 350);
    let canvas;
    try {
      canvas = await html2canvas(stage, { backgroundColor: null, scale: 1, logging: false });
    } catch (e) { return; }
    const url = canvas.toDataURL('image/png');
    const pol = document.createElement('div');
    pol.className = 'pr-polaroid';
    pol.innerHTML = `<div class="pr-pol-card">
      <img src="${url}" alt="Classroom chaos!">
      <div class="pr-pol-cap">${room.emoji} ${room.title} — say cheese!</div>
      <div class="pr-pol-btns">
        <a class="pr-pol-save" href="${url}" download="playrooms-${room.id}.png">⬇ Save</a>
        <button class="pr-pol-close">✖</button>
      </div></div>`;
    pol.addEventListener('click', (e) => { if (!e.target.closest('.pr-pol-card') || e.target.closest('.pr-pol-close')) pol.remove(); });
    rootEl.querySelector('.pr-root').appendChild(pol);
    gsap.from(pol.querySelector('.pr-pol-card'), { scale: 0.3, rotation: -8, opacity: 0, duration: 0.45, ease: 'back.out(1.8)' });
    ctx.playSfx('fanfare');
  }

  // ---------- style picker: swipe each kid through their costumes ----------
  function drawIdle(cv, def, key) {
    const entry = spriteCachePeek(def.id);
    const sheet = entry && entry.sheets[key];
    const g = cv.getContext('2d');
    g.clearRect(0, 0, cv.width, cv.height);
    if (!sheet || !sheet.frames.idle) return;
    const img = sheet.frames.idle.img;
    const sc = Math.min(cv.width / img.width, cv.height / img.height) * 0.92;
    const w = img.width * sc, h = img.height * sc;
    g.drawImage(img, (cv.width - w) / 2, cv.height - h - 6, w, h);
  }

  function stylePicker() {
    ctx.playSfx('pop');
    const KIDS = playroomsEnter.KIDS;
    const ov = document.createElement('div');
    ov.className = 'pr-dressup';
    ov.innerHTML = `<div class="pr-du-title">Dress up! Swipe ⟷</div>
      <div class="pr-du-row">${KIDS.map((d) => `
        <div class="pr-du-kid" data-kid="${d.id}">
          <div class="pr-du-arr l">‹</div><div class="pr-du-arr r">›</div>
          <canvas width="300" height="400"></canvas>
          <div class="pr-du-cost"></div>
          <div class="pr-du-name">${d.name}</div>
        </div>`).join('')}</div>
      <button class="pr-du-done">✔ Done</button>`;
    rootEl.querySelector('.pr-root').appendChild(ov);
    gsap.from(ov.querySelector('.pr-du-row'), { y: 60, opacity: 0, duration: 0.4, ease: 'back.out(1.5)' });

    const close = () => {
      ov.remove();
      switchRoom(room); // rebuild so the kids wear their new costumes
    };
    ov.querySelector('.pr-du-done').addEventListener('click', () => { ctx.playSfx('fanfare'); close(); });

    ov.querySelectorAll('.pr-du-kid').forEach((card) => {
      const def = KIDS.find((d) => d.id === card.dataset.kid);
      const cv = card.querySelector('canvas');
      const label = card.querySelector('.pr-du-cost');
      const render = (dir) => {
        const list = listCostumes(def);
        const cur = currentCostume(def) || 'base';
        import('../reader/kids.js').then((m) => m.ensureCostume(def, cur)).then(() => drawIdle(cv, def, cur));
        drawIdle(cv, def, cur);
        label.textContent = cur === 'base' ? 'Original' : cur[0].toUpperCase() + cur.slice(1);
        if (dir) {
          gsap.fromTo(cv, { x: dir * 70, opacity: 0.2, rotation: dir * 6 }, { x: 0, opacity: 1, rotation: 0, duration: 0.32, ease: 'power2.out' });
        }
      };
      const cycle = (dir) => {
        const list = listCostumes(def);
        if (list.length < 2) return;
        const cur = currentCostume(def) || list[0];
        const next = list[(list.indexOf(cur) + dir + list.length) % list.length];
        ctx.playSfx('pop');
        label.textContent = '…';
        setCostume(def, next).then(() => render(dir));
      };
      render(0);
      // swipe: live-cycle while dragging so it feels responsive; arrow taps
      // must not get swallowed by the card's pointer capture
      let sx = null;
      card.addEventListener('pointerdown', (e) => {
        if (e.target.closest('.pr-du-arr')) return; // let the arrow click happen
        e.preventDefault();
        sx = e.clientX;
        try { card.setPointerCapture(e.pointerId); } catch (err) {}
      });
      card.addEventListener('pointermove', (e) => {
        if (sx === null) return;
        const dx = e.clientX - sx;
        gsap.set(card, { x: dx * 0.25, rotation: dx * 0.02 }); // drag feedback
        if (dx < -34) { sx = e.clientX; gsap.set(card, { x: 0, rotation: 0 }); cycle(1); }
        else if (dx > 34) { sx = e.clientX; gsap.set(card, { x: 0, rotation: 0 }); cycle(-1); }
      });
      const endSwipe = () => { sx = null; gsap.to(card, { x: 0, rotation: 0, duration: 0.2 }); };
      card.addEventListener('pointerup', endSwipe);
      card.addEventListener('pointercancel', endSwipe);
      card.querySelector('.pr-du-arr.l').addEventListener('click', (e) => { e.stopPropagation(); cycle(-1); });
      card.querySelector('.pr-du-arr.r').addEventListener('click', (e) => { e.stopPropagation(); cycle(1); });
    });
  }

  // ---------- chalkboard (classroom only) ----------
  let cv = null, cx2d = null, tool = { color: CHALKS[1].color, erase: false };
  function buildChalkboard() {
    cv = document.createElement('canvas');
    cv.className = 'cl-canvas';
    cv.width = BOARD.w; cv.height = BOARD.h;
    stage.querySelector('.rm-board-frame').appendChild(cv);
    cx2d = cv.getContext('2d');
    cx2d.lineCap = 'round'; cx2d.lineJoin = 'round';

    const trayUi = document.createElement('div');
    trayUi.className = 'cl-chalks';
    const chalkBtns = [];
    CHALKS.forEach((c) => {
      const b = document.createElement('button');
      b.className = 'cl-chalk';
      b.style.setProperty('--c', c.color);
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

    let drawing = false, last = null;
    const toCv = (e) => {
      const r = cv.getBoundingClientRect();
      return { x: (e.clientX - r.left) * (cv.width / r.width), y: (e.clientY - r.top) * (cv.height / r.height) };
    };
    cv.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      try { cv.setPointerCapture(e.pointerId); } catch (err) {}
      drawing = true;
      last = toCv(e);
      cx2d.globalCompositeOperation = tool.erase ? 'destination-out' : 'source-over';
      cx2d.strokeStyle = tool.color || '#fff';
      cx2d.lineWidth = tool.erase ? 46 : 9;
      cx2d.beginPath(); cx2d.moveTo(last.x, last.y); cx2d.lineTo(last.x + 0.1, last.y + 0.1); cx2d.stroke();
    });
    cv.addEventListener('pointermove', (e) => {
      if (!drawing) return;
      e.preventDefault();
      const p = toCv(e);
      cx2d.globalCompositeOperation = tool.erase ? 'destination-out' : 'source-over';
      cx2d.strokeStyle = tool.color || '#fff';
      cx2d.lineWidth = tool.erase ? 46 : 9;
      cx2d.beginPath(); cx2d.moveTo(last.x, last.y); cx2d.lineTo(p.x, p.y); cx2d.stroke();
      if (!tool.erase) {
        cx2d.globalAlpha = 0.25;
        cx2d.lineWidth = 15;
        cx2d.beginPath(); cx2d.moveTo(last.x, last.y); cx2d.lineTo(p.x, p.y); cx2d.stroke();
        cx2d.globalAlpha = 1;
      }
      last = p;
    });
    const up = () => { drawing = false; };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
  }

  // ---------- zones: slide + seesaw ----------
  const slideZone = () => (room.zones || []).find((z) => z.type === 'slide');
  const seesawZone = () => (room.zones || []).find((z) => z.type === 'seesaw');

  function slideRide(k, z) {
    riding.add(k);
    if (k._rt) { /* let sandbox recovery finish naturally */ }
    k._st = 'riding';
    k.pose('cheer');
    ctx.playSfx('slideUp', { overlay: true });
    gsap.killTweensOf(k.el);
    gsap.set(k.el, { rotation: 0 });
    gsap.to(k.el, { x: z.x + z.w / 2 - 80, y: z.y + z.h - 260, duration: 0.18, ease: 'power1.out' });
    const finishX = z.slideTo.x;
    // swoop down the slope, little slide-out at the bottom, then sit happy
    gsap.to(k.el, {
      x: finishX, y: FLOOR - 260, duration: 0.85, ease: 'power1.in',
      onComplete: () => {
        if (dead) return;
        ctx.playSfx('whoosh', { overlay: true });
        gsap.to(k.el, { x: finishX - rnd(60, 130), duration: 0.4, ease: 'power2.out' });
        k.pose('sit');
        k._st = 'sitting';
        setTimeout(() => {
          riding.delete(k);
          k._mission = false;
          if (!dead && k._st === 'sitting') { k._st = 'idle'; k.pose('idle'); }
        }, 900);
      },
    });
  }

  function zoneScan() {
    if (dead || !sandbox) return;
    const kpos = (k) => ({
      x: (+gsap.getProperty(k.el, 'x') || 0) + 80,
      feet: (+gsap.getProperty(k.el, 'y') || 0) + 260,
    });
    // ---- slide ----
    const z = slideZone();
    if (z) {
      kids.forEach((k) => {
        if (riding.has(k) || k._st === 'held' || k._st === 'riding') return;
        const kx = (+gsap.getProperty(k.el, 'x') || 0) + 80;
        const ky = (+gsap.getProperty(k.el, 'y') || 0) + 200;
        const feetY = (+gsap.getProperty(k.el, 'y') || 0) + 260;
        const inX = kx > z.x - 40 && kx < z.x + z.w + 40;
        const inY = (ky > z.y && ky < z.y + z.h + 120) || (feetY > z.y && feetY < z.y + z.h + 120);
        if (inX && inY) slideRide(k, z);
      });
    }
    // ---- bounce zones (bed, trampoline): anyone touching gets launched ----
    (room.zones || []).filter((zz) => zz.type === 'bounce').forEach((zz) => {
      kids.forEach((k) => {
        if (k._st === 'held' || riding.has(k)) return;
        const p = kpos(k);
        const inX = p.x > zz.x && p.x < zz.x + zz.w;
        const inY = p.feet > zz.y && p.feet < zz.y + zz.h + 140;
        if (!inX || !inY) return;
        if (k._bnc && Date.now() - k._bnc < 900) return; // one bounce per landing
        k._bnc = Date.now();
        k._st = 'flying';
        k.pose('cheer');
        ctx.playSfx('boing', { overlay: true });
        if (Math.random() < 0.5) ctx.say('rsfx_cheer', {}, { overlay: true });
        gsap.killTweensOf(k.el);
        const cy = (+gsap.getProperty(k.el, 'y') || 0);
        gsap.timeline()
          .to(k.el, { y: cy - zz.power, duration: 0.45, ease: 'power2.out' })
          .to(k.el, { y: Math.min(cy, FLOOR - 260), duration: 0.45, ease: 'power2.in',
            onComplete: () => {
              if (dead) return;
              const p2 = kpos(k);
              const stillIn = p2.x > zz.x && p2.x < zz.x + zz.w && p2.feet > zz.y - 40;
              if (stillIn && k._st === 'flying') {
                k._st = 'sitting';
                k.pose('laugh');
                ctx.playSfx('giggle', { overlay: true });
                setTimeout(() => { if (!dead && k._st === 'sitting') { k._st = 'idle'; k.pose('idle'); } }, 700);
              } else if (k._st === 'flying') {
                k._st = 'sitting'; k.pose('sit');
                setTimeout(() => { if (!dead && k._st === 'sitting') { k._st = 'idle'; k.pose('idle'); } }, 800);
              }
            } });
      });
    });
    // ---- seesaw: kids land on seats and get pinned; plank tilts; a hard
    // landing on the low seat launches the other kid! ----
    const sw = seesawZone();
    if (!sw) return;
    const plank = stage.querySelector('.rm-seesaw-plank');
    if (!plank) return;
    if (!zoneScan.seats) zoneScan.seats = { '-1': null, '1': null };
    const seats = zoneScan.seats;
    const seatX = (side) => sw.cx + side * sw.half;
    // drop seats whose kid got grabbed/left
    [-1, 1].forEach((side) => {
      const k = seats[String(side)];
      if (k && k._st !== 'seated') { seats[String(side)] = null; k._mission = false; }
    });
    // capture anyone overlapping a seat box (generous: catch drops and fly-throughs)
    kids.forEach((k) => {
      // capture settled kids standing near a seat — toddler-friendly: dropping
      // a kid anywhere by the seesaw end means "put them on it". flying kids
      // can't be pinned reliably (the sandbox landing logic owns their state).
      if (!['idle', 'sitting'].includes(k._st)) return;
      const p = kpos(k);
      [-1, 1].forEach((side) => {
        if (seats[String(side)]) return;
        if (Math.abs(p.x - seatX(side)) < 100 && p.feet > sw.plankY - 60) {
          seats[String(side)] = k;
          k._st = 'seated';
          k._mission = false;
          k.pose('sit');
          gsap.killTweensOf(k.el);
          ctx.playSfx('pop');
          // hop off after a while so the seesaw frees up for the next rider
          setTimeout(() => {
            if (dead || seats[String(side)] !== k || k._st !== 'seated') return;
            if (seats[String(-side)]) return; // stay while balancing a friend
            seats[String(side)] = null;
            k._st = 'idle';
            k.pose('idle');
            gsap.to(k.el, { y: FLOOR - 260, duration: 0.4, ease: 'bounce.out' });
          }, rnd(6000, 11000));
          // a landing on the empty-up seat launches the other rider!
          const other = seats[String(-side)];
          if (other) {
            setTimeout(() => {
              if (dead || seats[String(-side)] !== other) return;
              seats[String(-side)] = null;
              other._st = 'flying';
              other.pose('cheer');
              ctx.playSfx('whoosh', { overlay: true });
              ctx.say('rsfx_cheer', {}, { overlay: true });
              const oy = (+gsap.getProperty(other.el, 'y') || 0);
              gsap.timeline()
                .to(other.el, { y: oy - 380, duration: 0.5, ease: 'power2.out' })
                .to(other.el, { y: FLOOR - 260, duration: 0.55, ease: 'bounce.out',
                  onComplete: () => {
                    if (dead) return;
                    other._st = 'sitting'; other.pose('laugh');
                    setTimeout(() => { if (!dead && other._st === 'sitting') { other._st = 'idle'; other.pose('idle'); } }, 900);
                  } });
            }, 350);
          }
        }
      });
    });
    // tilt from occupancy and move seated kids with the plank
    const left = !!seats['-1'], right = !!seats['1'];
    const target = left && !right ? 13 : right && !left ? -13 : 0;
    const cur = +gsap.getProperty(plank, 'rotation') || 0;
    if (Math.abs(target - cur) > 1) {
      gsap.to(plank, { rotation: target, duration: 0.7, ease: 'elastic.out(1.1, 0.5)', overwrite: 'auto' });
      ctx.playSfx('boing', { overlay: true });
    }
    [-1, 1].forEach((side) => {
      const k = seats[String(side)];
      if (!k) return;
      const tilt = side === -1 ? target : -target;
      const drop = Math.max(0, Math.sin((tilt * Math.PI) / 180) * sw.half);
      gsap.to(k.el, {
        x: seatX(side) - 80, y: sw.plankY - 260 + 8 + drop,
        duration: 0.6, ease: 'elastic.out(1.1, 0.5)', overwrite: 'auto',
      });
    });
  }

  // ---------- room construction ----------
  function switchRoom(r) {
    room = r;
    riding = new Set();
    zoneScan.seats = null;
    if (sandbox) { sandbox.destroy(); sandbox = null; }
    clearInterval(wanderT);
    clearInterval(zoneT);
    kids.forEach((k) => k.destroy && k.destroy());
    kids = [];
    chrome.querySelectorAll('.pr-room-btn').forEach((b) =>
      b.classList.toggle('sel', b.dataset.r === r.id));

    stage.innerHTML = `<div class="sc-bg rm-bg ${r.bgClass}">${roomArt(r)}</div>
      <div class="sc-actors"></div><div class="sc-fx"></div>`;
    const actors = stage.querySelector('.sc-actors');

    if (r.chalkboard) buildChalkboard();

    // the five kids run in
    const KIDS = playroomsEnter.KIDS;
    const spots = [130, 430, 730, 1030, 1330];
    kids = KIDS.map((def, i) => {
      const k = makeKid(def);
      actors.appendChild(k.el);
      gsap.set(k.el, { x: i % 2 ? STAGE_W + 140 : -280, y: FLOOR - 260 });
      return k;
    });

    sandbox = startSandbox(stage, {
      kids,
      playSfx: ctx.playSfx,
      scale: 1.5,
      spots,
      drops: r.drops.map((d) => ({ ...d })),
    });
    fit();

    // ---------- autonomous kid AI ----------
    // beyond wandering: kids use the room on their own — climb the slide,
    // hop on the seesaw, bounce on the bed/trampoline, grab and throw props
    // (food gets tossed at a sibling, who eats it — emergent comedy via the
    // sandbox's own impact reactions). one mission at a time per kid, and a
    // global cooldown so the room never becomes pure chaos.
    let aiCooldownUntil = 0;
    const endMission = (k, ms = 800) => {
      setTimeout(() => { if (!dead) k._mission = false; }, ms);
    };
    const walkTo = (k, tx, done) => {
      const kx = +gsap.getProperty(k.el, 'x') || 0;
      const dist = Math.abs(tx - kx);
      k._mission = true;
      k._missionSince = Date.now();
      gsap.set(k.inner, { scaleX: tx < kx ? -1 : 1, transformOrigin: '50% 50%' });
      k.pose('run');
      gsap.killTweensOf(k.el);
      gsap.to(k.el, {
        x: tx, duration: Math.max(0.25, dist / rnd(280, 340)), ease: 'none',
        onComplete: () => {
          if (dead) return;
          gsap.set(k.inner, { scaleX: 1 });
          if (k._st === 'idle' || k._st === 'sitting') done();
          else endMission(k, 0);
        },
      });
    };

    // climb the ladder, scan catches them at the platform and they ride down
    const aiSlide = (k, z) => {
      const platX = z.x + z.w / 2 - 80 + rnd(-25, 25);
      walkTo(k, platX, () => {
        k.pose('cheer');
        gsap.to(k.el, {
          y: z.y + z.h - 300, duration: 0.7, ease: 'steps(5)',
          onComplete: () => {
            endMission(k);
            // if the capture somehow missed, hop back down safely
            setTimeout(() => {
              if (!dead && (k._st === 'idle' || k._st === 'sitting') && !riding.has(k)) {
                gsap.to(k.el, { y: FLOOR - 260, duration: 0.4, ease: 'bounce.out',
                  onComplete: () => { if (!dead && k._st !== 'riding') { k._st = 'idle'; k.pose('idle'); } } });
              }
            }, 450);
          },
        });
      });
    };

    // walk onto a free seesaw seat — the scan seats them
    const aiSeesaw = (k, sw) => {
      const seats = zoneScan.seats || {};
      const free = [-1, 1].filter((sd) => !seats[String(sd)]);
      if (!free.length) { k._mission = false; return; }
      const side = rand(free);
      walkTo(k, sw.cx + side * (sw.half + 30) - 80, () => endMission(k, 1500));
    };

    // walk onto the trampoline/bed — the scan launches them
    const aiBounce = (k, zz) => {
      walkTo(k, zz.x + zz.w / 2 - 80 + rnd(-40, 40), () => endMission(k, 1200));
    };

    // walk to the nearest prop and throw it — food aimed at a sibling for
    // the feeding comedy, toys just chucked upward with a cheer
    const aiPropPlay = (k) => {
      if (!sandbox || !sandbox.sim) return endMission(k, 0);
      const kx = (+gsap.getProperty(k.el, 'x') || 0) + 80;
      const bodies = sandbox.sim.bodies.filter((b) => !b.fixture && b.el.isConnected
        && b.el.classList.contains('sc-play-prop'));
      if (!bodies.length) return endMission(k, 0);
      let best = null, bd = 1e9;
      bodies.forEach((b) => {
        const d = Math.abs(b.body.position.x - kx);
        if (d < bd) { bd = d; best = b; }
      });
      if (!best) return endMission(k, 0);
      walkTo(k, best.body.position.x - 80 + rnd(-20, 20), () => {
        k.pose('cheer');
        const isFood = best.el && sandbox && best.el.isConnected;
        if (!isFood) return endMission(k, 0);
        setTimeout(() => {
          if (dead || !best.el.isConnected) return endMission(k, 0);
          const food = best.el.classList.contains('sc-food') || /🍎|🍌|🍉|🍇|🍓|🍊|🍿|🍬|🍭|🍕|🥕|🍪/.test(best.el.textContent);
          if (food) {
            // toss at a sibling — the sandbox impact logic feeds them
            const others = kids.filter((o) => o !== k && o._st !== 'held');
            const target = others.length ? rand(others) : null;
            if (target) {
              const tx = (+gsap.getProperty(target.el, 'x') || 0) + 80;
              const ty = (+gsap.getProperty(target.el, 'y') || 0) + 100;
              const dx = tx - best.body.position.x, dy = ty - best.body.position.y;
              sandbox.sim.impulse(best.el, dx * rnd(1.6, 2.1), dy * 1.6 - 420, rnd(-4, 4));
            } else {
              sandbox.sim.impulse(best.el, rnd(-350, 350), -rnd(500, 750), rnd(-4, 4));
            }
          } else {
            sandbox.sim.impulse(best.el, rnd(-420, 420), -rnd(550, 850), rnd(-5, 5));
          }
          ctx.playSfx('whoosh', { overlay: true });
          setTimeout(() => { if (!dead && k._st === 'idle') k.pose('laugh'); }, 350);
          setTimeout(() => { if (!dead && k._st === 'idle') k.pose('idle'); }, 1500);
          endMission(k, 1600);
        }, 250);
      });
    };

    // wander AI + autonomous play
    wanderT = setInterval(() => {
      if (dead) return;
      kids.forEach((k) => {
        if (k._mission && Date.now() - (k._missionSince || 0) > 8000) k._mission = false;
      });
      const idleKids = kids.filter((k) => k._st === 'idle' && !k._mission);
      if (!idleKids.length || Math.random() < 0.25) return;
      const k = rand(idleKids);
      // missions: throttle so the room stays playful rather than frantic
      if (Date.now() > aiCooldownUntil) {
        const z = slideZone();
        const sw = seesawZone();
        const bz = (room.zones || []).find((zz) => zz.type === 'bounce');
        const roll = Math.random();
        const cooldown = () => { aiCooldownUntil = Date.now() + rnd(5000, 9000); };
        if (z && roll < 0.34 && riding.size === 0) { cooldown(); return aiSlide(k, z); }
        if (sw && roll < 0.38) { cooldown(); return aiSeesaw(k, sw); }
        if (bz && roll < 0.5) { cooldown(); return aiBounce(k, bz); }
        if (roll < 0.72) { cooldown(); return aiPropPlay(k); }
      }
      // plain wander
      const kx = +gsap.getProperty(k.el, 'x') || 0;
      const tx = rnd(60 - extraW, STAGE_W - 220 + extraW);
      const dist = Math.abs(tx - kx);
      if (dist < 120) {
        k.pose(rand(['wave', 'laugh', 'cheer']));
        setTimeout(() => { if (!dead && k._st === 'idle') k.pose('idle'); }, 1200);
        return;
      }
      gsap.set(k.inner, { scaleX: tx < kx ? -1 : 1, transformOrigin: '50% 50%' });
      k.pose('run');
      gsap.killTweensOf(k.el);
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

    zoneT = setInterval(zoneScan, 90);
    ctx.playSfx('fanfare');
  }

  fit();
  requestAnimationFrame(fit);
  ro = new ResizeObserver(fit);
  ro.observe(wrap);
  switchRoom(room);
  setMusicEnabled(!!ctx.modeSettings.music);
  playMusic('play', 'playrooms', Math.floor(Math.random() * 7));

  return {
    destroy() {
      dead = true;
      clearInterval(wanderT);
      clearInterval(zoneT);
      if (ro) ro.disconnect();
      if (sandbox) sandbox.destroy();
      kids.forEach((k) => k.destroy && k.destroy());
    },
  };
}

// ---------- per-room backdrop art ----------
function roomArt(r) {
  switch (r.id) {
    case 'classroom': {
      const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((ch, i) =>
        `<span style="--h:${(i * 37) % 360}">${ch}</span>`).join('');
      return `<div class="cl-wall"></div><div class="cl-floor"></div>
        <div class="cl-abc">${abc}</div>
        <div class="cl-window"><div class="cl-sun">☀️</div><div class="cl-sky"></div><div class="cl-curtain l"></div><div class="cl-curtain r"></div></div>
        <div class="cl-clock">🕒</div>
        <div class="cl-poster">ABC<div class="cl-poster-sub">is fun!</div></div>
        <div class="cl-board-frame rm-board-frame"><div class="cl-board"></div>
          <div class="cl-tray"><i style="--c:#ff5a5a"></i><i style="--c:#f8f6f0"></i><i style="--c:#4f8ef7"></i><i style="--c:#ffd94a"></i></div></div>
        <div class="cl-decor cl-d1">📚</div><div class="cl-decor cl-d2">🪴</div>`;
    }
    case 'kitchen':
      return `<div class="rm-wall"></div><div class="rm-floor"></div>
        <div class="rm-tiles"></div>
        <div class="rm-fridge">🧊</div>
        <div class="rm-counter"></div>
        <div class="rm-deco" style="left:120px;top:110px;font-size:88px">🪟</div>
        <div class="rm-deco" style="left:700px;top:96px;font-size:70px">🕑</div>
        <div class="rm-deco" style="right:90px;top:430px;font-size:90px">🪴</div>
        <div class="rm-deco" style="left:640px;top:395px;font-size:64px">🍽️</div>
        <div class="rm-deco" style="left:800px;top:400px;font-size:56px">🫖</div>`;
    case 'fruitmarket':
      return `<div class="rm-wall"></div><div class="rm-floor"></div>
        <div class="rm-awning"></div>
        <div class="rm-stall"></div>
        <div class="rm-crates"><span>🍎</span><span>🍊</span><span>🍉</span></div>
        <div class="rm-deco" style="left:80px;top:120px;font-size:80px">🪧</div>
        <div class="rm-deco" style="right:110px;top:130px;font-size:80px">🧺</div>
        <div class="rm-deco" style="left:100px;top:450px;font-size:72px">📦</div>`;
    case 'colorsmarket':
      return `<div class="rm-wall"></div><div class="rm-floor"></div>
        <div class="rm-splat s1"></div><div class="rm-splat s2"></div><div class="rm-splat s3"></div><div class="rm-splat s4"></div>
        <div class="rm-shelf-rainbow"><i></i><i></i><i></i><i></i><i></i></div>
        <div class="rm-deco" style="left:110px;top:130px;font-size:84px">🎨</div>
        <div class="rm-deco" style="right:130px;top:140px;font-size:76px">🖼️</div>
        <div class="rm-deco" style="left:64%;top:96px;font-size:64px">🌈</div>`;
    case 'fair':
      return `<div class="rm-wall"></div><div class="rm-floor"></div>
        <div class="rm-bunting">${'<i></i>'.repeat(24)}</div>
        <div class="rm-tent"></div>
        <div class="rm-deco" style="left:90px;top:120px;font-size:96px">🎡</div>
        <div class="rm-deco" style="right:100px;top:420px;font-size:80px">🎠</div>
        <div class="rm-deco" style="left:60px;top:430px;font-size:80px">🍿</div>
        <div class="rm-tramp"><div class="rm-tramp-mat"></div><div class="rm-tramp-legs"></div></div>`;
    case 'bedroom':
      return `<div class="rm-wall"></div><div class="rm-floor"></div>
        <div class="rm-bed"></div>
        <div class="rm-deco" style="left:90px;top:120px;font-size:84px">🌙</div>
        <div class="rm-deco" style="right:110px;top:110px;font-size:76px">🪟</div>
        <div class="rm-deco" style="right:80px;top:420px;font-size:72px">💡</div>
        <div class="rm-deco" style="left:70px;top:440px;font-size:72px">🧸</div>
        <div class="rm-rug"></div>`;
    case 'playground':
      return `<div class="rm-sky"></div><div class="rm-grass"></div>
        <div class="rm-deco" style="left:90px;top:60px;font-size:96px">☀️</div>
        <div class="rm-deco" style="right:60px;top:90px;font-size:110px">🌳</div>
        <div class="rm-deco" style="left:520px;top:70px;font-size:64px">☁️</div>
        <div class="rm-slide">
          <div class="rm-slide-ladder"></div>
          <div class="rm-slide-slope"></div>
          <div class="rm-slide-platform"></div>
        </div>
        <div class="rm-seesaw">
          <div class="rm-seesaw-base"></div>
          <div class="rm-seesaw-plank"></div>
        </div>`;
    default:
      return '<div class="rm-wall"></div><div class="rm-floor"></div>';
  }
}
