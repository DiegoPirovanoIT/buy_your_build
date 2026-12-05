// Round result and final screen sequences (GAME_DESIGN §8.5, §8.6, §8.7).
import { on } from '../events.js';
import { countUp } from './countUp.js';
import { launchConfetti } from './confetti.js';
import { createTimers, prefersReducedMotion } from './util.js';

/**
 * Final reveal: suspense -> winner name under the spotlight -> score cards and counters -> confetti and the rest.
 * Stages are CSS classes on the screen (`is-staging`, then `stage-1`, `stage-2`, `stage-3`); elements marked
 * `data-stage="N"` appear when stage N is reached. The whole thing takes ~4 s and a tap anywhere skips it.
 * Under reduced motion there is no staging: everything is shown at once, counters jump, no confetti.
 *
 * playFinale(screen, { totals: { p1, p2 }, scoreValues: { p1: el, p2: el }, hasWinner, isCurrent }) -> stop()
 * `stop()` cancels everything (call it on unmount).
 */
export function playFinale(screen, { totals, scoreValues, hasWinner, isCurrent = () => true }) {
  const timers = createTimers();
  const finishers = [];
  let stopConfetti = () => {};
  let confettiStarted = false;
  let ended = false;

  const showCounters = (duration) => {
    for (const id of ['p1', 'p2']) {
      finishers.push(countUp(scoreValues[id], 0, totals[id], { duration }));
    }
  };
  const confetti = () => {
    if (confettiStarted || !hasWinner || !isCurrent()) return;
    confettiStarted = true;
    stopConfetti = launchConfetti({ duration: 4200, count: 170 });
  };

  if (prefersReducedMotion()) {
    showCounters(0);
    return () => {};
  }

  const stage = (n) => screen.classList.add(`stage-${n}`);
  const endStaging = () => {
    if (ended) return;
    ended = true;
    timers.clear();
    document.removeEventListener('pointerdown', skip, true);
    stage(1); stage(2); stage(3);
    // Let the last transition play, then drop the staging classes so nothing stays hidden by CSS.
    setTimeout(() => screen.classList.remove('is-staging', 'stage-1', 'stage-2', 'stage-3'), 700);
  };
  function skip() {
    if (ended) return;
    if (finishers.length === 0) showCounters(0); // skipped before the counters started: show the final values
    for (const finish of finishers) finish();
    endStaging();
    confetti();
  }

  screen.classList.add('is-staging');
  document.addEventListener('pointerdown', skip, true);
  timers.after(1300, () => stage(1));
  timers.after(2300, () => { stage(2); showCounters(1100); });
  timers.after(3600, () => { endStaging(); confetti(); });

  return () => {
    timers.clear();
    ended = true;
    document.removeEventListener('pointerdown', skip, true);
    for (const finish of finishers) finish();
    stopConfetti();
    screen.classList.remove('is-staging', 'stage-1', 'stage-2', 'stage-3');
  };
}

let resultStops = [];

/** Round result: the automatic scores count up, the round winner gets a small confetti burst. */
function roundEnded({ winner }) {
  for (const stop of resultStops) stop();
  resultStops = [];
  const values = document.querySelectorAll('.result__scores .result__score-value');
  for (const node of values) {
    const target = Number(String(node.textContent).replace('−', '-'));
    if (Number.isFinite(target)) resultStops.push(countUp(node, 0, target, { duration: 900 }));
  }
  if (winner) resultStops.push(launchConfetti({ duration: 1900, count: 60 }));
}

export function initFinaleFx() {
  on('round:end', roundEnded);
  on('screen:change', () => {
    for (const stop of resultStops) stop();
    resultStops = [];
  });
}
