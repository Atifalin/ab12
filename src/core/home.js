import { settings, modeEnabled } from './settings.js';
import { audio, playSfx } from './audio.js';
import { say } from './voice.js';
import { show, activeMode } from './screens.js';
import { isTouch } from './util.js';
import { holdToActivate, toast, sparkleBurst, confettiBurst } from './effects.js';
import { openSettings } from './settingsPanel.js';
import { setArt, artHtml } from './art.js';

// ---------- home ----------
export const CATEGORIES = [
  { id: 'learn', emoji: '🔤', title: 'Learn' },
  { id: 'think', emoji: '🧩', title: 'Think' },
  { id: 'play', emoji: '🎉', title: 'Play' },
  { id: 'family', emoji: '💛', title: 'Family' },
  { id: 'reader', emoji: '📚', title: 'Reader' },
  { id: 'playrooms', emoji: '🛝', title: 'Play Rooms' },
];

let allModes = [];
let currentCat = null; // category id while its mode-card view is open, else null

const visibleModes = () => allModes.filter(modeEnabled);
const catModes = (id) => allModes.filter((m) => m.category === id && modeEnabled(m));

function openMode(b, m) {
  b.blur(); // keep Enter from re-triggering the card on a physical keyboard
  audio();
  playSfx('fanfare');
  show(m.id);
  if (!isTouch && document.documentElement.requestFullscreen)
    document.documentElement.requestFullscreen().catch(() => {});
}

function modeCard(m) {
  const b = document.createElement('button');
  b.className = 'mode-card ' + m.id;
  b.dataset.mode = m.id;
  if (m.color) b.style.background = m.color;
  const big = document.createElement('div');
  big.className = 'big';
  if (m.cardHtml) big.innerHTML = m.cardHtml;
  else setArt(big, m.emoji);
  const label = document.createElement('div');
  label.className = 'label';
  label.textContent = m.title;
  b.append(big, label);
  b.addEventListener('click', () => openMode(b, m));
  return b;
}

function catCard(c, count) {
  const b = document.createElement('button');
  b.className = 'mode-card cat-card cat-' + c.id;
  b.dataset.cat = c.id;
  // a single-mode category adopts that mode's title + custom card art
  const solo = catModes(c.id);
  const big = document.createElement('div');
  big.className = 'big';
  if (solo.length === 1 && solo[0].cardHtml) big.innerHTML = solo[0].cardHtml;
  else setArt(big, c.emoji);
  const label = document.createElement('div');
  label.className = 'label';
  label.textContent = solo.length === 1 ? solo[0].title : c.title;
  b.append(big, label);
  b.addEventListener('click', () => {
    const ms = catModes(c.id);
    b.blur();
    audio();
    playSfx('pop');
    if (ms.length === 1) { openMode(b, ms[0]); return; }
    currentCat = c.id;
    renderHome();
  });
  return b;
}

export function renderHome() {
  const view = document.getElementById('home-view');
  view.innerHTML = '';
  view.className = 'home-view';
  const menu = document.createElement('div');
  menu.className = 'menu';
  if (settings.showAll) {
    currentCat = null;
    view.classList.add('flat');
    for (const m of visibleModes()) menu.appendChild(modeCard(m));
  } else if (currentCat) {
    view.classList.add('cat-open');
    const back = document.createElement('button');
    back.className = 'cat-back';
    back.setAttribute('aria-label', 'Back');
    back.textContent = '◀';
    back.addEventListener('click', () => { playSfx('pop'); currentCat = null; renderHome(); });
    view.appendChild(back);
    for (const m of catModes(currentCat)) menu.appendChild(modeCard(m));
  } else {
    for (const c of CATEGORIES) {
      if (catModes(c.id).length) menu.appendChild(catCard(c));
    }
  }
  view.appendChild(menu);
}

export function initHome(modes) {
  allModes = modes;
  const homeEl = document.getElementById('home');
  // upgrade static home sky decorations to interactive poppable SVG toys!
  document.querySelectorAll('#home .clouds span').forEach((sp) => {
    setArt(sp, sp.textContent);
    sp.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      audio();
      const r = sp.getBoundingClientRect();
      sparkleBurst(r.left + r.width / 2, r.top + r.height / 2, 6);
      confettiBurst(homeEl, r.left + r.width / 2, r.top + r.height / 2);
      playSfx('pop');
      sp.classList.add('popped');
      setTimeout(() => sp.classList.remove('popped'), 1400);
    });
  });
  // interactive AB12 title letters: tap A, B, 1, 2 to bounce & speak!
  const titleClips = [
    { text: 'ay!', clip: 'letter_A' },
    { text: 'bee!', clip: 'letter_B' },
    { text: 'One!', clip: 'num_1' },
    { text: 'Two!', clip: 'num_2' },
  ];
  document.querySelectorAll('#home .title span').forEach((sp, i) => {
    sp.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      audio();
      sp.classList.remove('pop-letter');
      void sp.offsetWidth;
      sp.classList.add('pop-letter');
      const r = sp.getBoundingClientRect();
      sparkleBurst(r.left + r.width / 2, r.top + r.height / 2, 6);
      playSfx('scaleNote');
      if (titleClips[i]) say(titleClips[i].text, { clip: titleClips[i].clip });
    });
  });
  const gear = document.getElementById('settings-btn');
  const hbtn = document.getElementById('home-btn');
  if (gear) {
    const svgRing = gear.querySelector('svg');
    gear.innerHTML = `<span class="btn-art">${artHtml('gear')}</span>`;
    if (svgRing) gear.appendChild(svgRing);
  }
  if (hbtn) {
    const svgRing = hbtn.querySelector('svg');
    hbtn.innerHTML = `<span class="btn-art">${artHtml('star')}</span>`;
    if (svgRing) hbtn.appendChild(svgRing);
  }
  renderHome();
  // Escape/back returns from a category's mode-card view
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && activeMode() === 'home' && currentCat) {
      currentCat = null;
      renderHome();
    }
  });
  // ⚙️ gear: 2s hold with progress ring when the parent lock is on
  gear.addEventListener('click', (e) => e.stopPropagation());
  holdToActivate(gear, 2000, openSettings, () => {
    if (settings.parentLock) toast('Hold to open settings');
  });
  gear.addEventListener('pointerdown', (e) => {
    if (!settings.parentLock) { e.stopImmediatePropagation(); openSettings(); }
  }, true);
}
