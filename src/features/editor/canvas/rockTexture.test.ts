// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { ROCK_KINDS } from '../../../model/types';
import { rockTexture, TILE } from './rockTexture';

const box = { width: 1000, height: 1500 };
const cell = 50;

const allPoints = (tex: ReturnType<typeof rockTexture>) => [
  ...tex.dots,
  ...tex.lines.flat(),
  ...tex.blobs.flat(),
  ...tex.outlines.flat(),
  ...tex.streaks.flat(),
  ...tex.streakCores.flat(),
];

describe('rockTexture', () => {
  it('is empty without a rock', () => {
    const tex = rockTexture(box, cell, 1, undefined);
    expect(allPoints(tex)).toHaveLength(0);
  });

  it.each(ROCK_KINDS)('draws something for %s, the same for the same seed and different for another', (kind) => {
    const a = rockTexture(box, cell, 42, kind);
    expect(allPoints(a).length).toBeGreaterThan(0);
    expect(rockTexture(box, cell, 42, kind)).toEqual(a);
    expect(rockTexture(box, cell, 43, kind)).not.toEqual(a);
  });

  it('stays light: a bounded number of marks for a whole sheet', () => {
    for (const kind of ROCK_KINDS) {
      const tex = rockTexture(box, cell, 7, kind);
      expect(tex.dots.length + tex.lines.length + tex.blobs.length + tex.outlines.length + tex.streaks.length + tex.streakCores.length).toBeLessThan(1500);
    }
  });

  it('keeps what is drawn when the sheet is extended upwards', () => {
    for (const kind of ['granite', 'limestone', 'limestoneRed', 'conglomerate', 'boulders'] as const) {
      const before = rockTexture(box, cell, 9, kind);
      const added = TILE * cell * 3;
      const after = rockTexture({ width: box.width, height: box.height + added }, cell, 9, kind);
      // The old sheet is the bottom part of the new one: shift it down by the added height.
      const shifted = allPoints(before).map((p) => ({ x: p.x, y: p.y + added }));
      const now = allPoints(after).map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`);
      for (const p of shifted) expect(now).toContain(`${p.x.toFixed(3)},${p.y.toFixed(3)}`);
    }
  });
});

describe('rockTexture by crag', () => {
  it('gives the yellow (Céüse) wall broad bands slanting from upper left to lower right, soft-edged and striated', () => {
    const tex = rockTexture(box, cell, 5, 'limestoneYellow');
    expect(tex.streaks.length).toBeGreaterThan(3);
    expect(tex.streakCores).toHaveLength(tex.streaks.length);
    expect(tex.lines.length).toBeGreaterThan(tex.streaks.length);
    for (const band of tex.streaks) {
      // The first half is the left edge, bottom to top: going up, it moves left.
      const edge = band.slice(0, band.length / 2);
      expect(edge[edge.length - 1]!.x).toBeLessThan(edge[0]!.x);
    }
    expect(rockTexture(box, cell, 5, 'limestoneRed').streaks).toHaveLength(0);
  });

  it('gives conglomerate outlined pebbles and a few holes', () => {
    const tex = rockTexture(box, cell, 5, 'conglomerate');
    expect(tex.outlines.length).toBeGreaterThan(tex.blobs.length);
    expect(tex.blobs.length).toBeGreaterThan(0);
  });
});
