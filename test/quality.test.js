import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MAX_SCALE, MIN_SCALE, QualityControl } from '../src/scene/quality.js';

/** Run frames whose duration depends on the current scale. */
function run(control, frameTime, frames) {
  for (let index = 0; index < frames; index += 1) {
    control.sample(frameTime(control.scale));
  }
  return control;
}

describe('QualityControl', () => {
  it('rises towards full quality when frames are cheap, and no further', () => {
    const { scale } = run(new QualityControl(), () => 8, 4000);
    assert.ok(scale > 0.6 && scale <= MAX_SCALE);
  });

  it('lowers the scale until a slow graphics card keeps up', () => {
    const cost = (scale) => Math.max(16.7, 110 * scale * scale);
    const control = run(new QualityControl(), cost, 1200);
    assert.ok(cost(control.scale) <= 21, `${cost(control.scale)} ms at ${control.scale}`);
    assert.ok(control.scale >= MIN_SCALE);
  });

  it('keeps its quality when resolution is not what limits the frame rate', () => {
    const control = new QualityControl();
    let worstCase = 0;
    for (let index = 0; index < 6000; index += 1) {
      control.sample(33.3);
      worstCase += control.scale < 0.5 ? 1 : 0;
    }
    assert.ok(worstCase < 6000 * 0.2, `reduced for ${worstCase} of 6000 frames`);
  });

  it('recovers after temporary pressure', () => {
    const control = run(new QualityControl(), () => 40, 200);
    run(control, () => 8, 9000);
    assert.ok(control.scale > 0.6);
  });

  it('ignores one-off stalls', () => {
    assert.equal(run(new QualityControl(), () => 400, 500).scale, 0.56);
  });
});
