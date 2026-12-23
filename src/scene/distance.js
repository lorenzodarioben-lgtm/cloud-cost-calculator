/** Signed distance fields. Pure: runs in a worker, on the page, and in tests. */

export const CELL = 192;
/** Glyphs are measured at twice the stored size, so curves stay smooth. */
export const FINE = CELL * 2;

const FAR = 1e20;

/** Squared distance transform of one row or column (Felzenszwalb). */
function transform(grid, offset, stride, length, f, v, z) {
  v[0] = 0;
  z[0] = -FAR;
  z[1] = FAR;
  f[0] = grid[offset];
  for (let q = 1, k = 0; q < length; q += 1) {
    f[q] = grid[offset + q * stride];
    let s;
    do {
      const r = v[k];
      s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2;
    } while (s <= z[k] && --k > -1);
    k += 1;
    v[k] = q;
    z[k] = s;
    z[k + 1] = FAR;
  }
  for (let q = 0, k = 0; q < length; q += 1) {
    while (z[k + 1] < q) {
      k += 1;
    }
    const r = v[k];
    grid[offset + q * stride] = f[r] + (q - r) * (q - r);
  }
}

/** Working memory for one glyph size, reused so the build makes no garbage. */
function workspace(size) {
  return {
    outer: new Float64Array(size * size),
    inner: new Float64Array(size * size),
    f: new Float64Array(size),
    v: new Uint16Array(size),
    z: new Float64Array(size + 1),
    field: new Float32Array(size * size),
  };
}

/** Coverage (0-1) to signed distance in pixels, positive inside. */
export function distanceField(coverage, size, space = workspace(size)) {
  const { outer, inner, f, v, z, field } = space;
  for (let index = 0; index < coverage.length; index += 1) {
    const a = coverage[index];
    outer[index] = a >= 1 ? 0 : a <= 0 ? FAR : Math.max(0, 0.5 - a) ** 2;
    inner[index] = a >= 1 ? FAR : a <= 0 ? 0 : Math.max(0, a - 0.5) ** 2;
  }
  for (const grid of [outer, inner]) {
    for (let x = 0; x < size; x += 1) {
      transform(grid, x, size, size, f, v, z);
    }
    for (let y = 0; y < size; y += 1) {
      transform(grid, y * size, 1, size, f, v, z);
    }
  }
  for (let index = 0; index < field.length; index += 1) {
    field[index] = Math.sqrt(inner[index]) - Math.sqrt(outer[index]);
  }
  return field;
}

let scratch = null;

/** One glyph's RGBA pixels (FINE square) to a CELL-square field, in em. */
export function glyphField(pixels, em) {
  scratch ??= { space: workspace(FINE), coverage: new Float32Array(FINE * FINE) };
  const { space, coverage } = scratch;
  for (let at = 0; at < coverage.length; at += 1) {
    coverage[at] = pixels[at * 4 + 3] / 255;
  }
  const fine = distanceField(coverage, FINE, space);
  const field = new Float32Array(CELL * CELL);
  for (let y = 0; y < CELL; y += 1) {
    for (let x = 0; x < CELL; x += 1) {
      const at = y * 2 * FINE + x * 2;
      field[y * CELL + x] = (fine[at] + fine[at + 1] + fine[at + FINE] + fine[at + FINE + 1]) / (4 * em);
    }
  }
  return field;
}
