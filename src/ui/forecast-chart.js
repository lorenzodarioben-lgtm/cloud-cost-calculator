/**
 * Interactive forecast chart.
 *
 * One series (projected monthly cost) with its low/high rate envelope, the
 * budget line, and a weather glyph per month. Shapes are resampled to a fixed
 * number of points, so any change of growth, horizon, or budget bends the
 * existing curve instead of replacing it.
 */

import { formatUsd } from '../calculator.js';

const SVG = 'http://www.w3.org/2000/svg';
const SAMPLES = 61;
const PAD = { top: 30, right: 24, bottom: 66, left: 64 };
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

const GLYPHS = { healthy: 'i-sun', 'no-budget': 'i-sun', watch: 'i-suncloud', risk: 'i-rain', over: 'i-storm' };

export function monthStatus(amount, budget) {
  if (!(budget > 0)) {
    return 'no-budget';
  }
  const percent = (amount / budget) * 100;
  return percent > 100 ? 'over' : percent >= 90 ? 'risk' : percent >= 75 ? 'watch' : 'healthy';
}

function compactUsd(value) {
  return value >= 1000
    ? `$${(value / 1000).toLocaleString('en-US', { maximumFractionDigits: value >= 10000 ? 0 : 1 })}k`
    : `$${value.toLocaleString('en-US', { maximumFractionDigits: value < 10 ? 2 : 0 })}`;
}

function niceStep(max) {
  const raw = max / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((m) => m * power).find((step) => step >= raw);
}

function make(name, className, parent) {
  const element = document.createElementNS(SVG, name);
  if (className) {
    element.setAttribute('class', className);
  }
  parent.append(element);
  return element;
}

export class ForecastChart {
  constructor(container, onScrub) {
    this.container = container;
    this.onScrub = onScrub;
    this.month = 1;
    this.values = new Float64Array(SAMPLES);
    this.targets = new Float64Array(SAMPLES);
    this.spread = 0;
    this.spreadTarget = 0;
    this.top = 1;
    this.topTarget = 1;
    this.budget = 0;
    this.budgetTarget = 0;
    this.drawn = false;

    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('role', 'img');
    svg.innerHTML = `
      <defs>
        <linearGradient id="fc-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#fff" stop-opacity="0.34" /><stop offset="1" stop-color="#fff" stop-opacity="0.02" />
        </linearGradient>
        <clipPath id="fc-over"><rect /></clipPath>
        <clipPath id="fc-under"><rect /></clipPath>
        <clipPath id="fc-reveal"><rect /></clipPath>
      </defs>`;
    this.svg = svg;
    this.overClip = svg.querySelector('#fc-over rect');
    this.underClip = svg.querySelector('#fc-under rect');
    this.revealClip = svg.querySelector('#fc-reveal rect');
    this.grid = make('g', 'fc-grid', svg);
    const plot = make('g', null, svg);
    plot.setAttribute('clip-path', 'url(#fc-reveal)');
    this.band = make('path', 'fc-band', plot);
    this.area = make('path', 'fc-area', plot);
    this.areaOver = make('path', 'fc-area-over', plot);
    this.areaOver.setAttribute('clip-path', 'url(#fc-over)');
    this.line = make('path', 'fc-line', plot);
    this.line.setAttribute('clip-path', 'url(#fc-under)');
    this.lineOver = make('path', 'fc-line is-over', plot);
    this.lineOver.setAttribute('clip-path', 'url(#fc-over)');
    this.budgetLine = make('line', 'fc-budget', svg);
    this.budgetLabel = make('text', 'fc-budget-label', svg);
    this.glyphs = make('g', 'fc-glyphs', svg);
    this.cursor = make('line', 'fc-cursor', svg);
    this.knob = make('circle', 'fc-knob', svg);
    this.knob.setAttribute('r', 7);
    container.append(svg);
    this.tip = document.createElement('div');
    this.tip.className = 'fc-tip';
    this.tip.setAttribute('aria-hidden', 'true');
    container.append(this.tip);

    const scrub = (event) => {
      if (!this.data || (event.pointerType === 'touch' && event.buttons === 0)) {
        return;
      }
      const box = svg.getBoundingClientRect();
      const share = (event.clientX - box.left - PAD.left) / (this.width - PAD.left - PAD.right);
      const month = Math.round(Math.min(1, Math.max(0, share)) * (this.data.length - 1)) + 1;
      if (month !== this.month) {
        this.onScrub(month);
      }
    };
    svg.addEventListener('pointermove', scrub);
    svg.addEventListener('pointerdown', scrub);

    this.resizer = new ResizeObserver(([entry]) => {
      this.width = entry.contentRect.width;
      this.height = entry.contentRect.height;
      if (this.width > 0) {
        svg.setAttribute('viewBox', `0 0 ${this.width} ${this.height}`);
        this.buildGlyphs();
        this.draw();
      }
    });
    this.resizer.observe(container);
  }

