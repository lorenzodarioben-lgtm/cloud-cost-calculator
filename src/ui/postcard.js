/** Postcard: a saved plan drawn as a tiny sky, from the same model as the 3D one. */

import { SERVICE_COLORS } from '../charts.js';
import { layoutCloud, towerBalls } from '../scene/cloud-model.js';
import { linearToCss, skyAt, stormLevel } from '../scene/sky.js';

const WIDTH = 320;
const HEIGHT = 200;
const SEA = 146;
let serial = 0;

export function postcardSvg(estimate, daylight, price) {
  serial += 1;
  const id = `pc${serial}`;
  const storm = stormLevel(estimate.budgetUsedPercent);
  const sky = skyAt(storm, daylight ? 1 : 0);
  const { lobes, width = 1 } = layoutCloud(estimate);
  const unit = Math.min(30, 250 / Math.max(2, width));
  const active = lobes.filter((lobe) => lobe.r > 0).sort((a, b) => b.z - a.z);
  const bright = linearToCss(sky.light.map((c, i) => c * 0.8 + sky.ambient[i] * 0.2));
  const shade = linearToCss(sky.shade.map((c, i) => c * 0.5 + sky.ambient[i] * 0.5));
  const size = Math.min(72, 300 / (0.72 * Math.max(3, price.length)));
  const circle = (x, y, r) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" />`;

  const towers = active.map((lobe) => {
    const x = WIDTH / 2 + lobe.x * unit;
    const balls = towerBalls(0, 0, lobe.r * unit, lobe.index).map(([dx, dy, , r]) => circle(x + dx, SEA - dy * 0.62, r)).join('');
    return `<g fill="url(#${id}b)">${balls}</g><circle cx="${x.toFixed(1)}" cy="${SEA - 6}" r="${(lobe.r * unit * 0.8).toFixed(1)}" fill="${SERVICE_COLORS[lobe.id]}" opacity="${daylight ? 0.34 : 0.55}" filter="url(#${id}f)" />`;
  }).join('');
  const sea = Array.from({ length: 15 }, (_, i) => circle(i * 24 - 8, SEA + 24 + Math.sin(i * 2.4) * 7, 21 + ((i * 7) % 5) * 2)).join('');
  const rain = storm > 2.4
    ? Array.from({ length: 34 }, (_, i) => `<path d="M${(i * 47) % 320} ${(i * 61) % 190}l-3 13" />`).join('')
    : '';
  const disc = storm < 2.2
    ? `<circle cx="276" cy="${daylight ? 44 : 36}" r="${daylight ? 11 : 9}" fill="${daylight ? '#fff6e0' : '#e6edff'}" opacity="${(1 - storm / 3).toFixed(2)}" />`
    : '';

  return `<svg viewBox="0 0 ${WIDTH} ${HEIGHT}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${linearToCss(sky.top)}" /><stop offset="0.45" stop-color="${linearToCss(sky.mid)}" /><stop offset="0.8" stop-color="${linearToCss(sky.horizon)}" />
      </linearGradient>
      <linearGradient id="${id}b" gradientUnits="userSpaceOnUse" x1="120" y1="80" x2="180" y2="196">
        <stop offset="0" stop-color="${bright}" /><stop offset="1" stop-color="${shade}" />
      </linearGradient>
      <filter id="${id}f" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="9" /></filter>
    </defs>
    <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#${id}s)" />
    ${disc}<text class="postcard-text" x="${WIDTH / 2}" y="112" text-anchor="middle" font-size="${size.toFixed(1)}">${price}</text>
    <g class="postcard-front">${towers}<g fill="url(#${id}b)">${sea}<rect y="${SEA + 22}" width="${WIDTH}" height="60" /></g></g>
    <g stroke="#dbe9ff" stroke-width="1.2" stroke-linecap="round" opacity="0.5">${rain}</g>
  </svg>`;
}
