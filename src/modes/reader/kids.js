import { gsap } from 'gsap';
import { kidBodySvg, kidHeadSvg, PIVOT } from './kidArt.js';

// ---------- the kids (paper-doll rig: photo head + flat vector body) ----------
// Logical box: 160x260. Neck joint at (80, 86); feet on the floor at y=252.
// .rk is positioned/scaled by the caller (set --s or transform).
export const KID_W = 160, KID_H = 260, NECK_Y = 86;

const SKIN = '#e8b48a';

// ---------- sprite mode ----------
// One sheet per kid: public/reader/sprites/<kid>-sheet.png, a 3x3 grid:
//   row1: idle, run-a, run-b   row2: cheer, faint, wave   row3: carry, sit, laugh
// At load the sheet is sliced on a canvas and each cell trimmed of transparent
// margins, so the model's grid doesn't need to be pixel-perfect. Falls back to
// the vector paper-doll when no sheet exists. sprites.json beside the sheet can
// override per-pose neck points later: { poses: { idle: { neck:[x,y] } } }.
const SHEET_ORDER = ['idle', 'run-a', 'run-b', 'cheer', 'faint', 'wave', 'carry', 'sit', 'laugh'];
const spriteCache = new Map(); // kidId -> null | { frames: {pose: {img,neck}} }
const sheetCache = new Map();   // url -> Promise<null | sheetData> (processed once per url)
// superstar costumes: extra sheets auto-detected at reader/sprites/<kid>-<costume>-sheet.png
const COSTUMES = {
  ezdan: ['mario', 'hulk', 'sonic'],
  zohaan: ['pikachu', 'batman'],
  ahad: ['spidey', 'simba'],
  ayat: ['elsa', 'rapunzel'],
  ayzal: ['bluey', 'minion', 'elmo'],
};

function keyWhiteBg(c) {
  const g = c.getContext('2d', { willReadFrequently: true });
  const sw = c.width, sh = c.height;
  const img = g.getImageData(0, 0, sw, sh);
  const d = img.data;
  const cornerOpaque = d[3] > 200 && d[0] > 225 && d[1] > 225 && d[2] > 225;
  if (!cornerOpaque) return; // already transparent or a coloured backdrop — leave it
  const isWhite = (i) => d[i] > 228 && d[i + 1] > 228 && d[i + 2] > 228 && d[i + 3] > 40;
  const seen = new Uint8Array(sw * sh);
  const stack = [];
  for (let x = 0; x < sw; x++) { stack.push(x, (sh - 1) * sw + x); }
  for (let y = 0; y < sh; y++) { stack.push(y * sw, y * sw + sw - 1); }
  while (stack.length) {
    const idx = stack.pop();
    if (seen[idx]) continue;
    seen[idx] = 1;
    const i = idx * 4;
    if (!isWhite(i)) continue;
    d[i + 3] = 0;
    const x = idx % sw, y = (idx / sw) | 0;
    if (x > 0) stack.push(idx - 1);
    if (x < sw - 1) stack.push(idx + 1);
    if (y > 0) stack.push(idx - sw);
    if (y < sh - 1) stack.push(idx + sw);
  }
  g.putImageData(img, 0, 0);
}

