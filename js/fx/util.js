// Small helpers shared by the fx modules. Everything here animates only transform and opacity.
import { prefersReducedMotion } from './countUp.js';

export { prefersReducedMotion };

export const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)';
export const EASE_BACK = 'cubic-bezier(0.34, 1.56, 0.64, 1)';

/**
 * Web Animations API wrapper. Does nothing (returns null) under prefers-reduced-motion, when the element is missing
 * or when WAAPI is unavailable, so callers never have to check.
 */
export function animate(node, keyframes, options) {
  if (!node || typeof node.animate !== 'function' || prefersReducedMotion()) return null;
  try { return node.animate(keyframes, { fill: 'backwards', easing: EASE, ...options }); } catch { return null; }
}

/** Quick scale "bounce" used when a number changes. */
export function pop(node, { scale = 1.25, duration = 360 } = {}) {
  return animate(node, [
    { transform: 'scale(1)' },
    { transform: `scale(${scale})`, offset: 0.35 },
    { transform: 'scale(0.96)', offset: 0.7 },
    { transform: 'scale(1)' },
  ], { duration, easing: 'ease-out' });
}

/** Runs `fn` after the synchronous code that emitted the event has finished (the UI re-renders right after emitting). */
export function afterRender(fn) {
  Promise.resolve().then(fn).catch((error) => console.error('fx: deferred step failed', error));
}

/** Creates an element with a class and text, no innerHTML. */
export function make(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Timers that can all be cancelled together (on unmount / screen change). */
export function createTimers() {
  const ids = new Set();
  return {
    after(ms, fn) {
      const id = setTimeout(() => { ids.delete(id); fn(); }, ms);
      ids.add(id);
      return id;
    },
    clear() { for (const id of ids) clearTimeout(id); ids.clear(); },
  };
}
