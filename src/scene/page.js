/**
 * Where things are on the page.
 *
 * Asking the browser for a position after the page has changed forces a layout
 * in the middle of a frame. Here positions are read only when the layout has
 * just settled, and everything that animates works from the remembered numbers.
 */

export const page = { scroll: 0, width: window.innerWidth, height: window.innerHeight };

const tracked = new Map();
const listeners = new Set();

export function measurePage() {
  page.scroll = window.scrollY;
  page.width = window.innerWidth;
  page.height = window.innerHeight;
  for (const [element, place] of tracked) {
    const box = element.getBoundingClientRect();
    place.top = box.top + page.scroll;
    place.bottom = box.bottom + page.scroll;
  }
  listeners.forEach((listener) => listener());
}

// Observers run right after layout, when reading positions costs nothing.
const observer = new ResizeObserver(measurePage);
observer.observe(document.body);

/** Follow an element. Returns its live top and bottom, in page coordinates. */
export function track(element) {
  let place = tracked.get(element);
  if (!place) {
    place = { top: 0, bottom: 0 };
    tracked.set(element, place);
    observer.observe(element);
  }
  return place;
}

/** Call back after every scroll and every change of layout. */
export function onPageMove(listener) {
  listeners.add(listener);
}

window.addEventListener('resize', measurePage, { passive: true });
window.addEventListener('scroll', () => {
  page.scroll = window.scrollY;
  listeners.forEach((listener) => listener());
}, { passive: true });
