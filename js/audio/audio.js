// Audio engine (GAME_DESIGN §8.8, ARCHITECTURE §6): unlocks the AudioContext on the first user gesture, maps event-bus
// events to synthesized effects (sfx.js), runs the procedural music (music.js) and mounts the always-visible mute button.
// It only listens to the event bus and the store: it never touches the game screens. Every failure is swallowed so that
// audio can never break the game; without the Web Audio API everything is a silent no-op.
import * as events from '../events.js';
import * as store from '../store.js';
import * as settingsModule from '../settings.js';
import { SFX, tension } from './sfx.js';
import { createMusic } from './music.js';

const MASTER_MAX = 0.8;       // master gain at volume 100
const MUSIC_BUS_LEVEL = 0.32; // music is a quiet bed under the effects
const MAX_QUEUE_AHEAD = 1.6;  // seconds: effects that would start later than this are dropped (e.g. tap spam)
const MENU_SCREENS_MODE = (screen) => (screen === 'auction' ? 'auction' : 'menu');

let started = false;
let ctx = null;
let master = null;
let sfxBus = null;
let musicBus = null;
let music = null;
let unavailable = false;
let nextStart = 0;          // queue cursor (ctx time) to keep effects of one burst of events from piling up
let drumrollAt = -1e9;
let revealIndex = 0;        // judge:reveal counter within one verdict
let preview = null;         // unsaved settings being tried out on the settings screen
let muteButton = null;
let currentScreen = null;
let lastTarget = { master: 0, sfx: 0, music: 0 };
let lastPreviewTick = 0;

const debug = (() => {
  try {
    return /[?&]audiodebug\b/.test(globalThis.location?.search || '') || globalThis.localStorage?.getItem('byb.audiodebug') === '1';
  } catch { return false; }
})();
const log = [];

function record(entry) {
  if (!debug) return;
  log.push({ ...entry, at: ctx ? Number(ctx.currentTime.toFixed(3)) : null });
  if (log.length > 500) log.shift();
}

function settings() {
  return preview || store.get().settings || settingsModule.DEFAULTS;
}

/** Volume 0..100 -> master gain (slightly curved so that the low half of the slider is usable). */
export function volumeToGain(volume) {
  const v = Math.min(100, Math.max(0, Number(volume) || 0)) / 100;
  return v === 0 ? 0 : MASTER_MAX * v ** 1.6;
}

function applyLevels() {
  const s = settings();
  lastTarget = { master: volumeToGain(s.volume), sfx: s.sfxOn ? 1 : 0, music: s.musicOn ? MUSIC_BUS_LEVEL : 0 };
  if (ctx) {
    const now = ctx.currentTime;
    master.gain.setTargetAtTime(lastTarget.master, now, 0.02);
    sfxBus.gain.setTargetAtTime(lastTarget.sfx, now, 0.02);
    musicBus.gain.setTargetAtTime(lastTarget.music, now, 0.05);
    syncMusic();
  }
  updateMuteButton();
}

function syncMusic() {
  if (!ctx || !music) return;
  const wantMusic = settings().musicOn && ctx.state !== 'closed' && !document.hidden;
  if (wantMusic) {
    if (!music.playing) music.start(MENU_SCREENS_MODE(currentScreen));
    else music.setMode(MENU_SCREENS_MODE(currentScreen));
  } else if (music.playing) {
    music.stop();
  }
}

/** Creates the AudioContext (once). Must be called from a user gesture handler. */
function ensureContext() {
  if (ctx || unavailable) return ctx;
  try {
    const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioContextClass) { unavailable = true; return null; }
    ctx = new AudioContextClass();
    const compressor = ctx.createDynamicsCompressor(); // safety net against clipping when voices pile up
    compressor.threshold.value = -14;
    compressor.ratio.value = 6;
    master = ctx.createGain();
    sfxBus = ctx.createGain();
    musicBus = ctx.createGain();
    master.gain.value = 0;
    sfxBus.gain.value = 0;
    musicBus.gain.value = 0;
    sfxBus.connect(master);
    musicBus.connect(master);
    master.connect(compressor).connect(ctx.destination);
    music = createMusic(ctx, musicBus);
    ctx.addEventListener?.('statechange', () => { record({ type: 'state', state: ctx.state }); syncMusic(); });
    applyLevels();
  } catch (error) {
    console.warn('audio: Web Audio API not usable', error);
    unavailable = true;
    ctx = null;
  }
  return ctx;
}

function resume() {
  if (!ctx || document.hidden) return;
  try {
    if (ctx.state === 'suspended' || ctx.state === 'interrupted') ctx.resume().then(syncMusic, () => {});
  } catch { /* ignore */ }
}

function onGesture() {
  if (!ensureContext()) return;
  resume();
  syncMusic();
}

