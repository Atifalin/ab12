import { gsap } from 'gsap';
import { artHtml } from '../../core/art.js';
import { makeKid, KID_H } from './kids.js';
import { audio, ctx as actx } from '../../core/audio.js';
import { settings } from '../../core/settings.js';
import { rand, rnd } from '../../core/util.js';

// ---------- story-scene engine ----------
// A fixed 1600x900 logical stage; the caller scales it to fit. Layers:
// .sc-bg (backdrop) < .sc-props < .sc-actors (item + kids) < .sc-fx.
export const STAGE_W = 1600, STAGE_H = 900, FLOOR = 760;

// real CC0 sample player (public/reader/sfx/<name>.m4a)
const sbuf = new Map();
export function playSample(name) {
  if (!settings.sfx) return;
  const ac = audio();
  const url = 'reader/sfx/' + name + '.m4a';
  const cached = sbuf.get(url);
  const play = (buf) => {
    const s = ac.createBufferSource();
    s.buffer = buf;
    const g = ac.createGain();
    g.gain.value = settings.volume;
    s.connect(g).connect(ac.destination);
    s.start();
  };
  if (cached) {
    Promise.resolve(cached).then((buf) => { if (buf) play(buf); }).catch(() => {});
    return;
  }
  const p = fetch(url).then((r) => r.arrayBuffer())
    .then((ab) => new Promise((res, rej) => ac.decodeAudioData(ab, res, rej)))
    .then((buf) => { sbuf.set(url, buf); return buf; })
    .catch(() => null);
  sbuf.set(url, p);
  p.then((buf) => { if (buf) play(buf); }).catch(() => {});
}

// ---------------- backdrops ----------------
// Each returns inner HTML for .sc-bg. Ambient motion is CSS (b-drift, b-twinkle).
const sun = (x = 1290, y = 120, s = 130) => `<div class="b-sun" style="left:${x}px;top:${y}px;width:${s}px;height:${s}px"></div>`;
const cloud = (x, y, s = 1, d = 0) => `<div class="b-cloud" style="left:${x}px;top:${y}px;transform:scale(${s});animation-delay:${d}s"></div>`;
const clouds = () => cloud(120, 90, 1, 0) + cloud(620, 60, 0.7, -3) + cloud(1050, 150, 0.9, -6);
const stars = (n = 14) => Array.from({ length: n }, (_, i) =>
  `<div class="b-star" style="left:${(i * 223 + 40) % 1550}px;top:${(i * 137 + 30) % 420}px;animation-delay:${(i % 5) * 0.6}s"></div>`).join('');
const moon = (x = 1250, y = 90) => `<div class="b-moon" style="left:${x}px;top:${y}px"></div>`;
const hills = (c1 = '#7ed957', c2 = '#51b43c') =>
  `<svg class="b-svg" viewBox="0 0 1600 900" preserveAspectRatio="none">
    <path d="M0 620 Q400 520 800 600 T1600 560 L1600 900 L0 900 Z" fill="${c1}"/>
    <path d="M0 700 Q400 640 800 700 T1600 680 L1600 900 L0 900 Z" fill="${c2}"/></svg>`;
const tree = (x, s = 1) => `<div class="b-tree" style="left:${x}px;bottom:140px;transform:scale(${s})"><i></i><b></b></div>`;
const flowerField = (n = 10) => Array.from({ length: n }, (_, i) =>
  `<div class="b-flower" style="left:${(i * 173 + 60) % 1560}px;bottom:${90 + (i * 53) % 160}px;transform:scale(${0.7 + (i % 3) * 0.25});animation-delay:${i * 0.4}s"></div>`).join('');

export const BG = {
  picnic: () => `<div class="b-sky" style="background:linear-gradient(#8ed8ff,#cfeeff 55%,#a8e063)"></div>${sun()}${clouds()}
    <div class="b-blanket"></div>${flowerField(6)}`,
  meadow: () => `<div class="b-sky" style="background:linear-gradient(#7fd4ff,#d6f4ff 55%,#9ede68)"></div>${sun(1350, 80)}${clouds()}${hills()}${flowerField(12)}${tree(80, 1)}${tree(1420, 0.8)}`,
  home: () => `<div class="b-sky" style="background:linear-gradient(#ffe3b3,#ffd2a0 60%,#e8a56a)"></div>
    <div class="b-wall"></div><div class="b-floor"></div><div class="b-table"></div><div class="b-window">${sun(0, 0, 70)}</div>`,
  sky: () => `<div class="b-sky" style="background:linear-gradient(#5cb8ff,#b8e6ff)"></div>${sun()}${cloud(80, 200, 1.4, 0)}${cloud(500, 340, 1, -2)}${cloud(900, 160, 1.6, -4)}${cloud(1250, 420, 1.1, -6)}${cloud(300, 520, 0.9, -8)}`,
  night: () => `<div class="b-sky" style="background:linear-gradient(#1b2a52,#3d4470 70%,#56517e)"></div>${stars(18)}${moon()}${hills('#3a4d7a', '#2c3c63')}`,
  space: () => `<div class="b-sky" style="background:radial-gradient(ellipse at 50% 120%,#3d2e63,#150f2e)"></div>${stars(26)}
    <div class="b-planet" style="left:200px;top:120px;width:170px;height:170px;background:#e0703c"></div>
    <div class="b-planet ring" style="left:1180px;top:380px;width:120px;height:120px;background:#7ec8e3"></div>
    <div class="b-planet" style="left:640px;top:60px;width:60px;height:60px;background:#d3a5e0"></div>`,
  sea: () => `<div class="b-sky" style="background:linear-gradient(#8ed8ff,#dff4ff 45%,#ffe9b8 45%,#ffe9b8 60%,#4db3d9 60%)"></div>${sun(100, 80)}${clouds()}
    <div class="b-waves"><i></i><i></i><i></i></div>`,
  road: () => `<div class="b-sky" style="background:linear-gradient(#8ed8ff,#d6f4ff 55%,#9ede68 55%,#9ede68 68%,#5b6570 68%)"></div>${sun()}${clouds()}
    <div class="b-road"><i></i></div>`,
  farm: () => `<div class="b-sky" style="background:linear-gradient(#8ed8ff,#e8f8d0 55%,#b8e06a)"></div>${sun(1350, 80)}${clouds()}
    <div class="b-barn"></div><div class="b-fence"></div>${flowerField(6)}`,
  jungle: () => `<div class="b-sky" style="background:linear-gradient(#8fd44f,#5cab3a)"></div>
    <div class="b-leaf" style="left:-40px;top:-30px;transform:rotate(-20deg) scale(1.4)"></div>
    <div class="b-leaf" style="right:-60px;top:-20px;transform:rotate(160deg) scale(1.6);left:auto"></div>
    <div class="b-leaf" style="left:600px;top:-60px;transform:scale(1.2) rotate(90deg)"></div>
    ${hills('#4d9930', '#3e8026')}${flowerField(5)}`,
  snow: () => `<div class="b-sky" style="background:linear-gradient(#a8d8f0,#e8f6ff 60%,#f4fbff)"></div>${clouds()}
    ${Array.from({ length: 16 }, (_, i) => `<div class="b-snow" style="left:${(i * 197 + 30) % 1580}px;animation-delay:${i * 0.35}s;animation-duration:${3 + (i % 4)}s"></div>`).join('')}
    ${hills('#f8fdff', '#e3f2fb')}`,
  garden: () => `<div class="b-sky" style="background:linear-gradient(#a8e6ff,#e8fbe8 55%,#8ed96a)"></div>${sun(120, 80)}${clouds()}
    ${hills('#8ed96a', '#6fc251')}${flowerField(20)}${tree(1400, 1.1)}
    ${Array.from({ length: 4 }, (_, i) => `<div class="b-bfly" style="left:${300 + i * 320}px;top:${180 + (i % 2) * 120}px;animation-delay:${i * 0.8}s"></div>`).join('')}`,
  masjid: () => `<div class="b-sky" style="background:linear-gradient(#3b2e63,#c96a5e 62%,#f2a35e)"></div>${stars(10)}${moon(1380, 70)}
    <div class="b-masjid"><i class="dome"></i><i class="min l"></i><i class="min r"></i><i class="base"></i></div>
    <div class="b-lant" style="left:160px"></div><div class="b-lant" style="left:1360px"></div>
    <div class="b-lant" style="left:420px;animation-delay:-2s"></div><div class="b-lant" style="left:1100px;animation-delay:-3.4s"></div>`,
  party: () => `<div class="b-sky" style="background:linear-gradient(#5a3d8f,#8a5bbf 60%,#c06bc0)"></div>${stars(8)}
    <div class="b-bunt"></div><div class="b-disco"></div>
    ${Array.from({ length: 6 }, (_, i) => `<div class="b-balloon" style="left:${80 + i * 270}px;bottom:60px;background:${['#ff5c8a', '#ffd43b', '#4cd964', '#2fb8ff', '#9775fa', '#ff9f1c'][i]};animation-delay:${i * 0.5}s"></div>`).join('')}`,
  stage: () => `<div class="b-sky" style="background:linear-gradient(#2b1b3d,#4a2d63)"></div>
    <div class="b-curt l"></div><div class="b-curt r"></div><div class="b-stagefloor"></div>
    <div class="b-spot" style="left:22%"></div><div class="b-spot" style="left:72%;animation-delay:-2.5s"></div>`,
};

