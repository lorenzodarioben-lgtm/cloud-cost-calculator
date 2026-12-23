/**
 * Slider companions for number inputs.
 *
 * The number input stays the source of truth (and the keyboard and screen
 * reader control); the slider is a pointer-friendly twin. Wide ranges use a
 * logarithmic track so 10 GB and 10,000 GB are equally easy to reach.
 */

const STEPS = 1000;

function roundNicely(value, step) {
  // Keep three significant digits, then respect the input's own step.
  const magnitude = value > 0 ? 10 ** Math.max(0, Math.floor(Math.log10(value)) - 1) : 1;
  const unit = Math.max(step, magnitude / 2);
  const rounded = Math.round(value / unit) * unit;
  const digits = (String(step).split('.')[1] ?? '').length;
  return Number(rounded.toFixed(digits));
}

/** Track position (0-1) for a value. */
export function toTrack(value, { min, max, mode }) {
  const span = max - min;
  const offset = Math.min(span, Math.max(0, value - min));
  return mode === 'log' ? Math.log1p(offset) / Math.log1p(span) : offset / span;
}

/** Value for a track position (0-1). */
export function fromTrack(track, { min, max, mode, step }) {
  const span = max - min;
  if (mode === 'log') {
    return Math.min(max, min + roundNicely(Math.expm1(track * Math.log1p(span)), step));
  }
  const digits = (String(step).split('.')[1] ?? '').length;
  return Number((min + Math.round((track * span) / step) * step).toFixed(digits));
}

export function paintSlider(slider) {
  const min = Number(slider.min);
  const share = (Number(slider.value) - min) / (Number(slider.max) - min || 1);
  slider.style.setProperty('--fill', `${(share * 100).toFixed(2)}%`);
}

export function enhanceDials(root = document) {
  const pairs = [...root.querySelectorAll('input[data-slide]')].map((input) => {
    const scale = {
      min: Number(input.min),
      max: Number(input.dataset.slideMax ?? input.max),
      step: Number(input.step),
      mode: input.dataset.slide,
    };
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.className = 'slide';
    slider.min = '0';
    slider.max = String(STEPS);
    slider.step = '1';
    slider.tabIndex = -1;
    slider.setAttribute('aria-hidden', 'true');
    if (scale.min < 0) {
      slider.classList.add('is-centred');
    }
    input.closest('.dial').append(slider);

    slider.addEventListener('input', () => {
      input.value = fromTrack(Number(slider.value) / STEPS, scale);
      paintSlider(slider);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    slider.addEventListener('change', () => input.dispatchEvent(new Event('change', { bubbles: true })));
    const sync = () => {
      if (document.activeElement !== slider || !slider.matches(':active')) {
        slider.value = toTrack(Number(input.value) || 0, scale) * STEPS;
        paintSlider(slider);
      }
      slider.disabled = input.disabled;
    };
    input.addEventListener('input', sync);
    return sync;
  });
  return () => pairs.forEach((sync) => sync());
}