  update(forecast, variancePercent) {
    this.data = forecast.months.map((month) => month.amount);
    const count = this.data.length;
    for (let index = 0; index < SAMPLES; index += 1) {
      const at = (index / (SAMPLES - 1)) * (count - 1);
      const low = Math.floor(at);
      const high = Math.min(count - 1, low + 1);
      this.targets[index] = this.data[low] + (this.data[high] - this.data[low]) * (at - low);
    }
    this.spreadTarget = variancePercent / 100;
    const peak = Math.max(...this.data) * (1 + this.spreadTarget);
    this.budgetReal = forecast.budget;
    // A budget far above the curve would flatten it; label it off-chart instead.
    this.budgetFits = forecast.budget > 0 && (peak <= 0 || forecast.budget <= peak * 3);
    this.topTarget = Math.max(peak, this.budgetFits ? forecast.budget : 0, 0.01) * 1.14;
    this.budgetTarget = this.budgetFits ? forecast.budget : this.topTarget * 1.5;
    if (!this.drawn) {
      this.values.set(this.targets);
      this.top = this.topTarget;
      this.budget = this.budgetTarget;
      this.spread = this.spreadTarget;
      this.drawn = true;
    }
    this.svg.setAttribute('aria-label', `Projected monthly cost over ${count} months, from ${formatUsd(this.data[0])} to ${formatUsd(this.data.at(-1))}.`);
    this.month = Math.min(this.month, count);
    this.buildGlyphs();
    this.run();
  }

  setMonth(month) {
    this.month = month;
    this.draw();
  }

  /** Wipe the curve in from the left the first time it is seen. */
  reveal() {
    if (this.revealed) {
      return;
    }
    this.revealed = true;
    this.revealClip.animate?.([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], {
      duration: reduced.matches ? 0 : 1300,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
    });
  }

  run() {
    if (this.queued) {
      return;
    }
    this.queued = true;
    this.previous = performance.now();
    const tick = (now) => {
      const ease = reduced.matches ? 1 : 1 - Math.exp(-Math.min(0.05, (now - this.previous) / 1000) * 12);
      this.previous = now;
      let motion = 0;
      for (let index = 0; index < SAMPLES; index += 1) {
        const delta = this.targets[index] - this.values[index];
        this.values[index] += delta * ease;
        motion = Math.max(motion, Math.abs(delta));
      }
      for (const key of ['top', 'budget', 'spread']) {
        this[key] += (this[`${key}Target`] - this[key]) * ease;
      }
      motion = Math.max(
        motion / this.topTarget,
        Math.abs(this.topTarget - this.top) / this.topTarget,
        Math.abs(this.budgetTarget - this.budget) / this.topTarget,
        Math.abs(this.spreadTarget - this.spread),
      );
      this.draw();
      this.queued = motion > 0.0008;
      if (this.queued) {
        requestAnimationFrame(tick);
      }
    };
    requestAnimationFrame(tick);
  }

  x(share) {
    return PAD.left + share * (this.width - PAD.left - PAD.right);
  }

  y(value) {
    const height = this.height - PAD.top - PAD.bottom;
    return PAD.top + height * (1 - value / this.top);
  }

  buildGlyphs() {
    if (!this.data || !(this.width > 0)) {
      return;
    }
    const count = this.data.length;
    const room = Math.max(2, Math.floor((this.width - PAD.left - PAD.right) / 46));
    const stride = Math.ceil(count / room);
    const signature = `${this.width}|${this.height}|${this.data.map((v) => monthStatus(v, this.budgetReal)).join()}`;
    if (signature === this.glyphSignature) {
      return;
    }
    this.glyphSignature = signature;
    const parts = [];
    for (let index = 0; index < count; index += stride) {
      const x = count === 1 ? this.x(0) : this.x(index / (count - 1));
      const status = monthStatus(this.data[index], this.budgetReal);
      parts.push(`<g data-month="${index + 1}" data-status="${status}" transform="translate(${x.toFixed(1)} ${this.height - 44})"><use href="#${GLYPHS[status]}" x="-11" y="-11" width="22" height="22" /><text y="30">${index + 1}</text></g>`);
    }
    this.glyphs.innerHTML = parts.join('');
    this.stride = stride;
    this.now = null;
  }

