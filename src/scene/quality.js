/**
 * Adaptive render scale.
 *
 * Pure and DOM-independent. Feed it frame times; it lowers the cloud's
 * resolution under sustained pressure and raises it again when there is room.
 * If lowering it changes nothing, the graphics card was never the limit (a
 * 30 Hz display, a throttled tab, a busy computer), so it puts the quality back.
 */

export const MAX_SCALE = 0.72;
export const MIN_SCALE = 0.26;

const WINDOW = 45; // frames per decision
const PATIENCE = 700; // ms: a struggling device should not wait for 45 frames
const SLOW = 21; // ms: under about 48 fps
const FAST = 17.4; // ms: holding 60 fps
const TRIALS = 3; // unhelpful reductions before giving up
const HOLD = 20; // windows to leave a restored scale alone
const RELAX = 16; // comfortable windows before the ceiling lifts

export class QualityControl {
  constructor(scale = 0.56) {
    this.scale = scale;
    this.ceiling = MAX_SCALE;
    this.frames = 0;
    this.total = 0;
    this.hold = 0;
    this.comfortable = 0;
    this.trial = null;
  }

  /** Pixel density worth composing at: a card this busy cannot use more. */
  get sharpness() {
    if (this.scale < 0.36) {
      this.strained = true;
    } else if (this.scale > 0.55) {
      this.strained = false;
    }
    return this.strained ? 1 : 1.5;
  }

  /** Record one frame, in ms, and return the scale to render at. */
  sample(delta) {
    // Ignore stalls (tab switches, GC): only sustained pressure counts.
    if (delta > 120) {
      return this.scale;
    }
    this.frames += 1;
    this.total += delta;
    if (this.frames >= WINDOW || (this.frames >= 12 && this.total >= PATIENCE)) {
      const average = this.total / this.frames;
      this.frames = 0;
      this.total = 0;
      this.decide(average);
    }
    return this.scale;
  }

  decide(average) {
    if (this.hold > 0) {
      this.hold -= 1;
      return;
    }
    if (average > SLOW) {
      this.comfortable = 0;
      this.trial ??= { scale: this.scale, average, steps: 0 };
      if (average < this.trial.average * 0.9) {
        // It is helping: measure further steps from here.
        this.trial = { scale: this.scale, average, steps: 0 };
      }
      if (this.trial.steps >= TRIALS || (this.trial.steps > 0 && this.scale <= MIN_SCALE)) {
        this.scale = this.trial.scale;
        this.trial = null;
        this.hold = HOLD;
      } else if (this.scale > MIN_SCALE) {
        this.scale = Math.max(MIN_SCALE, this.scale * (average > SLOW * 2 ? 0.7 : 0.84));
        this.trial.steps += 1;
      }
      return;
    }
    if (this.trial) {
      // The step that worked marks the limit for now.
      this.ceiling = Math.max(this.scale, this.trial.scale * 0.95);
      this.trial = null;
    }
    if (average < FAST) {
      this.comfortable += 1;
      if (this.comfortable >= RELAX) {
        this.ceiling = Math.min(MAX_SCALE, this.ceiling * 1.12);
        this.comfortable = 0;
      }
      if (this.scale * 1.12 <= this.ceiling) {
        this.scale *= 1.12;
      }
    }
  }
}