function trimCell(src, sx, sy, sw, sh) {
  if (sw < 2 || sh < 2) return null;
  const c = document.createElement('canvas');
  c.width = sw; c.height = sh;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(src, sx, sy, sw, sh, 0, 0, sw, sh);
  keyWhiteBg(c);
  const d = g.getImageData(0, 0, sw, sh).data;
  let x0 = sw, x1 = 0, y0 = sh, y1 = 0, found = false;
  for (let y = 0; y < sh; y += 2) {
    for (let x = 0; x < sw; x += 2) {
      if (d[(y * sw + x) * 4 + 3] > 24) {
        found = true;
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
  }
  if (!found) return null;
  const pad = 6;
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
  x1 = Math.min(sw - 1, x1 + pad); y1 = Math.min(sh - 1, y1 + pad);
  let w = x1 - x0 + 1, h = y1 - y0 + 1;
  // memory cap: frames never render larger than ~560px on any screen —
  // the raw sheets are 3-4x that, so this cuts sprite RAM roughly 4-6x
  const scale = Math.min(1, 560 / Math.max(w, h));
  const out = document.createElement('canvas');
  out.width = Math.max(2, Math.round(w * scale));
  out.height = Math.max(2, Math.round(h * scale));
  const og = out.getContext('2d');
  og.imageSmoothingQuality = 'high';
  og.drawImage(c, x0, y0, w, h, 0, 0, out.width, out.height);
  return out;
}

function loadSheet(url) {
  if (sheetCache.has(url)) return sheetCache.get(url);
  const promise = new Promise((resolve) => {
    const probe = new Image();
    const timeout = setTimeout(() => { probe.src = ''; resolve(null); }, 8000);
    const finish = (v) => { clearTimeout(timeout); resolve(v); };
    probe.onload = () => {
      const frames = {};
      const W = probe.naturalWidth, H = probe.naturalHeight;
      if (W < 100 || H < 100) { finish(null); return; } // placeholder/corrupt — not a sheet
      // blob segmentation: poses are separated by transparent gaps, so each is
      // a connected region. scan at half res for speed + small-gap bridging,
      // merge nearby boxes (floating hands/doodads belong to their pose)
      const scan = document.createElement('canvas');
      const DS = 2, dw = Math.ceil(W / DS), dh = Math.ceil(H / DS);
      scan.width = dw; scan.height = dh; // half-size scan: 4x less memory churn
      const sg = scan.getContext('2d', { willReadFrequently: true });
      sg.drawImage(probe, 0, 0, dw, dh);
      const data = sg.getImageData(0, 0, dw, dh).data;
      const mask = new Uint8Array(dw * dh);
      for (let y = 0; y < dh; y++) {
        for (let x = 0; x < dw; x++) {
          mask[y * dw + x] = data[(y * dw + x) * 4 + 3] > 24 ? 1 : 0;
        }
      }
      // connected components, 4-connectivity
      const comp = new Int32Array(dw * dh).fill(-1);
      const boxes = [];
      const stack = [];
      for (let i = 0; i < dw * dh; i++) {
        if (!mask[i] || comp[i] >= 0) continue;
        const id = boxes.length;
        let x0 = dw, x1 = 0, y0 = dh, y1 = 0, area = 0;
        stack.push(i);
        comp[i] = id;
        while (stack.length) {
          const c = stack.pop();
          const cx = c % dw, cy = (c / dw) | 0;
          area++;
          if (cx < x0) x0 = cx; if (cx > x1) x1 = cx;
          if (cy < y0) y0 = cy; if (cy > y1) y1 = cy;
          const nb = [c - 1, c + 1, c - dw, c + dw];
          for (const n of nb) {
            if (n < 0 || n >= dw * dh || comp[n] >= 0 || !mask[n]) continue;
            if ((n % dw === 0 && c % dw === dw - 1) || (c % dw === 0 && n % dw === dw - 1)) continue;
            comp[n] = id;
            stack.push(n);
          }
        }
        boxes.push({ x0: x0 * DS, y0: y0 * DS, x1: (x1 + 1) * DS, y1: (y1 + 1) * DS, area });
      }
      // merge boxes that overlap when inflated (a floating hand near its body)
      const inflated = (b, pad) => ({ x0: b.x0 - pad, y0: b.y0 - pad, x1: b.x1 + pad, y1: b.y1 + pad });
      const overlap = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
      let merged = true;
      const pad = Math.round(W * 0.02);
      while (merged) {
        merged = false;
        for (let i = 0; i < boxes.length && !merged; i++) {
          for (let j = i + 1; j < boxes.length && !merged; j++) {
            if (overlap(inflated(boxes[i], pad), inflated(boxes[j], pad))) {
              const a = boxes[i], b = boxes[j];
              a.x0 = Math.min(a.x0, b.x0); a.y0 = Math.min(a.y0, b.y0);
              a.x1 = Math.max(a.x1, b.x1); a.y1 = Math.max(a.y1, b.y1);
              a.area += b.area;
              boxes.splice(j, 1);
              merged = true;
            }
          }
        }
      }
      // keep the 9 biggest, sort reading order (rows then columns)
      boxes.sort((a, b) => b.area - a.area);
      const nine = boxes.slice(0, 9);
      nine.sort((a, b) => {
        const rowA = Math.round((a.y0 + a.y1) / 2 / (H / 3));
        const rowB = Math.round((b.y0 + b.y1) / 2 / (H / 3));
        if (rowA !== rowB) return rowA - rowB;
        return (a.x0 + a.x1) - (b.x0 + b.x1);
      });
      if (nine.length === 9) {
        nine.forEach((b, i) => {
          const cell = trimCell(probe, Math.max(0, b.x0 - 4), Math.max(0, b.y0 - 4),
            Math.min(W, b.x1 + 4) - Math.max(0, b.x0 - 4), Math.min(H, b.y1 + 4) - Math.max(0, b.y0 - 4));
          if (cell) frames[SHEET_ORDER[i]] = { img: cell, neck: null };
        });
      } else {
        // fallback: rigid thirds if segmentation fails
        const cw = Math.floor(W / 3), ch = Math.floor(H / 3);
        SHEET_ORDER.forEach((pose, i) => {
          const cell = trimCell(probe, (i % 3) * cw, Math.floor(i / 3) * ch, cw, ch);
          if (cell) frames[pose] = { img: cell, neck: null };
        });
      }
      const cellH = H / 3; // uniform scale reference either way
      probe.src = ''; // release the decoded sheet bitmap — only frames are kept
      scan.width = scan.height = 1;
      finish(frames.idle ? { frames, cellW: W / 3, cellH } : null);
    };
    probe.onerror = () => finish(null);
    probe.src = url;
  });
  sheetCache.set(url, promise);
  return promise;
}

// probe the base sheet plus every costume sheet that exists, then pick one at
// random — kids appear in different costumes across visits. the pick is cached
// per kid so makeKid can stay synchronous; each mode entry re-picks.
const prefKey = (id) => 'costume-' + id;
export function costumePref(id) { try { return localStorage.getItem(prefKey(id)); } catch { return null; } }

function applyPrefOrRandom(def, sheets) {
  const keys = Object.keys(sheets);
  if (!keys.length) return null;
  const pref = costumePref(def.id);
  const pick = (pref && sheets[pref]) ? pref : keys[Math.floor(Math.random() * keys.length)];
  return { sheets, pick };
}

export function spriteCachePeek(id) { return spriteCache.get(id); }
// the sheets a kid actually has (base first, then costumes that exist)
export function listCostumes(def) {
  const entry = spriteCache.get(def.id);
  return entry ? entry.avail.slice() : [];
}
export function currentCostume(def) {
  const entry = spriteCache.get(def.id);
  return entry ? entry.pick : null;
}
// picker API: choose + persist; pass null to clear back to random
export function setCostume(def, key) {
  const entry = spriteCache.get(def.id);
  if (!entry || !entry.avail.includes(key)) return Promise.resolve(false);
  entry.pick = key;
  try { localStorage.setItem(prefKey(def.id), key); } catch {}
  return ensureCostume(def, key).then((d) => !!d);
}
// session-only override (superstars pack matching); does not persist
export function favorCostume(def, key) {
  const entry = spriteCache.get(def.id);
  if (!entry) return;
  const pick = (key && entry.avail.includes(key)) ? key : (() => {
    const costumesOnly = entry.avail.filter((k) => k !== 'base');
    return costumesOnly.length ? costumesOnly[Math.floor(Math.random() * costumesOnly.length)] : null;
  })();
  if (!pick) return;
  entry.pick = pick;
  ensureCostume(def, pick); // process in background — scenes starting seconds later use it
}

const SHEET_V = '?v=2'; // bump to bust stale caches (phones cached 1x1 placeholders)
const probeCache = new Map(); // url -> Promise<bool> existence only
function probeSheet(url) {
  if (probeCache.has(url)) return probeCache.get(url);
  // HEAD-only existence probe: Image-based probes download the entire file,
  // which defeats lazy loading (every costume got fetched at mode entry).
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 6000);
  const pr = fetch(url, { method: 'HEAD', signal: ctrl.signal })
    .then((r) => {
      clearTimeout(timer);
      // tiny files are 1x1 placeholders — treat as missing so they stay inert
      const len = +(r.headers.get('content-length') || 0);
      return r.ok && len > 500;
    })
    .catch(() => { clearTimeout(timer); return false; });
  probeCache.set(url, pr);
  return pr;
}
const sheetPath = (def, key, ext) => (key === 'base'
  ? `reader/sprites/${def.id}-sheet.${ext}`
  : `reader/sprites/${def.id}-${key}-sheet.${ext}`) + SHEET_V;
const sheetUrlCache = new Map();
// webp first (much smaller); png fallback so freshly-dropped art works pre-optimization
function sheetUrl(def, key) {
  const ck = def.id + ':' + key;
  if (sheetUrlCache.has(ck)) return Promise.resolve(sheetUrlCache.get(ck));
  const pr = probeSheet(sheetPath(def, key, 'webp')).then((ok) =>
    ok ? sheetPath(def, key, 'webp') : sheetPath(def, key, 'png'));
  sheetUrlCache.set(ck, pr);
  return pr;
}

// process a costume into memory on demand (picker selection, superstar scenes)
export function ensureCostume(def, key) {
  const entry = spriteCache.get(def.id);
  if (!entry || !entry.avail.includes(key)) return Promise.resolve(null);
  if (entry.sheets[key]) return Promise.resolve(entry.sheets[key]);
  return sheetUrl(def, key).then((url) => loadSheet(url)).then((data) => {
    if (data) entry.sheets[key] = data;
    return data;
  });
}

export function loadSprites(def) {
  const keys = ['base'].concat(COSTUMES[def.id] || []);
  const exists = (k) => probeSheet(sheetPath(def, k, 'webp'))
    .then((w) => w || probeSheet(sheetPath(def, k, 'png')));
  return Promise.all(keys.map(exists)).then((oks) => {
    const avail = keys.filter((k, i) => oks[i]);
    const pref = costumePref(def.id);
    const pick = (pref && avail.includes(pref)) ? pref
      : avail.length ? avail[Math.floor(Math.random() * avail.length)] : null;
    const entry = { sheets: {}, avail, pick };
    spriteCache.set(def.id, entry);
    if (!pick) return entry;
    return ensureCostume(def, pick).then(() => entry);
  });
}

export function makeKid(def) {
  const el = document.createElement('div');
  el.className = 'rk rk-' + def.id;
  el.dataset.kid = def.id;
  el.style.setProperty('--kc', def.color);
  el.style.setProperty('--skin', SKIN);
  const headFile = Object.prototype.hasOwnProperty.call(def, 'file') ? def.file : def.head;
  el.innerHTML = `<div class="rk-in">` + kidBodySvg(def.id) + `
    <div class="rk-head">${headFile
      ? `<img src="reader/heads/${headFile}" alt="${def.name}" draggable="false">`
      : kidHeadSvg(def.id)}<div class="rk-prop"></div></div></div>`;
  const spEntry = spriteCache.get(def.id);
  const sp = spEntry && spEntry.sheets
    ? (spEntry.sheets[spEntry.pick] || spEntry.sheets[Object.keys(spEntry.sheets)[0]])
    : spEntry;
  let spriteCv = null, spriteG = null, spriteBox = null;
  if (sp && sp.frames.idle) {
    el.querySelector('.rk-body').style.display = 'none';
    spriteCv = document.createElement('canvas');
    spriteCv.className = 'rk-sprite';
    spriteCv.width = 320; spriteCv.height = 520;
    spriteG = spriteCv.getContext('2d');
    el.querySelector('.rk-in').insertBefore(spriteCv, el.querySelector('.rk-head'));
  }
  const k = {
    el, def,
    inner: el.querySelector('.rk-in'),
    head: el.querySelector('.rk-head'),
    torso: el.querySelector('.rk-torso'),
    prop: el.querySelector('.rk-prop'),
    shadow: el.querySelector('.rk-shadow'),
    tail: el.querySelector('.rk-tail'),
    arms: [el.querySelector('.rk-armL'), el.querySelector('.rk-armR')],
    legs: [el.querySelector('.rk-legL'), el.querySelector('.rk-legR')],
    _pose: null,
  };
  const parts = () => [k.el, k.inner, k.head, k.torso, k.prop, k.shadow, k.tail, ...k.arms, ...k.legs];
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
  let place = () => {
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

  // ---- sprite mode: draw a pose frame into the canvas, fit by height ----
  // canvas is 2x the 160x260 rig box; frames are bottom-aligned, centred.
  const drawFrame = (pose) => {
    if (!spriteG) return;
    const fr = sp.frames[pose] || sp.frames.idle;
    if (!fr) return;
    const iw = fr.img.width, ih = fr.img.height;
    const scale = 460 / sp.cellH; // same sheet cell height -> same kid size in every frame
    const w = iw * scale, h = ih * scale;
    const ox = (320 - w) / 2, oy = 520 - h;
    spriteG.clearRect(0, 0, 320, 520);
    spriteG.drawImage(fr.img, ox, oy, w, h);
    spriteBox = { ox, oy, w, h }; // canvas units (2x rig units)
    placeSpriteHead();
  };
  // photo head over the sprite's cartoon head. Defaults are guesses until real
  // sheets land — sprites.json per-pose neck overrides come after art passes.
  const placeSpriteHead = () => {
    if (!spriteBox) return;
    const neckF = [0.5, 0.30]; // fraction of the drawn sprite box (x, y-from-top)
    const cx = (spriteBox.ox + spriteBox.w * neckF[0]) / 2; // rig units
    const ny = (spriteBox.oy + spriteBox.h * neckF[1]) / 2;
    const hw = (spriteBox.w / 2) * 0.62 * zoom;
    const ar = img && img.naturalWidth ? (img.naturalWidth / (img.naturalHeight || 1)) : 1;
    const hh = hw / (ar || 0.85);
    k.head.style.width = hw + 'px';
    k.head.style.height = hh + 'px';
    k.head.style.left = (cx - hw * neck[0]) + 'px';
    k.head.style.top = (ny + 4 - hh * neck[1]) + 'px';
  };
  if (spriteG) {
    k.head.style.display = 'none'; // the sheet art already has the face in-costume
    drawFrame('idle');
    let lastX = 0, facingInit = false;
    const faceTick = () => {
      const x = +gsap.getProperty(k.el, 'x') || 0;
      if (!facingInit) { lastX = x; facingInit = true; return; }
      const dx = x - lastX;
      if (Math.abs(dx) > 1.2) {
        gsap.set(k.inner, { scaleX: dx < 0 ? -1 : 1, transformOrigin: '50% 50%' });
        lastX = x;
      }
    };
    gsap.ticker.add(faceTick);
    k._faceTick = faceTick;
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

  // sprite-mode poses: swap frames, drive liveliness with whole-body motion
  const spritePose = (name, t, bob) => {
    const frame = { idle: 'idle', run: 'run-a', cheer: 'cheer', laugh: 'laugh', wave: 'wave',
      carry: 'carry', sit: 'sit', faint: 'faint', gasp: 'idle', handsUp: 'carry', tiptoe: 'run-a', strut: 'run-a' }[name] || 'idle';
    drawFrame(frame);
    switch (name) {
      case 'run': {
        let flip = false;
        t.to({}, { duration: 0.13, repeat: -1, onRepeat: () => { flip = !flip; drawFrame(flip ? 'run-b' : 'run-a'); } }, 0);
        bob(9, { duration: 0.13, yoyo: true, repeat: -1, ease: 'sine.inOut' });
        t.to(k.head, { rotation: -5, duration: 0.2 }, 0);
        break;
      }
      case 'cheer':
        bob(38, { duration: 0.3, ease: 'power2.out', yoyo: true, repeat: -1, repeatDelay: 0.12 }, 0.1);
        break;
      case 'laugh':
        t.to(k.el, { rotation: 4, duration: 0.12, yoyo: true, repeat: -1, ease: 'sine.inOut', transformOrigin: '50% 95%' }, 0);
        bob(8, { duration: 0.12, yoyo: true, repeat: -1, ease: 'sine.inOut' });
        break;
      case 'wave': case 'carry': case 'handsUp':
        bob(4, { duration: 0.5, yoyo: true, repeat: -1, ease: 'sine.inOut' });
        break;
      case 'strut': case 'tiptoe': {
        let flip = false;
        t.to({}, { duration: 0.3, repeat: -1, onRepeat: () => { flip = !flip; drawFrame(flip ? 'run-b' : 'run-a'); } }, 0);
        bob(10, { duration: 0.3, yoyo: true, repeat: -1, ease: 'sine.inOut' });
        break;
      }
      case 'gasp': {
        t.to(k.inner, { y: '-=22', duration: 0.15, ease: 'power2.out' })
         .to(k.head, { scale: 1.25, duration: 0.15, transformOrigin: '50% 80%' }, 0)
         .to(k.inner, { y: '+=22', duration: 0.25, ease: 'bounce.out' })
         .to(k.head, { scale: 1, duration: 0.25 }, '<');
        break;
      }
      case 'faint':
        break; // the frame says it all
      default: // idle, sit
        bob(5, { duration: 0.55, ease: 'sine.inOut', yoyo: true, repeat: -1 });
        t.to(k.head, { rotation: 3.5, duration: 0.9, ease: 'sine.inOut', yoyo: true, repeat: -1 }, 0);
        break;
    }
  };

  // pose(name, dur) — starts a looping or one-shot pose timeline
  k.pose = (name, opt = {}) => {
    k.reset();
    const t = gsap.timeline();
    k._pose = t;
    // bob(): move the kid AND counter-move the shadow so it never hops
    const bob = (dy, vars, pos = 0) => {
      t.to(k.inner, { y: `-=${dy}`, ...vars }, pos);
      if (k.shadow) t.to(k.shadow, { y: `+=${dy}`, ...vars }, pos);
      return t;
    };
    if (spriteG) { spritePose(name, t, bob); return t; }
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
         .to(k.inner, { y: '+=46', duration: 0.3, ease: 'power2.out' }, 0)
         .to(k.shadow, { y: '-=46', duration: 0.3, ease: 'power2.out' }, 0)
         .to(k.head, { rotation: 3, duration: 0.9, yoyo: true, repeat: -1, ease: 'sine.inOut' }, 0);
        break;
      }
      case 'gasp': {
        t.to(k.inner, { y: '-=22', duration: 0.15, ease: 'power2.out' })
         .to(k.head, { rotation: -8, scale: 1.25, duration: 0.15, transformOrigin: '50% 80%' }, '<')
         .to(k.inner, { y: '+=22', duration: 0.25, ease: 'bounce.out' })
         .to(k.head, { rotation: 0, scale: 1, duration: 0.25 }, '<');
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
  k.destroy = () => { if (k._faceTick) gsap.ticker.remove(k._faceTick); k.reset(); el.remove(); };
  return k;
}