// ---------------- props ----------------
const P = {
  bush: (x, y = FLOOR - 130) => `<div class="p-bush" style="left:${x}px;top:${y}px"></div>`,
  umbrella: (x, y) => `<div class="p-umbr" style="left:${x}px;top:${y}px">☂️</div>`,
  plate: (x, y) => `<div class="p-plate" style="left:${x}px;top:${y}px">🍽️</div>`,
  bubble: (x, y, text) => `<div class="p-bubble" style="left:${x}px;top:${y}px">${text}</div>`,
  heart: (x, y, d = 0) => `<div class="p-heart" style="left:${x}px;top:${y}px;animation-delay:${d}s">❤️</div>`,
  spark: (x, y, d = 0) => `<div class="p-spark" style="left:${x}px;top:${y}px;animation-delay:${d}s">✨</div>`,
  crescent: (x, y) => `<div class="p-cresc" style="left:${x}px;top:${y}px">🌙</div>`,
  lantern: (x, y) => `<div class="p-lant2" style="left:${x}px;top:${y}px">🏮</div>`,
  flowerp: (x, y, e = '🌸') => `<div class="p-flower" style="left:${x}px;top:${y}px">${e}</div>`,
  book: (x, y) => `<div class="p-book" style="left:${x}px;top:${y}px">📖</div>`,
  drop: (x, y) => `<div class="p-drop" style="left:${x}px;top:${y}px">💧</div>`,
  mat: (x, y) => `<div class="p-mat" style="left:${x}px;top:${y}px"></div>`,
  date: (x, y) => `<div class="p-prop" style="left:${x}px;top:${y}px;font-size:60px">🌴</div>`,
  sweets: (x, y) => `<div class="p-prop" style="left:${x}px;top:${y}px;font-size:64px">🍬</div>`,
  toy: (x, y) => `<div class="p-prop" style="left:${x}px;top:${y}px;font-size:60px">🧸</div>`,
  rainbow: (x, y) => `<div class="p-rainbow" style="left:${x}px;top:${y}px">🌈</div>`,
  park: (x, y, text) => `<div class="p-bubble big" style="left:${x}px;top:${y}px">${text}</div>`,
  note: (x, y, d = 0) => `<div class="p-note" style="left:${x}px;top:${y}px;animation-delay:${d}s">🎵</div>`,
  star: (x, y, d = 0) => `<div class="p-spark" style="left:${x}px;top:${y}px;animation-delay:${d}s">⭐</div>`,
  sweat: (x, y) => `<div class="p-prop" style="left:${x}px;top:${y}px;font-size:40px">💦</div>`,
  zzz: (x, y) => `<div class="p-prop b-zzz" style="left:${x}px;top:${y}px;font-size:56px">💤</div>`,
  tear: (x, y) => `<div class="p-prop" style="left:${x}px;top:${y}px;font-size:44px">💧</div>`,
  excl: (x, y) => `<div class="p-prop" style="left:${x}px;top:${y}px;font-size:56px">❗</div>`,
  crown: (x, y) => `<div class="p-prop" style="left:${x}px;top:${y}px;font-size:70px">👑</div>`,
  throne: (x, y) => `<div class="p-throne" style="left:${x}px;top:${y}px">🪑</div>`,
  mono: (x, y) => `<div class="p-prop" style="left:${x}px;top:${y}px;font-size:44px">🧐</div>`,
  rocket: (x, y) => `<div class="p-prop" style="left:${x}px;top:${y}px;font-size:110px">🚀</div>`,
  ball: (x, y) => `<div class="p-prop" style="left:${x}px;top:${y}px;font-size:140px">⚽</div>`,
  para: (x, y) => `<div class="p-prop" style="left:${x}px;top:${y}px;font-size:110px">🪂</div>`,
  puddle: (x, y) => `<div class="p-puddle" style="left:${x}px;top:${y}px"></div>`,
  spotlight: () => `<div class="p-spotlight"></div>`,
  splat: (x, y, c) => `<div class="p-splat" style="left:${x}px;top:${y}px;background:${c}"></div>`,
  smoke: (x, y) => `<div class="p-smoke" style="left:${x}px;top:${y}px"></div>`,
  bookstand: (x, y) => `<div class="p-prop" style="left:${x}px;top:${y}px;font-size:96px">🕋</div>`,
};

// ---------------- gag library ----------------
// Each gag(env) adds its comedy to env.tl. env = { tl, item, kids, props,
// W, H, FLOOR, playSfx, sample, word, spawnKid, addProp }
function addProp(env, html, cls = '') {
  const d = document.createElement('div');
  d.className = 'sc-prop ' + cls;
  d.innerHTML = html;
  env.layers.props.appendChild(d);
  return d.firstElementChild;
}
const fx = (env, html) => {
  const d = document.createElement('div');
  d.innerHTML = html;
  const el = d.firstElementChild;
  env.layers.fx.appendChild(el);
  return el;
};
const dust = (env, x, y) => {
  const el = fx(env, `<div class="f-dust" style="left:${x}px;top:${y}px"></div>`);
  env.tl.to(el, { scale: 2.4, opacity: 0, duration: 0.5, ease: 'power1.out', onComplete: () => el.remove() });
};
const popStars = (env, x, y, n = 3) => {
  for (let i = 0; i < n; i++) {
    const el = fx(env, `<div class="f-star" style="left:${x}px;top:${y}px">⭐</div>`);
    env.tl.to(el, {
      x: rnd(-90, 90), y: rnd(-110, -30), rotation: rnd(-160, 160), opacity: 0,
      duration: 0.7, delay: i * 0.05, onComplete: () => el.remove(),
    });
  }
};
const hearts = (env, x, y, n = 3) => {
  for (let i = 0; i < n; i++) {
    const el = fx(env, `<div class="f-heart" style="left:${x}px;top:${y}px">❤️</div>`);
    env.tl.to(el, { y: '-=110', scale: 1.3, opacity: 0, duration: 1, delay: i * 0.22, onComplete: () => el.remove() });
  }
};
const noteFly = (env, x, y) => {
  const el = fx(env, `<div class="f-note" style="left:${x}px;top:${y}px">🎵</div>`);
  env.tl.to(el, { y: '-=140', x: `+=${rnd(-70, 70)}`, opacity: 0, duration: 1.1, onComplete: () => el.remove() });
};
const shake = (env, el, n = 3) =>
  env.tl.to(el, { rotation: '+=8', duration: 0.08, yoyo: true, repeat: n * 2 - 1 });

const KIDX = [480, 800, 1120];

