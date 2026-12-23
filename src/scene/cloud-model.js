/**
 * Cloud model: turns an estimate into towers rising from the sea of cloud.
 *
 * Pure and DOM-independent. Every enabled service becomes one tower whose
 * volume is proportional to its share of the bill, so the landscape is a
 * genuine (if soft-edged) 3D chart rather than scenery.
 */

import { SERVICE_DEFINITIONS, CONTINGENCY_SERVICE_ID } from '../calculator.js';

/** Fixed slot order: a service keeps its tower for the whole session. */
export const LOBE_IDS = Object.freeze([
  ...SERVICE_DEFINITIONS.map((definition) => definition.id),
  CONTINGENCY_SERVICE_ID,
]);

/** Overall size: grows with the logarithm of the bill, within a frame. */
export function cloudScale(total) {
  if (!(total > 0)) {
    return 0;
  }
  return Math.min(1.16, Math.max(0.9, 0.85 + Math.log10(1 + total) * 0.085));
}

/**
 * Lay the towers out as a range: the tallest stands near the middle and the
 * rest alternate outwards with a valley between each pair.
 */
export function layoutCloud(estimate) {
  const services = Array.isArray(estimate?.services) ? estimate.services : [];
  const total = services.reduce((sum, service) => sum + Math.max(0, service.amount || 0), 0);
  const scale = cloudScale(total);
  const lobes = LOBE_IDS.map((id, index) => ({ id, index, label: services.find((service) => service.id === id)?.label ?? id, amount: 0, share: 0, x: 0, y: 0, z: 0, r: 0 }));
  if (scale === 0) {
    return { lobes, scale, total: 0, width: 0 };
  }

  const active = services
    .filter((service) => service.enabled && service.amount > 0 && LOBE_IDS.includes(service.id))
    .sort((a, b) => b.amount - a.amount);

  // Few towers get more room, so a two-service plan still fills the horizon.
  const gap = Math.max(0.34, 1.5 - active.length * 0.24) * scale;
  let left = 0;
  let right = 0;
  active.forEach((service, rank) => {
    const lobe = lobes[LOBE_IDS.indexOf(service.id)];
    lobe.amount = service.amount;
    lobe.share = service.amount / total;
    lobe.label = service.label;
    // Cube root keeps volume, not radius, proportional to cost. The floor
    // keeps tiny services visible and clickable.
    lobe.r = Math.max(0.42, 1.36 * Math.cbrt(lobe.share)) * scale;
    if (rank === 0) {
      left = -lobe.r;
      right = lobe.r;
    } else if (rank % 2 === 1) {
      lobe.x = right + gap + lobe.r;
      right = lobe.x + lobe.r;
    } else {
      lobe.x = left - gap - lobe.r;
      left = lobe.x - lobe.r;
    }
    // Step the range back and forth so near towers overlap far ones.
    lobe.z = [0.9, -0.7, -0.2, 1.5, 0.6, -1.1, 1.8][rank] ?? 0;
    lobe.y = lobe.r * 0.62;
  });

  // Recentre so an odd number of towers never drags the range off balance.
  const shift = (left + right) / 2;
  active.forEach((service) => {
    lobes[LOBE_IDS.indexOf(service.id)].x -= shift;
  });
  return { lobes, scale, total, width: right - left };
}

// One tower, in units of its radius: a broad foot, a trunk, and turrets.
const TOWER = [
  [0, 0.3, 0, 1],
  [-0.62, 0.12, -0.18, 0.62],
  [0.66, 0.16, 0.14, 0.58],
  [0.08, 1.12, 0.05, 0.78],
  [-0.2, 1.78, -0.02, 0.5],
];

/** The spheres that make up a tower, as [x, y, z, radius] rows. */
export function towerBalls(x, z, r, seed) {
  const mirror = seed % 2 === 0 ? 1 : -1;
  return TOWER.map(([bx, by, bz, br]) => [x + bx * r * mirror, by * r, z + bz * r, br * r]);
}
