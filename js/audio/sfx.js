// Synthesized sound effects (GAME_DESIGN §8.8). No audio files: oscillators, filtered noise and envelopes.
// Every effect is { gap, play(ctx, out, t, opts) -> duration in seconds }; it works with any BaseAudioContext,
// so the same code can be rendered with an OfflineAudioContext (see the debug helpers in audio.js).
// Levels are deliberately modest: the sum of simultaneous voices stays well under 1.0 before the master gain.

const NOTE = (midi) => 440 * 2 ** ((midi - 69) / 12);
const clamp01 = (v) => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));

const noiseBuffers = new WeakMap();
function noiseBuffer(ctx) {
  let buffer = noiseBuffers.get(ctx);
  if (!buffer) {
    const length = Math.floor(ctx.sampleRate * 1.5);
    buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 12345; // deterministic noise: renders are reproducible
    for (let i = 0; i < length; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      data[i] = (seed / 0x80000000) - 1;
    }
    noiseBuffers.set(ctx, buffer);
  }
  return buffer;
}

/** Applies an attack/decay envelope to a gain node. */
function envelope(gain, t, { peak, attack = 0.004, dur }) {
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, attack + 0.01));
}

/**
 * One oscillator voice. o = { freq, to?, type?, dur, peak, attack?, filter? (lowpass Hz), vibrato? {rate, depth} }.
 * `to` = frequency at the end (exponential glide).
 */
export function tone(ctx, out, t, o) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = o.type || 'sine';
  osc.frequency.setValueAtTime(o.freq, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
  envelope(gain, t, { peak: o.peak, attack: o.attack, dur: o.dur });
  let node = osc;
  if (o.filter) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = o.filter;
    osc.connect(lp);
    node = lp;
  }
  node.connect(gain).connect(out);
  if (o.vibrato) {
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.frequency.value = o.vibrato.rate;
    depth.gain.value = o.vibrato.depth;
    lfo.connect(depth).connect(osc.frequency);
    lfo.start(t);
    lfo.stop(t + o.dur + 0.05);
  }
  osc.start(t);
  osc.stop(t + o.dur + 0.05);
}

/** Filtered noise burst. o = { type?, freq, to?, q?, dur, peak, attack? }. */
export function noise(ctx, out, t, o) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = o.type || 'bandpass';
  filter.frequency.setValueAtTime(o.freq, t);
  if (o.to) filter.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
  filter.Q.value = o.q ?? 1;
  const gain = ctx.createGain();
  envelope(gain, t, { peak: o.peak, attack: o.attack, dur: o.dur });
  src.connect(filter).connect(gain).connect(out);
  src.start(t, 0);
  src.stop(t + o.dur + 0.05);
}

export const noteFreq = NOTE;

/** A bell-like ping: sine plus an inharmonic partial. */
function bell(ctx, out, t, freq, peak, dur) {
  tone(ctx, out, t, { freq, dur, peak });
  tone(ctx, out, t, { freq: freq * 2.76, dur: dur * 0.45, peak: peak * 0.3 });
}

/** Soft, slightly brassy note used by the jingles. */
function brass(ctx, out, t, midi, dur, peak) {
  tone(ctx, out, t, { freq: NOTE(midi), type: 'sawtooth', dur, peak, attack: 0.02, filter: 1800 });
  tone(ctx, out, t, { freq: NOTE(midi), type: 'triangle', dur, peak: peak * 0.8, attack: 0.02 });
}

/** Normalized tension (0..1) of an amount, relative to the budget: grows quickly at first, then flattens. */
export function tension(amount, budget) {
  const base = Math.max(1, Number(budget) || 20);
  return Math.sqrt(clamp01(Math.abs(Number(amount) || 0) / base));
}

