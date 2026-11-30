// ---------- playrooms: the free-play sandbox mode ----------
// Seven themed rooms, all five kids, full physics interactions, chalkboard,
// slide, seesaw and a photo booth. Shares the reader's sandbox engine.
import DATA from '../reader/packs.json';

let P = null;

export default {
  id: 'playrooms',
  title: 'Play Rooms',
  emoji: '🛝',
  category: 'playrooms',
  cardHtml: `<div class="pr-card"><div class="pr-card-rooms">🏫🍳🎪</div>
    <div class="pr-card-kids">🛝⚽🎈</div></div>`,
  settings: [
    { key: 'music', label: 'Music', type: 'toggle', default: true },
  ],

  mount(el, ctx) {
    el.innerHTML = '<div class="pr-mode-root" id="pr-mode-root"></div>';
    this._el = el;
    this._ctx = ctx;
  },

  async enter() {
    const mod = await import('./playrooms.js');
    if (!this._el) return;
    const { loadMusic } = await import('../reader/music.js');
    const { loadSprites } = await import('../reader/kids.js');
    const KIDS = DATA.kids;
    mod.playroomsEnter.KIDS = KIDS;
    await loadMusic();
    const cap = new Promise((r) => setTimeout(r, 3500));
    await Promise.race([Promise.all(KIDS.map((k) => loadSprites(k))), cap]);
    P = mod;
    this._session = mod.playroomsEnter(this._el.querySelector('#pr-mode-root'), this._ctx);
  },

  exit() { if (this._session) { this._session.destroy(); this._session = null; } },
  suspend() { this.exit(); },
};
