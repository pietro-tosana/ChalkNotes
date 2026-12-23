// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import type { Side } from '../../../model/extend';
import { edgesAt, rubberBand } from './sheetEdges';

const all: Side[] = ['top', 'bottom', 'left', 'right'];
// Box 1000 × 1333 world at scale 0.3, from (20, 40): screen 300 × 400 → right 320, bottom 440.
const v = { x: 20, y: 40, scale: 0.3 };
const box = { width: 1000, height: 1333.33 };

describe('edgesAt', () => {
  it('finds the edge under the finger, inside or just outside the box', () => {
    expect(edgesAt({ x: 150, y: 430 }, v, box, all)).toEqual(['bottom']);
    expect(edgesAt({ x: 150, y: 465 }, v, box, all)).toEqual(['bottom']);
    expect(edgesAt({ x: 25, y: 200 }, v, box, all)).toEqual(['left']);
    expect(edgesAt({ x: 150, y: 45 }, v, box, all)).toEqual(['top']);
  });

  it('nothing in the middle of the sheet or far outside', () => {
    expect(edgesAt({ x: 150, y: 200 }, v, box, all)).toEqual([]);
    expect(edgesAt({ x: 150, y: 520 }, v, box, all)).toEqual([]);
    expect(edgesAt({ x: 600, y: 440 }, v, box, all)).toEqual([]);
  });

  it('near a corner both edges, nearest first', () => {
    expect(edgesAt({ x: 315, y: 430 }, v, box, all)).toEqual(['right', 'bottom']);
  });

  it('only the sides that can still grow', () => {
    expect(edgesAt({ x: 150, y: 430 }, v, box, ['top'])).toEqual([]);
  });
});

describe('rubberBand', () => {
  it('follows the finger at first, then never passes the strip', () => {
    expect(rubberBand(0, 200)).toBe(0);
    expect(rubberBand(-10, 200)).toBe(0);
    expect(rubberBand(10, 200)).toBeGreaterThan(9.5);
    expect(rubberBand(10_000, 200)).toBeLessThanOrEqual(200);
    expect(rubberBand(300, 200)).toBeGreaterThan(rubberBand(200, 200));
  });
});