  drawGrid() {
    const signature = `${this.width}|${this.height}|${this.top.toPrecision(4)}`;
    if (signature === this.gridSignature) {
      return;
    }
    this.gridSignature = signature;
    const step = niceStep(this.top);
    const lines = [];
    for (let value = 0; value < this.top; value += step) {
      const y = this.y(value).toFixed(1);
      lines.push(`<line x1="${PAD.left}" x2="${this.width - PAD.right}" y1="${y}" y2="${y}" /><text x="${PAD.left - 12}" y="${y}" dy="0.34em">${compactUsd(value)}</text>`);
    }
    this.grid.innerHTML = lines.join('');
  }

  draw() {
    if (!this.data || !(this.width > 0)) {
      return;
    }
    const floor = this.y(0).toFixed(1);
    const trace = (scale) => Array.from(this.values, (value, index) => `${this.x(index / (SAMPLES - 1)).toFixed(1)} ${this.y(value * scale).toFixed(1)}`);
    const line = trace(1);
    const path = `M${line.join('L')}`;
    const area = `${path}L${this.x(1)} ${floor}L${this.x(0)} ${floor}Z`;
    this.drawGrid();
    this.line.setAttribute('d', path);
    this.lineOver.setAttribute('d', path);
    this.area.setAttribute('d', area);
    this.areaOver.setAttribute('d', area);
    this.band.setAttribute('d', this.spread > 0.001
      ? `M${trace(1 + this.spread).join('L')}L${trace(Math.max(0, 1 - this.spread)).reverse().join('L')}Z`
      : '');

    const budgetY = this.budget < this.top ? this.y(this.budget) : -10;
    const clip = (rect, y, height) => {
      rect.setAttribute('x', 0);
      rect.setAttribute('width', this.width);
      rect.setAttribute('y', y);
      rect.setAttribute('height', Math.max(0, height));
    };
    const hasBudget = this.budgetReal > 0 && this.budgetFits;
    clip(this.overClip, 0, hasBudget ? budgetY : 0);
    clip(this.underClip, hasBudget ? budgetY : 0, this.height);
    clip(this.revealClip, 0, this.height);
    for (const [key, value] of Object.entries({ x1: PAD.left, x2: this.width - PAD.right, y1: budgetY, y2: budgetY })) {
      this.budgetLine.setAttribute(key, value);
    }
    // Sit at whichever end of the curve leaves more air around the line.
    const atStart = Math.abs(this.values[0] - this.budget) > Math.abs(this.values[SAMPLES - 1] - this.budget) && this.month > this.data.length / 3;
    this.budgetLabel.setAttribute('x', atStart ? PAD.left + 6 : this.width - PAD.right);
    this.budgetLabel.style.textAnchor = atStart ? 'start' : 'end';
    this.budgetLabel.setAttribute('y', hasBudget ? budgetY - 9 : PAD.top - 8);
    this.budgetLabel.textContent = this.budgetReal > 0
      ? `Budget ${formatUsd(this.budgetReal)}${hasBudget ? '' : ', above this chart'}`
      : 'No budget set';
    this.budgetLine.style.display = hasBudget ? '' : 'none';

    const count = this.data.length;
    const share = count === 1 ? 0 : (this.month - 1) / (count - 1);
    const sample = share * (SAMPLES - 1);
    const low = Math.floor(sample);
    const value = this.values[low] + (this.values[Math.min(SAMPLES - 1, low + 1)] - this.values[low]) * (sample - low);
    const x = this.x(share);
    const y = this.y(value);
    for (const [key, at] of Object.entries({ x1: x, x2: x, y1: PAD.top - 6, y2: this.height - PAD.bottom })) {
      this.cursor.setAttribute(key, at);
    }
    this.knob.setAttribute('cx', x);
    this.knob.setAttribute('cy', y);
    const now = Math.floor((this.month - 1) / (this.stride ?? 1)) * (this.stride ?? 1) + 1;
    if (now !== this.now) {
      this.glyphs.querySelector('.is-now')?.classList.remove('is-now');
      this.glyphs.querySelector(`[data-month="${now}"]`)?.classList.add('is-now');
      this.now = now;
    }
    const amount = this.data[this.month - 1];
    const status = monthStatus(amount, this.budgetReal);
    this.knob.dataset.status = status;
    const gap = this.budgetReal > 0
      ? `<span>${formatUsd(Math.abs(this.budgetReal - amount))} ${amount > this.budgetReal ? 'over budget' : 'to spare'}</span>`
      : '';
    const tip = `<b>${formatUsd(amount)}</b><span>Month ${this.month}</span>${gap}`;
    if (tip !== this.tipShown) {
      this.tipShown = tip;
      this.tip.innerHTML = tip;
    }
    const flip = x > this.width - 190;
    this.tip.style.transform = `translate(${(flip ? x - 14 : x + 14).toFixed(1)}px, ${Math.max(4, y - 78).toFixed(1)}px)${flip ? ' translateX(-100%)' : ''}`;
  }
}