const GAGS = {
  // item gets chomped away, then a proud burp
  munch(env) {
    const { tl, item, kids } = env;
    const k = kids[0];
    // apple held right at the kid's mouth so each crunch visibly shrinks it
    gsap.set(item, { x: 560, y: FLOOR - 380, scale: 1.25 });
    gsap.set(k.el, { x: 430, y: FLOOR - 260 });
    gsap.set(k.arms[0], { rotation: -55 }); gsap.set(k.arms[1], { rotation: -40 });
    tl.call(() => k.pose('idle'), null, 0)
      .to(item, { scale: 0.74, duration: 0.16, ease: 'power3.in', onComplete: () => env.playSfx('crunch') }, 1.0)
      .to(k.head, { rotation: 12, duration: 0.15 }, '<')
      .to(item, { scale: 0.48, duration: 0.16, ease: 'power3.in', onComplete: () => env.playSfx('crunch') }, '+=0.5')
      .to(k.head, { rotation: -10, duration: 0.15 }, '<')
      .to(item, { scale: 0.18, rotation: 20, duration: 0.18, ease: 'power3.in', onComplete: () => env.playSfx('chomp') }, '+=0.5')
      .to(item, { opacity: 0, duration: 0.1 }, '+=0.05')
      .to(k.el, { scaleY: 1.7, scaleX: 1.54, duration: 0.18 }, '+=0.3')
      .call(() => env.playSfx('burp'))
      .to(k.el, { scaleY: 1.6, scaleX: 1.6, duration: 0.25, ease: 'bounce.out' })
      .add(() => popStars(env, 430, FLOOR - 500), '<')
      .call(() => k.pose('laugh'), null, '+=0.1')
      .to({}, { duration: 1.4 });
  },

  // item inflates until it squishes a kid against the "glass"
  giant(env) {
    const { tl, item, kids } = env;
    const k = kids[0];
    gsap.set(item, { x: 800, y: 430, scale: 0.5 });
    gsap.set(k.el, { x: 1250, y: FLOOR - 260 });
    tl.call(() => k.pose('idle'), null, 0)
      .to(item, { scale: 1.1, duration: 0.8, ease: 'sine.inOut', onComplete: () => env.playSfx('slideUp') }, 0.6)
      .to(item, { scale: 2.2, duration: 0.9, ease: 'sine.inOut' }, '+=0.2')
      .add(() => env.playSfx('whoosh'))
      .to(item, { scale: 3.6, duration: 0.5, ease: 'power4.in' }, '+=0.15')
      .to(k.el, { x: 1440, scaleX: 0.88, scaleY: 1.76, duration: 0.3, ease: 'power3.out' }, '<')
      .add(() => env.playSfx('boing'))
      .to(k.head, { scaleY: 0.8, duration: 0.2 }, '<')
      .to(k.el, { rotation: '+=4', duration: 0.1, yoyo: true, repeat: 5 })
      .to(item, { scale: 0.7, y: 380, duration: 0.4, ease: 'power2.in' }, '+=0.4')
      .add(() => env.playSfx('pop'))
      .to(k.el, { x: 1250, scaleX: 1.6, scaleY: 1.6, rotation: 0, duration: 0.45, ease: 'bounce.out' }, '<')
      .to(k.head, { scaleY: 1, duration: 0.3 }, '<')
      .call(() => k.pose('gasp'), null, '+=0.1')
      .to({}, { duration: 1.0 });
  },

  // it rains items; a kid hides under an umbrella which flips inside-out
  rain(env) {
    const { tl, item, kids } = env;
    const k = kids[0];
    gsap.set(item, { opacity: 0 });
    gsap.set(k.el, { x: 760, y: FLOOR - 260 });
    const um = addProp(env, P.umbrella(690, FLOOR - 420));
    tl.call(() => k.pose('gasp'), null, 0.1).call(() => k.pose('idle'), null, 0.8);
    for (let i = 0; i < 9; i++) {
      const drop = fx(env, `<div class="f-item">${artHtml(env.word.emoji)}</div>`);
      gsap.set(drop, { x: 150 + i * 150 + rnd(-40, 40), y: -140, fontSize: 90 });
      tl.to(drop, { y: FLOOR - 40 + rnd(0, 40), rotation: rnd(-120, 120), duration: 0.7, ease: 'power1.in' }, 0.5 + i * 0.22)
        .to(drop, { scaleY: 0.5, duration: 0.1, onStart: () => env.playSfx('plop' === 'plop' ? 'pop' : 'plop') }, '<75%')
        .call(() => env.sample('plop'), null, '<');
    }
    tl.to(um, { rotation: -30, x: '+=30', duration: 0.18, ease: 'power2.in' }, '+=0.5')
      .add(() => env.playSfx('boing'))
      .to(um, { rotation: 0, x: '-=30', scaleY: -0.7, duration: 0.25, ease: 'bounce.out' })
      .call(() => k.pose('gasp'), null, '<')
      .to(um, { scaleY: 1, duration: 0.3 }, '+=0.7')
      .to({}, { duration: 0.8 });
  },

  // kid rides the item across, second kid dragged behind on a rope
  ride(env) {
    const { tl, item, kids } = env;
    const [k1, k2] = kids;
    gsap.set(item, { x: -320, y: FLOOR - 180, scale: 1.4 });
    gsap.set(k1.el, { x: -320, y: FLOOR - 420 });
    if (k2) gsap.set(k2.el, { x: -480, y: FLOOR - 300, rotation: -70 });
    tl.to([item, k1.el], { x: 1900, duration: 2.6, ease: 'power1.inOut' }, 0.4)
      .to(item, { y: '-=40', duration: 0.3, yoyo: true, repeat: 8, ease: 'sine.inOut' }, 0.4)
      .to(k1.el, { y: '-=50', duration: 0.3, yoyo: true, repeat: 8, ease: 'sine.inOut' }, 0.4)
      .call(() => k1.pose('cheer'), null, 0.4)
      .call(() => { env.playSfx('whoosh'); env.playSfx('giggle'); }, null, 0.5);
    if (k2) tl.to(k2.el, { x: 1750, duration: 2.6, ease: 'power1.inOut' }, 0.55)
      .to(k2.el, { rotation: -50, duration: 0.2, yoyo: true, repeat: 10 }, 0.55);
    // swing back and park centre-stage, kids still riding
    tl.to([item, k1.el], { x: 700, duration: 1.4, ease: 'power1.out' }, '+=0.15')
      .to(item, { y: FLOOR - 180, duration: 0.5, ease: 'bounce.out' }, '<')
      .to(k1.el, { y: FLOOR - 420, duration: 0.5, ease: 'bounce.out' }, '<');
    if (k2) tl.to(k2.el, { x: 460, rotation: -40, duration: 1.4, ease: 'power1.out' }, '<');
    // end with both riders back on their feet, upright and visible
    tl.to(k1.el, { x: 560, y: FLOOR - 260, rotation: 0, duration: 0.5, ease: 'bounce.out' }, '+=0.25');
    if (k2) tl.to(k2.el, { x: 1010, y: FLOOR - 260, rotation: 0, duration: 0.5, ease: 'bounce.out' }, '<');
    tl.call(() => kids.forEach((k) => k.pose('laugh')), null, '+=0.15')
      .to({}, { duration: 1.0 });
  },

  // item chases kids L->R, then they chase it back
  chase(env) {
    const { tl, item, kids } = env;
    gsap.set(item, { x: -200, y: FLOOR - 220, scale: 0.9 });
    kids.forEach((k, i) => gsap.set(k.el, { x: 300 + i * 220, y: FLOOR - 260 }));
    tl.call(() => kids.forEach((k) => k.pose('run')), null, 0.15)
      .to(item, { x: 1900, duration: 1.8, ease: 'power1.in' }, 0.15)
      .to(kids.map((k) => k.el), { x: '+=1500', duration: 1.8, ease: 'power1.in' }, 0.15)
      .call(() => { env.playSfx('whoosh'); env.playSfx('giggle'); }, null, 0.3);
    // turnaround: item trembles, flees, kids chase
    tl.to(item, { x: 1750, rotation: -12, duration: 0.3 }, '+=0.2')
      .call(() => env.playSfx('boing'))
      .to(kids.map((k) => k.el), { x: -400, duration: 1.4, ease: 'power1.in' }, '+=0.35')
      .to(item, { x: -350, duration: 1.4, ease: 'power1.in' }, '<')
      .call(() => env.playSfx('giggle'), null, '<+0.4')
      // swing back: kids chase the item back on stage and corner it
      .to(item, { x: 620, y: FLOOR - 260, rotation: 0, duration: 1.1, ease: 'power1.out' }, '+=0.1')
      .to(kids.map((k) => k.el), { x: (i) => 420 + i * 560, duration: 1.1, ease: 'power1.out' }, '<')
      .call(() => kids.forEach((k) => k.pose('laugh')), null, '<+0.9')
      .call(() => env.playSfx('giggle'), null, '<')
      .to({}, { duration: 0.9 });
  },

  // item lands on a kid's head; kid struts off proudly
  hat(env) {
    const { tl, item, kids } = env;
    const k = kids[0];
    gsap.set(item, { x: 800, y: -160, scale: 0.85, rotation: -15 });
    gsap.set(k.el, { x: 800, y: FLOOR - 260 });
    tl.call(() => k.pose('idle'), null, 0)
      .to(item, { y: FLOOR - 560, rotation: 8, duration: 0.55, ease: 'bounce.out', onComplete: () => env.playSfx('bonk' === 'bonk' ? 'pop' : 'bonk') }, 0.7)
      .call(() => env.sample('bonk'), null, '<')
      .call(() => k.pose('gasp'), null, '<')
      .to(k.el, { scaleY: 1.44, duration: 0.1, yoyo: true, repeat: 1 }, '<')
      .to(item, { rotation: 0, y: '-=12', duration: 0.4 }, '+=0.5')
      .call(() => k.pose('strut'), null, '<')
      .to(k.el, { x: 800 + 520, duration: 1.6, ease: 'none' }, '<')
      .to(item, { x: '+=520', duration: 1.6, ease: 'none' }, '<')
      .call(() => env.playSfx('giggle'), null, '<+0.5')
      .to({}, { duration: 0.9 });
  },

  // item blasts off with a kid hanging on for dear life
  launch(env) {
    const { tl, item, kids } = env;
    const k = kids[0], watcher = kids[1];
    gsap.set(item, { x: 800, y: FLOOR - 260, scale: 1.3 });
    gsap.set(k.el, { x: 640, y: FLOOR - 260 });
    if (watcher) gsap.set(watcher.el, { x: 1080, y: FLOOR - 260 });
    tl.call(() => k.pose('idle'), null, 0)
      .call(() => watcher && watcher.pose('wave'), null, 0)
      .to(item, { y: '+=16', duration: 0.12, yoyo: true, repeat: 5, onStart: () => env.playSfx('vroom') }, 0.7)
      .to(k.el, { x: 700, duration: 0.5, ease: 'power2.out' }, 0.4)
      .call(() => k.pose('cheer'), null, '<')
      .to(item, { y: -700, rotation: 0, duration: 1.0, ease: 'power3.in' }, '+=0.4')
      .to(k.el, { y: -620, x: 780, rotation: -14, duration: 1.0, ease: 'power3.in' }, '<')
      .call(() => { env.sample('blast'); env.playSfx('whoosh'); }, null, '<')
      .call(() => watcher && watcher.pose('gasp'), null, '<')
      .add(() => { for (let i = 0; i < 4; i++) dust(env, 740 + i * 40, FLOOR - 60); }, '<')
      .to({}, { duration: 1.4 });
  },

  // item hides behind a bush, pops out, kid gasps
  peekaboo(env) {
    const { tl, item, kids } = env;
    const k = kids[0];
    gsap.set(item, { x: 950, y: FLOOR - 240, scale: 0.9 });
    gsap.set(k.el, { x: 500, y: FLOOR - 260 });
    const bush = addProp(env, P.bush(880, FLOOR - 170));
    tl.call(() => k.pose('idle'), null, 0)
      .to(item, { x: 950, scale: 0.02, duration: 0.35, ease: 'power2.in' }, 0.8)
      .call(() => env.playSfx('pop'), null, '<')
      .to(k.head, { rotation: 14, duration: 0.4, yoyo: true, repeat: 3 }, '+=0.3')
      .to(item, { scale: 1.15, y: FLOOR - 330, duration: 0.3, ease: 'back.out(3)' }, '+=0.3')
      .call(() => { env.playSfx('pop'); env.playSfx('giggle'); }, null, '<')
      .call(() => k.pose('gasp'), null, '<')
      .to(item, { scale: 0.9, y: FLOOR - 240, duration: 0.3, ease: 'bounce.out' }, '+=0.2')
      .to({}, { duration: 1.4 });
  },

  // disco: item + kids dance under the mirror ball
  dance(env) {
    const { tl, item, kids } = env;
    gsap.set(item, { x: 800, y: FLOOR - 300, scale: 1.1 });
    kids.forEach((k, i) => gsap.set(k.el, { x: 480 + i * 640, y: FLOOR - 260 }));
    addProp(env, P.spotlight());
    tl.to(item, { rotation: -12, y: '-=50', duration: 0.4, yoyo: true, repeat: 9, ease: 'sine.inOut' }, 0.3)
      .add(kids.map((k, i) => gsap.delayedCall(0.15 * i, () => k.pose('laugh'))), 0.3)
      .call(() => env.playSfx('fanfare'), null, 0.4)
      .to({}, { duration: 4.6 });
  },

  // a colour splat floods the stage and tints everything
  paint(env) {
    const { tl, item, kids } = env;
    const c = env.word.color || '#ff5c8a';
    const k = kids[0];
    gsap.set(item, { x: 800, y: 340, scale: 0.9 });
    gsap.set(k.el, { x: 380, y: FLOOR - 260 });
    const splat = addProp(env, P.splat(680, 300, c));
    tl.call(() => k.pose('idle'), null, 0)
      .to(item, { rotation: 90, y: '+=140', duration: 0.5, ease: 'power2.in', onComplete: () => env.playSfx('whoosh') }, 0.7)
      .to(splat, { scale: 14, duration: 0.45, ease: 'power3.out', onStart: () => { env.sample('splash'); env.playSfx('splat'); } }, '+=0.05')
      .to(env.layers.bg, { filter: `saturate(1.4) hue-rotate(0deg)`, duration: 0.3 }, '<')
      .to(splat, { scale: 60, duration: 0.4, ease: 'power2.out' }, '+=0.15')
      .to(k.el, { x: 330, rotation: -10, duration: 0.3, ease: 'power2.out' }, '<')
      .call(() => k.pose('gasp'), null, '<+0.15')
      .to(splat, { scale: 1.6, duration: 0.7, ease: 'elastic.out(1,0.4)', onStart: () => env.playSfx('boing') }, '+=0.7')
      .to(k.el, { rotation: 0, duration: 0.4 }, '<')
      .call(() => k.pose('laugh'), null, '+=0.2')
      .to({}, { duration: 1.0 });
  },

  // ah... ah... CHOO — item rockets off and ricochets
  sneeze(env) {
    const { tl, item, kids } = env;
    const k = kids[0];
    gsap.set(item, { x: 800, y: FLOOR - 240, scale: 1 });
    gsap.set(k.el, { x: 560, y: FLOOR - 260 });
    tl.call(() => k.pose('idle'), null, 0)
      .to(k.head, { rotation: -14, duration: 0.4, ease: 'power2.in' }, 0.8)
      .to(k.head, { rotation: -22, duration: 0.4, ease: 'power2.in' }, '+=0.5')
      .call(() => env.playSfx('slideUp'))
      .to(k.head, { rotation: 16, duration: 0.12, onStart: () => env.playSfx('achoo') }, '+=0.35')
      .to(item, { x: 1500, y: 160, rotation: 300, duration: 0.4, ease: 'power4.out' }, '<')
      .to(item, { x: 200, y: 200, rotation: 660, duration: 0.35, ease: 'power2.out' }, '+=0.15')
      .to(item, { x: 800, y: FLOOR - 260, rotation: 720, duration: 0.4, ease: 'bounce.out' }, '+=0.1')
      .call(() => env.playSfx('crash'), null, '<')
      .add(() => popStars(env, 800, FLOOR - 320, 4), '<')
      .call(() => k.pose('gasp'), null, '<')
      .to({}, { duration: 1.2 });
  },

  // wobbly tower of items collapses onto a kid
  stack(env) {
    const { tl, item, kids } = env;
    const k = kids[0];
    gsap.set(k.el, { x: 1120, y: FLOOR - 260 });
    gsap.set(item, { opacity: 0 });
    const tower = [];
    for (let i = 0; i < 3; i++) {
      const t = fx(env, `<div class="f-item">${artHtml(env.word.emoji)}</div>`);
      gsap.set(t, { x: 620, y: FLOOR - 140 - i * 150, fontSize: 130 });
      tower.push(t);
    }
    tl.call(() => k.pose('idle'), null, 0)
      .to(tower, { rotation: '+=6', duration: 0.4, yoyo: true, repeat: 4, ease: 'sine.inOut' }, 0.8)
      .call(() => env.playSfx('slideUp'), null, 1.2)
      .to(tower[2], { x: 900, y: FLOOR - 90, rotation: 200, duration: 0.5, ease: 'power2.in' }, '+=0.2')
      .to(tower[1], { x: 400, y: FLOOR - 80, rotation: -180, duration: 0.5, ease: 'power2.in' }, '<0.08')
      .to(tower[0], { x: 1040, y: FLOOR - 240, rotation: 140, duration: 0.45, ease: 'power2.in' }, '<0.08')
      .to(k.el, { scaleY: 0.96, scaleX: 2.08, duration: 0.2, ease: 'power3.out', onStart: () => { env.playSfx('crash'); env.sample('crash'); } }, '<0.15')
      .add(() => popStars(env, 1120, FLOOR - 380, 5), '<')
      .to(k.el, { scaleY: 1.6, scaleX: 1.6, duration: 0.5, ease: 'elastic.out(1,0.4)' }, '+=0.6')
      .call(() => k.pose('laugh'), null, '+=0.1')
      .to({}, { duration: 0.9 });
  },

  // item inflates like a balloon and floats a kid away
  balloon(env) {
    const { tl, item, kids } = env;
    const k = kids[0];
    gsap.set(item, { x: 800, y: 300, scale: 0.5 });
    gsap.set(k.el, { x: 800, y: FLOOR - 260 });
    tl.call(() => k.pose('idle'), null, 0)
      .to(item, { scale: 1.3, duration: 1.2, ease: 'elastic.out(1,0.5)', onComplete: () => env.playSfx('slideUp') }, 0.6)
      .call(() => k.pose('handsUp'), null, '+=0.2')
      .to(k.el, { y: '-=280', duration: 2.2, ease: 'sine.inOut' }, '+=0.5')
      .to(item, { y: '-=220', x: '+=60', duration: 2.2, ease: 'sine.inOut' }, '<')
      .to(k.head, { rotation: 10, duration: 0.6, yoyo: true, repeat: 3 }, '<')
      .call(() => env.playSfx('giggle'), null, '<+0.6')
      // come back down for a tidy, fully on-stage ending
      .to(k.el, { y: FLOOR - 260, duration: 0.9, ease: 'bounce.out' }, '+=0.7')
      .to(item, { x: 800, y: FLOOR - 360, scale: 0.8, duration: 0.9, ease: 'power2.out' }, '<')
      .call(() => k.pose('laugh'), null, '+=0.1')
      .to({}, { duration: 0.8 });
  },

  // caped kid flies in carrying the item
  hero(env) {
    const { tl, item, kids } = env;
    const k = kids[0];
    k.setProp('cape');
    gsap.set(item, { x: -300, y: 200, scale: 0.9 });
    gsap.set(k.el, { x: -300, y: 120, rotation: 70 });
    tl.call(() => k.pose('cheer'), null, 0)
      .to([k.el, item], { x: '+=1250', y: '+=120', duration: 1.4, ease: 'power2.out' }, 0.4)
      .call(() => env.playSfx('whoosh'), null, 0.5)
      .to(k.el, { rotation: 0, y: FLOOR - 260, duration: 0.5, ease: 'bounce.out' }, '+=0.3')
      .to(item, { y: FLOOR - 300, duration: 0.5, ease: 'bounce.out' }, '<')
      .call(() => env.playSfx('fanfare'), null, '<')
      .add(() => popStars(env, 950, FLOOR - 500), '<')
      .call(() => k.pose('strut'), null, '+=0.2')
      .to({}, { duration: 1.4 });
  },

  // feelings pack: giant face; kids copy the emotion
  face(env) {
    const { tl, item, kids, word } = env;
    const mood = word.mood || 'happy';
    gsap.set(item, { x: 800, y: 300, scale: 2.4 });
    kids.forEach((k, i) => gsap.set(k.el, { x: 480 + i * 640, y: FLOOR - 260 }));
    tl.to(item, { scale: 2.7, duration: 0.5, ease: 'back.out(2)' }, 0.3)
      .call(() => env.playSfx('pop'), null, 0.3);
    const react = {
      happy: (k) => { k.pose('cheer'); env.playSfx('giggle'); },
      sad: (k) => { k.reset(); gsap.to(k.el, { y: '+=20', duration: 0.5 }); gsap.to(k.head, { rotation: -12, duration: 0.5 }); env.tl.add(() => { const t = fx(env, `<div class="f-note" style="left:${gsap.getProperty(k.el, 'x') + 60}px;top:${FLOOR - 420}px">💧</div>`); gsap.to(t, { y: '+=140', opacity: 0, duration: 1, repeat: 3 }); }, '+=0.1'); },
      silly: (k) => k.pose('laugh'),
      sleepy: (k) => { k.pose('sit'); env.tl.add(() => { const z = fx(env, `<div class="f-note" style="left:${gsap.getProperty(k.el, 'x') + 80}px;top:${FLOOR - 500}px">💤</div>`); gsap.to(z, { y: '-=90', x: '+=60', opacity: 0, duration: 1.6, repeat: 2 }); }, '+=0.3'); env.playSfx('snore'); },
      angry: (k) => { k.reset(); env.tl.to(k.el, { y: '-=30', duration: 0.16, yoyo: true, repeat: 7, ease: 'power1.inOut' }); },
      scared: (k) => { k.pose('gasp'); env.tl.to(k.el, { x: '+=40', duration: 0.08, yoyo: true, repeat: 9 }, '+=0.4'); },
      love: (k) => { k.pose('wave'); env.tl.add(() => hearts(env, gsap.getProperty(k.el, 'x') + 60, FLOOR - 430, 4), '+=0.2'); },
      cool: (k) => { k.setProp('shades'); k.pose('strut'); },
      yucky: (k) => { k.reset(); env.tl.to(k.head, { rotation: -20, duration: 0.3 }); env.tl.to(k.torso, { rotation: -8, duration: 0.3 }, '<'); },
      wow: (k) => { k.pose('gasp'); env.tl.add(() => popStars(env, gsap.getProperty(k.el, 'x') + 80, FLOOR - 460, 3), '+=0.4'); },
      hungry: (k) => { k.pose('idle'); env.tl.to(k.torso, { scaleY: 1.06, duration: 0.4, yoyo: true, repeat: 3 }); env.playSfx('gulp'); },
      shy: (k) => { k.reset(); gsap.set(k.el, { x: '-=120' }); env.tl.to(k.el, { x: '+=120', duration: 1.0, ease: 'sine.out' }, '+=0.4'); },
      roar: (k) => { k.pose('gasp'); env.playSfx('squeak' === 'squeak' ? 'pop' : 'pop'); env.tl.to(item, { scale: 3.0, duration: 0.15, yoyo: true, repeat: 1, onStart: () => env.playSfx('giggle') }, '+=0.2'); },
    }[mood] || ((k) => k.pose('cheer'));
    kids.forEach((k, i) => tl.add(() => react(k), 0.9 + i * 0.5));
    tl.to(item, { rotation: 8, duration: 0.6, yoyo: true, repeat: 5, ease: 'sine.inOut' }, 1.2)
      .to({}, { duration: 3.6 });
  },

  // kid juggles three copies of the item
  juggle(env) {
    const { tl, kids, word } = env;
    const k = kids[0];
    gsap.set(k.el, { x: 800, y: FLOOR - 260 });
    const balls = [0, 1, 2].map(() => {
      const b = fx(env, `<div class="f-item">${artHtml(word.emoji)}</div>`);
      gsap.set(b, { x: 800, y: FLOOR - 260, fontSize: 110 });
      return b;
    });
    tl.call(() => k.pose('idle'), null, 0);
    balls.forEach((b, i) => {
      tl.to(b, {
        duration: 1.2, repeat: 4, ease: 'none',
        motionPath: undefined,
        keyframes: [
          { x: 560, y: FLOOR - 500, duration: 0.4, ease: 'power2.out' },
          { x: 800, y: FLOOR - 200, duration: 0.4, ease: 'power2.in' },
          { x: 1040, y: FLOOR - 500, duration: 0.4, ease: 'power2.out' },
        ],
      }, 0.5 + i * 0.4);
    });
    tl.to(k.arms[0], { rotation: -40, duration: 0.3, yoyo: true, repeat: 10, ease: 'sine.inOut' }, 0.5)
      .to(k.arms[1], { rotation: 40, duration: 0.3, yoyo: true, repeat: 10, ease: 'sine.inOut' }, 0.65)
      .call(() => env.playSfx('pop'), null, 0.6)
      .call(() => env.playSfx('pop'), null, 2.2)
      .call(() => k.pose('gasp'), null, '+=4.6')
      .to(balls, { y: FLOOR - 60, duration: 0.4, ease: 'bounce.out', stagger: 0.1 }, '<')
      .to({}, { duration: 0.8 });
  },

  // kid slips on the item, slides off stage, crash stars
  slip(env) {
    const { tl, item, kids } = env;
    const k = kids[0];
    gsap.set(item, { x: 800, y: FLOOR - 90, scale: 0.9, rotation: 90 });
    gsap.set(k.el, { x: 200, y: FLOOR - 260 });
    tl.call(() => k.pose('run'), null, 0)
      .to(k.el, { x: 740, duration: 0.9, ease: 'none' }, 0.2)
      .call(() => env.playSfx('whoosh'), null, 1.0)
      .to(k.el, { rotation: -85, y: FLOOR - 300, duration: 0.25, ease: 'power2.out' }, 1.05)
      .to(k.el, { x: 1750, y: FLOOR - 260, rotation: -80, duration: 0.9, ease: 'power1.in' }, '+=0.1')
      .to(item, { x: '+=500', rotation: 450, duration: 0.9, ease: 'power1.in' }, '<')
      .call(() => { env.playSfx('boing'); env.sample('spring'); }, null, '<')
      .call(() => { env.playSfx('crash'); env.sample('crash'); }, null, '+=0.7')
      .add(() => popStars(env, 1500, FLOOR - 300, 5), '<')
      // slide back in and finish centre-stage, sitting upright with dizzy stars
      .to(k.el, { x: 900, y: FLOOR - 260, rotation: 0, duration: 0.8, ease: 'power2.out' }, '+=0.4')
      .call(() => k.pose('sit'), null, '+=0.15')
      .to(item, { x: 860, y: FLOOR - 260, rotation: 720, scale: 0.7, duration: 0.6, ease: 'bounce.out', onStart: () => env.playSfx('bonk') }, '<')
      .add(() => popStars(env, 900, FLOOR - 500, 5), '<')
      .add(() => popStars(env, 930, FLOOR - 520, 3), '+=0.45')
      .call(() => env.playSfx('giggle'), null, '+=0.3')
      .to({}, { duration: 1.0 });
  },

  // item cannonballs into water/mud, soaking the kids
  splash(env) {
    const { tl, item, kids } = env;
    gsap.set(item, { x: 800, y: -100, scale: 1.2, rotation: 20 });
    kids.forEach((k, i) => gsap.set(k.el, { x: 480 + i * 640, y: FLOOR - 260 }));
    const pud = addProp(env, P.puddle(680, FLOOR - 60));
    tl.call(() => kids[0].pose('idle'), null, 0)
      .to(item, { y: FLOOR - 200, rotation: 0, duration: 0.55, ease: 'power3.in' }, 0.7)
      .to(item, { scaleY: 0.3, y: FLOOR - 60, duration: 0.12, onStart: () => { env.sample('splash'); env.playSfx('splat'); } })
      .to(pud, { scale: 2.6, opacity: 0.9, duration: 0.4, ease: 'power2.out' }, '<')
      .add(() => {
        for (let i = 0; i < 6; i++) {
          const d = fx(env, `<div class="f-drop" style="left:${800 + rnd(-40, 40)}px;top:${FLOOR - 120}px">💧</div>`);
          gsap.to(d, { x: `+=${rnd(-400, 400)}`, y: `-=${rnd(60, 260)}`, duration: 0.7, ease: 'power2.out', onComplete: () => d.remove() });
        }
      }, '<')
      .to(kids.map((k) => k.el), { x: '+=60', duration: 0.2, yoyo: true, repeat: 1 }, '<')
      .call(() => kids[0].pose('gasp'), null, '<')
      .add(() => { if (kids[1]) kids[1].pose('gasp'); }, '<+0.15')
      .to(item, { scaleY: 1, y: FLOOR - 160, duration: 0.4, ease: 'bounce.out' }, '+=0.4')
      .call(() => kids[0].pose('laugh'), null, '+=0.3')
      .to({}, { duration: 1.0 });
  },

  // vehicle zooms through; kids' heads spin in the wake
  vroom(env) {
    const { tl, item, kids } = env;
    gsap.set(item, { x: -300, y: FLOOR - 200, scale: 1.3 });
    kids.forEach((k, i) => gsap.set(k.el, { x: 480 + i * 640, y: FLOOR - 260 }));
    tl.to(item, { x: 1900, duration: 1.1, ease: 'power2.in' }, 0.7)
      .call(() => { env.playSfx('vroom'); env.playSfx('whoosh'); }, null, 0.75)
      .add(() => { dust(env, 300, FLOOR - 40); dust(env, 700, FLOOR - 40); dust(env, 1100, FLOOR - 40); }, 1.0);
    kids.forEach((k, i) => {
      tl.to(k.head, { rotation: 540, duration: 0.7, ease: 'power2.out' }, 1.15 + i * 0.1)
        .to(k.el, { x: '+=70', duration: 0.25, ease: 'power2.out' }, '<')
        .add(() => env.playSfx('boing'), '<')
        .call(() => k.pose('gasp'), null, '<+0.4');
    });
    tl.to({}, { duration: 2.4 });
  },

  // kid plays the item like an instrument; notes fly
  music(env) {
    const { tl, item, kids } = env;
    const k = kids[0];
    gsap.set(item, { x: 800, y: FLOOR - 280, scale: 1.2 });
    gsap.set(k.el, { x: 580, y: FLOOR - 260 });
    tl.call(() => k.pose('idle'), null, 0)
      .to(k.el, { x: 660, duration: 0.4 }, 0.4);
    for (let i = 0; i < 5; i++) {
      tl.call(() => { noteFly(env, 800 + rnd(-60, 60), FLOOR - 420); env.playSfx(i % 2 ? 'ding' : 'scaleNote'); }, null, 1.1 + i * 0.45)
        .to(item, { scale: 1.28, duration: 0.12, yoyo: true, repeat: 1 }, 1.1 + i * 0.45)
        .to(k.arms[i % 2], { rotation: i % 2 ? 30 : -30, duration: 0.15, yoyo: true, repeat: 1 }, 1.1 + i * 0.45);
    }
    tl.call(() => k.pose('cheer'), null, '+=0.5')
      .to({}, { duration: 1.2 });
  },

  // ---------- gentle islam gags ----------
  creation(env) {
    const { tl, item, kids } = env;
    gsap.set(item, { opacity: 0 });
    kids.forEach((k, i) => gsap.set(k.el, { x: 480 + i * 640, y: FLOOR - 260 }));
    tl.call(() => kids.forEach((k) => k.pose('idle')), null, 0);
    const seq = ['☀️', '🌙', '⭐', '🌸', '🐦'];
    seq.forEach((e, i) => {
      const s = fx(env, `<div class="f-item soft">${e}</div>`);
      gsap.set(s, { x: 300 + i * 250, y: 180 + (i % 2) * 140, fontSize: 100, opacity: 0, scale: 0.3 });
      tl.to(s, { opacity: 1, scale: 1, duration: 0.7, ease: 'sine.out', onStart: () => env.playSfx('twinkle') }, 0.8 + i * 0.7);
    });
    tl.to(kids.map((k) => k.head), { rotation: -8, duration: 0.8, ease: 'sine.inOut' }, 1.2)
      .to(kids.map((k) => k.head), { rotation: 0, duration: 1.2 }, '+=1.5')
      .to({}, { duration: 1.2 });
  },
  bismillah(env) {
    const { tl, item, kids } = env;
    gsap.set(item, { x: 800, y: FLOOR - 320, scale: 0.9, opacity: 0 });
    kids.forEach((k, i) => gsap.set(k.el, { x: 520 + i * 560, y: FLOOR - 260 }));
    tl.call(() => kids.forEach((k) => k.pose('sit')), null, 0)
      .to(item, { opacity: 1, y: FLOOR - 360, duration: 0.6, ease: 'sine.out' }, 0.5);
    const bub = addProp(env, P.bubble(620, 180, 'Bismillah'));
    gsap.set(bub, { scale: 0 });
    tl.to(bub, { scale: 1, duration: 0.4, ease: 'back.out(2)', onStart: () => env.playSfx('twinkle') }, 1.3)
      .to(kids.map((k) => k.el), { y: '-=8', duration: 0.5, yoyo: true, repeat: 3, ease: 'sine.inOut' }, '+=0.4')
      .call(() => env.playSfx('gulp'), null, '+=0.6')
      .to(bub, { opacity: 0, duration: 0.5 }, '+=1.2')
      .to({}, { duration: 1.2 });
  },
  thanks(env) {
    const { tl, item, kids } = env;
    gsap.set(item, { x: 800, y: FLOOR - 300, scale: 1 });
    kids.forEach((k, i) => gsap.set(k.el, { x: 480 + i * 640, y: FLOOR - 260 }));
    tl.call(() => kids.forEach((k) => k.pose('idle')), null, 0)
      .to(kids.map((k) => k.head), { rotation: -9, duration: 0.8, ease: 'sine.inOut' }, 0.8)
      .add(() => { env.playSfx('twinkle'); hearts(env, 700, FLOOR - 500, 4); popStars(env, 800, 260, 3); }, 1.4)
      .to(item, { y: '-=20', duration: 0.8, yoyo: true, repeat: 2, ease: 'sine.inOut' }, 1.4)
      .to({}, { duration: 2.6 });
  },
  salam(env) {
    const { tl, kids } = env;
    const [a, b] = kids;
    gsap.set(a.el, { x: 500, y: FLOOR - 260 });
    if (b) gsap.set(b.el, { x: 1100, y: FLOOR - 260 });
    tl.call(() => a.pose('wave'), null, 0);
    if (b) tl.call(() => b.pose('wave'), null, 0.4)
      .to(a.el, { x: 660, duration: 0.8, ease: 'sine.inOut' }, 1.4)
      .to(b.el, { x: 940, duration: 0.8, ease: 'sine.inOut' }, '<')
      .to(a.el, { x: 700, duration: 0.3 }, '+=0.2')
      .to(b.el, { x: 900, duration: 0.3 }, '<')
      .add(() => { hearts(env, 800, FLOOR - 480, 3); env.playSfx('twinkle'); }, '<')
      .to({}, { duration: 2.0 });
    else tl.to({}, { duration: 4 });
  },
  masjid(env) {
    const { tl, kids } = env;
    kids.forEach((k, i) => gsap.set(k.el, { x: -200 - i * 180, y: FLOOR - 260 }));
    tl.call(() => kids.forEach((k) => k.pose('tiptoe')), null, 0.3)
      .to(kids.map((k) => k.el), { x: (i) => 620 + i * 260, duration: 2.6, ease: 'none', stagger: 0.25 }, 0.5)
      .to('.b-lant', { opacity: 1, duration: 0.8, stagger: 0.2, onStart: () => env.playSfx('twinkle') }, '+=0.2')
      .call(() => kids.forEach((k) => k.pose('idle')), null, '+=0.3')
      .to({}, { duration: 1.6 });
  },
  glow(env) {
    const { tl, kids, word } = env;
    kids.forEach((k, i) => gsap.set(k.el, { x: 540 + i * 520, y: FLOOR - 260 }));
    const book = addProp(env, P.book(740, FLOOR - 330));
    tl.call(() => kids.forEach((k) => k.pose('sit')), null, 0.3)
      .fromTo(book, { filter: 'drop-shadow(0 0 0px rgba(255,220,120,0))' },
        { filter: 'drop-shadow(0 0 42px rgba(255,220,120,0.95))', duration: 1.6, ease: 'sine.inOut', onStart: () => env.playSfx('twinkle') }, 0.9);
    for (let i = 0; i < 4; i++) {
      const s = fx(env, `<div class="f-item soft">⭐</div>`);
      gsap.set(s, { x: 760 + rnd(-60, 60), y: FLOOR - 420, fontSize: 40 });
      tl.to(s, { y: '-=160', x: `+=${rnd(-80, 80)}`, opacity: 0, duration: 1.8, ease: 'sine.out' }, 1.2 + i * 0.7);
    }
    tl.to({}, { duration: 2.0 });
  },
  dua(env) {
    const { tl, kids } = env;
    kids.forEach((k, i) => gsap.set(k.el, { x: 480 + i * 640, y: FLOOR - 260 }));
    tl.call(() => kids.forEach((k) => k.pose('handsUp')), null, 0.5)
      .to('.b-star', { scale: 1.5, duration: 0.8, yoyo: true, repeat: 3, stagger: 0.1, onStart: () => env.playSfx('twinkle') }, 1.4)
      .to('.b-moon', { filter: 'drop-shadow(0 0 60px rgba(255,235,170,0.9))', duration: 1.4 }, '<')
      .to({}, { duration: 2.4 });
  },
  wudu(env) {
    const { tl, item, kids } = env;
    const k = kids[0];
    gsap.set(item, { x: 800, y: 240, scale: 1, opacity: 0 });
    gsap.set(k.el, { x: 800, y: FLOOR - 260 });
    gsap.set(item, { scale: 0.7 });
    tl.call(() => k.pose('idle'), null, 0)
      .to(item, { opacity: 1, y: FLOOR - 300, duration: 0.5, ease: 'bounce.out' }, 0.4)
      .call(() => k.pose('handsUp'), null, 0.7);
    for (let i = 0; i < 7; i++) {
      const d = fx(env, `<div class="f-drop">💧</div>`);
      gsap.set(d, { x: 700 + rnd(-30, 30), y: FLOOR - 330, fontSize: 44 });
      tl.to(d, { x: 800 + rnd(-160, 60), y: FLOOR - 90 + rnd(-30, 10), duration: 0.75, ease: 'power1.in',
        onStart: () => env.sample('splash2'), onComplete: () => d.remove() }, 1.1 + i * 0.35);
    }
    tl.add(() => popStars(env, 800, FLOOR - 420, 4), '+=0.2')
      .call(() => env.playSfx('twinkle'), null, '<')
      .call(() => k.pose('wave'), null, '<')
      .to({}, { duration: 1.2 });
  },
  salah(env) {
    const { tl, kids } = env;
    kids.forEach((k, i) => gsap.set(k.el, { x: 560 + i * 480, y: FLOOR - 260 }));
    kids.forEach((k, i) => addProp(env, P.mat(545 + i * 480, FLOOR - 30)));
    tl.call(() => kids.forEach((k) => k.pose('sit')), null, 0.3)
      .call(() => kids.forEach((k) => k.pose('handsUp')), null, 0.9)
      .call(() => kids.forEach((k) => k.pose('sit')), null, 2.6)
      .to('.b-lant', { opacity: 1, scale: 1.06, duration: 1.0, yoyo: true, repeat: 3, stagger: 0.15, onStart: () => env.playSfx('twinkle') }, 1.8)
      .to({}, { duration: 2.6 });
  },
  ramadan(env) {
    const { tl, kids } = env;
    kids.forEach((k, i) => gsap.set(k.el, { x: 540 + i * 520, y: FLOOR - 260 }));
    const cres = addProp(env, P.crescent(720, 60));
    gsap.set(cres, { opacity: 0, y: 80, fontSize: 130 });
    tl.call(() => kids.forEach((k) => k.pose('sit')), null, 0.3)
      .to(cres, { opacity: 1, y: 0, duration: 1.6, ease: 'sine.out', onStart: () => env.playSfx('twinkle') }, 0.6)
      .to('.b-lant', { y: '+=14', duration: 1.2, yoyo: true, repeat: 3, ease: 'sine.inOut', stagger: 0.2 }, 0.8)
      .add(() => hearts(env, 800, FLOOR - 420, 3), '+=0.5')
      .to({}, { duration: 1.8 });
  },
  eid(env) {
    const { tl, kids } = env;
    kids.forEach((k, i) => gsap.set(k.el, { x: 480 + i * 640, y: FLOOR - 260 }));
    for (let i = 0; i < 5; i++) {
      const b = fx(env, `<div class="f-item soft">🎈</div>`);
      gsap.set(b, { x: 200 + i * 300, y: 900, fontSize: 80 });
      tl.to(b, { y: 120 + (i % 2) * 80, duration: 1.6, ease: 'sine.out' }, 0.4 + i * 0.15);
    }
    tl.call(() => kids.forEach((k) => k.pose('cheer')), null, 0.8)
      .call(() => env.playSfx('fanfare'), null, 0.9)
      .add(() => hearts(env, 700, FLOOR - 460, 4), 1.4)
      .add(() => { const s = fx(env, `<div class="f-item soft" style="font-size:80px">🍬</div>`); gsap.set(s, { x: 760, y: FLOOR - 200 }); }, 1.6)
      .to({}, { duration: 2.4 });
  },
  share(env) {
    const { tl, kids } = env;
    const [a, b] = kids;
    gsap.set(a.el, { x: 500, y: FLOOR - 260 });
    const toy = fx(env, `<div class="f-item" style="font-size:80px">🧸</div>`);
    gsap.set(toy, { x: 560, y: FLOOR - 320 });
    tl.call(() => a.pose('idle'), null, 0);
    if (b) {
      gsap.set(b.el, { x: 1040, y: FLOOR - 260 });
      tl.call(() => b.pose('idle'), null, 0.2)
        .to(a.el, { x: 660, duration: 0.7, ease: 'sine.inOut' }, 0.9)
        .to(toy, { x: 980, y: FLOOR - 340, duration: 0.8, ease: 'power1.inOut', onStart: () => env.playSfx('twinkle') }, '+=0.2')
        .add(() => { b.pose('cheer'); hearts(env, 800, FLOOR - 480, 3); }, '<+0.6')
        .to({}, { duration: 1.8 });
    } else tl.to({}, { duration: 4 });
  },
  garden(env) {
    const { tl, kids } = env;
    kids.forEach((k, i) => gsap.set(k.el, { x: 480 + i * 640, y: FLOOR - 260 }));
    tl.call(() => kids.forEach((k) => k.pose('idle')), null, 0);
    const blooms = ['🌷', '🌸', '🌼', '🌻'];
    blooms.forEach((e, i) => {
      const f = fx(env, `<div class="f-item soft">${e}</div>`);
      gsap.set(f, { x: 280 + i * 340, y: FLOOR - 120, fontSize: 90, scale: 0.1 });
      tl.to(f, { scale: 1, duration: 0.8, ease: 'elastic.out(1,0.5)', onStart: () => env.playSfx('twinkle') }, 0.7 + i * 0.5);
    });
    const rb = addProp(env, P.rainbow(560, 60));
    gsap.set(rb, { opacity: 0, fontSize: 200 });
    tl.to(rb, { opacity: 1, duration: 1.4, ease: 'sine.inOut' }, '+=0.4')
      .to({}, { duration: 1.6 });
  },
  inshallah(env) {
    const { tl, kids } = env;
    const k = kids[0];
    gsap.set(k.el, { x: 700, y: FLOOR - 260 });
    const bub = addProp(env, P.park(760, 140, '🌳 🛝 ☀️'));
    gsap.set(bub, { scale: 0 });
    tl.call(() => k.pose('idle'), null, 0)
      .to(bub, { scale: 1, duration: 0.6, ease: 'back.out(1.8)', onStart: () => env.playSfx('twinkle') }, 1.0)
      .to('.b-sun', { scale: 1.15, duration: 1.2, yoyo: true, repeat: 1 }, '<')
      .call(() => k.pose('wave'), null, '+=0.8')
      .to({}, { duration: 1.6 });
  },
  mashallah(env) {
    const { tl, kids } = env;
    kids.forEach((k, i) => gsap.set(k.el, { x: 480 + i * 640, y: FLOOR - 260 }));
    const f = fx(env, `<div class="f-item soft">🌸</div>`);
    gsap.set(f, { x: 800, y: FLOOR - 220, fontSize: 160, scale: 0.1 });
    tl.call(() => kids.forEach((k) => k.pose('idle')), null, 0)
      .to(f, { scale: 1.2, duration: 1.4, ease: 'elastic.out(1,0.45)', onStart: () => env.playSfx('twinkle') }, 0.8)
      .add(() => popStars(env, 800, FLOOR - 400, 5), '<+0.8')
      .call(() => kids.forEach((k) => k.pose('gasp')), null, '<')
      .to({}, { duration: 1.8 });
  },

  // ---------- family persona gags ----------
  boss(env) {
    const { tl, kids } = env;
    const boss = kids[0], sub = kids[1];
    gsap.set(boss.el, { x: 800, y: FLOOR - 260 });
    addProp(env, P.throne(700, FLOOR - 330));
    const crown = addProp(env, P.crown(748, FLOOR - 760));
    if (sub) gsap.set(sub.el, { x: 1150, y: FLOOR - 260 });
    tl.call(() => boss.pose('sit'), null, 0.3)
      .to(crown, { y: FLOOR - 480, duration: 0.5, ease: 'bounce.out', onStart: () => env.playSfx('ding') }, 0.8)
      .add(() => { if (sub) { gsap.to(sub.el, { scaleY: 0.82, y: '+=40', duration: 0.5 }); env.playSfx('giggle'); } }, 1.4)
      .add(() => hearts(env, 800, FLOOR - 520, 2), '+=0.3')
      .call(() => boss.pose('wave'), null, '+=0.3')
      .to({}, { duration: 1.4 });
  },
  wildcard(env) {
    const { tl, kids } = env;
    const k = kids[0];
    gsap.set(k.el, { x: 200, y: FLOOR - 260 });
    tl.call(() => k.pose('cheer'), null, 0)
      .to(k.el, { x: 1300, y: FLOOR - 560, rotation: 30, duration: 0.7, ease: 'power2.out' }, 0.3)
      .call(() => env.playSfx('boing'), null, '<')
      .to(k.el, { x: 200, y: FLOOR - 420, rotation: -25, duration: 0.55, ease: 'power2.inOut' }, '+=0.05')
      .call(() => env.playSfx('boing'), null, '<+0.4')
      .to(k.el, { x: 800, y: FLOOR - 260, rotation: 0, duration: 0.5, ease: 'bounce.out' }, '+=0.05')
      .call(() => { env.playSfx('giggle'); popStars(env, 800, FLOOR - 480, 3); }, null, '<')
      .call(() => k.pose('laugh'), null, '+=0.3')
      .to({}, { duration: 1.2 });
  },
  nawab(env) {
    const { tl, kids } = env;
    const k = kids[0];
    gsap.set(k.el, { x: 300, y: FLOOR - 260 });
    const mono = fx(env, `<div class="f-item" style="font-size:70px">🧐</div>`);
    gsap.set(mono, { x: 330, y: FLOOR - 480 });
    tl.call(() => k.pose('strut'), null, 0.2)
      .to([k.el, mono], { x: '+=900', duration: 2.6, ease: 'none' }, 0.4)
      .call(() => env.playSfx('ding'), null, 0.8)
      .call(() => popStars(env, 900, FLOOR - 560, 3), 1.4)
      .call(() => k.pose('wave'), null, '+=0.2')
      .to({}, { duration: 1.4 });
  },
  diva(env) {
    const { tl, kids } = env;
    const k = kids[0];
    gsap.set(k.el, { x: 800, y: FLOOR - 260 });
    addProp(env, P.spotlight());
    tl.call(() => k.pose('wave'), null, 0.2)
      .to(k.el, { y: '-=30', duration: 0.4, ease: 'power2.out' }, 1.0)
      .add(() => env.playSfx('gasp' === 'gasp' ? 'slideUp' : 'slideUp'), null, 1.0)
      .call(() => k.pose('faint'), null, '+=0.3')
      .call(() => env.playSfx('boing'), null, '<+0.4')
      .add(() => popStars(env, 800, FLOOR - 500, 3), '<')
      .call(() => k.pose('laugh'), null, '+=1.0')
      .to(k.el, { rotation: 0, y: FLOOR - 260, duration: 0.5, ease: 'bounce.out' }, '<')
      .to({}, { duration: 1.0 });
  },
  princess(env) {
    const { tl, kids } = env;
    const k = kids[0];
    k.setProp('crown');
    gsap.set(k.el, { x: 800, y: FLOOR - 260 });
    tl.to(k.el, { rotation: 360, duration: 1.1, ease: 'sine.inOut' }, 0.5)
      .to(k.el, { y: '-=30', duration: 0.55, yoyo: true, repeat: 1, ease: 'sine.inOut' }, '<')
      .add(() => { env.playSfx('twinkle'); popStars(env, 800, FLOOR - 480, 6); }, 0.6)
      .add(() => hearts(env, 760, FLOOR - 520, 3), '+=0.6')
      .call(() => k.pose('wave'), null, '+=0.4')
      .to({}, { duration: 1.6 });
  },
};

