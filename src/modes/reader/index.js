// ---------- reader (the "Endless Reader"-style mode) ----------
// Mode + home category id: 'reader'. Display title lives in TITLE only —
// everything else refers to the mode by id.
export const TITLE = 'Word Fun Reader';

const HEADS = ['ezdan', 'zohaan', 'ayzal'];

let G = null; // lazy game module handle

export default {
  id: 'reader',
  title: TITLE,
  emoji: '📚',
  category: 'reader',
  cardHtml: `<div class="rd-card">
    <div class="rd-heads">${HEADS.map((h) => `<img src="reader/heads/${h}.webp" alt="" draggable="false">`).join('')}</div>
    <div class="rd-abc"><span>a</span><span>b</span><span>c</span></div>
  </div>`,
  settings: [
    { key: 'music', label: 'Music', type: 'toggle', default: true },
    { key: 'sentence', label: 'Sentence tiles', type: 'seg', default: '3',
      options: [{ value: '1', label: '1 word' }, { value: '3', label: '3 words' }] },
    { key: 'letters', label: 'Letters say', type: 'seg', default: 'sounds',
      options: [{ value: 'sounds', label: 'Sounds' }, { value: 'names', label: 'Names' }] },
    { key: 'autoNext', label: 'Auto next word', type: 'toggle', default: true },
    { key: 'unlockAll', label: 'Unlock all packs', type: 'toggle', default: false },
    { key: 'scenesOnly', label: 'Scenes only (skip puzzles)', type: 'toggle', default: false },
  ],

  mount(el, ctx) {
    el.innerHTML = '<div class="rd-root" id="rd-root"></div>';
    this._el = el;
    this._ctx = ctx;
  },

  async enter() {
    const mod = await import('./game.js');
    if (!this._el) return;
    G = mod;
    const cap = new Promise((r) => setTimeout(r, 3500));
    await Promise.race([Promise.all([mod.loadMusic(), mod.loadHeads(), mod.loadSpriteSheets()]), cap]);
    mod.enter(this._el.querySelector('#rd-root'), this._ctx);
  },

  exit() { if (G) { G.destroy(); G = null; } },
  suspend() { if (G) G.suspend(); },
  onKey(e) { if (G) G.onKey(e); },
};
