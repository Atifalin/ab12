// ---------- kid bodies (inline SVG paper-dolls) ----------
// viewBox 160x260 · neck joint (80,86) · feet on the floor at y=252.
// Limb groups rotate around PIVOT[...] (SVG user units, use gsap svgOrigin).
const SKIN = '#e8b48a', INK = '#2b1b3d';
const O = `stroke="${INK}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"`;

export const PIVOT = { armL: '42 108', armR: '118 108', legL: '68 184', legR: '92 184', tail: '110 178' };

const COSTUME = {
  ezdan: { main: '#4cc26a', dark: '#2f9a50', accent: '#d9f7b0', leg: '#4cc26a', shoe: '#2f9a50' },
  zohaan: { main: '#ffffff', dark: '#e3dded', accent: '#ffc2d6', leg: '#ffffff', shoe: '#ffb3c6' },
  ahad: { main: '#f7edd3', dark: '#d9b25a', accent: '#d9b25a', leg: '#fff8e8', shoe: '#8a5a2b' },
  ayat: { main: '#e5397a', dark: '#b3205a', accent: '#ffd23f', leg: SKIN, shoe: '#ffd23f' },
  ayzal: { main: '#ff9fd6', dark: '#f368e0', accent: '#ffffff', leg: SKIN, shoe: '#ffffff' },
};

const leg = (side, x, c) => `
  <g class="rk-leg rk-leg${side}">
    <rect x="${x}" y="178" width="20" height="64" rx="10" fill="${c.leg}" ${O}/>
    <ellipse cx="${x + (side === 'L' ? 7 : 13)}" cy="245" rx="16" ry="9" fill="${c.shoe}" ${O}/>
  </g>`;

const arm = (side, x, c, cuff) => `
  <g class="rk-arm rk-arm${side}">
    <rect x="${x}" y="100" width="18" height="60" rx="9" fill="${c.main}" ${O}/>
    ${cuff ? `<rect x="${x}" y="146" width="18" height="10" rx="4" fill="${c.accent}" ${O}/>` : ''}
    <circle cx="${x + 9}" cy="164" r="10" fill="${SKIN}" ${O}/>
  </g>`;

const TORSO = 'M50 100 Q80 84 110 100 L118 178 Q80 198 42 178 Z';