/**
 * Plays an effect now, or right after the effects already queued (so that a burst of events - accepted + assigned +
 * money - becomes a short sequence instead of a pile of simultaneous sounds).
 */
export function play(name, opts = {}) {
  const def = SFX[name];
  if (!def) return;
  try {
    const s = settings();
    if (!s.sfxOn || s.volume === 0) { record({ type: 'sfx', name, opts, skipped: 'off' }); return; }
    if (!ctx || ctx.state !== 'running') { record({ type: 'sfx', name, opts, skipped: 'locked' }); return; }
    const now = ctx.currentTime;
    let start = Math.max(now + 0.005, nextStart);
    if (start - now > MAX_QUEUE_AHEAD && name !== 'click') start = now + 0.005; // only taps are droppable
    if (start - now > MAX_QUEUE_AHEAD) { record({ type: 'sfx', name, opts, skipped: 'queue' }); return; }
    def.play(ctx, sfxBus, start, { budget: budget(), ...opts });
    nextStart = start + def.gap;
    record({ type: 'sfx', name, opts, start: Number((start - now).toFixed(3)) });
  } catch (error) {
    console.warn('audio: effect failed', name, error);
  }
}

function budget() {
  return store.get().game?.settings?.budget ?? store.get().settings?.budget ?? 20;
}

// ------------------------------------------------------------------------------------------- event wiring

const isPlayer = (w) => w === 'p1' || w === 'p2'; // null / 'draw' / anything else = tie

const HANDLERS = {
  'ui:click': () => play('click'),
  'screen:change': ({ to }) => { currentScreen = to; revealIndex = 0; preview = null; applyLevels(); },
  'round:start': () => play('roundStart'),
  'item:reveal': () => play('reveal'),
  'offer:made': ({ by, to, amount, isCounter }) => play(by !== to ? 'give' : 'offer', { amount, isCounter }),
  'offer:accepted': () => play('accept'),
  'item:assigned': ({ owner, payer, gift }) => {
    play('gavel');
    play((gift ?? owner !== payer) ? 'trapGift' : 'itemGot'); // `gift` flag, derived if missing
  },
  'money:change': ({ from, to }) => play('coins', { amount: from - to }),
  'turn:change': ({ player, opening }) => { if (!opening) play('turn', { player }); }, // opening turn is already marked by the reveal sound
  'judge:drumroll': () => {
    revealIndex = 0;
    drumrollAt = performance.now();
    // With reduced motion the screen has no suspense: the verdict comes at once, a drum roll would just overlap the crash.
    if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    play('drumroll', { dur: 1.1 });
  },
  'judge:verdict': () => { revealIndex = 0; if (performance.now() - drumrollAt > 3000) play('drumroll', { dur: 1.1 }); }, // fallback if no drumroll event came
  'judge:reveal': () => {
    if (revealIndex === 0) play('crash');
    play('revealPop', { index: revealIndex++ });
  },
  'round:end': ({ winner, source, tieBreak }) => {
    if (source === 'auto' && tieBreak !== null) play('drumroll', { dur: 0.8 }); // the verdict is computed: build a little suspense
    play(isPlayer(winner) ? 'roundEnd' : 'draw');
  },
  'game:end': ({ winner }) => play(isPlayer(winner) ? 'fanfare' : 'draw'),
};

// ------------------------------------------------------------------------------------------- mute button

const ICON_ON = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path fill="currentColor" d="M3 9v6h4l5 4V5L7 9H3z"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12"/></svg>';
const ICON_OFF = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path fill="currentColor" d="M3 9v6h4l5 4V5L7 9H3z"/><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" d="M16 9.5l5 5m0-5l-5 5"/></svg>';

const isMuted = () => !settings().sfxOn && !settings().musicOn;

function updateMuteButton() {
  if (!muteButton) return;
  const muted = isMuted();
  if (muteButton.dataset.muted === String(muted)) return; // do not rebuild the icon mid-tap: the click would be lost
  muteButton.dataset.muted = String(muted);
  muteButton.setAttribute('aria-pressed', String(muted));
  muteButton.setAttribute('aria-label', muted ? 'Audio disattivato: tocca per riattivare' : 'Audio attivo: tocca per disattivare');
  muteButton.title = muted ? 'Audio disattivato' : 'Audio attivo';
  muteButton.classList.toggle('audio-toggle--muted', muted);
  muteButton.innerHTML = muted ? ICON_OFF : ICON_ON;
}

/** Mute / unmute everything and persist the choice (also reflected in the settings screen, if it is open). */
function toggleMute() {
  const on = isMuted(); // muted -> turn everything on
  const base = store.get().settings || settingsModule.DEFAULTS;
  const next = { ...base, sfxOn: on, musicOn: on };
  preview = null;
  settingsModule.save(next);
  store.update((s) => ({ ...s, settings: next }));
  // The settings screen keeps its own unsaved draft: update its switches so that "Salva" does not undo the change.
  for (const input of document.querySelectorAll('.screen--settings .switch__input')) {
    if (input.checked !== on) { input.checked = on; input.dispatchEvent(new Event('change', { bubbles: true })); }
  }
  if (on) setTimeout(() => play('click'), 60);
}

