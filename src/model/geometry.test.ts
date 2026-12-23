// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import {
  followRect,
  boxSize,
  fitViewport,
  insideBox,
  photoRect,
  screenToWorld,
  toNormalized,
  toWorld,
  zoomAt,
} from './geometry';

describe('geometry', () => {
  it('maps normalized points to world and back', () => {
    const p = { x: 0.25, y: 0.5 };
    const w = toWorld(p, 0.75);
    expect(w).toEqual({ x: 250, y: (1000 / 0.75) * 0.5 });
    expect(toNormalized(w, 0.75)).toEqual(p);
  });

  it('clamps normalized points into the box', () => {
    expect(toNormalized({ x: -10, y: 5000 }, 1)).toEqual({ x: 0, y: 1 });
    expect(insideBox({ x: -1, y: 10 }, 1)).toBe(false);
    expect(insideBox({ x: 1000, y: 1000 }, 1)).toBe(true);
  });

  it('fills the box with a photo of the same ratio, letterboxes otherwise', () => {
    const adjust = { grayscale: true, contrast: 0, brightness: 0 };
    const same = photoRect({ aspectRatio: 0.75, photo: { imageId: 'i', width: 1536, height: 2048, adjust } });
    expect(same).toEqual({ x: 0, y: 0, width: 1000, height: 1000 / 0.75 });
    const wide = photoRect({ aspectRatio: 1, photo: { imageId: 'i', width: 2000, height: 1000, adjust } });
    expect(wide).toEqual({ x: 0, y: 250, width: 1000, height: 500 });
    expect(photoRect({ aspectRatio: 1 })).toBeNull();
  });

  it('fits the box in the stage, centered', () => {
    const v = fitViewport({ width: 400, height: 800 }, boxSize(1), 0);
    expect(v).toEqual({ scale: 0.4, x: 0, y: 200 });
  });

  it('zooms around an anchor point', () => {
    const v = { x: 10, y: 20, scale: 1 };
    const anchor = { x: 110, y: 220 };
    const before = screenToWorld(anchor, v);
    const z = zoomAt(v, anchor, 2, { min: 0.1, max: 10 });
    expect(z.scale).toBe(2);
    expect(screenToWorld(anchor, z)).toEqual(before);
    expect(zoomAt(v, anchor, 100, { min: 0.1, max: 3 }).scale).toBe(3);
  });

  it('follows a rect only when it leaves the view', () => {
    const stage = { width: 400, height: 800 };
    const box = { width: 1000, height: 2000 };
    const v = { x: 0, y: 0, scale: 1 };
    const inside = { x: 100, y: 100, width: 50, height: 50 };
    expect(followRect(v, stage, box, inside, 40, 0.1)).toBe(v);
    const below = { x: 100, y: 1000, width: 50, height: 50 };
    expect(followRect(v, stage, box, below, 40, 0.1)).toEqual({ scale: 1, x: 40, y: -625 });
    // Near the box corner: the box edge stays within the margin.
    const corner = { x: 980, y: 1980, width: 10, height: 10 };
    expect(followRect(v, stage, box, corner, 40, 0.1)).toEqual({ scale: 1, x: -640, y: -1240 });
    // Too big for the current zoom: zoom out just enough, not below the minimum.
    const wide = { x: 0, y: 0, width: 640, height: 10 };
    expect(followRect(v, stage, box, wide, 40, 0.1).scale).toBeCloseTo(0.5);
    expect(followRect(v, stage, box, wide, 40, 0.8).scale).toBe(0.8);
  });

  it('keeps a box that fits on screen centered', () => {
    const stage = { width: 400, height: 800 };
    const box = { width: 1000, height: 1000 };
    const v = { x: 20, y: 500, scale: 0.36 };
    const edge = { x: 500, y: 990, width: 1, height: 1 };
    expect(followRect(v, stage, box, edge, 40, 0.1)).toEqual({ scale: 0.36, x: 20, y: 220 });
  });
});
