// ---------- sandbox: the shared interactive physics playspace ----------
// Extracted from playtime so the classroom uses the exact same engine:
// grabbable/throwable props, grabbable/throwable kids, the kid state machine
// (idle | held | flying | sitting | fainted | eating | gasping), food eating,
// bonk reactions, depth sorting, respawning — everything.
import { gsap } from 'gsap';
import { makeSim } from './physics.js';
import { STAGE_W, FLOOR } from './scenes.js';
import { artHtml } from '../../core/art.js';
import { rnd } from '../../core/util.js';
import { say, packTakeUrl } from '../../core/voice.js';

// Studio-recordable reaction voices (clips.txt rsfx_*): the synth stays as
// the physical foley (impacts, thuds) while the family's recorded voices
// layer on top — exactly like the feed mode's pattern. Missing takes are
// silently skipped, so this is zero-cost until recorded.

export function startSandbox(stageEl, { kids, playSfx, onInteract, drops, spots: spotsOpt, scale = 1.6, floorY }) {
  const actors = stageEl.querySelector('.sc-actors');
  const fxLayer = stageEl.querySelector('.sc-fx');
  const sim = makeSim();
  const cleanups = [];
  let dead = false;
  const FLR = floorY || FLOOR;
  // timeouts that die with the sandbox
  const timers = [];
  function T4(fn, ms) { const t = setTimeout(fn, ms); timers.push(t); return t; }

  // ---- settle the kids into a standing row, whoever survived the gag ----
  const spots = spotsOpt || (kids.length > 1 ? [430, 1010] : [700]);
  kids.forEach((k, i) => {
    gsap.killTweensOf(k.el);
    gsap.set(k.el, { opacity: 1, rotation: 0, scale, transformOrigin: '50% 100%' });
    // walk in from the side if the gag left them off-stage
    const curX = +gsap.getProperty(k.el, 'x') || 0;
    const targetX = spots[i] || (430 + i * 420);
    if (curX < -200 || curX > STAGE_W + 100) {
      gsap.set(k.el, { x: -260, y: FLR - 260 });
      k.pose('run');
      gsap.to(k.el, { x: targetX, duration: 0.9, ease: 'power2.out', delay: i * 0.2,
        onComplete: () => k.pose('idle') });
    } else {
      gsap.to(k.el, { x: targetX, y: FLR - 260, duration: 0.4, ease: 'power2.out' });
      k.pose('idle');
    }
  });

  // ---- kid hitboxes: static fixtures so props bounce off them ----
  // visual feet sit at (x+80, y+260) regardless of scale (origin is bottom-centre)
  const kidBox = (k) => {
    const x = (+gsap.getProperty(k.el, 'x') || 0) + 80;
    const feetY = (+gsap.getProperty(k.el, 'y') || 0) + 260;
    return { cx: x, top: feetY - 260 * scale, w: 150, h: 250 * scale, feetY };
  };
  T4(() => {
    kids.forEach((k) => {
      const b = kidBox(k);
      k.hitbox = sim.addFixture(k.el, b.cx - b.w / 2, b.top, b.w, b.h);
    });
  }, 1000);

  // ---- rain in the interactive props ----
  const props = [];
  drops.forEach((d, i) => {
    const SIZE = d.size || 150;
    const el = document.createElement('div');
    el.className = 'sc-item sc-play-prop';
    el.innerHTML = artHtml(d.emoji);
    el.style.fontSize = Math.round(SIZE * 0.85) + 'px';
    el.style.width = SIZE + 'px';
    el.style.height = SIZE + 'px';
    el.style.textAlign = 'center';
    actors.appendChild(el);
    const x = 300 + i * (STAGE_W - 600) / Math.max(1, drops.length - 1) + rnd(-70, 70);
    sim.add(el, { x: x - SIZE / 2, y: -150 - i * 180, vx: rnd(-60, 60), vy: 0, va: rnd(-2, 2), rest: d.rest, float: d.float });
    props.push({ el, food: !!d.food, star: !!d.star, slip: !!d.slip, musical: !!d.musical, size: SIZE });
  });

  // ---- bounds: the stage itself ----
  sim.setBounds({ l: 10, r: STAGE_W - 10, t: -1800, b: FLR + 24 });

  // ---- drag & throw, in scaled-stage coordinates ----
  const stageScale = () => {
    const r = stageEl.getBoundingClientRect();
    return { s: r.width / STAGE_W, l: r.left, t: r.top };
  };
  const trail = [];
  let dragP = null;
  const toLogical = (e) => {
    const sc = stageScale();
    return { x: (e.clientX - sc.l) / sc.s, y: (e.clientY - sc.t) / sc.s };
  };
  props.forEach((p) => {
    p.el.style.pointerEvents = 'auto';
    p.el.style.touchAction = 'none';
    p.el.style.cursor = 'grab';
    const down = (e) => {
      if (dead) return;
      if (onInteract) onInteract();
      e.preventDefault();
      e.stopPropagation();
      try { p.el.setPointerCapture(e.pointerId); } catch (err) {}
      dragP = p;
      trail.length = 0;
      trail.push({ t: performance.now(), x: e.clientX, y: e.clientY });
      sim.grab(p.el);
      p.el.style.zIndex = 9;
      gsap.to(p.el.firstChild, { scale: 1.15, duration: 0.15 });
      playSfx('pop');
    };
    const move = (e) => {
      if (dragP !== p) return;
      e.preventDefault();
      const now = performance.now();
      trail.push({ t: now, x: e.clientX, y: e.clientY });
      if (trail.length > 6) trail.shift();
      const pt = toLogical(e);
      // DOM follows the finger exactly; the body is steered behind it
      p.el.style.left = (pt.x - p.size / 2) + 'px';
      p.el.style.top = (pt.y - p.size / 2) + 'px';
      p.el.style.transform = 'none';
      sim.moveHeld(p.el, pt.x, pt.y);
    };
    const up = (e) => {
      if (dragP !== p) return;
      dragP = null;
      p.el.style.zIndex = '';
      gsap.to(p.el.firstChild, { scale: 1, duration: 0.2 });
      const now = performance.now();
      const first = trail[0];
      let vx = 0, vy = 0;
      if (first && now - first.t > 1) {
        const sc = stageScale();
        const dt = (now - first.t) / 1000;
        vx = ((e.clientX - first.x) / dt) / sc.s;
        vy = ((e.clientY - first.y) / dt) / sc.s;
      }
      sim.drop(p.el, vx, vy);
    };
    p.el.addEventListener('pointerdown', down);
    p.el.addEventListener('pointermove', move);
    p.el.addEventListener('pointerup', up);
    p.el.addEventListener('pointercancel', up);
    cleanups.push(() => {
      p.el.removeEventListener('pointerdown', down);
      p.el.removeEventListener('pointermove', move);
      p.el.removeEventListener('pointerup', up);
      p.el.removeEventListener('pointercancel', up);
    });
  });

  // ---- kid state machine --------------------------------------------------
  // one state per kid, one recovery timer per kid — no pose ever fights
  // another. states: idle | held | flying | sitting | fainted | eating | gasping
  const voiceSfx = (key) => { if (packTakeUrl(key)) say('', { clip: key }); };
  const sfxGap = {};
  const sfx = (name, gap = 180) => {
    const now = performance.now();
    if (sfxGap[name] && now - sfxGap[name] < gap) return;
    sfxGap[name] = now;
    playSfx(name, { overlay: true });
  };
  const setSt = (k, st, recoverMs) => {
    if (k._rt) { clearTimeout(k._rt); k._rt = null; }
    k._st = st;
    if (recoverMs) {
      k._rt = setTimeout(() => {
        k._rt = null;
        if (dead || k._st !== st) return; // something else took over
        k._st = 'idle';
        k.pose('idle');
        gsap.set(k.el, { rotation: 0 });
      }, recoverMs);
      timers.push(k._rt);
    }
  };
  kids.forEach((k) => { k._st = 'idle'; });

  // respawn eaten food so the toybox never empties
  const respawn = (prop) => {
    T4(() => {
      if (dead || prop.el.isConnected) return;
      actors.appendChild(prop.el);
      gsap.set(prop.el, { scale: 1, opacity: 1 });
      sim.add(prop.el, { x: rnd(300, 1100), y: -160, vx: rnd(-40, 40), vy: 0, va: rnd(-2, 2) });
      prop.el.style.pointerEvents = 'auto';
    }, 3500);
  };

  const eatProp = (k, prop) => {
    const it = sim.bodies.find((b) => b.el === prop.el);
    if (!it) return false;
    sim.remove(prop.el);
    prop.el.style.pointerEvents = 'none';
    // fly to the mouth IN FRONT of the kid — vanishing wherever the impact
    // happened read as the fruit sliding behind the body, never as eating
    prop.el._eaten = true; // zsort hands off
    prop.el.style.zIndex = 500;
    const b = kidBox(k);
    const mouthX = b.cx - it.w / 2;
    const mouthY = b.top + b.h * 0.16 - it.h / 2;
    gsap.to(prop.el, {
      left: mouthX, top: mouthY, scale: 0.55, duration: 0.22, ease: 'power2.in',
      onComplete: () => gsap.to(prop.el, { scale: 0.1, opacity: 0, duration: 0.14, onComplete: () => prop.el.remove() }),
    });
    sfx('crunch', 300);
    voiceSfx('rsfx_crunch');
    k.pose('laugh');
    setSt(k, 'eating', 1100);
    if (Math.random() < 0.4) T4(() => { sfx('burp', 500); voiceSfx('rsfx_burp'); }, 900);
    respawn(prop);
    return true;
  };

  const react = (k, level, prop) => {
    // held kids don't get bonked — but food shoved in their face gets eaten
    if (k._st === 'held') {
      if (prop.food) eatProp(k, prop);
      return;
    }
    if (k._st !== 'idle' && k._st !== 'sitting') return;
    if (prop.food && eatProp(k, prop)) return;
    if (level === 1) {
      k.pose('gasp');
      sfx('boing');
      voiceSfx('rsfx_gasp');
      setSt(k, 'gasping', 850);
    } else {
      // proper bonk: knocked flat, dizzy stars, sits up, then stands
      k.pose('faint');
      sfx('bonk');
      sfx('crash', 400);
      voiceSfx('rsfx_faint');
      const b = kidBox(k);
      for (let i = 0; i < 3; i++) {
        const st = document.createElement('div');
        st.className = 'f-star';
        st.textContent = '\u2b50';
        st.style.cssText = 'position:absolute;font-size:44px;pointer-events:none';
        fxLayer.appendChild(st);
        gsap.set(st, { x: b.cx - 22, y: b.top - 10 });
        gsap.to(st, {
          x: `+=${rnd(-90, 90)}`, y: `-=${rnd(60, 130)}`, rotation: rnd(-180, 180), opacity: 0,
          duration: 1.1, delay: i * 0.12, onComplete: () => st.remove(),
        });
      }
      setSt(k, 'fainted');
      // he doesn't spring back up — he sits a moment, then stands
      T4(() => {
        if (dead || k._st !== 'fainted') return;
        k.pose('sit');
        gsap.set(k.el, { rotation: 0 });
        setSt(k, 'sitting', 800);
      }, 1700);
    }
  };

  // ---- fixtures follow the kids wherever they go — wander, walk-in,
  // knockback — or thrown props hit empty air where the kid used to be ----
  let fixRaf = 0;
  const syncAll = () => {
    if (dead) return;
    kids.forEach((k) => {
      if (!k.hitbox) return;
      const b = kidBox(k);
      const now = performance.now();
      if (k._lp) {
        const dt = Math.max(8, now - (k._lt || now)) / 1000;
        const sp = Math.hypot(b.cx - k._lp.x, b.top - k._lp.y) / dt;
        k._fixSpeed = k._fixSpeed == null ? sp : k._fixSpeed * 0.7 + sp * 0.3;
      }
      k._lp = { x: b.cx, y: b.top }; k._lt = now;
      sim.moveFixture(k.el, b.cx - b.w / 2, b.top);
    });
    // banana slips: a fast kid whose feet meet a floor-resting banana.
    // geometric, not event-based — matter never collision-tests a static
    // fixture against a sleeping prop, so stepped-on bananas need this
    kids.forEach((k) => {
      if ((k._fixSpeed || 0) < 240 || !['idle', 'held', 'flying'].includes(k._st)) return;
      const kb = kidBox(k);
      for (const prop of props) {
        if (!prop.slip || !prop.el.isConnected) continue;
        const it = sim.bodies.find((bb) => bb.el === prop.el);
        if (!it || it.held) continue;
        const pp = it.body.position;
        // banana near the floor AND under the kid's feet
        if (pp.y < FLR - 130) continue;
        if (Math.abs(pp.x - kb.cx) < 85) { slipReact(k); break; }
      }
    });
    // food splats: falling fast then suddenly floor-stopped = SPLAT
    props.forEach((prop) => {
      if (!prop.food || !prop.el.isConnected) return;
      const it = sim.bodies.find((bb) => bb.el === prop.el);
      if (!it || it.held) { prop._pvy = 0; return; }
      const vy = it.body.velocity.y;
      const py = it.body.position.y;
      const wasFalling = (prop._pvy || 0) > 500;
      const stopped = Math.abs(vy) < 90 && py > FLR - 120;
      if (wasFalling && stopped && (!prop._splatT || performance.now() - prop._splatT > 1500)) {
        prop._splatT = performance.now();
        playSfx('splat', { overlay: true });
        gsap.timeline()
          .to(prop.el, { scaleY: 0.35, scaleX: 1.5, duration: 0.1, ease: 'power3.out', transformOrigin: '50% 100%' })
          .to(prop.el, { scaleY: 1, scaleX: 1, duration: 0.7, ease: 'elastic.out(1.2, 0.4)' });
        // juice splash droplets
        for (let i = 0; i < 5; i++) {
          const d = document.createElement('div');
          d.textContent = '💦';
          d.style.cssText = `position:absolute;left:${py ? it.body.position.x - 12 : 0}px;top:${FLR - 60}px;font-size:26px;pointer-events:none;z-index:5`;
          fxLayer.appendChild(d);
          gsap.to(d, {
            x: (i - 2) * 46 + (Math.random() * 20 - 10), y: -60 - Math.random() * 60,
            opacity: 0, duration: 0.55 + Math.random() * 0.2, ease: 'power1.out',
            onComplete: () => d.remove(),
          });
        }
      }
      prop._pvy = vy;
    });
    fixRaf = requestAnimationFrame(syncAll);
  };
  fixRaf = requestAnimationFrame(syncAll);
  cleanups.push(() => cancelAnimationFrame(fixRaf));

  // ---- depth sorting: things lower on the stage overlap things higher up ----
  const zsort = setInterval(() => {
    if (dead) return;
    for (const p of props) {
      if (!p.el.isConnected) continue;
      const it = sim.bodies.find((b) => b.el === p.el);
      if (it && !p.el._eaten) p.el.style.zIndex = Math.round(it.body.position.y / 10);
    }
    kids.forEach((k) => {
      const y = (+gsap.getProperty(k.el, 'y') || 0) + 260;
      k.el.style.zIndex = Math.round(y / 10);
    });
  }, 150);
  cleanups.push(() => clearInterval(zsort));

  // ---- kids are grabbable too: lift them, they wiggle; drop them and they
  // bounce back onto the floor with a thud ----
  kids.forEach((k) => {
    k.el.style.touchAction = 'none';
    let grabOff = null;
    const trail = [];
    const syncFixture = () => {
      const b = kidBox(k);
      sim.moveFixture(k.el, b.cx - b.w / 2, b.top);
    };
    const down = (e) => {
      if (dead) return;
      e.stopPropagation();
      e.preventDefault();
      if (onInteract) onInteract();
      try { k.el.setPointerCapture(e.pointerId); } catch (err) {}
      const pt = toLogical(e);
      const kx = +gsap.getProperty(k.el, 'x') || 0;
      const ky = +gsap.getProperty(k.el, 'y') || 0;
      grabOff = { dx: pt.x - kx, dy: pt.y - ky };
      trail.length = 0;
      trail.push({ t: performance.now(), x: pt.x, y: pt.y });
      gsap.killTweensOf(k.el);
      gsap.set(k.el, { rotation: 0 }); // straighten up before any flipping
      gsap.set(k.inner, { scaleX: 1, transformOrigin: '50% 50%' });
      k._dragMode = '';
      k.pose('laugh'); // tickled-wiggle while held
      k._dragMode = 'laugh';
      setSt(k, 'held');
      sfx('giggle');
      voiceSfx('rsfx_giggle');
    };
    // flip only the inner artwork — the positioned root is never mirrored, so
    // the kid can never tumble or jump sideways from transform-origin effects
    const face = (dir) => gsap.set(k.inner, { scaleX: dir < 0 ? -1 : 1, transformOrigin: '50% 50%' });
    const move = (e) => {
      if (!grabOff) return;
      e.preventDefault();
      const pt = toLogical(e);
      trail.push({ t: performance.now(), x: pt.x, y: pt.y });
      if (trail.length > 6) trail.shift();
      const wb = (sim.getBounds ? sim.getBounds() : null) || { l: 0, r: STAGE_W };
      const nx = Math.max(wb.l - 60, Math.min(wb.r - 100, pt.x - grabOff.dx));
      // face the pull direction; fast horizontal pulls turn into running,
      // slow wiggles stay laughing
      if (trail.length > 1) {
        const first = trail[0];
        const dt = Math.max(1, (performance.now() - first.t)) / 1000;
        const vx = (pt.x - first.x) / dt;
        if (Math.abs(vx) > 60) face(vx < 0 ? -1 : 1);
        const fast = Math.abs(vx) > 700;
        if (fast && k._dragMode !== 'run') { k.pose('run'); k._dragMode = 'run'; }
        else if (!fast && k._dragMode === 'run') { k.pose('laugh'); k._dragMode = 'laugh'; }
      }
      gsap.set(k.el, {
        x: nx,
        y: Math.max(-40, Math.min(FLR - 200, pt.y - grabOff.dy)),
      });
      syncFixture(); // he bulldozes props for real while carried
    };
    const up = () => {
      if (!grabOff) return;
      grabOff = null;
      // release momentum: high/hard throws fly in a happy cheer arc,
      // soft drops just fall — either way he lands on his bum, then gets up
      const now = performance.now();
      const first = trail[0];
      let vx = 0, vy = 0;
      if (first && now - first.t > 1) {
        const dt = (now - first.t) / 1000;
        vx = (trail[trail.length - 1].x - first.x) / dt;
        vy = (trail[trail.length - 1].y - first.y) / dt;
      }
      const kx = +gsap.getProperty(k.el, 'x') || 0;
      const fling = Math.hypot(vx, vy) > 500;
      const wb2 = (sim.getBounds ? sim.getBounds() : null) || { l: 0, r: STAGE_W };
      const landX = Math.max(wb2.l - 40, Math.min(wb2.r - 120, kx + vx * (fling ? 0.35 : 0.1)));
      sfx('whoosh');
      setSt(k, 'flying');
      if (fling) {
        k.pose('cheer'); // wheeee!
        face(vx < 0 ? -1 : 1);
        voiceSfx('rsfx_cheer');
      }
      gsap.to(k.el, { x: landX, duration: fling ? 0.7 : 0.55, ease: 'power1.out' });
      gsap.to(k.el, {
        y: FLR - 260, duration: fling ? 0.7 : 0.55, ease: 'bounce.out',
        onComplete: () => {
          if (dead) return;
          sfx('bonk');
          k.pose('sit'); // lands on his bum
          syncFixture();
          setSt(k, 'sitting', 900);
          T4(() => { if (!dead) gsap.set(k.inner, { scaleX: 1 }); }, 900);
        },
      });
    };
    k.el.addEventListener('pointerdown', down);
    k.el.addEventListener('pointermove', move);
    k.el.addEventListener('pointerup', up);
    k.el.addEventListener('pointercancel', up);
    cleanups.push(() => {
      k.el.removeEventListener('pointerdown', down);
      k.el.removeEventListener('pointermove', move);
      k.el.removeEventListener('pointerup', up);
      k.el.removeEventListener('pointercancel', up);
    });
  });

  const slipReact = (k) => {
    if (!['idle', 'held', 'flying'].includes(k._st)) return;
    k.pose('faint');
    sfx('whoosh');
    sfx('bonk');
    const dir = Math.random() < 0.5 ? -1 : 1;
    // slide forward flat on the floor, legs first — proper cartoon slip
    gsap.to(k.el, { x: `+=${rnd(90, 170) * dir}`, rotation: 0, duration: 0.5, ease: 'power2.out' });
    const b = kidBox(k);
    for (let i = 0; i < 3; i++) {
      const st = document.createElement('div');
      st.textContent = '\u2b50';
      st.style.cssText = 'position:absolute;font-size:44px;pointer-events:none';
      fxLayer.appendChild(st);
      gsap.set(st, { x: b.cx - 22, y: b.top - 10 });
      gsap.to(st, { x: `+=${rnd(-90, 90)}`, y: `-=${rnd(60, 130)}`, rotation: rnd(-180, 180),
        opacity: 0, duration: 1.1, delay: i * 0.12, onComplete: () => st.remove() });
    }
    voiceSfx('rsfx_faint');
    setSt(k, 'fainted');
    T4(() => {
      if (dead || k._st !== 'fainted') return;
      k.pose('sit');
      gsap.set(k.el, { rotation: 0 });
      setSt(k, 'sitting', 800);
    }, 1900);
  };

  // real fixture-impact events: fires at the moment of contact, before the
  // bounce eats the velocity — a thrown prop registers at full speed
  sim.onHit((fix, dyn, speed) => {
    if (dead) return;
    const k = kids.find((kk) => kk.el === fix.el);
    if (!k) return;
    const prop = props.find((pp) => pp.el === dyn.el);
    if (!prop) return;
    // slipping is checked BEFORE the prop-speed gate: a banana lying still
    // on the floor barely moves when stepped on — it's the KID's speed that
    // matters (measured from its fixture in the sync loop)
    if (prop.slip && (k._fixSpeed || 0) > 240 && ['idle', 'held', 'flying'].includes(k._st)) {
      slipReact(k);
      return;
    }
    // a resting prop the kid merely walked into doesn't count as a hit —
    // otherwise purposeful walking self-bonks through every toy on the floor
    if (!dyn._awake) return;
    if (speed < 140) return;
    react(k, speed > 560 ? 2 : 1, prop);
  });

  // tapping a prop (not dragging): stars burst sparkles, everything else hops
  props.forEach((p) => {
    p.el.addEventListener('click', () => {
      if (dead) return;
      sim.hop(p.el);
      if (p.musical) {
        playSfx('scaleNote', { overlay: true });
        return;
      }
      if (p.star) {
        playSfx('twinkle');
        voiceSfx('rsfx_twinkle');
        const it = sim.bodies.find((b) => b.el === p.el);
        const bp = it ? it.body.position : { x: 400, y: 400 };
        for (let i = 0; i < 5; i++) {
          const sp = document.createElement('div');
          sp.textContent = '\u2728';
          sp.style.cssText = 'position:absolute;font-size:52px;pointer-events:none;z-index:5';
          fxLayer.appendChild(sp);
          gsap.set(sp, { x: bp.x - 26, y: bp.y - 26, scale: 0.4 });
          gsap.to(sp, {
            x: `+=${rnd(-130, 130)}`, y: `+=${rnd(-140, 40)}`, scale: 1.1, rotation: rnd(-90, 90),
            opacity: 0, duration: 0.9, delay: i * 0.05, ease: 'power2.out', onComplete: () => sp.remove(),
          });
        }
      } else {
        playSfx('pop');
      }
    });
  });

  window.__pt = { sim, kids, props }; // dev inspection handle
  return {
    sim,
    destroy() {
      dead = true;
      timers.forEach(clearTimeout);
      cleanups.forEach((f) => f());
      sim.destroy();
      props.forEach((p) => { if (p.el.isConnected) p.el.remove(); });
    },
  };
}
