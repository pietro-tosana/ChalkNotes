// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { newProject } from './defaults';
import { addMarker, addNode, activeBeta } from './edit';
import { canExtend, canShrink, extendSheet, extensionSize, shrinkSheet, stripOccupied, viewportAfterExtend, viewportAfterShrink, type Side } from './extend';
import { boxSize, toWorld, type Viewport } from './geometry';
import { parseProject } from './migrations';

function sample() {
  let p = newProject({ name: 'A', style: 'boulder' }); // 3:4, cell 0.05
  p = addNode(p, 'LH', { x: 0.2, y: 0.1 }, 'n');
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

describe('viewportAfterExtend', () => {
  const screen = (q: { x: number; y: number }, ratio: number, v: Viewport) => {
    const w = toWorld(q, ratio);
    return { x: w.x * v.scale + v.x, y: w.y * v.scale + v.y };
  };

  it.each<Side>(['top', 'bottom', 'left', 'right'])('keeps nodes still on screen when extending %s', (side) => {
    const p = sample();
    const v = { x: 12, y: -40, scale: 0.37 };
    const q = extendSheet(p, side);
    const v2 = viewportAfterExtend(v, p, side);
    for (const [a, b] of [
      [activeBeta(p).nodes[0]!.pos, activeBeta(q).nodes[0]!.pos],
      [activeBeta(p).markers[0]!.pos, activeBeta(q).markers[0]!.pos],
    ] as const) {
      const s1 = screen(a, p.background.aspectRatio, v);
      const s2 = screen(b, q.background.aspectRatio, v2);
      expect(s2.x).toBeCloseTo(s1.x);
      expect(s2.y).toBeCloseTo(s1.y);
    }
  });

  it('the strip is 15 cells tall or 10 cells wide', () => {
    const p = sample(); // cell = 50 world units
    expect(extensionSize(p, 'bottom')).toBeCloseTo(750);
    expect(extensionSize(p, 'left')).toBeCloseTo(500);
  });
});

describe('shrinkSheet', () => {
  const sides: Side[] = ['top', 'bottom', 'left', 'right'];

  it('never goes under a new sheet', () => {
    const p = sample();
    for (const side of sides) {
      expect(canShrink(p, side)).toBe(false);
      expect(shrinkSheet(p, side)).toBe(p);
    }
  });

  it.each(sides)('takes back the strip added on %s, exactly', (side) => {
    const p = sample();
    const back = shrinkSheet(extendSheet(p, side), side);
    expect(back.background.aspectRatio).toBeCloseTo(p.background.aspectRatio);
    expect(back.background.blueprint.cellSize).toBeCloseTo(p.background.blueprint.cellSize);
    expect(activeBeta(back).nodes[0]!.pos.x).toBeCloseTo(activeBeta(p).nodes[0]!.pos.x);
    expect(activeBeta(back).nodes[0]!.pos.y).toBeCloseTo(activeBeta(p).nodes[0]!.pos.y);
    expect(activeBeta(back).markers[0]!.pos.x).toBeCloseTo(activeBeta(p).markers[0]!.pos.x);
    expect(parseProject(back)).toEqual(back);
  });

  it('can take a strip from the other side of the one added', () => {
    const q = extendSheet(sample(), 'top'); // 15 empty cells on top
    expect(canShrink(q, 'bottom')).toBe(true);
    // The marker sits near the bottom: that strip is not empty.
    expect(stripOccupied(q, 'bottom')).toBe(true);
    expect(shrinkSheet(q, 'bottom')).toBe(q);
    expect(stripOccupied(q, 'top')).toBe(false);
  });

  it('refuses while a hold or marker is on the strip', () => {
    let q = extendSheet(sample(), 'right');
    q = addNode(q, 'RH', { x: 0.95, y: 0.5 }, 'r');
    expect(stripOccupied(q, 'right')).toBe(true);
    expect(shrinkSheet(q, 'right')).toBe(q);
  });

  it('ignores sideways the markers of the route line, which only have a height', () => {
    const q = addMarker(extendSheet(newProject({ name: 'A', style: 'lead' }), 'right'), 'rest', { x: 0.95, y: 0.5 }, 'rest');
    expect(stripOccupied(q, 'right')).toBe(false);
    expect(activeBeta(shrinkSheet(q, 'right')).markers[0]!.pos).toEqual({ x: 1, y: 0.5 });
    expect(stripOccupied(addMarker(q, 'clip', { x: 0.95, y: 0.5 }, 'clip'), 'right')).toBe(true);
  });

  it.each(sides)('keeps what stays on the sheet still on screen when shrinking %s', (side) => {
    const big = extendSheet(extendSheet(sample(), side), side);
    const v = { x: 12, y: -40, scale: 0.37 };
    const small = shrinkSheet(big, side);
    expect(small).not.toBe(big);
    const v2 = viewportAfterShrink(v, big, side);
    const screen = (q: { x: number; y: number }, ratio: number, vp: Viewport) => {
      const w = toWorld(q, ratio);
      return { x: w.x * vp.scale + vp.x, y: w.y * vp.scale + vp.y };
    };
    const s1 = screen(activeBeta(big).nodes[0]!.pos, big.background.aspectRatio, v);
    const s2 = screen(activeBeta(small).nodes[0]!.pos, small.background.aspectRatio, v2);
    expect(s2.x).toBeCloseTo(s1.x);
    expect(s2.y).toBeCloseTo(s1.y);
  });
});
