/**
 * Sky model: budget health expressed as weather.
 *
 * Pure and DOM-independent. `stormLevel` maps budget usage onto a continuous
 * 0-3 scale (clear, golden, bruised, storm) and `skyAt` blends hand-picked day
 * and night palettes along both the storm and the day/night axes, passing
 * through a dusk palette halfway so that changing theme plays as a sunset.
 */

/** Convert `#rrggbb` to linear-light RGB so blends stay luminous. */
export function hexToLinear(hex) {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255].map((channel) => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
}

/** Convert linear-light RGB back to a CSS colour string. */
export function linearToCss(rgb) {
  const channels = rgb.map((c) => {
    const clamped = Math.min(1, Math.max(0, c));
    const s = clamped <= 0.0031308 ? clamped * 12.92 : 1.055 * clamped ** (1 / 2.4) - 0.055;
    return Math.round(s * 255);
  });
  return `rgb(${channels.join(' ')})`;
}

const KEYS = ['top', 'mid', 'horizon', 'light', 'ambient', 'shade'];

function palette(...hexes) {
  return Object.fromEntries(KEYS.map((key, index) => [key, hexToLinear(hexes[index])]));
}

// Order: zenith, middle, horizon, key light, sky-lit side, cloud shadow.
// Low light throughout: early morning by day, the end of dusk by night.
const DAY = [
  palette('#113a86', '#4a8ccf', '#ffb98a', '#ffdcab', '#9dbfec', '#47609c'),
  palette('#2b3f7d', '#a886a6', '#ffc188', '#ffd59a', '#b9a6c6', '#6d5f8c'),
  palette('#2b2450', '#8a4358', '#f58a5c', '#ffa873', '#9d7a9c', '#4c3a5c'),
  palette('#10181f', '#2c3a44', '#5f7078', '#aebfc7', '#5d707c', '#1f2a33'),
];

const NIGHT = [
  palette('#03061a', '#101d52', '#4a5aa8', '#c3d3ff', '#3a4c8c', '#0e1639'),
  palette('#070720', '#2b2050', '#b0607c', '#ffd2b4', '#54447c', '#191235'),
  palette('#0c0618', '#3d1535', '#b2442f', '#ffab8a', '#63304f', '#1c0d20'),
  palette('#030609', '#0a1419', '#22363a', '#9fbac4', '#263c44', '#080e12'),
];

const DUSK = palette('#141648', '#7d3f78', '#ff8f55', '#ffa868', '#8f629a', '#332350');

function mix3(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function mixPalette(a, b, t) {
  return Object.fromEntries(KEYS.map((key) => [key, mix3(a[key], b[key], t)]));
}

function clamp(value, low, high) {
  return Math.min(high, Math.max(low, value));
}

/** Budget percentage -> continuous storm level. Thresholds match calculator.js. */
export function stormLevel(budgetUsedPercent) {
  if (!Number.isFinite(budgetUsedPercent)) {
    return 0;
  }
  const stops = [[70, 0], [84, 1], [95, 2], [104, 3]];
  if (budgetUsedPercent <= stops[0][0]) {
    return 0;
  }
  for (let index = 1; index < stops.length; index += 1) {
    const [high, level] = stops[index];
    if (budgetUsedPercent <= high) {
      const [low] = stops[index - 1];
      return level - 1 + (budgetUsedPercent - low) / (high - low);
    }
  }
  return 3;
}

function along(palettes, storm) {
  const level = clamp(storm, 0, palettes.length - 1);
  const index = Math.min(palettes.length - 2, Math.floor(level));
  return mixPalette(palettes[index], palettes[index + 1], level - index);
}

/** Blend the full palette for a storm level (0-3) and daylight amount (0-1). */
export function skyAt(storm, daylight) {
  const day = clamp(daylight, 0, 1);
  const base = mixPalette(along(NIGHT, storm), along(DAY, storm), day * day * (3 - 2 * day));
  const dusk = Math.sin(Math.PI * day) ** 1.5 * (1 - 0.55 * clamp(storm / 3, 0, 1));
  return mixPalette(base, DUSK, dusk);
}

/** Relative luminance of a linear-light colour. */
export function luminance([r, g, b]) {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * The two surfaces the interface is set on, dyed by the sky. `ink` is the
 * shade under white type; `paper` is the mist under body text. Hue comes from
 * the weather, but luminance is fixed, so contrast never depends on it.
 */
export function interfaceTones(palette, daylight) {
  const deep = mix3(palette.top, palette.shade, 0.4);
  const inkLevel = (daylight ? 0.03 : 0.011) / Math.max(1e-4, luminance(deep));
  const ink = deep.map((c) => c * inkLevel);
  if (!daylight) {
    return { ink, paper: ink.map((c) => c * 0.72) };
  }
  // Tint white with the horizon until exactly the wanted lightness is left.
  const tint = mix3(palette.ambient, palette.mid, 0.3);
  const share = clamp((1 - 0.86) / Math.max(1e-4, 1 - luminance(tint)), 0, 0.6);
  return { ink, paper: mix3([1, 1, 1], tint, share) };
}

/** Weather word per budget status, borrowed from the face of a barometer. */
export const WEATHER_WORDS = Object.freeze({
  'no-budget': 'Fair',
  healthy: 'Fair',
  watch: 'Change',
  risk: 'Rain',
  over: 'Stormy',
});