const BODY = {
  // green dino onesie: tail with spikes, pale belly, zip
  ezdan: (c) => `
    <g class="rk-tail"><path d="M108 164 Q152 168 150 200 Q126 198 104 186 Z" fill="${c.main}" ${O}/>
      <path d="M124 166 l7 -12 l6 13 M138 174 l9 -9 l2 14" fill="${c.dark}" ${O}/></g>
    ${leg('L', 58, c)}${leg('R', 82, c)}
    <path class="rk-torso" d="${TORSO}" fill="${c.main}" ${O}/>
    <ellipse cx="80" cy="146" rx="22" ry="30" fill="${c.accent}" ${O}/>
    <path d="M80 100 V118" ${O} fill="none"/><circle cx="80" cy="121" r="3.5" fill="${c.dark}" ${O}/>
    <path d="M62 96 l6 -9 l6 9 M86 96 l6 -9 l6 9" fill="${c.dark}" ${O}/>
    ${arm('L', 33, c)}${arm('R', 109, c)}`,
  // white bunny onesie: pom tail, pink tummy + paw pads
  zohaan: (c) => `
    <g class="rk-tail"><circle cx="118" cy="180" r="13" fill="#fff" ${O}/></g>
    ${leg('L', 58, c)}${leg('R', 82, c)}
    <path class="rk-torso" d="${TORSO}" fill="${c.main}" ${O}/>
    <ellipse cx="80" cy="148" rx="21" ry="27" fill="${c.accent}" ${O}/>
    <path d="M70 104 Q80 114 90 104" fill="none" ${O}/>
    <circle cx="74" cy="118" r="3" fill="${c.accent}"/><circle cx="86" cy="118" r="3" fill="${c.accent}"/>
    ${arm('L', 33, c)}${arm('R', 109, c)}`,
  // cream sherwani: long coat, gold collar, buttons, cuffs
  ahad: (c) => `
    ${leg('L', 58, c)}${leg('R', 82, c)}
    <path class="rk-torso" d="M50 100 Q80 84 110 100 L120 208 Q80 222 40 208 Z" fill="${c.main}" ${O}/>
    <path d="M80 98 V214" stroke="${c.dark}" stroke-width="4" fill="none"/>
    <path d="M64 94 Q80 106 96 94 L96 104 Q80 116 64 104 Z" fill="${c.accent}" ${O}/>
    ${[124, 144, 164, 184].map((y) => `<circle cx="80" cy="${y}" r="4.5" fill="${c.accent}" ${O}/>`).join('')}
    <path d="M44 196 Q80 210 116 196" stroke="${c.dark}" stroke-width="4" fill="none"/>
    ${arm('L', 33, c, true)}${arm('R', 109, c, true)}`,
  // magenta lehenga: blouse + flared skirt with gold hem, dupatta sash
  ayat: (c) => `
    ${leg('L', 58, c)}${leg('R', 82, c)}
    <path d="M52 134 Q80 124 108 134 L136 222 Q80 244 24 222 Z" fill="${c.main}" ${O}/>
    <path d="M27 212 Q80 234 133 212 L136 222 Q80 244 24 222 Z" fill="${c.accent}" ${O}/>
    <path d="M60 150 L46 208 M80 146 V214 M100 150 L114 208" stroke="${c.dark}" stroke-width="3" fill="none" stroke-linecap="round"/>
    <path class="rk-torso" d="M52 100 Q80 86 108 100 L110 140 Q80 150 50 140 Z" fill="${c.dark}" ${O}/>
    <path d="M56 98 L104 140 L96 146 L50 108 Z" fill="${c.accent}" ${O}/>
    ${arm('L', 33, { ...c, main: c.dark }, true)}${arm('R', 109, { ...c, main: c.dark }, true)}`,
  // pink tutu: bodice with heart, three-layer tulle skirt
  ayzal: (c) => `
    ${leg('L', 58, c)}${leg('R', 82, c)}
    <path d="M34 196 Q80 150 126 196 Q104 214 80 206 Q56 214 34 196 Z" fill="${c.dark}" ${O}/>
    <path d="M30 184 Q80 138 130 184 Q106 202 80 194 Q54 202 30 184 Z" fill="${c.main}" ${O}/>
    <path d="M36 170 Q80 134 124 170 Q102 186 80 180 Q58 186 36 170 Z" fill="#ffd0ec" ${O}/>
    <path class="rk-torso" d="M54 100 Q80 86 106 100 L108 158 Q80 168 52 158 Z" fill="${c.main}" ${O}/>
    <path d="M80 136 q-12 -12 -6 -18 q5 -4 6 3 q1 -7 6 -3 q6 6 -6 18 Z" fill="${c.accent}" ${O}/>
    <path d="M52 152 Q80 162 108 152" stroke="${c.dark}" stroke-width="5" fill="none" stroke-linecap="round"/>
    ${arm('L', 35, { ...c, main: SKIN })}${arm('R', 107, { ...c, main: SKIN })}`,
};

// Cartoon fallback heads — used whenever a kid has no custom photo in
// public/reader/heads/heads.json. Same logical box for every head (120×120);
// the chin/neck point is around (60,110), matching neck [0.5,0.92].
const FACE = `
  <circle cx="60" cy="68" r="38" fill="${SKIN}" ${O}/>
  <circle cx="46" cy="66" r="7" fill="#fff" ${O}/><circle cx="74" cy="66" r="7" fill="#fff" ${O}/>
  <circle cx="48" cy="68" r="3.4" fill="${INK}"/><circle cx="72" cy="68" r="3.4" fill="${INK}"/>
  <circle cx="49.5" cy="66.5" r="1.1" fill="#fff"/><circle cx="73.5" cy="66.5" r="1.1" fill="#fff"/>
  <circle cx="38" cy="78" r="4" fill="#f49aa0" opacity=".65"/><circle cx="82" cy="78" r="4" fill="#f49aa0" opacity=".65"/>
  <path d="M48 82 Q60 94 72 82" fill="none" ${O}/>
  <path d="M56 74 q4 3 8 0" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>`;

