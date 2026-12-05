// Judge animations (GAME_DESIGN §8.4, §8.7).
//  - playSuspense(): the short "drum roll" overlay between the tap on "Conferma" and the verdict. It is called by
//    ui/judge.js right after it emits `judge:drumroll` (the UI waits for the returned promise). It lasts at most
//    ~1.4 s, a tap anywhere skips it, it never runs under prefers-reduced-motion.
//  - `judge:reveal` (one event per item of both builds): the items light up one at a time and show their owner.
import { on } from '../events.js';
import { animate, make, createTimers, prefersReducedMotion } from './util.js';

const timers = createTimers();
let suspense = null; // { node, finish }
let revealCount = 0;

export const SUSPENSE_MS = 1400;

/**
 * Shows the suspense overlay. Resolves when it ends (time, tap, or cancelSuspense()).
 * Resolves at once under reduced motion or when there is no DOM.
 */
export function playSuspense({ ms = SUSPENSE_MS, label = 'E il giudice sceglie…' } = {}) {
  if (prefersReducedMotion() || typeof document === 'undefined') return Promise.resolve();
  cancelSuspense();
  return new Promise((resolve) => {
    const node = make('div', 'fx-suspense');
    node.setAttribute('role', 'status');
    node.append(make('span', 'fx-suspense__beam'), make('p', 'fx-suspense__text', label),
      make('p', 'fx-suspense__dots', '● ● ●'), make('p', 'fx-suspense__skip', 'Tocca per saltare'));
    document.body.append(node);
    animate(node, [{ opacity: 0 }, { opacity: 1 }], { duration: 160 });
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      node.removeEventListener('pointerdown', finish);
      const out = animate(node, [{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: 'both' });
      if (out) out.onfinish = () => node.remove(); else node.remove();
      if (suspense && suspense.node === node) suspense = null;
      resolve();
    };
    const timer = setTimeout(finish, ms);
    node.addEventListener('pointerdown', finish);
    suspense = { node, finish };
  });
}

/** Ends the suspense right now (screen left during the wait). Safe to call at any time. */
export function cancelSuspense() {
  if (suspense) suspense.finish();
}

function revealItem({ side, itemId, owner }) {
  const index = revealCount++;
  const list = document.querySelector(`.judge__builds .build[data-side="${side}"]`);
  const row = list && [...list.querySelectorAll('.build__item')].find((li) => li.dataset.itemId === itemId);
  if (!row) return;
  const delay = prefersReducedMotion() ? 0 : Math.min(index * 170, 1900);
  timers.after(delay, () => {
    row.classList.add('is-lit', `is-lit--${owner}`);
    animate(row, [
      { transform: 'scale(1)' }, { transform: 'scale(1.07)', offset: 0.4 }, { transform: 'scale(1)' },
    ], { duration: 360, easing: 'ease-out' });
  });
}

export function initJudgeFx() {
  on('screen:change', () => { timers.clear(); cancelSuspense(); revealCount = 0; });
  on('judge:verdict', () => { revealCount = 0; });
  on('judge:reveal', revealItem);
}
