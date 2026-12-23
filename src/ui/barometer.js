/** Barometer: budget used, on the face of a classic weather dial. */

const SVG = 'http://www.w3.org/2000/svg';
const START = -118;
const END = 118;
const MAX_PERCENT = 130;
const ZONES = [
  { from: 0, to: 75, word: 'Fair', status: 'healthy' },
  { from: 75, to: 90, word: 'Change', status: 'watch' },
  { from: 90, to: 100, word: 'Rain', status: 'risk' },
  { from: 100, to: 130, word: 'Stormy', status: 'over' },
];

function angleFor(percent) {
  // The interesting part of the dial (75-130%) gets more of the sweep.
  const share = percent <= 75 ? (percent / 75) * 0.42 : 0.42 + ((percent - 75) / (MAX_PERCENT - 75)) * 0.58;
  return START + share * (END - START);
}

function point(angle, radius) {
  const radians = ((angle - 90) * Math.PI) / 180;
  return [100 + Math.cos(radians) * radius, 100 + Math.sin(radians) * radius];
}

function arc(from, to, radius) {
  const [x0, y0] = point(from, radius);
  const [x1, y1] = point(to, radius);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${radius} ${radius} 0 ${to - from > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

function add(parent, name, attributes) {
  const element = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, value);
  }
  parent.append(element);
  return element;
}

export function createBarometer(container) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 200 172');
  svg.setAttribute('aria-hidden', 'true');
  add(svg, 'circle', { cx: 100, cy: 100, r: 96, class: 'baro-face' });

  ZONES.forEach((zone, index) => {
    const from = angleFor(zone.from) + (index ? 1.6 : 0);
    const to = angleFor(zone.to) - (index < ZONES.length - 1 ? 1.6 : 0);
    add(svg, 'path', { d: arc(from, to, 84), class: 'baro-zone', 'data-zone': zone.status });
    const id = `baro-${zone.status}`;
    add(svg, 'path', { id, d: arc(from - 6, to + 6, 66), fill: 'none' });
    const text = add(svg, 'text', { class: 'baro-word', 'data-zone': zone.status });
    const along = add(text, 'textPath', { href: `#${id}`, startOffset: '50%', 'text-anchor': 'middle' });
    along.textContent = zone.word;
  });
  for (let percent = 0; percent <= MAX_PERCENT; percent += 5) {
    const angle = angleFor(percent);
    const major = percent % 25 === 0;
    const [x0, y0] = point(angle, 78);
    const [x1, y1] = point(angle, major ? 71 : 74.5);
    add(svg, 'line', { x1: x0, y1: y0, x2: x1, y2: y1, class: major ? 'baro-tick is-major' : 'baro-tick' });
  }
  const needle = add(svg, 'g', { class: 'baro-needle' });
  add(needle, 'path', { d: 'M100 22L103.2 100L100 116L96.8 100Z' });
  add(svg, 'circle', { cx: 100, cy: 100, r: 7, class: 'baro-hub' });
  container.append(svg);

  return (percent, status) => {
    const shown = Number.isFinite(percent) ? Math.min(MAX_PERCENT, percent) : 0;
    needle.style.transform = `rotate(${angleFor(shown).toFixed(2)}deg)`;
    svg.dataset.status = status;
  };
}