const HEAD_BITS = {
  // dino hood + little spikes
  ezdan: `
    <path d="M22 68 Q22 20 60 18 Q98 20 98 68 Q91 35 60 32 Q29 35 22 68 Z" fill="#4cc26a" ${O}/>
    <path d="M42 21 l6 -15 l7 14 M61 17 l7 -14 l7 16" fill="#2f9a50" ${O}/>
    <path d="M27 50 Q60 22 93 50" fill="none" stroke="#2f9a50" stroke-width="7" stroke-linecap="round"/>`,
  // tall floppy bunny ears
  zohaan: `
    <path d="M39 34 Q25 -4 42 2 Q55 8 51 39 Z" fill="#fff" ${O}/>
    <path d="M81 34 Q95 -4 78 2 Q65 8 69 39 Z" fill="#fff" ${O}/>
    <path d="M42 29 Q35 8 43 10 Q50 15 48 34 Z" fill="#ffc2d6"/>
    <path d="M78 29 Q85 8 77 10 Q70 15 72 34 Z" fill="#ffc2d6"/>
    <path d="M31 48 Q60 22 89 48 Q83 28 60 26 Q37 28 31 48 Z" fill="#fff" ${O}/>`,
  // neat side-parted hair + a hint of gold sherwani collar
  ahad: `
    <path d="M25 56 Q28 22 61 20 Q93 23 95 56 Q82 36 63 36 Q43 36 25 56 Z" fill="#3a251b" ${O}/>
    <path d="M38 35 Q58 24 86 39" fill="none" stroke="#5b3a28" stroke-width="5" stroke-linecap="round"/>
    <path d="M42 105 L60 94 L78 105 L70 114 L60 106 L50 114 Z" fill="#d9b25a" ${O}/>`,
  // big yellow bow
  ayat: `
    <path d="M28 47 Q31 24 60 22 Q89 24 92 47 Q76 32 60 32 Q44 32 28 47 Z" fill="#5b3324" ${O}/>
    <path d="M58 24 L29 10 Q20 28 31 42 Z" fill="#ffd23f" ${O}/>
    <path d="M62 24 L91 10 Q100 28 89 42 Z" fill="#ffd23f" ${O}/>
    <circle cx="60" cy="27" r="9" fill="#ffe066" ${O}/>`,
  // pink headband with a tiny flower
  ayzal: `
    <path d="M27 51 Q29 22 60 20 Q91 22 93 51 Q78 33 60 33 Q42 33 27 51 Z" fill="#4a2c20" ${O}/>
    <path d="M30 45 Q60 25 90 45" fill="none" stroke="#f368e0" stroke-width="9" stroke-linecap="round"/>
    <circle cx="82" cy="35" r="5" fill="#fff" ${O}/><circle cx="74" cy="35" r="5" fill="#fff" ${O}/>
    <circle cx="78" cy="28" r="5" fill="#fff" ${O}/><circle cx="78" cy="40" r="4" fill="#ffd43f" ${O}/>`,
};

export function kidHeadSvg(id) {
  return `<svg class="rk-head-svg" viewBox="0 0 120 120" aria-hidden="true" focusable="false">
    ${HEAD_BITS[id] || HEAD_BITS.ezdan}${FACE}
  </svg>`;
}

export function kidBodySvg(id) {
  const c = COSTUME[id] || COSTUME.ezdan;
  return `<svg class="rk-body" viewBox="0 0 160 260" aria-hidden="true" focusable="false">
    <ellipse class="rk-shadow" cx="80" cy="254" rx="46" ry="6" fill="rgba(43,27,61,.18)"/>
    <rect x="72" y="80" width="16" height="22" rx="7" fill="${SKIN}" ${O}/>
    ${(BODY[id] || BODY.ezdan)(c)}
  </svg>`;
}
