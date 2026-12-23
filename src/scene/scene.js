/**
 * Scene controller: connects the estimate, the pointer, and the page scroll to
 * the renderer. It owns every spring, so any change (a preset, a drag, a theme
 * switch) can interrupt any other without a visible cut.
 *
 * There is one world. Scrolling does not move pictures around; it flies the
 * camera. Elements marked `data-stage` name the view they want.
 */

import { formatUsd } from '../calculator.js';
import { SERVICE_COLORS } from '../charts.js';
import { LOBE_IDS, layoutCloud, towerBalls } from './cloud-model.js';
import { buildBolt } from './lightning.js';
import { PriceWriter, buildAtlas, fontReady } from './numerals.js';
import { measurePage, page, track } from './page.js';
import { MAX_SCALE, QualityControl } from './quality.js';
import { MIST_HIDES, SkyRenderer } from './renderer.js';
import { BALLS_PER_TOWER, LENS } from './shaders.js';
import { hexToLinear, interfaceTones, skyAt, stormLevel } from './sky.js';

const PRICE_DEPTH = 5.2;
const PIVOT = [0, 1, 1];

/** Critically damped spring; stable at any frame time and safe to retarget. */
class Spring {
  constructor(value = 0, response = 0.5) {
    this.value = value;
    this.target = value;
    this.velocity = 0;
    this.omega = (Math.PI * 2) / response;
  }

  step(dt) {
    const x = this.value - this.target;
    const decay = Math.exp(-this.omega * dt);
    const temp = (this.velocity + this.omega * x) * dt;
    this.velocity = (this.velocity - this.omega * temp) * decay;
    this.value = this.target + (x + temp) * decay;
    return this.value;
  }

  snap(value) {
    this.value = value;
    this.target = value;
    this.velocity = 0;
  }

  get resting() {
    return Math.abs(this.value - this.target) < 0.0006 && Math.abs(this.velocity) < 0.002;
  }
}

