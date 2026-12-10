import { describe, expect, it } from 'vitest';
import {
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
});
