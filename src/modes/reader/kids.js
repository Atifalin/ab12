import { gsap } from 'gsap';
import { kidBodySvg, kidHeadSvg, PIVOT } from './kidArt.js';

// ---------- the kids (paper-doll rig: photo head + flat vector body) ----------
// Logical box: 160x260. Neck joint at (80, 86); feet on the floor at y=252.
// .rk is positioned/scaled by the caller (set --s or transform).
export const KID_W = 160, KID_H = 260, NECK_Y = 86;

const SKIN = '#e8b48a';

export function makeKid(def) {
  const el = document.createElement('div');
  el.className = 'rk rk-' + def.id;
  el.dataset.kid = def.id;
  el.style.setProperty('--kc', def.color);
  el.style.setProperty('--skin', SKIN);
  const headFile = Object.prototype.hasOwnProperty.call(def, 'file') ? def.file : def.head;
  el.innerHTML = kidBodySvg(def.id) + `
    <div class="rk-head">${headFile
      ? `<img src="reader/heads/${headFile}" alt="${def.name}" draggable="false">`
      : kidHeadSvg(def.id)}<div class="rk-prop"></div></div>`;
  const k = {
    el, def,
    head: el.querySelector('.rk-head'),
    torso: el.querySelector('.rk-torso'),
    prop: el.querySelector('.rk-prop'),
    shadow: el.querySelector('.rk-shadow'),
    tail: el.querySelector('.rk-tail'),
    arms: [el.querySelector('.rk-armL'), el.querySelector('.rk-armR')],
    legs: [el.querySelector('.rk-legL'), el.querySelector('.rk-legR')],
    _pose: null,
  };
  const parts = () => [k.el, k.head, k.torso, k.prop, k.shadow, k.tail, ...k.arms, ...k.legs];
  // limb groups rotate around their joint pivots (SVG user units)
  gsap.set(k.arms[0], { svgOrigin: PIVOT.armL });
  gsap.set(k.arms[1], { svgOrigin: PIVOT.armR });
  gsap.set(k.legs[0], { svgOrigin: PIVOT.legL });
  gsap.set(k.legs[1], { svgOrigin: PIVOT.legR });
  if (k.tail) gsap.set(k.tail, { svgOrigin: PIVOT.tail });
  // the head's chin point (neck: [xFrac,yFrac] in heads.json) sits on the
  // neck joint (80,86), overlapping the neck stub by ~6px; default width 118
  // units scaled by the kid's zoom setting.
  let img = k.head.querySelector('img');
  const neck = Array.isArray(def.neck) && def.neck.length === 2 ? def.neck : [0.5, 0.92];
  const zoom = Number.isFinite(+def.scale) ? Math.max(0.5, Math.min(1.8, +def.scale)) : 1;
  const place = () => {
    const cartoon = !img;
    const ar = cartoon ? 1 : (img.naturalWidth / (img.naturalHeight || 1) || 0.85);
    const hw = 118 * zoom, hh = hw / ar;
    k.head.style.width = hw + 'px';
    k.head.style.height = hh + 'px';
    k.head.style.left = (80 - hw * neck[0]) + 'px';
    k.head.style.top = (86 + 6 - hh * neck[1]) + 'px';
  };
  if (!img) place();
  else {
    if (img.complete && img.naturalWidth) place(); else img.addEventListener('load', place);
    img.addEventListener('error', () => {
      img.remove();
      img = null;
      k.head.insertAdjacentHTML('afterbegin', kidHeadSvg(def.id));
      place();
    }, { once: true });
  }

  k.reset = () => {
    if (k._pose) { k._pose.kill(); k._pose = null; }
    // keep the caller-set position/scale — poses only own limbs/head/bob
    const x = gsap.getProperty(k.el, 'x'), y = gsap.getProperty(k.el, 'y');
    const sx = gsap.getProperty(k.el, 'scaleX'), rot = gsap.getProperty(k.el, 'rotation');
    // Never kill tweens on the root element here: scene timelines own root
    // x/y movement, while poses only own the limbs/head plus their own tracked
    // bob timeline (k._pose). Killing root tweens stranded riders off-stage.
    parts().filter((p) => p !== k.el).forEach((p) => gsap.killTweensOf(p));
    parts().forEach((p) => gsap.set(p, { clearProps: 'transform,opacity' }));
    gsap.set(k.el, { x, y, scale: sx, rotation: rot });
    gsap.set(k.arms, { rotation: 0 });
    gsap.set(k.legs, { rotation: 0 });
  };

  // pose(name, dur) — starts a looping or one-shot pose timeline
  k.pose = (name, opt = {}) => {
    k.reset();
    const t = gsap.timeline();
    k._pose = t;
    // bob(): move the kid AND counter-move the shadow so it never hops
    const bob = (dy, vars, pos = 0) => {
      t.to(k.el, { y: `-=${dy}`, ...vars }, pos);
      if (k.shadow) t.to(k.shadow, { y: `+=${dy}`, ...vars }, pos);
      return t;
    };
    switch (name) {
      case 'idle': {
        const amp = opt.amp ?? 5;
        bob(amp, { duration: 0.55, ease: 'sine.inOut', yoyo: true, repeat: -1 })
         .to(k.head, { rotation: 3.5, duration: 0.9, ease: 'sine.inOut', yoyo: true, repeat: -1 }, 0)
         .to(k.arms[0], { rotation: 7, duration: 0.7, yoyo: true, repeat: -1, ease: 'sine.inOut' }, 0)
         .to(k.arms[1], { rotation: -7, duration: 0.7, yoyo: true, repeat: -1, ease: 'sine.inOut' }, 0.12);
        break;
      }
      case 'run': { // legs ±38° alternating, arms ±50° opposite, lean 8°, 2 bounces/cycle
        t.to(k.legs[0], { rotation: 38, duration: 0.13, ease: 'sine.inOut', yoyo: true, repeat: -1 }, 0)
         .to(k.legs[1], { rotation: -38, duration: 0.13, ease: 'sine.inOut', yoyo: true, repeat: -1 }, 0.13)
         .to(k.arms[0], { rotation: -50, duration: 0.13, ease: 'sine.inOut', yoyo: true, repeat: -1 }, 0)
         .to(k.arms[1], { rotation: 50, duration: 0.13, ease: 'sine.inOut', yoyo: true, repeat: -1 }, 0.13)
         .to(k.torso, { rotation: 8, transformOrigin: '50% 90%', duration: 0.2 }, 0)
         .to(k.head, { rotation: -6, duration: 0.2 }, 0);
        bob(9, { duration: 0.13, yoyo: true, repeat: -1, ease: 'sine.inOut' });
        if (k.tail) t.to(k.tail, { rotation: 18, duration: 0.18, yoyo: true, repeat: -1, ease: 'sine.inOut' }, 0);
        break;
      }
      case 'tiptoe': {
        t.to(k.torso, { rotation: 10, transformOrigin: '50% 92%', duration: 0.3 }, 0)
         .to(k.head, { rotation: 6, duration: 0.3 }, 0)
        ; bob(7, { duration: 0.18, yoyo: true, repeat: -1, ease: 'power1.inOut' })
         .to(k.legs[0], { rotation: 18, duration: 0.18, yoyo: true, repeat: -1, ease: 'sine.inOut' }, 0)
         .to(k.legs[1], { rotation: -18, duration: 0.18, yoyo: true, repeat: -1, ease: 'sine.inOut' }, 0.09)
         .to(k.arms, { rotation: 0, duration: 0.2 }, 0);
        break;
      }
      case 'cheer': {
        t.to(k.arms[0], { rotation: -160, duration: 0.25, ease: 'back.out(2)' }, 0)
         .to(k.arms[1], { rotation: 160, duration: 0.25, ease: 'back.out(2)' }, 0)
        ; bob(38, { duration: 0.3, ease: 'power2.out', yoyo: true, repeat: -1, repeatDelay: 0.12 }, 0.1)
         .to(k.head, { rotation: -7, duration: 0.3, yoyo: true, repeat: -1, ease: 'sine.inOut' }, 0);
        break;
      }
      case 'laugh': {
        t.to(k.el, { rotation: 4, duration: 0.12, yoyo: true, repeat: -1, ease: 'sine.inOut', transformOrigin: '50% 95%' }, 0)
        ; bob(8, { duration: 0.12, yoyo: true, repeat: -1, ease: 'sine.inOut' })
         .to(k.head, { rotation: -6, duration: 0.15, yoyo: true, repeat: -1, ease: 'sine.inOut' }, 0);
        break;
      }
      case 'wave': {
        t.to(k.arms[1], { rotation: 155, duration: 0.25, ease: 'back.out(2)' }, 0)
         .to(k.arms[1], { rotation: '+=30', duration: 0.28, yoyo: true, repeat: -1, ease: 'sine.inOut' }, 0.25)
        ; bob(4, { duration: 0.5, yoyo: true, repeat: -1, ease: 'sine.inOut' });
        break;
      }
      case 'handsUp': { // dua — calm, palms up
        t.to(k.arms[0], { rotation: -115, duration: 0.6, ease: 'power2.inOut' }, 0)
         .to(k.arms[1], { rotation: 115, duration: 0.6, ease: 'power2.inOut' }, 0)
         .to(k.head, { rotation: -4, duration: 0.6, ease: 'sine.inOut' }, 0)
        ; bob(3, { duration: 1.1, yoyo: true, repeat: -1, ease: 'sine.inOut' });
        break;
      }
      case 'carry': { // arms straight up holding a letter overhead
        t.to(k.arms[0], { rotation: -165, duration: 0.25, ease: 'back.out(1.6)' }, 0)
         .to(k.arms[1], { rotation: 165, duration: 0.25, ease: 'back.out(1.6)' }, 0)
         .to(k.legs[0], { rotation: 30, duration: 0.12, yoyo: true, repeat: -1, ease: 'sine.inOut' }, 0)
         .to(k.legs[1], { rotation: -30, duration: 0.12, yoyo: true, repeat: -1, ease: 'sine.inOut' }, 0.12)
        ; bob(7, { duration: 0.12, yoyo: true, repeat: -1, ease: 'sine.inOut' });
        break;
      }
      case 'sit': {
        t.to(k.legs[0], { rotation: -78, duration: 0.3, ease: 'power2.out' }, 0)
         .to(k.legs[1], { rotation: 78, duration: 0.3, ease: 'power2.out' }, 0)
         .to(k.el, { y: '+=46', duration: 0.3, ease: 'power2.out' }, 0)
         .to(k.shadow, { y: '-=46', duration: 0.3, ease: 'power2.out' }, 0)
         .to(k.head, { rotation: 3, duration: 0.9, yoyo: true, repeat: -1, ease: 'sine.inOut' }, 0);
        break;
      }
      case 'gasp': {
        const sc = +gsap.getProperty(k.el, 'scaleX') || 1;
        t.to(k.el, { y: '-=22', scale: sc * 1.1, duration: 0.15, ease: 'power2.out' })
         .to(k.head, { rotation: -8, duration: 0.15 }, '<')
         .to(k.el, { y: '+=22', scale: sc, duration: 0.25, ease: 'bounce.out' })
         .to(k.head, { rotation: 0, duration: 0.25 }, '<');
        break;
      }
      case 'faint': {
        t.to(k.el, { rotation: 78, y: '+=30', duration: 0.7, ease: 'power2.in', transformOrigin: '50% 92%' }, 0)
         .to(k.head, { rotation: -12, duration: 0.7 }, 0)
         .to(k.arms, { rotation: 20, duration: 0.5 }, 0);
        break;
      }
      case 'strut': { // fancy nawab walk
        bob(12, { duration: 0.32, yoyo: true, repeat: -1, ease: 'sine.inOut' })
         .to(k.torso, { rotation: -4, duration: 0.64, yoyo: true, repeat: -1, ease: 'sine.inOut' }, 0)
         .to(k.head, { rotation: 5, duration: 0.64, yoyo: true, repeat: -1, ease: 'sine.inOut' }, 0)
         .to(k.legs[0], { rotation: 26, duration: 0.32, yoyo: true, repeat: -1, ease: 'sine.inOut' }, 0)
         .to(k.legs[1], { rotation: -26, duration: 0.32, yoyo: true, repeat: -1, ease: 'sine.inOut' }, 0.32)
         .to(k.arms[0], { rotation: -30, duration: 0.3 }, 0)
         .to(k.arms[1], { rotation: 45, duration: 0.3 }, 0);
        break;
      }
      default: break;
    }
    return t;
  };

  k.setProp = (name) => {
    k.prop.innerHTML = '';
    if (!name) return;
    k.prop.className = 'rk-prop prop-' + name;
  };
  k.destroy = () => { k.reset(); el.remove(); };
  return k;
}