function smooth(low, high, value) {
  const t = Math.min(1, Math.max(0, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
}

function clamp(value, low, high) {
  return Math.min(high, Math.max(low, value));
}

function normalize(v) {
  const length = Math.hypot(...v) || 1;
  return v.map((value) => value / length);
}

function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

const SCALE_KEY = 'cloud-cost-calculator-render-scale';

/** The resolution that suited this device last time, so it need not re-learn. */
function rememberedScale() {
  try {
    return clamp(Number(localStorage.getItem(SCALE_KEY)) || 0.56, 0.34, MAX_SCALE);
  } catch {
    return 0.56;
  }
}

function rememberScale(scale) {
  try {
    localStorage.setItem(SCALE_KEY, scale.toFixed(2));
  } catch {
    /* Private browsing: it is only a head start. */
  }
}

export class SkyScene {
  constructor({ canvas, daylight, reducedMotion }) {
    this.canvas = canvas;
    this.still = reducedMotion;
    this.renderer = new SkyRenderer(canvas);
    this.writer = new PriceWriter();
    this.quality = new QualityControl(rememberedScale());
    this.refresh = 16.7;
    this.beats = [];
    this.stages = [...document.querySelectorAll('[data-stage]')]
      .map((element) => ({ element, name: element.dataset.stage, place: track(element) }));
    this.time = 40;
    this.day = daylight ? 1 : 0;
    this.dayTarget = this.day;
    this.storm = new Spring(0, 0.9);
    this.rain = new Spring(0, 1.1);
    this.gust = new Spring(0, 1.6);
    this.priceShown = new Spring(1, 0.7);
    this.scrim = new Spring(1, 0.9);
    this.mist = new Spring(0, 1.1);
    this.yaw = new Spring(0, 0.7);
    this.lean = [new Spring(0, 1.1), new Spring(0, 1.1)];
    // Eye, look-at, and lens shift: eight numbers that describe the view.
    this.view = Array.from({ length: 8 }, () => new Spring(0, 1.7));
    this.lobes = LOBE_IDS.map((id, index) => ({
      id,
      index,
      color: hexToLinear(SERVICE_COLORS[id]),
      amount: 0,
      share: 0,
      springs: { x: new Spring(0, 0.95), y: new Spring(0, 0.95), z: new Spring(0, 0.95), r: new Spring(0, 0.95) },
      glow: new Spring(0, 0.45),
      screen: { x: 0, y: 0, r: 0, foot: 0, top: 0 },
    }));
    this.highlight = null;
    this.focus = null;
    this.spin = 0;
    this.pointer = { x: 0.5, y: 0.5, vx: 0, vy: 0, inside: false };
    this.lamp = { x: 0, y: 1, z: -1, w: new Spring(0, 0.6) };
    this.drift = 0;
    this.flash = 0;
    this.flashAge = 99;
    this.flashAt = [0, 0];
    this.nextStrike = 0;
    this.pendingFrames = 0;
    this.elapsed = 0;
    this.offstage = false;
    this.intro = reducedMotion ? 1 : 0;
    this.running = false;
    this.listeners = { frame: null, strike: null, stage: null, tones: null };
    this.balls = new Float32Array(LOBE_IDS.length * BALLS_PER_TOWER * 4);
    this.cores = new Float32Array(LOBE_IDS.length * 4);
    this.glows = new Float32Array(LOBE_IDS.length * 4);
    this.tick = this.tick.bind(this);
  }

  async start() {
    // The type is measured while the driver compiles, so neither waits.
    const typeset = fontReady().then(async (font) => ({ font, atlas: await buildAtlas() }));
    await this.renderer.ready();
    const { font, atlas } = await typeset;
    this.setType(atlas);
    if (!font.loaded) {
      font.later.then(async () => this.setType(await buildAtlas()), () => {});
    }
    this.bindEvents();
    measurePage();
    this.measure();
    this.locate();
    this.pose().forEach((value, index) => this.view[index].snap(value));
    if (page.scroll > page.height * 0.5) {
      this.intro = 1;
    }
    // Drivers finish compiling on first use. Get that over with behind the
    // still page, so the opening plays from its first frame without a hitch.
    for (let frame = 0; frame < 2; frame += 1) {
      this.step(0.001);
      await this.renderer.settled();
    }
    this.running = true;
    this.previousTime = performance.now();
    this.wake();
  }

  setType({ data, advance }) {
    this.renderer.setAtlas(data);
    this.writer.advance = advance;
    this.writer.write(this.writer.text, true);
    this.wake();
  }

  bindEvents() {
    window.addEventListener('resize', () => this.measure(), { passive: true });
    window.addEventListener('scroll', () => this.wake(), { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        rememberScale(this.quality.scale);
      } else {
        this.previousTime = performance.now();
        this.wake();
      }
    });
    window.addEventListener('pointermove', (event) => {
      const x = event.clientX / this.viewWidth;
      const y = 1 - event.clientY / this.viewHeight;
      if (this.pointer.inside) {
        this.pointer.vx += (x - this.pointer.x) * 14;
        this.pointer.vy += (y - this.pointer.y) * 14;
      }
      Object.assign(this.pointer, { x, y, inside: true, onScene: !event.target.closest?.('[data-desk], .bar') });
      this.pendingFrames = Math.max(this.pendingFrames, 40);
      if (this.drag) {
        const delta = event.clientX - this.drag.x;
        this.drag.x = event.clientX;
        this.drag.moved += Math.abs(delta);
        // Resist towards the ends so the view never turns behind the price.
        const give = 1 - Math.min(1, Math.abs(this.yaw.target) / 0.72) * (Math.sign(delta) === Math.sign(this.yaw.target) ? 1 : 0);
        this.yaw.target += delta * 0.0022 * give;
        this.spin = delta * 0.0022;
      }
    }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => { this.pointer.inside = false; });
    document.querySelectorAll('[data-orbit]').forEach((element) => {
      element.addEventListener('pointerdown', (event) => {
        if (event.button === 0 && !event.target.closest('[data-desk], a, button, input, select, label')) {
          clearTimeout(this.homing);
          this.yaw.omega = (Math.PI * 2) / 0.6;
          this.drag = { x: event.clientX, moved: 0 };
          element.classList.add('is-grabbed');
        }
      });
    });
    const release = () => {
      if (this.drag) {
        this.yaw.target = clamp(this.yaw.target + this.spin * 5, -0.72, 0.72);
        this.dragged = this.drag.moved > 5;
        this.homing = setTimeout(() => {
          this.yaw.target = 0;
          this.yaw.omega = (Math.PI * 2) / 3;
          this.wake();
        }, 1800);
        this.drag = null;
        document.querySelectorAll('.is-grabbed').forEach((element) => element.classList.remove('is-grabbed'));
      }
    };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    this.canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      this.running = false;
      document.documentElement.classList.add('no-sky');
    });
  }

  measure() {
    this.viewWidth = page.width;
    this.viewHeight = page.height;
    this.aspect = this.viewWidth / this.viewHeight;
    this.wake();
  }

  /** Request frames. With reduced motion the loop only runs when asked. */
  wake() {
    this.pendingFrames = 40;
    if (this.running && !this.queued) {
      this.queued = true;
      requestAnimationFrame(this.tick);
    }
  }

  /** Feed a new estimate. `amount` lets the forecast preview a later month. */
  setEstimate(estimate, amount = estimate.total) {
    const ratio = estimate.total > 0 ? amount / estimate.total : 0;
    const layout = layoutCloud({ services: estimate.services.map((s) => ({ ...s, amount: s.amount * ratio })) });
    layout.lobes.forEach((lobe, index) => {
      const own = this.lobes[index];
      own.amount = lobe.amount;
      own.share = lobe.share;
      if (lobe.r > 0) {
        if (own.springs.r.value < 0.02) {
          // A new service rises where it belongs rather than flying in.
          own.springs.x.snap(lobe.x);
          own.springs.y.snap(-lobe.r * 1.4);
          own.springs.z.snap(lobe.z);
        }
        own.springs.x.target = lobe.x;
        own.springs.y.target = 0;
        own.springs.z.target = lobe.z;
      } else {
        own.springs.y.target = -1;
      }
      own.springs.r.target = lobe.r;
    });
    this.span = Math.max(3, layout.width || 0);
    const percent = estimate.budget > 0 ? (amount / estimate.budget) * 100 : null;
    const wasOver = this.over;
    this.over = percent !== null && percent > 100;
    this.storm.target = stormLevel(percent);
    this.rain.target = this.over ? Math.min(1, 0.4 + (percent - 100) / 120) : 0;
    this.writer.write(formatUsd(amount), !this.running);
    if (this.over && !wasOver && this.running) {
      this.nextStrike = this.time + 0.45;
    }
    this.wake();
  }

  setDaylight(daylight, instant = false) {
    this.dayTarget = daylight ? 1 : 0;
    if (instant || this.still) {
      this.day = this.dayTarget;
    }
    this.wake();
  }

  setHighlight(id) {
    this.highlight = id;
    this.wake();
  }

  /** Fly to one tower while the workload is being edited. */
  setFocus(id) {
    this.focus = id;
    this.wake();
  }

  /** A gust: used when the workload moves to another region or preset. */
  blow(strength = 1) {
    this.gust.value += strength;
    this.wake();
  }

  /** Light the cloud from inside at a viewport point. */
  spark(x, y) {
    const at = this.reach((x - this.viewWidth / 2) / this.viewHeight, (this.viewHeight / 2 - y) / this.viewHeight, 0);
    if (at) {
      this.flashPosition = at;
      this.flashAt = [(x - this.viewWidth / 2) / this.viewHeight, (this.viewHeight / 2 - y) / this.viewHeight];
      this.flashAge = 0;
      this.quiet = true;
      this.wake();
    }
  }

  strike() {
    if (this.still || !this.camera) {
      return;
    }
    const active = this.lobes.filter((lobe) => lobe.springs.r.value > 0.1);
    if (active.length === 0) {
      return;
    }
    const lobe = active[Math.floor(Math.random() * active.length)];
    const { x, z, r } = lobe.springs;
    const top = [x.value, r.value * 2.1, z.value];
    this.flashPosition = [x.value, r.value * 1.3, z.value - r.value * 0.5];
    this.flashAge = 0;
    this.quiet = false;
    const to = this.project(top).slice(0, 2);
    this.flashAt = to;
    this.renderer.setBolt(buildBolt([to[0] + (Math.random() - 0.5) * 0.5, 0.56], to));
    this.listeners.strike?.();
  }

  /** The stage under the middle of the screen decides the view. */
  locate() {
    const line = page.scroll + this.viewHeight * 0.55;
    const found = this.stages.find(({ place }) => place.top <= line && place.bottom > line) ?? this.stage ?? this.stages[0];
    this.scroll = clamp((page.scroll - found.place.top) / this.viewHeight, -1, 3);
    if (found !== this.stage) {
      this.stage = found;
      document.documentElement.dataset.activeStage = this.stage.name;
      this.listeners.stage?.(this.stage.name);
    }
  }

  /** Eye, look-at, and lens shift for the current stage. */
  pose() {
    const wide = clamp(this.aspect / 1.6, 0.3, 1.25);
    const split = this.viewWidth >= 960;
    const { name } = this.stage;
    if (name === 'workload') {
      const lobe = this.lobes.find((item) => item.id === this.focus && item.springs.r.target > 0)
        ?? this.lobes.reduce((best, item) => (item.springs.r.target > best.springs.r.target ? item : best));
      const r = Math.max(0.5, lobe.springs.r.target);
      const x = lobe.springs.x.target * this.spread;
      const z = lobe.springs.z.target;
      const side = x > 0 ? -1 : 1;
      return [x + side * 1.5, r * 0.8 + 0.85, z - 3.9 - r * 2.5, x, r * 1.02, z, split ? this.aspect * 0.235 : 0, split ? 0.09 : 0.2];
    }
    if (name === 'forecast') {
      return [split ? -3.6 : -0.6, 1.9, -15.6, 0.2, 2.5, 3, split ? this.aspect * 0.215 : 0, split ? 0.12 : -0.17];
    }
    if (name === 'export') {
      return [6.4 * wide, 0.95, -8.4, -0.2, 2.3, 4, 0, 0.02];
    }
    if (name === 'rest') {
      return [0, 0.35, -7.5, 0, 0.5, 6, 0, 0];
    }
    return [0, 1.5 - clamp(this.scroll, 0, 1) * 0.9, -9.6 + clamp(this.scroll, 0, 1) * 2.4, 0, 2.05, 2, 0, 0.055];
  }

  /** World point to frame coordinates (origin centre, unit = view height). */
  project(point) {
    const { eye, view, shift } = this.camera;
    const to = [point[0] - eye[0], point[1] - eye[1], point[2] - eye[2]];
    const depth = Math.max(0.05, to[0] * view[6] + to[1] * view[7] + to[2] * view[8]);
    return [
      (to[0] * view[0] + to[1] * view[1] + to[2] * view[2]) / (depth * LENS) + shift[0],
      (to[0] * view[3] + to[1] * view[4] + to[2] * view[5]) / (depth * LENS) + shift[1],
      depth,
    ];
  }

  /** Where a ray through a frame point meets the plane of depth `z`. */
  reach(px, py, z) {
    const { eye, view, shift } = this.camera ?? {};
    if (!eye) {
      return null;
    }
    const a = (px - shift[0]) * LENS;
    const b = (py - shift[1]) * LENS;
    const ray = [0, 1, 2].map((axis) => view[axis] * a + view[3 + axis] * b + view[6 + axis]);
    if (ray[2] < 0.05) {
      return null;
    }
    const t = (z - eye[2]) / ray[2];
    return [eye[0] + ray[0] * t, clamp(eye[1] + ray[1] * t, -0.3, 5), z];
  }

  tick(now) {
    this.queued = false;
    if (!this.running || document.hidden) {
      return;
    }
    const delta = now - this.previousTime;
    this.previousTime = now;
    this.pendingFrames -= 1;
    if (!this.still || this.pendingFrames > 0) {
      this.queued = true;
      requestAnimationFrame(this.tick);
    }
    this.quality.sample(delta);
    this.pace(delta);
    this.elapsed += delta;
    if (this.elapsed < this.frameBudget() - this.refresh * 0.35) {
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, this.elapsed / 1000));
    this.elapsed = 0;
    this.step(dt);
  }

  /** Learn the display's own rhythm: the middle of the last 31 frame times. */
  pace(delta) {
    this.beats.push(delta);
    if (this.beats.length === 31) {
      this.refresh = clamp(this.beats.sort((a, b) => a - b)[15], 4, 34);
      this.beats.length = 0;
    }
  }

  /**
   * Shortest useful time between drawn frames, in ms. Anything the reader is
   * moving runs at the display's own rate; idle drift does not need 120 Hz,
   * and a view mostly covered by panels needs even less.
   */
  frameBudget() {
    if (this.pendingFrames > 0 || this.drag || this.intro < 1 || this.day !== this.dayTarget) {
      return 0;
    }
    // Always a whole number of refreshes, so the drift advances evenly.
    const wanted = this.offstage ? 33.3 : 16.7;
    return Math.max(1, Math.floor(wanted / this.refresh + 0.2)) * this.refresh;
  }

  step(dt) {
    const { renderer, writer, pointer } = this;
    if (!this.still) {
      this.time += dt;
      this.intro = Math.min(1, this.intro + dt / 3.1);
    }
    const settle = this.still ? 10 : dt;
    if (this.day !== this.dayTarget) {
      const direction = Math.sign(this.dayTarget - this.day);
      this.day = clamp(this.day + (direction * dt) / 2.8, 0, 1);
      if (Math.abs(this.day - this.dayTarget) < 0.002) {
        this.day = this.dayTarget;
      }
      this.wake();
    }

    // Scroll, smoothed, carries the vapour past inside the cloud.
    const travelled = page.scroll / this.viewHeight;
    this.travel = (this.travel ?? travelled) + (travelled - (this.travel ?? travelled)) * (1 - Math.exp(-dt * 11));

    // Camera: a spring towards the stage's view, plus orbit, sway, and lean.
    this.locate();
    const narrow = this.aspect < 0.95;
    this.spread = clamp(this.aspect / 1.55, 0.36, 1) * Math.min(1, 12.4 / (this.span ?? 6));
    const { name } = this.stage;
    this.offstage = name === 'rest';
    this.priceShown.target = name === 'workload' || name === 'rest' ? 0 : 1;
    this.mist.target = name === 'rest' ? 1 : 0;
    this.scrim.target = name === 'hero' ? 1 : 0.45;
    for (const spring of [this.storm, this.rain, this.gust, this.priceShown, this.scrim, this.mist, this.yaw]) {
      spring.step(settle);
    }
    this.pose().forEach((value, index) => { this.view[index].target = value; });
    const [ex, ey, ez, lx, ly, lz, sx, sy] = this.view.map((spring) => spring.step(settle));
    const lively = pointer.inside && !this.still;
    this.lean[0].target = lively ? pointer.x - 0.5 : 0;
    this.lean[1].target = lively ? pointer.y - 0.5 : 0;
    const leanX = this.lean[0].step(settle);
    const leanY = this.lean[1].step(settle);
    const idle = this.still ? 0 : 1;
    // The opening rises out of the cloud sea and into the view.
    const rise = 1 - (1 - this.intro) ** 3.2;
    const turn = this.yaw.value + leanX * 0.1 + Math.sin(this.time * 0.11) * 0.014 * idle;
    const [cosine, sine] = [Math.cos(turn), Math.sin(turn)];
    const around = [ex - PIVOT[0], ez - PIVOT[2]];
    const eye = [
      PIVOT[0] + around[0] * cosine + around[1] * sine,
      ey + leanY * 0.5 + Math.sin(this.time * 0.17) * 0.03 * idle - (1 - rise) * 2.1,
      PIVOT[2] - around[0] * sine + around[1] * cosine - (1 - rise) * 3.4,
    ];
    const forward = normalize([lx - eye[0], ly - eye[1] + (1 - rise) * 1.2, lz - eye[2]]);
    const right = normalize(cross([0, 1, 0], forward));
    const up = cross(forward, right);
    const camera = { eye, view: new Float32Array([...right, ...up, ...forward]), shift: [sx, sy] };
    const moved = this.camera
      ? Math.hypot(...eye.map((value, axis) => value - this.camera.eye[axis])) + Math.hypot(...forward.map((value, axis) => value - this.camera.view[6 + axis])) * 6
      : 1;
    this.camera = camera;

    // Sun and moon.
    const night = 1 - this.day;
    const sunUp = smooth(0.3, 1, this.day);
    const moonUp = smooth(0.3, 1, night);
    const offset = clamp(this.aspect * 0.34, 0.12, 0.56);
    const sunSky = normalize([-offset * LENS, -0.09 + sunUp * 0.2, 1]);
    const moonSky = normalize([offset * LENS * 1.12, -0.14 + moonUp * (narrow ? 0.42 : 0.44), 1]);
    const source = this.day > 0.42 ? sunSky : moonSky;
    // Shading light comes a little higher and nearer than the disc, so the
    // faces turned to the reader keep their modelling.
    const sun = normalize([source[0] * 1.35, Math.max(0.12, source[1]) + 0.42, source[2] * 0.18 - 0.12]);

    // Towers.
    let towerCount = 0;
    let ballCount = 0;
    let changed = this.baked !== true;
    for (const lobe of this.lobes) {
      const { x, y, z, r } = lobe.springs;
      const lit = this.highlight === lobe.id || (name === 'workload' && this.highlight === null && this.focus === lobe.id);
      const others = (this.highlight !== null || (name === 'workload' && this.focus)) && !lit;
      lobe.glow.target = lit ? 1.5 : (0.1 + 0.34 * night) * (others ? 0.3 : 1);
      changed ||= ![x, y, z, r, lobe.glow].every((spring) => spring.resting);
      for (const spring of [x, y, z, r, lobe.glow]) {
        spring.step(settle);
      }
      const wx = x.value * this.spread;
      lobe.world = [wx, y.value, z.value];
      const foot = this.project([wx, 0.1, z.value - r.value * 0.9]);
      const middle = this.project([wx, r.value * 0.95 + y.value, z.value]);
      const crown = this.project([wx, r.value * 2.3 + y.value, z.value]);
      lobe.screen.x = middle[0] * this.viewHeight + this.viewWidth / 2;
      lobe.screen.y = this.viewHeight / 2 - middle[1] * this.viewHeight;
      lobe.screen.r = (r.value / (middle[2] * LENS)) * this.viewHeight;
      lobe.screen.foot = this.viewHeight / 2 - foot[1] * this.viewHeight;
      lobe.screen.footX = foot[0] * this.viewHeight + this.viewWidth / 2;
      lobe.screen.top = this.viewHeight / 2 - crown[1] * this.viewHeight;
      if (r.value < 0.03) {
        continue;
      }
      for (const [bx, by, bz, br] of towerBalls(wx, z.value, r.value, lobe.index)) {
        this.balls.set([bx, by + y.value, bz, br], ballCount * 4);
        ballCount += 1;
      }
      this.cores.set([wx, y.value + r.value * 0.72, z.value, r.value], towerCount * 4);
      this.glows.set([...lobe.color, lobe.glow.value], towerCount * 4);
      towerCount += 1;
    }
    changed ||= this.spread !== this.bakedSpread || this.day !== this.bakedDay;
    if (changed && this.mist.value > MIST_HIDES) {
      // Nobody can see the towers now; catch up on the way out.
      this.baked = false;
    } else if (changed) {
      renderer.bakeShape({ balls: this.balls, ballCount, cores: this.cores, glow: this.glows, towerCount, sun });
      this.baked = true;
      this.bakedSpread = this.spread;
      this.bakedDay = this.day;
    }

    const storm = this.storm.value;
    const palette = skyAt(storm, this.day);
    const fair = 1 - smooth(0.9, 2.5, storm);
    const strength = (0.55 + 0.45 * Math.max(sunUp, moonUp)) * (0.62 + 0.38 * this.day) * (1 - 0.4 * Math.min(1, storm / 3));
    const lightColor = palette.light.map((value) => value * strength);
    const tones = this.dye(settle);

    this.flashAge += dt;
    const age = this.flashAge;
    this.flash = Math.exp(-age * 8) + (age > 0.2 && !this.quiet ? 0.55 * Math.exp(-(age - 0.2) * 7) : 0);
    if (this.over && !this.still && this.time > this.nextStrike && this.intro > 0.8) {
      this.strike();
      this.nextStrike = this.time + 5 + Math.random() * 7;
    }

    // The price stands on the sea behind the range, as wide as the view allows.
    writer.step(this.still ? 10 : dt, this.touch);
    const across = this.aspect * LENS * (PRICE_DEPTH + 9.6);
    const size = Math.min((across * (narrow ? 0.9 : 0.8)) / Math.max(1.6, writer.width), 5.3);
    const standing = narrow ? 3.6 : 0.72;
    const price = [-(writer.width * size) / 2, standing + (1 - rise) * -1.5, PRICE_DEPTH, size];

    // Where the pointer meets the face of the price, in its own units.
    const face = lively && pointer.onScene ? this.reach((pointer.x - 0.5) * this.aspect, pointer.y - 0.5, PRICE_DEPTH) : null;
    this.touch = face ? [(face[0] - price[0]) / size, (face[1] - price[1]) / size] : null;

    // The pointer carries a lamp just in front of the range.
    const at = this.reach((pointer.x - 0.5) * this.aspect, pointer.y - 0.5, -0.6);
    if (at) {
      const follow = 1 - Math.exp(-dt * 9);
      ['x', 'y', 'z'].forEach((axis, index) => { this.lamp[axis] += (at[index] - this.lamp[axis]) * follow; });
    }
    this.lamp.w.target = lively && pointer.onScene ? 0.34 + 0.5 * night : 0;
    this.lamp.w.step(settle);

    const speed = Math.min(1, Math.hypot(pointer.vx, pointer.vy));
    const trailPointer = [pointer.x, pointer.y, pointer.vx, pointer.vy];
    pointer.vx *= Math.exp(-dt * 16);
    pointer.vy *= Math.exp(-dt * 16);
    this.drift += dt * (0.0017 + Math.abs(this.gust.value) * 0.03) * idle;
    const sunAt = this.project([eye[0] + sunSky[0] * 100, eye[1] + sunSky[1] * 100, eye[2] + sunSky[2] * 100]);
    const moonAt = this.project([eye[0] + moonSky[0] * 100, eye[1] + moonSky[1] * 100, eye[2] + moonSky[2] * 100]).slice(0, 2);
    // On a phone the discs would sit behind text everywhere but the opening.
    const discs = narrow ? smooth(0.5, 1, this.scrim.value) : 1;
    const accent = this.over ? [1, 0.3, 0.32] : palette.light;

    renderer.resize(this.viewWidth, this.viewHeight, Math.min(window.devicePixelRatio || 1, this.quality.sharpness), this.quality.scale);
    renderer.render({
      time: this.time,
      camera,
      palette,
      lightColor,
      sun,
      sunSky: this.day > 0.42 ? sunSky : moonSky,
      sunDisc: smooth(0.3, 0.7, this.day) * discs,
      moonAt,
      // It sets behind the bar instead of sliding under the buttons there.
      moonDisc: smooth(0.4, 0.85, night) * discs * (1 - smooth(0.38, 0.44, moonAt[1])),
      sunScreen: [sunAt[0], sunAt[1], smooth(0.35, 0.8, this.day) * fair * 0.55 * discs, 0],
      storm,
      swell: 1 + storm * 0.16,
      drift: [this.drift, this.drift * 0.35],
      wind: [this.drift * 0.9, this.drift * 0.3],
      flash: [...(this.flashPosition ?? [0, 0, 0]), this.flash],
      flashAt: this.flashAt,
      bolt: this.quiet ? 0 : this.flash,
      lamp: [this.lamp.x, this.lamp.y, this.lamp.z, this.lamp.w.value],
      lampColor: this.day > 0.5 ? [1, 0.82, 0.55] : [1, 0.72, 0.42],
      pointer: trailPointer,
      trailDecay: Math.exp(-dt * 1.5),
      blend: clamp(0.1 + 0.16 * speed + moved * 1.4 + Math.abs(this.gust.value) * 0.1, 0.1, 0.42),
      slots: writer.places,
      characters: writer.characters,
      slotCount: writer.count,
      price,
      priceWidth: writer.width,
      priceAlpha: this.priceShown.value * smooth(0.18, 0.5, this.intro),
      emission: 0.25 + 0.55 * night,
      tint: accent,
      stars: smooth(0.4, 0, this.day) * fair,
      fog: 1 - smooth(0.02, 0.5, this.intro),
      scrim: this.scrim.value,
      mist: this.mist.value,
      scroll: this.travel,
      paper: tones.paper,
      rain: this.rain.value * smooth(0.6, 1, this.intro),
      slant: 0.12 + this.gust.value * 0.2,
    });
    this.listeners.frame?.(this);
  }

  /** Publish the sky's tones, so the interface is lit by the same weather. */
  dye(dt) {
    const wanted = interfaceTones(skyAt(this.storm.value, this.dayTarget), this.dayTarget === 1);
    if (this.tones) {
      const ease = 1 - Math.exp(-dt * 5);
      for (const tone of ['ink', 'paper']) {
        this.tones[tone] = this.tones[tone].map((value, axis) => value + (wanted[tone][axis] - value) * ease);
      }
    } else {
      this.tones = wanted;
    }
    this.listeners.tones?.(this.tones);
    return this.tones;
  }

  /** Tower under a viewport point, or null. */
  pick(x, y) {
    let found = null;
    let nearest = Infinity;
    for (const lobe of this.lobes) {
      if (lobe.springs.r.target <= 0) {
        continue;
      }
      const { screen } = lobe;
      const across = Math.abs(screen.x - x) / Math.max(26, screen.r * 1.15);
      if (across < 1 && y > screen.top - 12 && y < screen.foot + 40) {
        const distance = across + lobe.springs.z.value * 0.12;
        if (distance < nearest) {
          found = lobe.id;
          nearest = distance;
        }
      }
    }
    return found;
  }
}
