/** Lightning geometry: midpoint-displaced polylines with forking branches. */

/** Build a jagged path between two points as [x, y] pairs. */
export function jaggedPath(from, to, roughness = 0.16, levels = 6, random = Math.random) {
  let points = [from, to];
  let offset = Math.hypot(to[0] - from[0], to[1] - from[1]) * roughness;
  for (let level = 0; level < levels; level += 1) {
    const next = [points[0]];
    for (let index = 1; index < points.length; index += 1) {
      const a = points[index - 1];
      const b = points[index];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const push = (random() - 0.5) * 2 * offset;
      next.push([
        (a[0] + b[0]) / 2 - ((b[1] - a[1]) / length) * push,
        (a[1] + b[1]) / 2 + ((b[0] - a[0]) / length) * push,
      ], b);
    }
    points = next;
    offset *= 0.52;
  }
  return points;
}

function pushSegments(out, points, width) {
  for (let index = 1; index < points.length; index += 1) {
    const taper = width * (1 - 0.65 * (index / points.length));
    out.push(...points[index - 1], ...points[index], taper);
  }
}

/** Trunk plus branches, flattened to [x0, y0, x1, y1, width] records. */
export function buildBolt(from, to, random = Math.random) {
  const out = [];
  const trunk = jaggedPath(from, to, 0.15, 6, random);
  pushSegments(out, trunk, 0.0026);
  const branches = 3 + Math.floor(random() * 3);
  for (let index = 0; index < branches; index += 1) {
    const start = trunk[Math.floor(trunk.length * (0.12 + random() * 0.6))];
    const side = random() < 0.5 ? -1 : 1;
    const reach = 0.08 + random() * 0.2;
    const end = [start[0] + side * reach, start[1] - reach * (0.5 + random())];
    pushSegments(out, jaggedPath(start, end, 0.2, 4, random), 0.0013);
  }
  return new Float32Array(out);
}
