/**
 * Pointer feel: light that follows the cursor across surfaces, cards that
 * tilt towards it, and one underline that slides between navigation links.
 * Everything here is decoration; nothing depends on it.
 */

import { page } from '../scene/page.js';

const LIT = '.button, .service, .scenario, .band, .lobe-label, .preset-chip';

export function addFeel(reduced) {
  let queued = null;
  let lit = null;
  const paint = () => {
    const { target, x, y } = queued;
    queued = null;
    const surface = target.closest?.(LIT);
    if (!surface) {
      lit = null;
      return;
    }
    if (lit?.surface !== surface || lit.scroll !== page.scroll) {
      lit = { surface, scroll: page.scroll, box: surface.getBoundingClientRect() };
    }
    const { box } = lit;
    const px = (x - box.left) / box.width;
    const py = (y - box.top) / box.height;
    surface.style.setProperty('--px', `${(px * 100).toFixed(1)}%`);
    surface.style.setProperty('--py', `${(py * 100).toFixed(1)}%`);
    if (surface.classList.contains('scenario') && !reduced.matches) {
      surface.style.setProperty('--tilt-x', `${((0.5 - py) * 9).toFixed(2)}deg`);
      surface.style.setProperty('--tilt-y', `${((px - 0.5) * 11).toFixed(2)}deg`);
    }
  };
  window.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse') {
      return;
    }
    if (!queued) {
      requestAnimationFrame(paint);
    }
    queued = { target: event.target, x: event.clientX, y: event.clientY };
  }, { passive: true });
  document.addEventListener('pointerout', (event) => {
    const card = event.target.closest?.('.scenario');
    if (card && !card.contains(event.relatedTarget)) {
      card.style.setProperty('--tilt-x', '0deg');
      card.style.setProperty('--tilt-y', '0deg');
    }
  });
}

/** Slide a single marker between the options of a group. */
export function slidingMarker(group, isActive) {
  const marker = document.createElement('span');
  marker.className = 'marker';
  marker.setAttribute('aria-hidden', 'true');
  group.append(marker);
  let hovered = null;
  const places = new Map();
  const measure = () => {
    for (const child of group.children) {
      places.set(child, { left: child.offsetLeft, bottom: child.offsetTop + child.offsetHeight, width: child.offsetWidth });
    }
    move();
  };
  const move = () => {
    const target = hovered ?? [...group.children].find((child) => child !== marker && isActive(child));
    marker.classList.toggle('is-on', Boolean(target));
    const place = places.get(target);
    if (place) {
      marker.style.transform = `translate(${place.left}px, ${place.bottom}px) scaleX(${place.width / 100})`;
    }
  };
  group.addEventListener('pointerover', (event) => {
    hovered = [...group.children].find((child) => child !== marker && child.contains(event.target)) ?? hovered;
    move();
  });
  group.addEventListener('pointerleave', () => {
    hovered = null;
    move();
  });
  // Measured only when a size really changes (including the webfont arriving).
  const observer = new ResizeObserver(measure);
  observer.observe(group);
  [...group.children].forEach((child) => child !== marker && observer.observe(child));
  return move;
}
