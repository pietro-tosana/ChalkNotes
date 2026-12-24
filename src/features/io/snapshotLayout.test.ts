// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { CAPTION_HEIGHT, MAX_PIXELS, snapshotLayout } from './snapshot';

describe('snapshotLayout', () => {
  it('lays out the whole wall plus the caption at the requested width', () => {
    const l = snapshotLayout(3 / 4, { layoutWidth: 600, outputWidth: 1800, caption: true });
    expect(l.scale).toBeCloseTo(0.6);
    expect(l.wallHeight).toBeCloseTo(800);
    expect(l.height).toBeCloseTo(800 + CAPTION_HEIGHT);
    expect(l.pixelRatio).toBeCloseTo(3);
  });

  it('adds the column of the route line beside a wall of the same size', () => {
    const o = { layoutWidth: 600, outputWidth: 1800, caption: true };
    const plain = snapshotLayout(3 / 4, o);
    const l = snapshotLayout(3 / 4, o, true);
    expect(l.lineWidth).toBeGreaterThan(0);
    expect(l.width).toBe(plain.width + l.lineWidth);
    expect([l.scale, l.height]).toEqual([plain.scale, plain.height]);
  });

  it('keeps very tall sheets under the iOS canvas budget', () => {
    const l = snapshotLayout(1 / 10, { layoutWidth: 600, outputWidth: 1800, caption: true });
    expect(l.pixelRatio).toBeLessThan(3);
    expect(l.width * l.pixelRatio * l.height * l.pixelRatio).toBeLessThanOrEqual(MAX_PIXELS + 1);
  });
});
