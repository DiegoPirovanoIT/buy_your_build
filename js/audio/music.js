// Procedural background music (GAME_DESIGN §8.8): a light "TV quiz" loop, generated note by note.
// Two moods: 'menu' (relaxed, major, home/settings/intro/judge/results) and 'auction' (tenser, minor, ticking).
// Each bar picks one of a few patterns at random, so the loop does not repeat identically and stays easy on the ear.
import { tone, noise, noteFreq } from './sfx.js';

const MODES = {
  menu: {
    bpm: 98,
    // chord = [root MIDI (bass), ...chord tones]; one chord per bar
    chords: [[48, 60, 64, 67], [45, 57, 60, 64], [41, 57, 60, 65], [43, 59, 62, 67]], // C Am F G
    scale: [72, 74, 76, 79, 81, 84], // C major pentatonic
    melodyChance: 0.62,
    level: 1,
  },
  auction: {
    bpm: 118,
    chords: [[45, 57, 60, 64], [41, 57, 60, 65], [43, 59, 62, 67], [40, 56, 59, 64]], // Am F G E
    scale: [69, 72, 74, 76, 79, 81], // A minor pentatonic
    melodyChance: 0.45,
    level: 0.8,
  },
};

// Bass patterns over 8 eighth-note steps: [step, chord index (0 = root, 1.. = chord tone), octave offset]
const BASS = {
  menu: [
    [[0, 0, 0], [3, 0, 0], [4, 3, -12], [6, 2, -12]],
    [[0, 0, 0], [2, 3, -12], [4, 0, 0], [7, 2, -12]],
  ],
  auction: [
    [[0, 0, 0], [1, 0, 0], [2, 0, 12], [3, 0, 0], [4, 0, 0], [5, 0, 0], [6, 0, 12], [7, 0, 0]],
    [[0, 0, 0], [1, 0, 0], [2, 0, 0], [3, 0, 12], [4, 0, 0], [5, 0, 0], [6, 3, -12], [7, 0, 12]],
  ],
};

// Melody patterns: per step an index into mode.scale (offset from the chord-aware start) or -1 for a rest.
const MELODY = [
  [0, -1, 2, -1, 4, -1, 2, -1],
  [-1, 2, 3, -1, 4, 3, -1, 1],
  [4, -1, 3, 2, -1, 0, 1, -1],
  [0, 2, 4, -1, 5, -1, 4, -1],
  [2, -1, -1, 3, 2, -1, 0, -1],
];

const pick = (list, rand) => list[Math.floor(rand() * list.length)];

/** Schedules one bar (8 eighth-note steps) of `mode` starting at time t. `bar` = bar counter (picks the chord). */
export function scheduleBar(ctx, out, mode, bar, t, rand = Math.random) {
  const m = MODES[mode] || MODES.menu;
  const eighth = 60 / m.bpm / 2;
  const chord = m.chords[bar % m.chords.length];
  const pattern = pick(BASS[mode] || BASS.menu, rand);
  const tense = mode === 'auction';

  for (const [step, tone_, oct] of pattern) {
    const midi = (tone_ === 0 ? chord[0] : chord[tone_]) + oct - (tone_ === 0 ? 0 : 12);
    tone(ctx, out, t + step * eighth, {
      freq: noteFreq(midi), type: tense ? 'sawtooth' : 'triangle', dur: eighth * (tense ? 0.8 : 1.6),
      peak: tense ? 0.07 : 0.1, attack: 0.01, filter: tense ? 500 : 700,
    });
  }

  // Off-beat chord stabs (steps 1, 3, 5, 7 in menu; 2, 6 in auction), soft and short.
  for (const step of tense ? [2, 6] : [1, 3, 5, 7]) {
    for (const note of chord.slice(1)) {
      tone(ctx, out, t + step * eighth, { freq: noteFreq(note), type: 'triangle', dur: eighth * 0.7, peak: 0.026, attack: 0.006 });
    }
  }

  // Ticking hi-hat (auction only): the "clock is running" feeling.
  if (tense) {
    for (let step = 0; step < 8; step++) {
      noise(ctx, out, t + step * eighth, { type: 'highpass', freq: 7000, dur: 0.03, peak: step % 2 ? 0.014 : 0.026, attack: 0.001 });
    }
  } else {
    noise(ctx, out, t + 4 * eighth, { type: 'highpass', freq: 6000, dur: 0.05, peak: 0.02, attack: 0.001 }); // soft brush on beat 3
  }

  // Marimba-like melody: sine plus a fast-decaying octave partial.
  const melody = pick(MELODY, rand);
  const shift = bar % 2 === 1 ? 1 : 0;
  melody.forEach((idx, step) => {
    if (idx < 0 || rand() > m.melodyChance + 0.3) return;
    if (rand() > m.melodyChance + 0.25 && step % 2 === 1) return;
    const note = m.scale[Math.min(m.scale.length - 1, Math.max(0, idx + (step % 4 === 0 ? 0 : shift)))];
    const at = t + step * eighth;
    tone(ctx, out, at, { freq: noteFreq(note), dur: eighth * 1.5, peak: tense ? 0.045 : 0.06, attack: 0.004 });
    tone(ctx, out, at, { freq: noteFreq(note) * 4, dur: eighth * 0.35, peak: 0.012, attack: 0.002 });
  });

  return eighth * 8; // bar duration
}

/** Duration of a bar of `mode`, in seconds. */
export function barDuration(mode) {
  return (60 / (MODES[mode] || MODES.menu).bpm) * 4;
}

/** Offline helper (tests): renders `bars` bars of `mode` into `out`. Returns the total duration. */
export function renderMusic(ctx, out, mode, bars) {
  let t = 0.05;
  for (let b = 0; b < bars; b++) t += scheduleBar(ctx, out, mode, b, t, mulberry(7 + b));
  return t;
}

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Real-time player. `out` = the music bus. Each mood has its own gain node so that switching crossfades.
 * start(mode) / setMode(mode) / stop(). Scheduling runs on a timer ahead of ctx.currentTime (it simply stalls while
 * the context is suspended, e.g. when the tab is hidden).
 */
export function createMusic(ctx, out) {
  const LOOKAHEAD = 0.6;
  const layers = {};
  for (const name of Object.keys(MODES)) {
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(out);
    layers[name] = gain;
  }
  let timer = null;
  let mode = null;
  let bar = 0;
  let nextTime = 0;

  function fadeLayers(active) {
    const now = ctx.currentTime;
    for (const [name, gain] of Object.entries(layers)) {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(name === active ? MODES[name].level : 0, now + 1.0);
    }
  }

  function tick() {
    try {
      while (nextTime < ctx.currentTime + LOOKAHEAD) {
        nextTime += scheduleBar(ctx, layers[mode], mode, bar, nextTime);
        bar++;
      }
    } catch (error) {
      console.warn('music: scheduling failed', error);
    }
  }

  return {
    get mode() { return mode; },
    get playing() { return timer !== null; },
    setMode(next) {
      if (!MODES[next] || next === mode) return;
      mode = next;
      bar = 0;
      nextTime = ctx.currentTime + 0.08;
      fadeLayers(mode);
      if (timer !== null) tick();
    },
    start(next = 'menu') {
      if (timer === null) {
        mode = null;
        timer = setInterval(tick, 150);
      }
      this.setMode(next);
      tick();
    },
    stop() {
      if (timer !== null) { clearInterval(timer); timer = null; }
      mode = null;
      fadeLayers(null);
    },
  };
}
