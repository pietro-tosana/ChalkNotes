// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';
import { newProject } from './defaults';
import {
  activeBeta,
  addMarker,
  addNode,
  deleteMarker,
  deleteNode,
  highPointFallId,
  resetLimbColors,
  setLayer,
  setLimbColor,
  setNumbering,
  updateMarker,
  updateNode,
} from './edit';
import { parseProject } from './migrations';
import { limbPaths } from './sequence';

const base = () => newProject({ name: 'A', style: 'boulder' });
const at = { x: 0.5, y: 0.5 };
const beta = (p: ReturnType<typeof base>) => activeBeta(p);

describe('edit', () => {
  it('adds nodes with auto numbering, hand and foot together via the move', () => {
    let p = base();
    p = addNode(p, 'LH', at, 'a');
    p = addNode(p, 'RH', at, 'b');
    p = addNode(p, 'LF', at, 'c');
    p = updateNode(p, 'c', { move: 2 });
    expect(beta(p).nodes.map((n) => [n.id, n.move])).toEqual([
      ['a', 1],
      ['b', 2],
      ['c', 2],
    ]);
    expect(parseProject(p)).toEqual(p);
  });

  it('matches a hand hold with the other hand, always after the first hand', () => {
    let p = base();
    p = addNode(p, 'LH', at, 'a');
    p = addNode(p, 'RH', at, 'b');
    p = updateNode(p, 'b', { match: 2 });
    // The match comes after the first hand's move.
    expect(beta(p).nodes[1]).toMatchObject({ move: 2, match: 3 });
    expect(parseProject(p)).toEqual(p);
    // Moving the first hand past the match pushes the match after it.
    p = addNode(p, 'LH', at, 'c');
    expect(beta(p).nodes[2]?.move).toBe(4);
    p = updateNode(p, 'b', { move: 5 });
    // b → 5 pushes its match to 6, then auto numbering closes the gaps.
    expect(beta(p).nodes.map((n) => [n.id, n.move, n.match])).toEqual([
      ['a', 1, undefined],
      ['b', 3, 4],
      ['c', 2, undefined],
    ]);
    // Turning the hand into a foot drops the match, and 0 clears it.
    expect(beta(updateNode(p, 'b', { limb: 'RF' })).nodes[1]?.match).toBeUndefined();
    expect(beta(updateNode(p, 'b', { match: 0 })).nodes[1]?.match).toBeUndefined();
  });

  it('swaps feet on a hold: the other foot takes it over later', () => {
    let p = base();
    p = addNode(p, 'LF', at, 'a');
    p = addNode(p, 'RH', at, 'b');
    p = updateNode(p, 'a', { match: 1 });
    // The swap comes after the first foot's move, and the hold is on both feet's paths.
    expect(beta(p).nodes[0]).toMatchObject({ limb: 'LF', move: 1, match: 2 });
    expect(limbPaths(beta(p)).RF.map((n) => n.id)).toEqual(['a']);
    expect(parseProject(p)).toEqual(p);
    // Turning the foot into a hand drops the swap.
    expect(beta(updateNode(p, 'a', { limb: 'LH' })).nodes[0]?.match).toBeUndefined();
  });

  it('compacts after a delete in auto mode, not in manual mode', () => {
    let p = base();
    for (const id of ['a', 'b', 'c']) p = addNode(p, 'LH', at, id);
    const auto = deleteNode(p, 'b');
    expect(beta(auto).nodes.map((n) => n.move)).toEqual([1, 2]);
    const manual = deleteNode(setNumbering(p, 'manual'), 'b');
    expect(beta(manual).nodes.map((n) => n.move)).toEqual([1, 3]);
  });

  it('updates a node and resets a hold the new limb cannot use', () => {
    let p = addNode(base(), 'LF', at, 'a');
    p = updateNode(p, 'a', { hold: 'heel-hook', note: 'tallone sul cristallo' });
    expect(beta(p).nodes[0]).toMatchObject({ hold: 'heel-hook', note: 'tallone sul cristallo' });
    p = updateNode(p, 'a', { limb: 'RH' });
    expect(beta(p).nodes[0]?.hold).toBe('generic');
    p = updateNode(p, 'a', { note: '   ' });
    expect(beta(p).nodes[0]?.note).toBeUndefined();
    expect(updateNode(p, 'a', { limb: 'RH' })).toBe(p);
  });

  it('puts a node or a marker added afterwards at the move of its height', () => {
    let p = base();
    p = addNode(p, 'LH', { x: 0.3, y: 0.8 }, 'a');
    p = addNode(p, 'RH', { x: 0.6, y: 0.6 }, 'b');
    p = addNode(p, 'LH', { x: 0.3, y: 0.4 }, 'c');
    p = addNode(p, 'RH', { x: 0.6, y: 0.2 }, 'd');
    p = addMarker(p, 'anchor', { x: 0.5, y: 0.05 }, 'top');
    // A left hand forgotten between a (move 1) and c (move 3): it is inserted, c and d move on.
    p = addNode(p, 'LH', { x: 0.3, y: 0.6 }, 'e');
    const moves = Object.fromEntries(beta(p).nodes.map((n) => [n.id, n.move]));
    expect(moves.e).toBeGreaterThan(1);
    expect(moves.e).toBeLessThan(moves.c!);
    expect([moves.a, moves.b, moves.c, moves.d].sort()).toEqual([1, 2, 3, 4].filter((m) => m !== moves.e).concat(5).sort());
    // The anchor stays after the last move.
    expect(beta(p).markers[0]).toMatchObject({ afterMove: 5 });
    // A rest added afterwards low on the wall, between a and b: after a's move.
    p = addMarker(p, 'rest', { x: 0.5, y: 0.7 }, 'rest');
    expect(beta(p).markers[1]).toMatchObject({ afterMove: 1 });
    // A fall at the bottom, under the first hold, still belongs to the first move.
    p = addMarker(p, 'fall', { x: 0.5, y: 0.95 }, 'fall');
    expect(beta(p).markers[2]).toMatchObject({ move: 1 });
    expect(parseProject(p)).toEqual(p);
  });

  it('makes the highest fall the high point', () => {
    let p = addMarker(base(), 'fall', { x: 0.5, y: 0.8 }, 'f1');
    // One fall alone is just a fall.
    expect(highPointFallId(beta(p))).toBeUndefined();
    p = addMarker(p, 'fall', { x: 0.5, y: 0.4 }, 'f2');
    p = addMarker(p, 'crux', { x: 0.5, y: 0.1 }, 'c');
    // No moves: the one higher on the wall.
    expect(highPointFallId(beta(p))).toBe('f2');
    // The latest move wins over the position.
    p = updateMarker(p, 'f1', { move: 5 });
    p = updateMarker(p, 'f2', { move: 3 });
    expect(highPointFallId(beta(p))).toBe('f1');
    p = deleteMarker(p, 'f2');
    expect(highPointFallId(beta(p))).toBeUndefined();
  });

  it('caps notes at 140 characters', () => {
    const p = updateNode(addNode(base(), 'LH', at, 'a'), 'a', { note: 'x'.repeat(200) });
    expect(beta(p).nodes[0]?.note).toHaveLength(140);
  });

  it('places markers after the last move and edits them', () => {
    let p = addMarker(base(), 'clip', at, 'm0');
    expect(beta(p).markers[0]).not.toHaveProperty('afterMove');
    p = addNode(p, 'LH', at, 'a');
    p = addNode(p, 'RH', at, 'b');
    p = addMarker(p, 'clip', at, 'm1');
    p = addMarker(p, 'fall', at, 'm2');
    expect(beta(p).markers[1]).toMatchObject({ layer: 'tactics', afterMove: 2 });
    expect(beta(p).markers[2]).toMatchObject({ layer: 'crux', kind: 'fall', move: 2 });
    p = updateMarker(p, 'm1', { move: 0, note: 'rinvio lungo' });
    expect(beta(p).markers[1]).not.toHaveProperty('afterMove');
    expect(beta(p).markers[1]?.note).toBe('rinvio lungo');
    expect(parseProject(p)).toEqual(p);
    p = deleteMarker(p, 'm2');
    expect(beta(p).markers).toHaveLength(2);
  });

  it('a locked or hidden layer accepts nothing new', () => {
    let p = setLayer(base(), 'movement', { locked: true });
    expect(addNode(p, 'LH', at)).toBe(p);
    p = setLayer(p, 'tactics', { visible: false });
    expect(addMarker(p, 'rest', at)).toBe(p);
    expect(addMarker(p, 'note', at)).not.toBe(p);
  });

  it('switching to auto numbering closes the gaps', () => {
    let p = setNumbering(base(), 'manual');
    p = addNode(p, 'LH', at, 'a');
    p = updateNode(p, 'a', { move: 5 });
    expect(beta(p).nodes[0]?.move).toBe(5);
    p = setNumbering(p, 'auto');
    expect(beta(p).nodes[0]?.move).toBe(1);
  });
});

describe('route colours', () => {
  const defaults = { left: 'blue', right: 'orange' } as const;
  it('starts from the device colours, swaps on a clash and resets', () => {
    const p = base();
    expect(p.limbColors).toBeUndefined();
    const green = setLimbColor(p, 'left', 'green', defaults);
    expect(green.limbColors).toEqual({ left: 'green', right: 'orange' });
    expect(parseProject(green)).toEqual(green);
    // Taking the other side's colour swaps the two.
    expect(setLimbColor(green, 'right', 'green', defaults).limbColors).toEqual({ left: 'orange', right: 'green' });
    expect(setLimbColor(green, 'left', 'green', defaults)).toBe(green);
    const reset = resetLimbColors(green);
    expect(reset.limbColors).toBeUndefined();
    expect(resetLimbColors(reset)).toBe(reset);
  });
});
