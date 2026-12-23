import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { fromTrack, toTrack } from '../src/ui/controls.js';

describe('slider tracks', () => {
  const linear = { min: -50, max: 50, step: 0.5, mode: 'linear' };
  const log = { min: 0, max: 100000, step: 1, mode: 'log' };

  it('maps both ends exactly and clamps values outside the range', () => {
    for (const scale of [linear, log]) {
      assert.equal(toTrack(scale.min, scale), 0);
      assert.equal(toTrack(scale.max, scale), 1);
      assert.equal(toTrack(scale.min - 10, scale), 0);
      assert.equal(toTrack(scale.max * 10, scale), 1);
      assert.equal(fromTrack(0, scale), scale.min);
      assert.equal(fromTrack(1, scale), scale.max);
    }
  });

  it('respects the step of a linear input', () => {
    assert.equal(fromTrack(toTrack(12.5, linear), linear), 12.5);
    assert.equal(fromTrack(0.5012, linear), 0);
  });

  it('gives small values room on a logarithmic track without going backwards', () => {
    assert.ok(toTrack(10, log) > 0.15);
    let previous = -1;
    for (let track = 0; track <= 1; track += 0.01) {
      const value = fromTrack(track, log);
      assert.ok(value >= previous && value <= log.max);
      previous = value;
    }
  });
});
