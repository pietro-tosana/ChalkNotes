// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { newBeta } from '../../../model/defaults';
import type { Beta } from '../../../model/types';
import { BLUEPRINT_BOOST, hitTest, itemBoost, MIN_NODE_FACTOR, nodeFactor, selectedHit, trimSegment } from './items';

function beta(): Beta {
  const b = newBeta();
  b.nodes.push(
    { id: 'a', limb: 'LH', hold: 'generic', pos: { x: 0.1, y: 0.1 }, move: 1, createdAt: '1' },
    { id: 'b', limb: 'RH', hold: 'generic', pos: { x: 0.12, y: 0.1 }, move: 2, createdAt: '2' },
  );
  b.markers.push({ id: 'm', layer: 'tactics', kind: 'clip', pos: { x: 0.5, y: 0.5 }, createdAt: '3' });
  return b;
}

describe('hitTest', () => {
  it('picks the nearest item within the on-screen radius', () => {
    // aspect 1: world box 1000×1000, scale 1 → hit radius 24 world units.
    expect(hitTest(beta(), 1, { x: 118, y: 100 }, 1)?.id).toBe('b');
    expect(hitTest(beta(), 1, { x: 102, y: 100 }, 1)?.id).toBe('a');
    expect(hitTest(beta(), 1, { x: 300, y: 300 }, 1)).toBeNull();
  });

  it('the radius shrinks in world units when zoomed in', () => {
    expect(hitTest(beta(), 1, { x: 100, y: 120 }, 1)?.id).toBe('a');
    expect(hitTest(beta(), 1, { x: 100, y: 120 }, 4)).toBeNull();
  });

  it('markers are hit on their pin body, above the point', () => {
    expect(hitTest(beta(), 1, { x: 500, y: 478 }, 1)).toEqual({ type: 'marker', id: 'm', layer: 'tactics' });
  });

  it('leaves the other markers to the route line', () => {
    const b = beta();
    b.markers.push({ id: 'r', layer: 'tactics', kind: 'rest', pos: { x: 0.8, y: 0.8 }, createdAt: '4' });
    for (const y of [800, 780, 770]) expect(hitTest(b, 1, { x: 800, y }, 1)).toBeNull();
  });

  it('skips hidden layers', () => {
    const b = beta();
    b.layers = b.layers.map((l) => ({ ...l, visible: false }));
    expect(hitTest(b, 1, { x: 100, y: 100 }, 1)).toBeNull();
  });
});

describe('selectedHit', () => {
  it('only the selected item can be grabbed', () => {
    expect(selectedHit(beta(), 1, { x: 100, y: 100 }, 1, null)).toBeNull();
    expect(selectedHit(beta(), 1, { x: 100, y: 100 }, 1, { type: 'node', id: 'a' })?.id).toBe('a');
    expect(selectedHit(beta(), 1, { x: 300, y: 300 }, 1, { type: 'node', id: 'a' })).toBeNull();
  });

  it('the selected item wins over a nearer unselected one', () => {
    // 'b' is nearer to the finger, but 'a' is the one selected.
    expect(selectedHit(beta(), 1, { x: 118, y: 100 }, 1, { type: 'node', id: 'a' })?.id).toBe('a');
  });

  it('markers are grabbed on their pin body, and not on a hidden layer', () => {
    expect(selectedHit(beta(), 1, { x: 500, y: 478 }, 1, { type: 'marker', id: 'm' })?.id).toBe('m');
    const b = beta();
    b.layers = b.layers.map((l) => ({ ...l, visible: false }));
    expect(selectedHit(b, 1, { x: 500, y: 478 }, 1, { type: 'marker', id: 'm' })).toBeNull();
  });
});

describe('trimSegment', () => {
  it('trims both ends, or drops segments shorter than the nodes', () => {
    expect(trimSegment({ x: 0, y: 0 }, { x: 100, y: 0 }, 10)).toEqual([
      { x: 10, y: 0 },
      { x: 90, y: 0 },
    ]);
    expect(trimSegment({ x: 0, y: 0 }, { x: 15, y: 0 }, 10)).toBeNull();
  });
});

describe('nodeFactor', () => {
  it('shrinks nodes when zoomed out, within limits', () => {
    expect(nodeFactor(2)).toBe(1);
    expect(nodeFactor(0.9)).toBe(1);
    expect(nodeFactor(0.5)).toBeCloseTo(0.6);
    expect(nodeFactor(0.05)).toBe(MIN_NODE_FACTOR);
  });
});

describe('itemBoost', () => {
  it('draws holds and markers bigger on the blueprint only', () => {
    expect(itemBoost('blueprint')).toBe(BLUEPRINT_BOOST);
    expect(BLUEPRINT_BOOST).toBeGreaterThan(1);
    expect(itemBoost('photo')).toBe(1);
  });
});
