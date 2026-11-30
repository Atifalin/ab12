import './styles/base.css';
import './styles/home.css';
import './styles/settings.css';
import './styles/modes.css';
import './styles/reader.css';
import './styles/playrooms.css';

import { MODES } from './modes/index.js';
import { initScreens, show } from './core/screens.js';
import { initKeyboard } from './core/keyboard.js';
import { initHome } from './core/home.js';
import { initSettingsPanel } from './core/settingsPanel.js';
import { trackSession } from './core/analytics.js';

initScreens(MODES);

// warm the big mode chunks in idle time so mode entry is instant
if ('requestIdleCallback' in window) {
  requestIdleCallback(() => import('./modes/reader/game.js'), { timeout: 8000 });
  requestIdleCallback(() => import('./modes/playrooms/playrooms.js'), { timeout: 12000 });
} else {
  setTimeout(() => { import('./modes/reader/game.js'); import('./modes/playrooms/playrooms.js'); }, 6000);
}
initKeyboard();
initHome(MODES);
initSettingsPanel(MODES);
show('home');
// dev hook: ?reader=<packId>:<slug>:<phase> opens the reader straight away
if (new URLSearchParams(location.search).has('reader')) show('reader');
trackSession();
