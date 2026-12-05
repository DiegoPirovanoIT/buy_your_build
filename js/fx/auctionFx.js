// Auction animations (GAME_DESIGN §8.7), driven only by the events of ARCHITECTURE §6:
// item:reveal (card flip), turn:change (controls rise, turn panel pulse), offer:made (number bounce),
// offer:accepted (gavel), item:assigned (the item flies into the buyer's column), money:change (counter + floating "-N €").
// Nothing here blocks input: every effect is an overlay with pointer-events: none.
import { on } from '../events.js';
import { countUp } from './countUp.js';
import { icon } from '../ui/icons.js';
import { animate, pop, afterRender, make, createTimers, EASE, EASE_BACK } from './util.js';

const timers = createTimers();
const overlays = new Set(); // elements added to <body> that must go away with the screen

const $ = (selector) => document.querySelector(selector);

function track(node) {
  overlays.add(node);
  document.body.append(node);
  return node;
}
function drop(node) {
  overlays.delete(node);
  node.remove();
}

function clearAll() {
  timers.clear();
  for (const node of overlays) node.remove();
  overlays.clear();
}

function revealCard() {
  animate($('.auction__item .item-card'), [
    { transform: 'perspective(700px) rotateY(-90deg) scale(0.9)', opacity: 0 },
    { transform: 'perspective(700px) rotateY(0deg) scale(1)', opacity: 1 },
  ], { duration: 460, easing: EASE_BACK });
}

function turnChanged({ player }) {
  animate($('.auction__action .offer'), [
    { transform: 'translateY(16px)', opacity: 0 },
    { transform: 'translateY(0)', opacity: 1 },
  ], { duration: 280 });
  animate($(`.player-panel--${player}`), [
    { transform: 'scale(1)' }, { transform: 'scale(1.045)', offset: 0.4 }, { transform: 'scale(1)' },
  ], { duration: 360 });
}

function gavel() {
  const box = make('div', 'fx-gavel');
  box.setAttribute('aria-hidden', 'true');
  const hammer = make('span', 'fx-gavel__hammer');
  hammer.append(icon('gavel'));
  const text = make('span', 'fx-gavel__text', 'Aggiudicato!');
  box.append(hammer, text);
  track(box);
  const strike = animate(hammer, [
    { transform: 'rotate(-55deg) translateY(-10px)', offset: 0 },
    { transform: 'rotate(18deg) translateY(6px)', offset: 0.32 },
    { transform: 'rotate(-6deg)', offset: 0.46 },
    { transform: 'rotate(4deg)', offset: 0.6 },
    { transform: 'rotate(0deg)', offset: 1 },
  ], { duration: 900, easing: 'ease-out' });
  animate(text, [
    { transform: 'scale(0.4)', opacity: 0, offset: 0 },
    { transform: 'scale(1.25)', opacity: 1, offset: 0.34 },
    { transform: 'scale(1)', opacity: 1, offset: 0.5 },
    { transform: 'scale(1)', opacity: 1, offset: 0.85 },
    { transform: 'scale(1)', opacity: 0, offset: 1 },
  ], { duration: 900 });
  // The card shakes at the moment of the strike.
  animate($('.auction__item .item-card'), [
    { transform: 'translate(0, 0)' }, { transform: 'translate(-4px, 2px)', offset: 0.5 }, { transform: 'translate(3px, -2px)', offset: 0.7 }, { transform: 'translate(0, 0)' },
  ], { duration: 280, delay: 270 });
  const fade = animate(box, [{ opacity: 1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: 900 });
  if (!strike || !fade) { drop(box); return; }
  fade.onfinish = () => drop(box);
  fade.oncancel = () => drop(box);
}

function flyItem({ owner, gift }) {
  const source = $('.auction__item .item-card__media');
  const media = source && source.firstElementChild;
  if (!source || !media) return;
  const from = source.getBoundingClientRect();
  afterRender(() => {
    const thumbs = document.querySelectorAll(`.player-panel--${owner} .thumb`);
    const target = thumbs[thumbs.length - 1];
    if (!target || from.width === 0) return;
    const to = target.getBoundingClientRect();
    if (to.width === 0) return;
    const clone = make('div', `fx-fly${gift ? ' fx-fly--gift' : ''}`);
    clone.setAttribute('aria-hidden', 'true');
    clone.style.cssText = `left:${from.left}px;top:${from.top}px;width:${from.width}px;height:${from.height}px`;
    clone.append(media.cloneNode(true));
    const dx = to.left - from.left;
    const dy = to.top - from.top;
    const s = to.width / from.width;
    target.style.visibility = 'hidden';
    const restore = () => { target.style.visibility = ''; drop(clone); };
    track(clone);
    const lift = Math.min(60, Math.abs(dy) * 0.25);
    const flight = animate(clone, [
      { transform: 'translate(0, 0) scale(1) rotate(0deg)', opacity: 1 },
      { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - lift}px) scale(${(1 + s) / 2 + 0.12}) rotate(${gift ? 180 : 6}deg)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) scale(${s}) rotate(${gift ? 360 : 0}deg)`, opacity: 1 },
    ], { duration: 620, delay: 480, easing: 'cubic-bezier(0.5, 0, 0.3, 1)', fill: 'both' });
    if (!flight) { restore(); return; }
    flight.onfinish = () => {
      restore();
      pop(target, { scale: 1.35, duration: 380 });
      const panel = $(`.player-panel--${owner}`);
      if (gift) {
        animate(panel, [
          { transform: 'translateX(0)' }, { transform: 'translateX(-7px)', offset: 0.2 }, { transform: 'translateX(6px)', offset: 0.45 },
          { transform: 'translateX(-4px)', offset: 0.7 }, { transform: 'translateX(0)' },
        ], { duration: 460 });
      } else {
        pop(panel, { scale: 1.04, duration: 320 });
      }
    };
    flight.oncancel = restore;
  });
}

function moneyDropped({ player, from, to }) {
  afterRender(() => {
    const panel = $(`.player-panel--${player}`);
    const moneyEl = panel && panel.querySelector('.player-panel__money');
    if (!moneyEl) return;
    const fmt = (n) => `${n} €`;
    moneyEl.textContent = fmt(from); // hold the old amount until the gavel falls
    timers.after(320, () => {
      countUp(moneyEl, from, to, { duration: 700, format: fmt });
      pop(moneyEl, { scale: 1.3, duration: 420 });
      const note = make('span', 'fx-float', `−${from - to} €`);
      note.setAttribute('aria-hidden', 'true');
      panel.append(note);
      const rise = animate(note, [
        { transform: 'translateY(0)', opacity: 0 },
        { transform: 'translateY(-14px)', opacity: 1, offset: 0.25 },
        { transform: 'translateY(-34px)', opacity: 0 },
      ], { duration: 1000, easing: EASE });
      if (rise) rise.onfinish = () => note.remove(); else note.remove();
    });
  });
}

export function initAuctionFx() {
  on('screen:change', clearAll);
  on('item:reveal', () => afterRender(revealCard));
  on('turn:change', (payload) => afterRender(() => turnChanged(payload)));
  on('offer:made', () => afterRender(() => pop($('.auction__current'), { scale: 1.12, duration: 340 })));
  on('offer:accepted', gavel);
  on('item:assigned', flyItem);
  on('money:change', moneyDropped);
}
