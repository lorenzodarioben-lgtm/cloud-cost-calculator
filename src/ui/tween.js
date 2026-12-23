/** Small shared animation helpers for DOM readouts. */

const running = new Map();
let queued = false;
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

/** Replace text only when it differs: an equal write still costs a layout. */
export function setText(element, text) {
  if (element.textContent !== text) {
    element.textContent = text;
  }
}

function tick(now) {
  queued = false;
  for (const [element, item] of running) {
    const t = Math.min(1, (now - item.start) / item.duration);
    const eased = 1 - (1 - t) ** 4;
    item.value = item.from + (item.to - item.from) * eased;
    setText(element, item.format(t === 1 ? item.to : item.value));
    if (t === 1) {
      running.delete(element);
      element.tweenValue = item.to;
    }
  }
  if (running.size > 0) {
    queued = true;
    requestAnimationFrame(tick);
  }
}

/** Count an element's text from its current value to a new one. */
export function countTo(element, to, format, duration = 420) {
  const active = running.get(element);
  const from = active ? active.value : element.tweenValue;
  if (from === undefined || from === to || reduced.matches || document.hidden) {
    running.delete(element);
    element.tweenValue = to;
    setText(element, format(to));
    return;
  }
  running.set(element, { from, to, value: from, format, duration, start: performance.now() });
  element.tweenValue = from;
  if (!queued) {
    queued = true;
    requestAnimationFrame(tick);
  }
}