// ---------------- engine ----------------
// playScene(stageEl, { word, kids, ctx }) -> { tl, kids, destroy() }
// kids = packs.json kids array. word.kid forces that kid to star.
export function playScene(stageEl, { word, kids: allKids, playSfx }) {
  stageEl.innerHTML = `<div class="sc-bg"></div><div class="sc-props"></div><div class="sc-actors"></div><div class="sc-fx"></div>`;
  const layers = {
    bg: stageEl.querySelector('.sc-bg'),
    props: stageEl.querySelector('.sc-props'),
    actors: stageEl.querySelector('.sc-actors'),
    fx: stageEl.querySelector('.sc-fx'),
  };
  layers.bg.innerHTML = (BG[word.bg] || BG.meadow)();
  layers.bg.style.opacity = 0;
  gsap.to(layers.bg, { opacity: 1, duration: 0.4 });

  // star kid first when the word demands one
  let defs;
  if (word.kid) {
    const star = allKids.find((k) => k.id === word.kid);
    const others = allKids.filter((k) => k.id !== word.kid).sort(() => Math.random() - 0.5);
    defs = [star, others[0]];
  } else {
    defs = [...allKids].sort(() => Math.random() - 0.5).slice(0, 2);
  }
  const kids = defs.map((d) => {
    const k = makeKid(d);
    layers.actors.appendChild(k.el);
    gsap.set(k.el, { x: -9999, scale: 1.6, transformOrigin: '50% 100%' });
    return k;
  });

  const item = document.createElement('div');
  item.className = 'sc-item';
  item.innerHTML = artHtml(word.emoji);
  layers.actors.appendChild(item);
  // default resting spot centre-right on the floor; gags override
  gsap.set(item, { x: STAGE_W * 0.68, y: FLOOR, transformOrigin: '50% 100%' });

  const tl = gsap.timeline();
  const env = {
    tl, item, kids, layers, word,
    W: STAGE_W, H: STAGE_H, FLOOR,
    playSfx, sample: playSample,
  };
  (GAGS[word.gag] || GAGS.dance)(env);

  return {
    tl, kids, item,
    destroy() {
      tl.kill();
      kids.forEach((k) => k.destroy());
    },
  };
}
