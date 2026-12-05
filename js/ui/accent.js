// Scenario accent -> a color that is always usable on the green baize. Pure (no DOM): also imported by the validator lint.
// The hue of the scenario is kept; saturation and lightness are clamped into a band where the accent is clearly colored,
// clearly lighter than the baize, and far from the grey of disabled buttons.

export const MIN_SATURATION = 0.55;
export const MIN_LUMINANCE = 0.13; // relative luminance: contrast >= 2.4 against the baize (the hard dark edge does the rest)
export const MAX_LUMINANCE = 0.55; // not washed out next to the ivory paper
const GREEN_MIN_LUMINANCE = 0.3; // hues close to the baize (green-teal) must be much lighter to stand out from it
const INK = '#1d140c';
const WHITE = '#ffffff';

export function hexToRgb(hex) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
}

export function rgbToHsl([r, g, b]) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
}

export function hslToHex(h, s, l) {
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + h / 30) % 12;
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(255 * c).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

export function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function minLuminance(h) {
  return h >= 100 && h <= 200 ? GREEN_MIN_LUMINANCE : MIN_LUMINANCE;
}

/** True when the raw accent would need adjusting (too dark, too grey or too pale). */
export function accentNeedsFix(hex) {
  const { h, s } = rgbToHsl(hexToRgb(hex));
  const lum = luminance(hex);
  return s < MIN_SATURATION - 0.02 || lum < minLuminance(h) || lum > MAX_LUMINANCE;
}

/** Returns { accent, onAccent }: the legible accent and the text color (AA) to put on it. */
export function legibleAccent(hex) {
  let accent = hex.toLowerCase();
  if (accentNeedsFix(hex)) {
    const { h, s, l } = rgbToHsl(hexToRgb(hex));
    const sat = Math.max(s, MIN_SATURATION);
    // Walk the HSL lightness (hue and saturation fixed) until the relative luminance is inside the band.
    let light = Math.min(0.9, Math.max(0.1, l));
    accent = hslToHex(h, sat, light);
    for (let i = 0; i < 100 && (luminance(accent) < minLuminance(h) || luminance(accent) > MAX_LUMINANCE); i += 1) {
      light += luminance(accent) < minLuminance(h) ? 0.01 : -0.01;
      accent = hslToHex(h, sat, Math.min(0.95, Math.max(0.05, light)));
    }
  }
  const onAccent = contrast(accent, INK) >= contrast(accent, WHITE) ? INK : WHITE;
  return { accent, onAccent };
}
