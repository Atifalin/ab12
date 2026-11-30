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
initKeyboard();
initHome(MODES);
initSettingsPanel(MODES);
show('home');
// dev hook: ?reader=<packId>:<slug>:<phase> opens the reader straight away
if (new URLSearchParams(location.search).has('reader')) show('reader');
trackSession();