function mountMuteButton() {
  if (muteButton || !document.body) return;
  muteButton = document.createElement('button');
  muteButton.type = 'button';
  muteButton.className = 'audio-toggle';
  muteButton.addEventListener('click', toggleMute);
  document.body.append(muteButton);
  updateMuteButton();
}

// ------------------------------------------------------------------------------------------- settings preview

/** Label of the settings control that fired `target`, or ''. */
function controlLabel(target) {
  if (!(target instanceof Element) || !target.closest('.screen--settings')) return '';
  if (target.id) {
    const label = document.querySelector(`label[for="${CSS.escape(target.id)}"]`);
    if (label && label.querySelector('.switch__label')) return label.querySelector('.switch__label').textContent.trim();
    if (label) return label.textContent.trim();
  }
  return target.closest('label')?.querySelector('.switch__label')?.textContent.trim() || '';
}

/** On the settings screen the sliders and switches only change an unsaved draft: preview it in real time. */
function onSettingsInput(event) {
  const label = controlLabel(event.target);
  if (!label) return;
  const base = { ...settings() };
  if (label === 'Volume' && event.target.type === 'range') {
    base.volume = Number(event.target.value);
    preview = base;
    applyLevels();
    const now = performance.now();
    if (now - lastPreviewTick > 140) { lastPreviewTick = now; if (ctx) { nextStart = 0; play('click'); } }
  } else if (label === 'Effetti sonori') {
    base.sfxOn = !!event.target.checked;
    preview = base;
    applyLevels();
    if (base.sfxOn) play('click');
  } else if (label === 'Musica di sottofondo') {
    base.musicOn = !!event.target.checked;
    preview = base;
    applyLevels();
  }
}

// ------------------------------------------------------------------------------------------- debug helpers

function exposeDebug() {
  if (!debug) return;
  globalThis.__bybAudioLog = log;
  globalThis.__bybAudio = {
    state: () => ({
      ctx: ctx ? ctx.state : unavailable ? 'unavailable' : 'none',
      target: { ...lastTarget },
      actual: ctx ? { master: master.gain.value, sfx: sfxBus.gain.value, music: musicBus.gain.value } : null,
      musicPlaying: !!music?.playing,
      musicMode: music?.mode ?? null,
      muted: isMuted(),
    }),
    /** Renders an effect (or `{ music: mode }`) offline and returns { duration, peak, rms, length }. */
    async render(name, opts = {}, seconds = 2.5) {
      const rate = 44100;
      const off = new OfflineAudioContext(1, Math.ceil(rate * seconds), rate);
      let duration;
      if (name === 'music') {
        const { renderMusic } = await import('./music.js');
        duration = renderMusic(off, off.destination, opts.mode || 'menu', opts.bars || 4);
      } else {
        duration = SFX[name].play(off, off.destination, 0.02, { budget: 20, ...opts });
      }
      const data = (await off.startRendering()).getChannelData(0);
      let peak = 0;
      let sum = 0;
      let lastLoud = 0;
      for (let i = 0; i < data.length; i++) {
        const a = Math.abs(data[i]);
        if (a > peak) peak = a;
        sum += data[i] * data[i];
        if (a > 0.002) lastLoud = i;
      }
      return { name, duration, peak, rms: Math.sqrt(sum / data.length), audibleSeconds: lastLoud / rate, tension: tension(opts.amount, 20) };
    },
    names: () => Object.keys(SFX),
  };
}

// ------------------------------------------------------------------------------------------- init

/** Starts the audio system (idempotent). Call once from main.js after the settings are in the store. */
export function init() {
  if (started) return;
  started = true;
  try {
    for (const [name, handler] of Object.entries(HANDLERS)) events.on(name, handler);
    store.subscribe((state, old) => { if (state.settings !== old.settings) { preview = null; applyLevels(); } });
    for (const type of ['pointerdown', 'touchend', 'keydown', 'click']) {
      document.addEventListener(type, onGesture, { capture: true, passive: true });
    }
    document.addEventListener('input', onSettingsInput, true);
    document.addEventListener('change', onSettingsInput, true);
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      try {
        if (document.hidden) { ctx.suspend(); music?.stop(); } else { resume(); syncMusic(); }
      } catch { /* ignore */ }
    });
    if (document.body) mountMuteButton();
    else document.addEventListener('DOMContentLoaded', mountMuteButton, { once: true });
    exposeDebug();
    applyLevels();
  } catch (error) {
    console.warn('audio: init failed', error);
  }
}
