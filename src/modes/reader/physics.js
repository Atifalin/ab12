// Real 2D physics for reader tiles, backed by matter-js. Bodies write their
// position straight into el.style.left/top (field coords, top-left) plus a
// rotation transform. Loose letters are dynamic bodies; letters locked into
// slots become static fixtures that loose ones clatter against; a dragged
// letter is a kinematic plough that shoves loose letters out of the way.
// Sleeping bodies cost nothing — the loop stops when the world is at rest.
import Matter from 'matter-js';

const { Engine, Bodies, Body, Composite, Sleeping, Events } = Matter;
const STEP = 1000 / 60;
const V = 1 / 60; // px/s -> px/step conversion for matter velocities

export function makeSim() {
  const engine = Engine.create({ enableSleeping: true });
  engine.gravity.y = 1.2;
  const items = []; // { el, body, w, h, held, fixture }
  let walls = [];
  let B = { l: 0, r: 800, t: -600, b: 600 };
  let raf = 0, running = false;
  let settleCbs = [];

  const itemOf = (el) => items.find((it) => it.el === el);

  // fixture-impact events: fires the moment a dynamic body strikes a fixture,
  // with the pre-bounce speed in px/s — polling can't see this because the
  // bounce has already eaten the velocity one frame later
  const hitCbs = [];
  Events.on(engine, 'collisionStart', (ev) => {
    if (!hitCbs.length) return;
    for (const pair of ev.pairs) {
      const a = items.find((it) => it.body === pair.bodyA);
      const b = items.find((it) => it.body === pair.bodyB);
      if (!a || !b) continue;
      const fix = a.fixture ? a : b.fixture ? b : null;
      if (!fix) continue;
      const dyn = fix === a ? b : a;
      if (dyn.fixture) continue;
      const sp = Math.hypot(dyn.body.velocity.x, dyn.body.velocity.y) * 60;
      hitCbs.forEach((f) => f(fix, dyn, sp));
    }
  });

  function start() {
    if (!running && items.length) { running = true; raf = requestAnimationFrame(tick); }
  }

  function add(el, { x, y, vx = 0, vy = 0, a = 0, va = 0, rest, float }) {
    remove(el);
    const w = el.offsetWidth, h = el.offsetHeight;
    const body = Bodies.rectangle(x + w / 2, y + h / 2, w, h, {
      restitution: rest != null ? rest : 0.22,
      friction: 0.45,
      frictionStatic: 0.8,
      frictionAir: 0.024,
      chamfer: { radius: Math.min(w, h) * 0.14 },
      angle: a * Math.PI / 180,
    });
    Body.setVelocity(body, { x: vx * V, y: vy * V });
    Body.setAngularVelocity(body, va * V);
    Composite.add(engine.world, body);
    items.push({ el, body, w, h, held: false, fixture: false, float: !!float });
    syncEl(items[items.length - 1]);
    start();
    return body;
  }

  // an immovable fixture at an exact spot (a letter locked into its slot) —
  // loose letters bounce and clatter off it, but it never budges
  function addFixture(el, x, y, w, h) {
    remove(el);
    const body = Bodies.rectangle(x + w / 2, y + h / 2, w, h, {
      isStatic: true,
      chamfer: { radius: Math.min(w, h) * 0.14 },
    });
    Composite.add(engine.world, body);
    items.push({ el, body, w, h, held: false, fixture: true });
    return body;
  }

  function moveFixture(el, x, y) {
    const it = itemOf(el);
    if (!it || !it.fixture) return;
    Body.setPosition(it.body, { x: x + it.w / 2, y: y + it.h / 2 });
  }

  function remove(el) {
    const i = items.findIndex((it) => it.el === el);
    if (i < 0) return;
    Composite.remove(engine.world, items[i].body);
    items.splice(i, 1);
  }

  // drag pick-up: the body stays DYNAMIC but becomes velocity-controlled —
  // each moveHeld call steers it toward the pointer, so it slams into loose
  // letters with real momentum instead of ghosting through them
  function grab(el) {
    const it = itemOf(el);
    if (!it) return null;
    it.held = true;
    Sleeping.set(it.body, false);
    items.forEach((o) => { if (!o.fixture) Sleeping.set(o.body, false); });
    return it;
  }
  // pointer-drag feed, in field coords (centre of the tile). Only stores the
  // target — the tick steers the body toward it every physics step, so the
  // tile tracks the pointer exactly (gravity never wins) while impacts with
  // loose letters still transfer real momentum.
  function moveHeld(el, cx, cy) {
    const it = itemOf(el);
    if (!it || !it.held) return;
    it.tx = cx; it.ty = cy;
    Sleeping.set(it.body, false);
    start();
  }

  function steerHeld(it) {
    if (!it.held || it.tx == null) return;
    const dx = it.tx - it.body.position.x, dy = it.ty - it.body.position.y;
    const d = Math.hypot(dx, dy);
    if (d < 2) { Body.setVelocity(it.body, { x: 0, y: 0 }); }
    else {
      let vx = dx * 0.45, vy = dy * 0.45;
      const sp = Math.hypot(vx, vy), CAP = 30;
      if (sp > CAP) { vx *= CAP / sp; vy *= CAP / sp; }
      Body.setVelocity(it.body, { x: vx, y: vy });
    }
    if (Math.abs(it.body.angle) > 0.02) Body.setAngle(it.body, it.body.angle * 0.8);
    Body.setAngularVelocity(it.body, it.body.angularVelocity * 0.6);
  }
  // release: back to dynamic, flying with the pointer's throw velocity
  function drop(el, vx = 0, vy = 0) {
    const it = itemOf(el);
    if (!it) return null;
    it.held = false;
    it.tx = null; it.ty = null;
    Sleeping.set(it.body, false);
    let mx = vx * V, my = vy * V;
    const sp = Math.hypot(mx, my), CAP = 34; // ~2000px/s — hard ceiling, no tunneling
    if (sp > CAP) { mx *= CAP / sp; my *= CAP / sp; }
    Body.setVelocity(it.body, { x: mx, y: my });
    Body.setAngularVelocity(it.body, Math.max(-3, Math.min(3, vx * 0.004)) * V);
    start();
    return it.body;
  }
  function impulse(el, vx, vy, va = 0) {
    const it = itemOf(el);
    if (!it || it.fixture) return;
    Sleeping.set(it.body, false);
    Body.setVelocity(it.body, { x: vx * V, y: vy * V });
    Body.setAngularVelocity(it.body, va * V);
    start();
  }
  function hop(el) {
    const it = itemOf(el);
    if (!it || it.fixture || it.held) return;
    Sleeping.set(it.body, false);
    Body.setVelocity(it.body, { x: it.body.velocity.x + rnd(-1, 1), y: -7 - Math.random() * 3 });
    Body.setAngularVelocity(it.body, rnd(-0.04, 0.04));
    start();
  }
  const rnd = (a, b) => a + Math.random() * (b - a);

  function setBounds({ l, r, t, b }) {
    B = { l, r, t, b };
    walls.forEach((w) => Composite.remove(engine.world, w));
    const mk = (x, y, w, h) => Bodies.rectangle(x, y, w, h, { isStatic: true, friction: 0.3, restitution: 0.15 });
    const width = r - l;
    walls = [
      mk(l + width / 2, b + 100, width + 800, 200),   // floor — top edge at b
      mk(l - 100, 0, 200, 9000),                      // left wall — right edge at l
      mk(r + 100, 0, 200, 9000),                      // right wall — left edge at r
      mk(l + width / 2, t - 100, width + 800, 200),   // ceiling — bottom edge at t
    ];
    Composite.add(engine.world, walls);
    items.forEach((it) => Sleeping.set(it.body, false));
    start();
  }

  const allAsleep = () => items.every((it) => it.fixture || it.body.isSleeping);
  function onSettled(fn) {
    if (!running && allAsleep()) return fn();
    settleCbs.push(fn);
  }

  function syncEl(it) {
    it.el.style.left = (it.body.position.x - it.w / 2) + 'px';
    it.el.style.top = (it.body.position.y - it.h / 2) + 'px';
    it.el.style.transform = `rotate(${it.body.angle}rad)`;
  }

  let auditIn = 0;
  function supportAudit() {
    const all = Composite.allBodies(engine.world);
    for (const it of items) {
      if (it.fixture || it.held || it.float || !it.body.isSleeping) continue;
      const p = it.body.position;
      const below = it.h / 2 + 5;
      const supported = [-0.3, 0, 0.3].some((f) =>
        Matter.Query.point(all, { x: p.x + f * it.w, y: p.y + below }).length > 0);
      if (!supported) Sleeping.set(it.body, false);
    }
  }

  let lastT = 0, acc = 0;
  function tick() {
    raf = 0;
    if (!running) return;
    // real-time accumulator: one fixed step per rAF frame is slow motion at
    // low fps (scene load jank) and double speed on 120Hz screens. step as
    // many fixed steps as real elapsed time demands, capped so a long jank
    // frame drops time instead of spiralling.
    const now = performance.now();
    if (!lastT) lastT = now;
    acc += Math.min(now - lastT, 100);
    lastT = now;
    let steps = 0;
    while (acc >= STEP && steps < 4) { acc -= STEP; steps++; }
    if (acc >= STEP) acc = 0; // drop leftover time on heavy jank
    items.forEach((it) => { if (it.held) steerHeld(it); });
    // balloons: constant gentle lift + lazy sideways sway; never sleep
    items.forEach((it) => {
      if (!it.float || it.held) return;
      if (it.body.isSleeping) Sleeping.set(it.body, false);
      const v = it.body.velocity;
      const sway = Math.sin(performance.now() / 900 + it.body.id) * 0.15;
      // lift only while below the visible ceiling — balloons bob along the
      // top of the stage, grabbable, instead of vanishing into the sky
      const nearTop = it.body.position.y - it.h / 2 < 90;
      Body.setVelocity(it.body, {
        x: v.x * 0.985 + sway * 0.02,
        y: nearTop ? Math.max(v.y, 0) * 0.9 : Math.max(v.y - 0.045, -1.35),
      });
    });
    items.forEach((it) => { it._awake = !it.body.isSleeping; });
    for (let i = 0; i < steps; i++) Engine.update(engine, STEP);
    if (!steps) { raf = requestAnimationFrame(tick); return; }
    auditIn += STEP;
    if (auditIn > 400) { auditIn = 0; supportAudit(); }
    for (const it of items) {
      if (it.fixture || it.held) continue;
      const p = it.body.position;
      if (p.x < B.l - 140 || p.x > B.r + 140 || p.y > B.b + 140 || p.y < B.t - 500) {
        Body.setPosition(it.body, { x: B.l + (B.r - B.l) * (0.2 + Math.random() * 0.6), y: B.b - it.h });
        Body.setVelocity(it.body, { x: 0, y: 0 });
        Body.setAngle(it.body, 0);
      }
      if (it.body.isSleeping) continue;
      syncEl(it);
    }
    // stop the loop when the world rests; held bodies keep it alive
    if (!items.some((it) => it.held) && items.every((it) => it.fixture || it.body.isSleeping)) {
      running = false;
      items.forEach((it) => { if (!it.fixture) syncEl(it); });
      const cbs = settleCbs; settleCbs = [];
      cbs.forEach((f) => f());
      return;
    }
    raf = requestAnimationFrame(tick);
  }

  function destroy() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    Composite.clear(engine.world, false);
    items.length = 0;
    walls = [];
    settleCbs = [];
  }

  // compat shims for the old hand-rolled API surface still referenced in game.js
  const noop = () => {};
  return {
    add, addFixture, moveFixture, remove, grab, moveHeld, drop, impulse, hop,
    setBounds, onSettled, destroy,
    wakeAll: () => { items.forEach((it) => Sleeping.set(it.body, false)); start(); },
    getBounds: () => B,
    onHit: (fn) => hitCbs.push(fn),
    allAsleep,
    homes: noop, spread: noop, uprightAll: noop,
    bodies: items,
  };
}
