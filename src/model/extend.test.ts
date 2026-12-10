import { describe, expect, it } from 'vitest';
import { newProject } from './defaults';
import { addMarker, addNode, activeBeta } from './edit';
import { canExtend, extendSheet } from './extend';
import { boxSize, toWorld } from './geometry';
import { parseProject } from './migrations';

function sample() {
  let p = newProject({ name: 'A', style: 'boulder' }); // 3:4, cell 0.05
  p = addNode(p, 'LH', { x: 0.2, y: 0.1 }, false, 'n');
  p = addMarker(p, 'clip', { x: 0.9, y: 0.95 }, 'm');
  return p;
}

/** Position in "cells" from the top-left corner: must not change when extending right/bottom. */
const cells = (p: ReturnType<typeof sample>, q: { x: number; y: number }) => {
  const w = toWorld(q, p.background.aspectRatio);
  const cell = boxSize(p.background.aspectRatio).width * p.background.blueprint.cellSize;
  return { x: w.x / cell, y: w.y / cell };
};

describe('extendSheet', () => {
  it('extends upward: everything moves down by 15 cells', () => {
    const p = sample();
    const before = cells(p, activeBeta(p).nodes[0]!.pos);
    const q = extendSheet(p, 'top');
    expect(q.background.aspectRatio).toBeLessThan(p.background.aspectRatio);
    const after = cells(q, activeBeta(q).nodes[0]!.pos);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y + 15);
    expect(parseProject(q)).toEqual(q);
  });

  it('extends right: positions and cell size stay physically the same', () => {
    const p = sample();
    const before = cells(p, activeBeta(p).markers[0]!.pos);
    const q = extendSheet(p, 'right');
    const after = cells(q, activeBeta(q).markers[0]!.pos);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
    expect(q.background.blueprint.cellSize).toBeCloseTo(0.05 / 1.5);
  });

  it('extends left and bottom keeping every point inside the box', () => {
    let q = sample();
    for (const side of ['left', 'bottom', 'left', 'bottom'] as const) q = extendSheet(q, side);
    expect(parseProject(q)).toEqual(q);
    const n = activeBeta(q).nodes[0]!.pos;
    expect(n.x).toBeGreaterThan(0.2);
  });

  it('is not available with a photo, nor past 1:10', () => {
    const p = sample();
    p.background.photo = { imageId: 'i', width: 10, height: 10, adjust: { grayscale: true, contrast: 0, brightness: 0 } };
    expect(canExtend(p, 'top')).toBe(false);
    expect(extendSheet(p, 'top')).toBe(p);
    let q = sample();
    for (let i = 0; i < 30; i++) q = extendSheet(q, 'top');
    expect(q.background.aspectRatio).toBeGreaterThanOrEqual(0.1);
    expect(canExtend(q, 'top')).toBe(false);
  });
});
