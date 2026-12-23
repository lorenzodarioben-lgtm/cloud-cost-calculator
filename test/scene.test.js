import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { estimateWorkload } from '../src/calculator.js';
import { cloudScale, layoutCloud, LOBE_IDS, towerBalls } from '../src/scene/cloud-model.js';
import { buildBolt, jaggedPath } from '../src/scene/lightning.js';
import { distanceField } from '../src/scene/distance.js';
import { GLYPHS, keyedCharacters, PriceWriter } from '../src/scene/numerals.js';
import { hexToLinear, interfaceTones, linearToCss, luminance, skyAt, stormLevel, WEATHER_WORDS } from '../src/scene/sky.js';
import { presetWorkload } from '../src/state.js';

describe('stormLevel', () => {
  it('stays clear without a budget and for comfortable budgets', () => {
    for (const percent of [null, undefined, Number.NaN, 0, 40, 70]) {
      assert.equal(stormLevel(percent), 0);
    }
  });

  it('rises continuously and is a full storm once over budget', () => {
    let previous = 0;
    for (let percent = 0; percent <= 140; percent += 0.5) {
      const level = stormLevel(percent);
      assert.ok(level >= previous && level - previous < 0.1, `jump at ${percent}%`);
      previous = level;
    }
    assert.equal(stormLevel(104), 3);
    assert.equal(stormLevel(5000), 3);
  });
});

describe('skyAt', () => {
  it('round-trips palette colours', () => {
    assert.equal(linearToCss(hexToLinear('#0a47a0')), 'rgb(10 71 160)');
  });

  it('keeps every colour finite and tolerates out-of-range input', () => {
    for (const storm of [-2, 0, 1.5, 3, 9]) {
      for (const day of [-1, 0, 0.5, 1, 4]) {
        for (const rgb of Object.values(skyAt(storm, day))) {
          assert.ok(rgb.every((channel) => Number.isFinite(channel) && channel >= 0 && channel <= 1));
        }
      }
    }
  });

  it('has a weather word for every budget status', () => {
    assert.deepEqual(Object.keys(WEATHER_WORDS).sort(), ['healthy', 'no-budget', 'over', 'risk', 'watch']);
  });
});

describe('interfaceTones', () => {
  const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

  it('keeps type readable on both surfaces in every weather', () => {
    for (let storm = 0; storm <= 3; storm += 0.25) {
      for (const day of [0, 1]) {
        const { ink, paper } = interfaceTones(skyAt(storm, day), day === 1);
        assert.ok(contrast(1, luminance(ink)) > 12, `white on ink at ${storm}`);
        // The page shows vapour through, down to about four fifths of the paper.
        const muted = luminance(hexToLinear(day ? '#4d5874' : '#a9b4d6'));
        assert.ok(contrast(muted, luminance(paper) * (day ? 0.82 : 1.1)) >= 4.5, `body on paper at ${storm}, day ${day}`);
      }
    }
  });
});

describe('layoutCloud', () => {
  const estimate = estimateWorkload(presetWorkload('data-heavy'));
  const layout = layoutCloud(estimate);

  it('gives each paid service one lobe and keeps slot order fixed', () => {
    assert.deepEqual(layout.lobes.map((lobe) => lobe.id), [...LOBE_IDS]);
    const paid = estimate.services.filter((service) => service.enabled && service.amount > 0);
    assert.equal(layout.lobes.filter((lobe) => lobe.r > 0).length, paid.length);
  });

  it('makes lobe volume proportional to cost', () => {
    const big = layout.lobes.filter((lobe) => lobe.share > 0.1);
    assert.ok(big.length >= 2);
    const density = big.map((lobe) => lobe.r ** 3 / lobe.amount);
    density.forEach((value) => assert.ok(Math.abs(value / density[0] - 1) < 1e-9));
  });

  it('returns an empty cloud for a zero bill or malformed input', () => {
    assert.equal(cloudScale(0), 0);
    for (const input of [null, {}, { services: [] }]) {
      assert.ok(layoutCloud(input).lobes.every((lobe) => lobe.r === 0));
    }
  });
});

describe('towers', () => {
  it('stand apart in the order of the bill and never leave the baked volume', () => {
    const { lobes } = layoutCloud(estimateWorkload(presetWorkload('data-heavy')));
    const standing = lobes.filter((lobe) => lobe.r > 0).sort((a, b) => a.x - b.x);
    standing.slice(1).forEach((lobe, index) => assert.ok(lobe.x - lobe.r > standing[index].x + standing[index].r));
    for (const lobe of standing) {
      for (const [, y, z, r] of towerBalls(lobe.x, lobe.z, lobe.r, lobe.index)) {
        assert.ok(y + r < 5.2 && Math.abs(z) + r < 4.5);
      }
    }
  });
});

describe('price type', () => {
  it('measures distance to an edge, positive inside', () => {
    const size = 16;
    const field = distanceField(Float32Array.from({ length: size * size }, (_, i) => (i % size < 8 ? 1 : 0)), size);
    assert.ok(Math.abs(field[8 * size + 3] - 5) < 1e-6);
    assert.ok(Math.abs(field[8 * size + 12] + 5) < 1e-6);
  });

  it('turns one digit into the next and settles on the new amount', () => {
    const writer = new PriceWriter();
    writer.write('$99.00', true);
    writer.write('$108.00');
    writer.step(0.016);
    assert.ok(writer.characters.some((value, index) => index % 4 === 0 && value === GLYPHS.indexOf('9')));
    for (let frame = 0; frame < 240; frame += 1) {
      writer.step(0.016);
    }
    const shown = [...writer.slots.values()].sort((a, b) => a.x - b.x).map((slot) => GLYPHS[slot.to]).join('');
    assert.equal(shown, '$10800');
    assert.ok(Math.abs(writer.width - writer.targetWidth) < 1e-3);
  });

  it('retires characters the amount no longer needs', () => {
    const writer = new PriceWriter();
    writer.write('$1,200.00', true);
    writer.write('$9.00');
    for (let frame = 0; frame < 240; frame += 1) {
      writer.step(0.016);
    }
    assert.equal(writer.count, 4);
  });
});

describe('keyedCharacters', () => {
  it('anchors digits to the decimal point so columns keep their identity', () => {
    const keyOf = (text, character) => keyedCharacters(text).find((c) => c.character === character).key;
    assert.equal(keyOf('$9.10', '9'), keyOf('$79.10', '9'));
    assert.deepEqual(keyedCharacters('$1.20').map((c) => c.small), [false, false, false, true, true]);
  });
});

describe('lightning', () => {
  it('keeps both ends fixed and emits complete finite records', () => {
    const path = jaggedPath([0, 0], [0.2, -1], 0.15, 5, () => 0.8);
    assert.deepEqual([path[0], path.at(-1)], [[0, 0], [0.2, -1]]);
    const bolt = buildBolt([0, 0], [0.2, -1]);
    assert.equal(bolt.length % 5, 0);
    assert.ok(bolt.every(Number.isFinite));
  });
});
