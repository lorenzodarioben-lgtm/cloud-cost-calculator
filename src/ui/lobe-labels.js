/**
 * Service labels planted at the feet of the towers, one stem each.
 * They are real buttons: hover lights the tower, click opens its controls.
 */

import { formatPercent, formatUsd } from '../calculator.js';
import { track } from '../scene/page.js';
import { setText } from './tween.js';

const GAP = 10;
const ROW = 50;

export class LobeLabels {
  constructor({ layer, onHover, onSelect }) {
    this.foot = track(document.querySelector('.hero-foot'));
    // Widths arrive after layout, so reading them never forces one.
    this.sizes = new ResizeObserver((entries) => entries.forEach(({ target, borderBoxSize: [box] }) => {
      this.items.get(target.dataset.lobe).width = box.inlineSize;
    }));
    this.box = layer.querySelector('[data-lobe-labels]');
    this.layer = layer;
    this.onHover = onHover;
    this.onSelect = onSelect;
    this.items = new Map();
  }

  item(id) {
    let item = this.items.get(id);
    if (!item) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'lobe-label';
      button.dataset.lobe = id;
      button.style.setProperty('--lamp', `var(--svc-${id})`);
      button.innerHTML = '<i aria-hidden="true"></i><span></span><strong></strong><small></small>';
      button.addEventListener('pointerenter', () => this.onHover(id));
      button.addEventListener('pointerleave', () => this.onHover(null));
      button.addEventListener('focus', () => this.onHover(id));
      button.addEventListener('blur', () => this.onHover(null));
      button.addEventListener('click', () => this.onSelect(id));
      this.box.append(button);
      item = { button, x: null, y: 0, width: 0 };
      this.items.set(id, item);
      this.sizes.observe(button);
    }
    return item;
  }

  update(estimate, lobes) {
    this.rows = estimate.services
      .filter((service) => service.enabled && service.amount > 0)
      .map((service) => {
        const item = this.item(service.id);
        const [, name, amount, share] = item.button.children;
        setText(name, service.label);
        setText(amount, formatUsd(service.amount));
        setText(share, formatPercent(estimate.total > 0 ? (service.amount / estimate.total) * 100 : 0));
        return { id: service.id, item, lobe: lobes.find((lobe) => lobe.id === service.id) };
      })
      .sort((a, b) => a.lobe.springs.x.target - b.lobe.springs.x.target);
    const live = new Set(this.rows.map((row) => row.id));
    for (const [id, item] of this.items) {
      item.live = live.has(id);
      item.button.tabIndex = item.live ? 0 : -1;
    }
  }

  /** Called once per rendered frame. */
  place(scene) {
    if (!this.rows) {
      return;
    }
    const stage = scene.stage?.name;
    const wide = scene.viewWidth >= 960;
    const visible = wide && scene.intro > 0.8 && stage === 'hero' && scene.scroll < 0.35;
    if (visible !== this.visible) {
      this.visible = visible;
      this.layer.classList.toggle('is-visible', visible);
    }
    if (!visible) {
      return;
    }

    // Labels keep clear of the controls at the bottom of the opening view.
    const floor = this.foot.top - 62;
    // Two staggered rows: a label drops to the second when the first is full.
    const ends = [-Infinity, -Infinity];
    for (const { item, lobe } of this.rows) {
      const half = item.width / 2;
      const wanted = Math.min(scene.viewWidth - half - 20, Math.max(half + 20, lobe.screen.footX));
      const row = wanted - half > ends[0] + GAP ? 0 : wanted - half > ends[1] + GAP || ends[1] <= ends[0] ? 1 : 0;
      const x = Math.max(wanted, ends[row] + GAP + half);
      ends[row] = x + half;
      const y = floor - (row === 0 ? ROW : 0) - scene.scroll * scene.viewHeight;
      if (item.x === null) {
        item.x = x;
        item.y = y;
      }
      item.x += (x - item.x) * 0.2;
      item.y += (y - item.y) * 0.2;
      const stem = Math.max(24, item.y - (lobe.screen.y * 0.62 + lobe.screen.top * 0.38));
      item.button.style.setProperty('--reach', `${(lobe.screen.footX - item.x).toFixed(0)}px`);
      item.button.style.transform = `translate3d(${(item.x - half).toFixed(1)}px, ${item.y.toFixed(1)}px, 0)`;
      item.button.style.setProperty('--stem', `${stem.toFixed(0)}px`);
    }
    for (const [id, item] of this.items) {
      const on = !item.live ? 'off' : scene.highlight === id ? 'lit' : scene.highlight ? 'dim' : 'on';
      if (item.state !== on) {
        item.state = on;
        item.button.dataset.state = on;
      }
    }
  }
}