// `gap` = how long the effect "owns the stage": the next queued effect starts no earlier than this (audio.js).
export const SFX = {
  click: { gap: 0.04, play(ctx, out, t) {
    tone(ctx, out, t, { freq: 1500, to: 900, dur: 0.05, peak: 0.1 });
    return 0.06;
  } },

  // Item revealed: a short whoosh and a two-note sparkle.
  // Soft "your turn" ping, higher for p2 so that the two players can tell the turns apart by ear.
  turn: { gap: 0.12, play(ctx, out, t, { player = 'p1' } = {}) {
    const f = NOTE(player === 'p2' ? 84 : 79);
    tone(ctx, out, t, { freq: f, dur: 0.16, peak: 0.07, filter: 3000 });
    return 0.2;
  } },
  reveal: { gap: 0.22, play(ctx, out, t) {
    noise(ctx, out, t, { freq: 500, to: 3200, q: 1.2, dur: 0.22, peak: 0.07, attack: 0.05 });
    tone(ctx, out, t + 0.1, { freq: NOTE(79), type: 'triangle', dur: 0.2, peak: 0.12 });
    tone(ctx, out, t + 0.18, { freq: NOTE(86), type: 'triangle', dur: 0.28, peak: 0.1 });
    return 0.5;
  } },

  // Offer to keep the item: pitch, brightness, weight and number of voices grow with the amount.
  offer: { gap: 0.2, play(ctx, out, t, { amount = 0, budget = 20, isCounter = false } = {}) {
    const k = tension(amount, budget);
    const freq = NOTE(60) * 2 ** (k * 1.1);
    const dur = 0.16 + 0.14 * k;
    tone(ctx, out, t, { freq, type: 'triangle', dur, peak: 0.15 + 0.07 * k, filter: 1200 + 3500 * k });
    if (k > 0.3) tone(ctx, out, t, { freq: freq * 1.5, type: 'sine', dur: dur * 0.9, peak: 0.06 + 0.06 * k });
    if (k > 0.6) tone(ctx, out, t, { freq: freq * 2.02, type: 'sawtooth', dur: dur * 0.8, peak: 0.03 * k, filter: 3000 });
    if (k > 0.45) tone(ctx, out, t, { freq: 90 + 40 * k, to: 55, dur: 0.22, peak: 0.16 * k });
    if (isCounter) tone(ctx, out, t + 0.1, { freq: freq * 1.26, type: 'triangle', dur: 0.14, peak: 0.1 + 0.04 * k });
    return dur + 0.1;
  } },

  // Offer to give the item to the opponent: sly sliding "trombone" with two sneaky plucks.
  give: { gap: 0.3, play(ctx, out, t, { amount = 0, budget = 20 } = {}) {
    const k = tension(amount, budget);
    tone(ctx, out, t, { freq: NOTE(67), type: 'square', dur: 0.05, peak: 0.07, filter: 1500 });
    tone(ctx, out, t + 0.09, { freq: NOTE(70), type: 'square', dur: 0.05, peak: 0.07, filter: 1500 });
    const start = NOTE(72 + Math.round(k * 5));
    tone(ctx, out, t + 0.2, {
      freq: start, to: start * 0.62, type: 'sawtooth', dur: 0.42, peak: 0.13, attack: 0.04, filter: 1000,
      vibrato: { rate: 7, depth: 9 },
    });
    return 0.65;
  } },

  accept: { gap: 0.26, play(ctx, out, t) {
    bell(ctx, out, t, NOTE(79), 0.13, 0.4);
    bell(ctx, out, t + 0.12, NOTE(84), 0.13, 0.55);
    return 0.7;
  } },

  // Gavel: two wooden knocks.
  gavel: { gap: 0.34, play(ctx, out, t) {
    for (const [dt, p] of [[0, 0.3], [0.17, 0.36]]) {
      tone(ctx, out, t + dt, { freq: 260, to: 95, dur: 0.11, peak: p, attack: 0.002 });
      noise(ctx, out, t + dt, { freq: 1900, q: 1.5, dur: 0.05, peak: p * 0.5, attack: 0.001 });
    }
    return 0.4;
  } },

  // Cash register / coins: a cha-ching plus a few coin pings (more of them for bigger payments).
  coins: { gap: 0.4, play(ctx, out, t, { amount = 0, budget = 20 } = {}) {
    const k = tension(amount, budget);
    noise(ctx, out, t, { type: 'highpass', freq: 5000, dur: 0.05, peak: 0.07, attack: 0.001 });
    bell(ctx, out, t + 0.04, 2093, 0.09, 0.3);
    const pings = [2637, 3136, 2349, 3520, 2794, 3322];
    const count = 2 + Math.round(k * 4);
    for (let i = 0; i < count; i++) bell(ctx, out, t + 0.14 + i * 0.055, pings[i % pings.length], 0.06, 0.22);
    return 0.6 + count * 0.05;
  } },

  // Item won by the player who keeps it: a small happy arpeggio.
  itemGot: { gap: 0.3, play(ctx, out, t) {
    [72, 76, 79].forEach((m, i) => tone(ctx, out, t + i * 0.07, { freq: NOTE(m), type: 'triangle', dur: 0.22, peak: 0.13 }));
    return 0.5;
  } },

  // Item dumped on the opponent: comic "boing", a falling slide whistle and a "bonk".
  trapGift: { gap: 0.6, play(ctx, out, t) {
    tone(ctx, out, t, { freq: 220, to: 620, dur: 0.16, peak: 0.16, vibrato: { rate: 24, depth: 30 } });
    tone(ctx, out, t + 0.17, { freq: 1400, to: 300, dur: 0.38, peak: 0.1, vibrato: { rate: 6, depth: 25 } });
    tone(ctx, out, t + 0.55, { freq: 170, to: 80, type: 'square', dur: 0.14, peak: 0.12, filter: 700 });
    return 0.8;
  } },

  roundStart: { gap: 0.5, play(ctx, out, t) {
    [[67, 0], [72, 0.11], [76, 0.22]].forEach(([m, dt]) => brass(ctx, out, t + dt, m, 0.2, 0.05));
    brass(ctx, out, t + 0.34, 79, 0.5, 0.06);
    noise(ctx, out, t + 0.34, { type: 'highpass', freq: 6000, dur: 0.4, peak: 0.04, attack: 0.02 });
    return 0.9;
  } },

  // Drum roll: accelerating, crescendo snare hits that end with a bass drum.
  drumroll: { gap: 1.1, play(ctx, out, t, { dur = 1.1 } = {}) {
    let at = 0;
    let step = 0.1;
    while (at < dur - 0.05) {
      const p = 0.03 + 0.12 * (at / dur);
      noise(ctx, out, t + at, { freq: 1800, q: 0.8, dur: 0.07, peak: p, attack: 0.002 });
      tone(ctx, out, t + at, { freq: 190, to: 140, dur: 0.06, peak: p * 0.7, attack: 0.002 });
      at += step;
      step = Math.max(0.035, step * 0.9);
    }
    tone(ctx, out, t + dur, { freq: 120, to: 45, dur: 0.3, peak: 0.34, attack: 0.002 });
    return dur + 0.3;
  } },

  // Cymbal crash at the moment of the judge's reveal.
  crash: { gap: 0.05, play(ctx, out, t) {
    noise(ctx, out, t, { type: 'highpass', freq: 4500, q: 0.7, dur: 0.9, peak: 0.12, attack: 0.003 });
    noise(ctx, out, t, { freq: 7500, q: 2, dur: 0.6, peak: 0.06, attack: 0.003 });
    return 0.95;
  } },

  // One item of the builds revealed by the judge: soft pop, rising with `index`.
  revealPop: { gap: 0.075, play(ctx, out, t, { index = 0 } = {}) {
    const freq = NOTE(72 + (index % 10) * 1.4);
    tone(ctx, out, t, { freq, type: 'triangle', dur: 0.14, peak: 0.1 });
    tone(ctx, out, t, { freq: freq * 2, dur: 0.07, peak: 0.04 });
    return 0.2;
  } },

  roundEnd: { gap: 0.6, play(ctx, out, t) {
    bell(ctx, out, t, NOTE(76), 0.1, 0.5);
    bell(ctx, out, t + 0.16, NOTE(83), 0.1, 0.5);
    brass(ctx, out, t + 0.16, 71, 0.4, 0.05);
    return 0.8;
  } },

  // Victory fanfare.
  fanfare: { gap: 1.8, play(ctx, out, t) {
    const seq = [[72, 0, 0.14], [72, 0.15, 0.14], [72, 0.3, 0.14], [76, 0.45, 0.3], [72, 0.8, 0.14], [79, 0.95, 0.9]];
    for (const [m, dt, d] of seq) brass(ctx, out, t + dt, m, d, 0.1);
    for (const m of [64, 67, 72]) brass(ctx, out, t + 0.95, m, 0.9, 0.04);
    noise(ctx, out, t + 0.95, { type: 'highpass', freq: 5500, dur: 0.8, peak: 0.05, attack: 0.01 });
    return 2.0;
  } },

  // Draw: two level notes and a gentle "so-so" slide down.
  draw: { gap: 1.0, play(ctx, out, t) {
    tone(ctx, out, t, { freq: NOTE(64), type: 'triangle', dur: 0.22, peak: 0.12 });
    tone(ctx, out, t + 0.25, { freq: NOTE(64), type: 'triangle', dur: 0.22, peak: 0.12 });
    tone(ctx, out, t + 0.5, {
      freq: NOTE(62), to: NOTE(58), type: 'sawtooth', dur: 0.5, peak: 0.09, attack: 0.03, filter: 900,
      vibrato: { rate: 5, depth: 6 },
    });
    return 1.1;
  } },
};

/** Names of the available effects. */
export const SFX_NAMES = Object.keys(SFX);
