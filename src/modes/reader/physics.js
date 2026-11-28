// Tiny 2D solver for scattered reader tiles — gravity, bounce, friction,
// angular velocity, body-body collisions, static bounds. Bodies write their
// position straight into el.style.left/top (field coords) plus a rotation
// transform, so makeDraggable's restCentre() always sees the true spot.
// Fixed timestep on rAF; bodies sleep at rest (zero CPU when idle).
export function makeSim() {
  const bodies = [];
  let bounds = { l: 0, r: 800, t: 0, b: 600 };
  let raf = 0, last = 0, acc = 0, running = false;
  let settleCbs = [];
  let spreadTries = 0;
  const DT = 1 / 120, G = 2800, REST = 0.45, WREST = 0.5;
  const ROLL = 0.9, ADAMP = 3.2, AIR = 0.35;
  const SLEEP_V = 26, SLEEP_W = 1.4, SLEEP_T = 0.28;

  const rnd = (a, b) => a + Math.random() * (b - a);

  function add(el, { x, y, r, vx = 0, vy = 0, a = 0, va = 0 }) {
    remove(el);
    const b = { el, x, y, r, w: el.offsetWidth, h: el.offsetHeight, vx, vy, a, va, sleepT: 0, asleep: false, floor: false };
    bodies.push(b);
    el.style.left = x + 'px'; el.style.top = y + 'px';
    el.style.transform = `rotate(${a}deg)`;
    start();
    return b;
  }
  function body(el) { return bodies.find((b) => b.el === el); }
  function remove(el) {
    const i = bodies.findIndex((b) => b.el === el);
    if (i >= 0) bodies.splice(i, 1);
  }
  // pull the body out of the sim and pin its visual pos into left/top
  function grab(el) {
    const b = body(el);
    if (!b) return null;
    remove(el);
    el.style.left = b.x + 'px'; el.style.top = b.y + 'px';
    el.style.transform = 'none';
    return b;
  }
  // hand an element back at its current visual pos with a release velocity
  function drop(el, vx = 0, vy = 0) {
    const x = parseFloat(el.style.left) || 0, y = parseFloat(el.style.top) || 0;
    const r = Math.max(el.offsetWidth, el.offsetHeight) * 0.5 * 0.9;
    return add(el, { x, y, r, vx, vy, va: vx * 0.02 });
  }
  function impulse(el, vx, vy, va) {
    const b = body(el);
    if (!b) return;
    b.vx = vx; b.vy = vy; b.va = va;
    b.asleep = false; b.sleepT = 0;
    start();
  }
  function hop(el) {
    const b = body(el);
    if (!b) return;
    b.vy = -rnd(420, 560); b.vx += rnd(-60, 60); b.va = rnd(-3, 3);
    b.asleep = false; b.sleepT = 0;
    start();
  }
  function setBounds(b) { bounds = b; wakeAll(); }
  function wakeAll() { bodies.forEach((b) => { b.asleep = false; b.sleepT = 0; }); start(); }
  const allAsleep = () => bodies.every((b) => b.asleep);
  function onSettled(fn) {
    if (allAsleep()) return fn();
    settleCbs.push(fn);
  }
  const liveBodies = () => bodies.filter((b) => !b.placed);
  function needsSpread() {
    const live = liveBodies();
    if (live.length < 3) return false;
    const minX = Math.min(...live.map((b) => b.x)), maxX = Math.max(...live.map((b) => b.x + b.w));
    return maxX - minX < (bounds.r - bounds.l) * 0.45;
  }
  // fan heaped bodies out evenly across the floor with gentle nudges
  function doSpread() {
    const live = liveBodies().sort((a, b) => a.x - b.x);
    if (live.length < 2) return;
    const width = bounds.r - bounds.l;
    const step = width * 0.84 / live.length, x0 = bounds.l + width * 0.08;
    live.forEach((b, i) => {
      b.tx = Math.max(bounds.l, Math.min(bounds.r - b.w, x0 + step * (i + 0.5) - b.w / 2));
      b.asleep = false; b.sleepT = 0;
    });
    start();
  }
  function spread() { spreadTries = 0; if (needsSpread()) doSpread(); }

  // give every live body a distinct shuffled home x spread over the floor
  // (spring-seek in step() walks them there; settles tidy and upright)
  // snap every live body to the nearest upright (used when input opens)
  function uprightAll() {
    for (const b of bodies) {
      const target = Math.round(b.a / 360) * 360;
      b.a = target; b.va = 0;
      b.el.style.transform = `rotate(${b.a}deg)`;
    }
  }

  function homes() {
    const live = liveBodies();
    if (live.length < 2) return;
    const width = bounds.r - bounds.l;
    const per = Math.max(1, Math.ceil(live.length / (live.length > 9 ? 2 : 1)));
    const step = Math.min(live[0].w * 1.25, width * 0.9 / per);
    const x0 = bounds.l + (width - step * per) / 2;
    const homesArr = live.map((b, i) => x0 + step * (i % per + 0.5) - b.w / 2);
    for (let i = homesArr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [homesArr[i], homesArr[j]] = [homesArr[j], homesArr[i]];
    }
    live.forEach((b, i) => {
      b.tx = Math.max(bounds.l, Math.min(bounds.r - b.w, homesArr[i]));
      b.asleep = false; b.sleepT = 0;
    });
    start();
  }

  function step(dt) {
    for (const b of bodies) {
      if (b.asleep) continue;
      b.vy += G * dt;
      b.vx *= (1 - AIR * dt); b.va *= (1 - ADAMP * dt);
      if (b.tx != null) {
        b.vx += (b.tx - b.x) * 9 * dt;
        if (Math.abs(b.tx - b.x) < 4 && Math.abs(b.vx) < 18) { b.tx = null; b.vx = 0; }
      }
      b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt * 180 / Math.PI;
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      b.floor = false; b.supported = false;
      if (b.x < bounds.l) { b.x = bounds.l; b.vx = Math.abs(b.vx) * WREST; b.va *= -0.6; }
      if (b.x + b.w > bounds.r) { b.x = bounds.r - b.w; b.vx = -Math.abs(b.vx) * WREST; b.va *= -0.6; }
      if (b.y < bounds.t) { b.y = bounds.t; b.vy = Math.abs(b.vy) * WREST; }
      if (cy + b.r > bounds.b) {
        b.y = bounds.b - b.h;
        if (Math.abs(b.vy) > 40) b.vy = -Math.abs(b.vy) * REST;
        else b.vy = 0;
        b.vx *= ROLL; b.va *= ROLL; b.floor = true;
        if (Math.abs(b.vx) < 6) b.vx = 0;
      }
      // sleep bookkeeping
      const sp = Math.hypot(b.vx, b.vy);
      if ((b.floor || b.supported) && sp < SLEEP_V && Math.abs(b.va) < SLEEP_W) {
        b.sleepT += dt;
        if (b.sleepT > SLEEP_T) {
          const target = Math.round(b.a / 360) * 360;
          if (Math.abs(b.a - target) < 0.5) { b.asleep = true; b.vx = b.vy = b.va = 0; b.a = target;
            b.el.style.transform = `rotate(${b.a}deg)`; }
        }
      } else b.sleepT = 0;
      // ease rotation toward upright once nearly settled
      if ((b.floor || b.supported) && sp < SLEEP_V * 4) {
        const target = Math.round(b.a / 360) * 360;
        if (Math.abs(b.a - target) > 0.5) b.a += (target - b.a) * Math.min(1, dt * 6);
        else b.a = target;
      }
    }
    // body-body circle collisions (few bodies — O(n²) is fine)
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const A = bodies[i], B = bodies[j];
        const ax = A.x + A.w / 2, ay = A.y + A.h / 2, bx = B.x + B.w / 2, by = B.y + B.h / 2;
        const dx = bx - ax, dy = by - ay, rr = A.r + B.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= rr * rr || d2 === 0) continue;
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, ov = rr - d;
        const push = ov / 2 + 0.01;
        A.x -= nx * push; A.y -= ny * push; B.x += nx * push; B.y += ny * push;
        if (ny < -0.5) B.supported = true; // B is resting on top of A
        if (ny > 0.5) A.supported = true;
        const rvx = B.vx - A.vx, rvy = B.vy - A.vy;
        const vn = rvx * nx + rvy * ny;
        if (vn < 0) {
          const jimp = -(1 + REST) * vn / 2;
          A.vx -= jimp * nx; A.vy -= jimp * ny; B.vx += jimp * nx; B.vy += jimp * ny;
          A.va -= jimp * 0.4; B.va += jimp * 0.4;
        }
        if (A.asleep && Math.hypot(B.vx, B.vy) > SLEEP_V) { A.asleep = false; A.sleepT = 0; }
        if (B.asleep && Math.hypot(A.vx, A.vy) > SLEEP_V) { B.asleep = false; B.sleepT = 0; }
      }
    }
    for (const b of bodies) {
      if (b.asleep) continue;
      b.el.style.left = b.x + 'px'; b.el.style.top = b.y + 'px';
      b.el.style.transform = `rotate(${b.a}deg)`;
    }
  }

  function tick(t) {
    raf = 0;
    if (!running) return;
    if (!last) last = t;
    acc += Math.min(0.1, (t - last) / 1000); last = t;
    let n = 0;
    while (acc >= DT && n++ < 12) { step(DT); acc -= DT; }
    if (allAsleep()) {
      if (needsSpread() && spreadTries < 4) {
        spreadTries++; doSpread();
        raf = requestAnimationFrame(tick); return;
      }
      running = false; last = 0;
      const cbs = settleCbs; settleCbs = [];
      bodies.forEach((b) => { b.el.style.left = b.x + 'px'; b.el.style.top = b.y + 'px'; b.el.style.transform = `rotate(${b.a}deg)`; });
      cbs.forEach((f) => f());
      return;
    }
    raf = requestAnimationFrame(tick);
  }
  function start() {
    if (bodies.length && !running) { running = true; last = 0; raf = requestAnimationFrame(tick); }
  }
  function destroy() {
    running = false;
    if (raf) cancelAnimationFrame(raf); raf = 0;
    bodies.length = 0; settleCbs = [];
  }
  return { add, remove, grab, drop, impulse, hop, setBounds, wakeAll, allAsleep, onSettled, spread, homes, uprightAll, destroy, bodies };
}
