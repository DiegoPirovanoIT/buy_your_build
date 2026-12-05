// Bootstrap (composition point): loads the settings and the scenario index, wires the router, shows the home.
import * as store from './store.js';
import * as router from './router.js';
import * as settings from './settings.js';
import * as events from './events.js';
import { initFx } from './fx/animations.js';
import { confirmLeave } from './ui/components.js';
import { loadIndex } from './scenarios.js';
import * as audio from './audio/audio.js';

import * as home from './ui/home.js';
import * as settingsScreen from './ui/settings.js';
import * as intro from './ui/intro.js';
import * as auction from './ui/auction.js';
import * as judge from './ui/judge.js';
import * as roundResult from './ui/roundResult.js';
import * as final from './ui/final.js';

const SCREENS = { home, settings: settingsScreen, intro, auction, judge, roundResult, final };

const GAME_SCREENS = new Set(['intro', 'auction', 'judge', 'roundResult', 'final']);

// Browser back button during a game: it must not leave the site and lose the game. On entering a game screen we push
// one history entry; "back" pops it, we push it again and open the usual "abandon the game?" confirmation.
function guardBackButton() {
  const ctx = { store, router };
  let confirmOpen = false;
  const inGame = () => GAME_SCREENS.has(router.currentScreen()) && !!store.get().game;

  events.on('screen:change', ({ from, to }) => {
    if (GAME_SCREENS.has(to) && !GAME_SCREENS.has(from) && store.get().game) {
      try { history.pushState({ byb: 'game' }, ''); } catch { /* history unavailable: no guard */ }
    }
  });

  window.addEventListener('popstate', (event) => {
    if (inGame()) {
      try { history.pushState({ byb: 'game' }, ''); } catch { return; }
      if (confirmOpen) return;
      confirmOpen = true;
      const modal = confirmLeave(ctx);
      const close = modal.close;
      modal.close = () => { confirmOpen = false; close(); };
    } else if (event.state && event.state.byb === 'game') {
      history.back(); // stale game entry left after the game ended: skip it
    }
  });
}

async function boot() {
  const root = document.getElementById('app');
  store.set({ settings: settings.load() });
  audio.init();
  router.configure(root, SCREENS);
  guardBackButton();
  initFx(); // visual effects: subscribes to the event bus

  try {
    const scenarioIndex = await loadIndex();
    store.set({ scenarioIndex, scenarioIndexError: null });
  } catch (error) {
    console.error('Cannot load the scenario index', error);
    store.set({ scenarioIndex: [], scenarioIndexError: String(error?.message || error) });
  }
  router.showScreen('home');
}

boot();
