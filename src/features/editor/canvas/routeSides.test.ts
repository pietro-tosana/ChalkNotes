// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { GROUND_CELLS, hashSeed, routeSides } from './routeSides';

const box = { width: 1000, height: 1500 };
const cell = 50;

describe('routeSides', () => {
  it('is stable for a seed and differs between seeds', () => {
    const a = routeSides(box, cell, hashSeed('project-a'));
    expect(routeSides(box, cell, hashSeed('project-a'))).toEqual(a);
    expect(routeSides(box, cell, hashSeed('project-b')).left).not.toEqual(a.left);
  });

  it('runs both edges from the ground to the top, inside the margins', () => {
    const { left, right, ground } = routeSides(box, cell, hashSeed('x'));
    expect(ground).toBeCloseTo(box.height - GROUND_CELLS * cell);
    for (const line of [left, right]) {
      expect(line[0]!.y).toBeCloseTo(ground);
      expect(line.at(-1)!.y).toBeCloseTo(0);
    }
    for (const p of left) {
      expect(p.x).toBeGreaterThanOrEqual(0.4 * cell);
      expect(p.x).toBeLessThanOrEqual(1.7 * cell);
    }
    for (const p of right) {
      expect(box.width - p.x).toBeGreaterThanOrEqual(0.4 * cell);
      expect(box.width - p.x).toBeLessThanOrEqual(1.7 * cell);
    }
  });

  it('keeps the profile at the foot when the sheet grows upwards', () => {
    const seed = hashSeed('grow');
    const short = routeSides(box, cell, seed);
    const tall = routeSides({ width: 1000, height: 2250 }, cell, seed);
    const shift = 2250 - 1500;
    // Every point but the top one (clamped to the old top edge) is in the same place.
    short.left.slice(0, -1).forEach((p, i) => {
      expect(tall.left[i]!.x).toBeCloseTo(p.x);
      expect(tall.left[i]!.y - shift).toBeCloseTo(p.y);
    });
  });

  it('adds cracks that start on an edge and stay inside the sheet', () => {
    const { cracks } = routeSides(box, cell, hashSeed('cracks'));
    expect(cracks.length).toBeGreaterThan(0);
    for (const c of cracks) {
      for (const p of c) {
        expect(p.x).toBeGreaterThan(0);
        expect(p.x).toBeLessThan(box.width);
        expect(p.y).toBeGreaterThanOrEqual(0);
      }
    }
  });
});
