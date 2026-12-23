/**
 * The price as type.
 *
 * Each glyph of the site's own typeface is turned into a signed distance field
 * once. The composite shader reads two of them per character and blends, so a
 * 3 flows into an 8 at any size and stays sharp. The writer below only decides
 * where each character stands and what it is turning into.
 */

import { CELL, FINE, glyphField } from './distance.js';
import { MAX_SLOTS } from './shaders.js';

export const GLYPHS = '0123456789$,-';
const EM = FINE / 1.15;
const BASELINE = 0.82;
const FAMILY = '"Mona Sans", "Segoe UI", system-ui, sans-serif';
const FONT = `560 expanded ${EM}px ${FAMILY}`;
const CAP = 0.73;
const CENTS = 0.4;

/** A worker that turns pixels into fields, or the same work done here. */
function measurer() {
  const pending = new Map();
  let worker = null;
  const giveUp = () => {
    worker?.terminate();
    worker = null;
    for (const { pixels, resolve } of pending.values()) {
      resolve(glyphField(pixels, EM));
    }
    pending.clear();
  };
  try {
    worker = new Worker(new URL('./type-worker.js', import.meta.url), { type: 'module' });
    worker.addEventListener('message', ({ data: { index, field } }) => {
      pending.get(index)?.resolve(field);
      pending.delete(index);
    });
    worker.addEventListener('error', giveUp);
  } catch {
    worker = null;
  }
  return {
    measure: (index, pixels) => new Promise((resolve) => {
      if (!worker) {
        resolve(glyphField(pixels, EM));
        return;
      }
      pending.set(index, { pixels, resolve });
      worker.postMessage({ index, pixels, em: EM });
    }),
    close: () => worker?.terminate(),
  };
}

/** Draw every glyph and measure it. Yields between glyphs to keep input live. */
export async function buildAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = FINE;
  canvas.height = FINE;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const data = new Float32Array(CELL * CELL * GLYPHS.length);
  const advance = {};
  const { measure, close } = measurer();
  const jobs = [];
  for (const [index, glyph] of [...GLYPHS].entries()) {
    context.clearRect(0, 0, FINE, FINE);
    context.font = FONT;
    context.textAlign = 'center';
    context.fillStyle = '#fff';
    advance[glyph] = context.measureText(glyph).width / EM;
    context.fillText(glyph, FINE / 2, FINE * BASELINE);
    jobs.push(measure(index, context.getImageData(0, 0, FINE, FINE).data)
      .then((field) => data.set(field, index * CELL * CELL)));
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  await Promise.all(jobs);
  close();
  return { data, advance };
}

/** Wait briefly for the webfont; the atlas is rebuilt if it arrives later. */
export async function fontReady(limit = 1200) {
  const loading = document.fonts.load(FONT, GLYPHS);
  const loaded = await Promise.race([loading, new Promise((resolve) => setTimeout(resolve, limit, null))]);
  return { loaded: Boolean(loaded?.length), later: loading };
}

/**
 * Key each character by its distance from the decimal point, so digits keep
 * their identity as the amount grows: the ones stay the ones.
 */
export function keyedCharacters(text) {
  const dot = text.indexOf('.');
  const pivot = dot === -1 ? text.length : dot;
  return [...text].map((character, index) => ({
    character,
    key: character === '$' ? '$' : String(index - pivot),
    small: dot !== -1 && index > dot,
  }));
}

export class PriceWriter {
  constructor() {
    this.slots = new Map();
    this.text = '';
    this.width = 3;
    this.targetWidth = 3;
    this.advance = Object.fromEntries([...GLYPHS].map((glyph) => [glyph, 0.7]));
    this.places = new Float32Array(MAX_SLOTS * 4);
    this.characters = new Float32Array(MAX_SLOTS * 4);
    this.count = 0;
  }

  write(text, instant = false) {
    if (text === this.text && !instant) {
      return;
    }
    this.text = text;
    const live = new Set();
    let x = 0;
    for (const { character, key, small } of keyedCharacters(text)) {
      const glyph = GLYPHS.indexOf(character);
      if (glyph < 0) {
        // The raised cents already say where the point is.
        x += character === '.' ? 0.05 : 0;
        continue;
      }
      const scale = small ? CENTS : 1;
      const advance = this.advance[character] * scale;
      let slot = this.slots.get(key);
      if (!slot) {
        slot = { x: x + advance / 2, scale: scale * 0.7, from: glyph, to: glyph, morph: 1, presence: 0 };
        this.slots.set(key, slot);
      }
      if (slot.to !== glyph) {
        if (slot.morph > 0.5) {
          slot.from = slot.to;
          slot.morph = 0;
        }
        slot.to = glyph;
      }
      slot.targetX = x + advance / 2;
      slot.targetScale = scale;
      slot.baseline = small ? CAP * (1 - CENTS) : 0;
      slot.leaving = false;
      if (instant) {
        Object.assign(slot, { x: slot.targetX, scale, morph: 1, from: glyph, presence: 1 });
      }
      live.add(key);
      x += advance - (small ? 0 : 0.012);
    }
    for (const [key, slot] of this.slots) {
      slot.leaving = !live.has(key);
    }
    this.targetWidth = x;
    if (instant) {
      this.width = x;
    }
  }

  /** `touch` is the pointer in em on the face of the price, or null. */
  step(dt, touch = null) {
    const ease = 1 - Math.exp(-dt * 9);
    this.width += (this.targetWidth - this.width) * ease;
    let index = 0;
    for (const [key, slot] of this.slots) {
      slot.x += (slot.targetX - slot.x) * ease;
      slot.scale += (slot.targetScale - slot.scale) * ease;
      slot.presence += ((slot.leaving ? 0 : 1) - slot.presence) * ease;
      slot.morph = Math.min(1, slot.morph + dt / 0.55);
      const near = touch && touch[1] > -0.2 && touch[1] < 1 ? Math.exp(-(((touch[0] - slot.x) / 0.42) ** 2)) : 0;
      slot.lift = (slot.lift ?? 0) + (near * 0.075 - (slot.lift ?? 0)) * (1 - Math.exp(-dt * 7));
      if (slot.leaving && slot.presence < 0.02) {
        this.slots.delete(key);
        continue;
      }
      if (index < MAX_SLOTS) {
        this.places.set([slot.x, slot.baseline + slot.lift, slot.scale * (1 + slot.lift * 0.5), slot.morph], index * 4);
        this.characters.set([slot.from, slot.to, slot.presence, 0], index * 4);
        index += 1;
      }
    }
    this.count = index;
  }
}
