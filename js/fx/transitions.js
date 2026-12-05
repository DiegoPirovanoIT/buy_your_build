// Screen transitions and stage lighting (GAME_DESIGN §8.7).
// The slide/fade of each screen is pure CSS (`.screen` animates on insertion). Here we only keep the page-level state
// that CSS needs: which screen is on (`body[data-screen]`) and the scenario color of the stage lights.
import { on } from '../events.js';

const GAME_SCREENS = new Set(['intro', 'auction', 'judge', 'roundResult', 'final']);

/** Tints the stage lights (the background beams) with the scenario accent. `null` goes back to the default. */
export function setStageAccent(color) {
  try {
    const style = document.documentElement.style;
    if (color) style.setProperty('--stage-accent', color); else style.removeProperty('--stage-accent');
  } catch { /* no DOM: nothing to tint */ }
}

export function initTransitions() {
  on('screen:change', ({ from, to }) => {
    document.body.dataset.screen = to;
    // Between game screens the scenario color is kept (the next screen sets it again if it changes).
    if (!GAME_SCREENS.has(to)) setStageAccent(null);
    // Forward/back hint for the CSS: the home and settings slide in from the sides, game screens rise.
    document.body.dataset.from = from || '';
  });
}
