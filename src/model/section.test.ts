// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { newBeta } from './defaults';
import { onLine, sectionAt, sectionNear } from './section';
import type { Beta, Limb, Marker } from './types';

/** Hands on moves 1, 2, 4, 5, 7 going up, feet on 3 and 6, then 8 after the last hand. */
function beta(): Beta {
  const b = newBeta();
  const add = (limb: Limb, move: number, y: number, x = 0.5) =>
    b.nodes.push({ id: `${limb}${move}`, limb, hold: 'generic', pos: { x, y }, move, createdAt: `${b.nodes.length}` });
  add('LH', 1, 0.9);
  add('RH', 2, 0.8);
  add('LF', 3, 0.95);
  add('LH', 4, 0.6);
  add('RH', 5, 0.4);
  add('RF', 6, 0.7);
  add('LH', 7, 0.2);
  add('LF', 8, 0.5);
  const mark = (m: Partial<Marker> & { id: string }) => b.markers.push({ layer: 'tactics', kind: 'rest', pos: { x: 0.1, y: 0.5 }, createdAt: m.id, ...m } as Marker);
  mark({ id: 'rest', afterMove: 5 });
  mark({ id: 'clip', kind: 'clip', afterMove: 1 });
  mark({ id: 'loose', layer: 'crux', kind: 'note', pos: { x: 0.1, y: 0.25 } });
  return b;
}

describe('sectionAt', () => {
  it('takes three hand moves and the feet between them', () => {
    const s = sectionAt(beta(), 1)!;
    expect(s).toMatchObject({ index: 1, count: 3, from: 2, to: 5, top: 0.4, bottom: 0.95 });
    expect([...s.ids].sort()).toEqual(['LF3', 'LH4', 'RH2', 'RH5', 'rest']);
  });

  it('starts from the ground and ends with the last foot', () => {
    expect(sectionAt(beta(), 0)).toMatchObject({ from: 1, to: 4 });
    expect(sectionAt(beta(), 0)!.ids.has('clip')).toBe(true);
    const last = sectionAt(beta(), 2)!;
    expect(last).toMatchObject({ from: 4, to: 8 });
    // A marker without a move belongs to the section at its height.
    expect(last.ids.has('loose')).toBe(true);
  });

  it('clamps the index, and is empty without holds or with the moves hidden', () => {
    expect(sectionAt(beta(), 99)!.index).toBe(2);
    expect(sectionAt(beta(), -4)!.index).toBe(0);
    expect(sectionAt(newBeta(), 0)).toBeNull();
    const b = beta();
    b.layers = b.layers.map((l) => ({ ...l, visible: l.kind !== 'movement' }));
    expect(sectionAt(b, 0)).toBeNull();
    expect(sectionNear(b, 0.5)).toBeNull();
  });

  it('shows a short boulder as one section, and counts a match as a hand move', () => {
    const b = newBeta();
    b.nodes.push({ id: 'a', limb: 'LH', hold: 'jug', pos: { x: 0.5, y: 0.5 }, move: 1, match: 2, createdAt: '1' });
    expect(sectionAt(b, 0)).toMatchObject({ count: 1, from: 1, to: 2 });
    expect(sectionNear(b, 0.1)).toBe(0);
  });
});

describe('sectionNear', () => {
  it('follows the finger along the route', () => {
    expect(sectionNear(beta(), 1)).toBe(0);
    expect(sectionNear(beta(), 0.62)).toBe(1);
    expect(sectionNear(beta(), 0.05)).toBe(2);
  });

  it('stays near the current section on a traverse', () => {
    const b = newBeta();
    for (let i = 1; i <= 8; i++) b.nodes.push({ id: `${i}`, limb: i % 2 ? 'LH' : 'RH', hold: 'jug', pos: { x: i / 10, y: 0.5 }, move: i, createdAt: `${i}` });
    expect(sectionNear(b, 0.5, 3)).toBe(3);
    expect(sectionNear(b, 0.5, 0)).toBe(0);
  });
});

it('only the clips stay on the wall', () => {
  expect(beta().markers.filter(onLine).map((m) => m.id)).toEqual(['rest', 'loose']);
});
