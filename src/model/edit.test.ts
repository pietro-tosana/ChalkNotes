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
  moveMatch,
  moveNode,
  resetLimbColors,
  setLayer,
  setLimbColor,
  setMatched,
  setNumbering,
  setTogether,
  settleMarker,
  settleNode,
  updateMarker,
  updateNode,
} from './edit';
import { parseProject } from './migrations';
import { companyOf, lastMoveFor, limbPaths } from './sequence';
import type { Limb, Project } from './types';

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

describe('automatic numbering', () => {
  /** Hands climbing one after the other, a cell or two at a time: h1 … hN. */
  const hands = (n: number) => {
    let p = base();
    for (let i = 0; i < n; i++) p = addNode(p, i % 2 ? 'RH' : 'LH', { x: i % 2 ? 0.6 : 0.4, y: 0.8 - i * 0.08 }, `h${i + 1}`);
    return p;
  };
  const moves = (p: Project) => Object.fromEntries(beta(p).nodes.map((n) => [n.id, n.move]));
  const order = (p: Project) => [...beta(p).nodes].sort((a, b) => a.move - b.move).map((n) => n.id).join(' ');
  const markerMoves = (p: Project) => Object.fromEntries(beta(p).markers.map((m) => [m.id, m.layer === 'tactics' ? m.afterMove : m.move]));

  it('gives a foot added after all the hands the move of its height, and shifts the rest', () => {
    let p = addMarker(hands(8), 'anchor', { x: 0.5, y: 0.05 }, 'top');
    p = addMarker(p, 'fall', { x: 0.5, y: 0.8 - 3 * 0.08 }, 'fall'); // at h4
    expect(markerMoves(p)).toEqual({ top: 8, fall: 4 });
    // h1 0.8, h2 0.72: from move 2 both hands are above the start foot.
    p = addNode(p, 'LF', { x: 0.4, y: 0.9 }, 'f1');
    expect(order(p)).toBe('h1 h2 f1 h3 h4 h5 h6 h7 h8');
    p = addNode(p, 'RF', { x: 0.6, y: 0.7 }, 'f2');
    expect(order(p)).toBe('h1 h2 f1 h3 h4 f2 h5 h6 h7 h8');
    expect(markerMoves(p)).toEqual({ top: 10, fall: 5 });
    expect(parseProject(p)).toEqual(p);
  });

  it('keeps opening the next move while the route is drawn in order', () => {
    const drawn: [Limb, number][] = [['LH', 0.7], ['RH', 0.68], ['LF', 0.9], ['RF', 0.88], ['LH', 0.6], ['RH', 0.52], ['LH', 0.45], ['LF', 0.8], ['RH', 0.4], ['RF', 0.7]];
    let p = base();
    drawn.forEach(([limb, y], i) => (p = addNode(p, limb, { x: 0.5, y }, `n${i + 1}`)));
    expect(beta(p).nodes.map((n) => n.move)).toEqual(drawn.map((_, i) => i + 1));
  });

  it('moves a hold in the sequence: the others make room and the markers follow', () => {
    let p = hands(5);
    p = updateMarker(addMarker(p, 'fall', at, 'f'), 'f', { move: 2 });
    p = updateMarker(addMarker(p, 'clip', at, 'c'), 'c', { move: 4 });
    p = moveNode(p, 'h2', 3);
    expect(order(p)).toBe('h1 h3 h2 h4 h5');
    expect(moves(p)).toEqual({ h1: 1, h3: 2, h2: 3, h4: 4, h5: 5 });
    // The fall of h2 stays on h2, the clip stays after h4.
    expect(markerMoves(p)).toEqual({ f: 3, c: 4 });
    expect(order(moveNode(p, 'h2', 1))).toBe('h2 h1 h3 h4 h5');
    // Never past the ends, never a gap.
    expect(order(moveNode(p, 'h2', 99))).toBe('h1 h3 h4 h5 h2');
    expect(lastMoveFor(beta(p), 'h2')).toBe(5);
  });

  it('puts hand and foot in one move and takes them apart again', () => {
    let p = addNode(hands(4), 'LF', { x: 0.4, y: 0.6 }, 'f'); // in order: move 5
    p = moveNode(p, 'f', 3);
    p = updateMarker(addMarker(p, 'rest', at, 'r'), 'r', { move: 3 });
    expect(order(p)).toBe('h1 h2 f h3 h4');
    expect(companyOf(beta(p), 'f')).toEqual({ move: 2, limbs: ['RH'], joined: false });
    p = setTogether(p, 'f');
    expect(moves(p)).toEqual({ h1: 1, h2: 2, f: 2, h3: 3, h4: 4 });
    expect(markerMoves(p)).toEqual({ r: 2 });
    expect(companyOf(beta(p), 'f')).toEqual({ move: 2, limbs: ['RH'], joined: true });
    p = setTogether(p, 'f');
    expect(moves(p)).toEqual({ h1: 1, h2: 2, f: 3, h3: 4, h4: 5 });
    // From a shared move, the stepper gives the hold a move of its own.
    expect(moves(moveNode(setTogether(p, 'f'), 'f', 3))).toEqual({ h1: 1, h2: 2, f: 3, h3: 4, h4: 5 });
    // Two moves of the same limb are never one: the first hold joins the one after it.
    expect(companyOf(beta(p), 'h1')).toEqual({ move: 2, limbs: ['RH'], joined: false });
  });

  it('opens a move for a match and keeps it after its hold', () => {
    let p = setMatched(hands(4), 'h2', true);
    const both = () => beta(p).nodes.map((n) => (n.match ? [n.id, n.move, n.match] : [n.id, n.move]));
    // h3 does not share the move with the hand that joins: it shifts.
    expect(both()).toEqual([['h1', 1], ['h2', 2, 3], ['h3', 4], ['h4', 5]]);
    p = moveNode(p, 'h2', 3);
    expect(both()).toEqual([['h1', 1], ['h2', 3, 4], ['h3', 2], ['h4', 5]]);
    p = moveNode(p, 'h2', 2);
    expect(both()).toEqual([['h1', 1], ['h2', 2, 3], ['h3', 4], ['h4', 5]]);
    p = moveMatch(p, 'h2', 4);
    expect(both()).toEqual([['h1', 1], ['h2', 2, 4], ['h3', 3], ['h4', 5]]);
    expect(moveMatch(p, 'h2', 1).betas[0]!.nodes[1]).toMatchObject({ move: 2, match: 3 });
    expect(parseProject(p)).toEqual(p);
    p = setMatched(p, 'h2', false);
    expect(both()).toEqual([['h1', 1], ['h2', 2], ['h3', 3], ['h4', 4]]);
  });

  it('takes a new number when it is dragged to another part of the route, not for a small correction', () => {
    const drag = (p: Project, id: string, y: number) => {
      const from = beta(p).nodes.find((n) => n.id === id)!.pos;
      return settleNode(updateNode(p, id, { pos: { ...from, y } }), id, from);
    };
    const p = addNode(hands(8), 'LF', { x: 0.4, y: 0.9 }, 'f');
    expect(moves(p).f).toBe(3);
    expect(moves(drag(p, 'f', 0.86)).f).toBe(3);
    // Up to where the hands are at moves 5 and 6: climbed after them.
    const up = drag(p, 'f', 0.5);
    expect(order(up)).toBe('h1 h2 h3 h4 h5 h6 f h7 h8');
    expect(order(drag(up, 'f', 0.9))).toBe(order(p));
    // A left hand dragged above the next left hand (h3) comes after it.
    expect(order(drag(hands(6), 'h1', 0.53))).toBe('h2 h3 h4 h1 h5 h6');
    // Manual numbers are never touched.
    const manual = setNumbering(p, 'manual');
    expect(moves(drag(manual, 'f', 0.5))).toEqual(moves(p));
  });

  it('gives a dragged marker the move of its new height', () => {
    const p = addMarker(hands(8), 'rest', { x: 0.5, y: 0.78 }, 'r');
    expect(markerMoves(p)).toEqual({ r: 1 });
    const drag = (y: number) => settleMarker(updateMarker(p, 'r', { pos: { x: 0.5, y } }), 'r', { x: 0.5, y: 0.78 });
    expect(markerMoves(drag(0.6)).r).toBe(3);
    expect(markerMoves(drag(0.77)).r).toBe(1);
  });

  it('keeps the markers in place when their move is deleted', () => {
    let p = updateMarker(addMarker(hands(5), 'clip', at, 'c'), 'c', { move: 3 });
    p = updateMarker(addMarker(p, 'fall', at, 'f'), 'f', { move: 1 });
    p = deleteNode(p, 'h3');
    // The clip was between h3 and h4: now between h2 and h4.
    expect(moves(p)).toEqual({ h1: 1, h2: 2, h4: 3, h5: 4 });
    expect(markerMoves(p)).toEqual({ c: 2, f: 1 });
    expect(markerMoves(deleteNode(p, 'h1'))).toEqual({ c: 1, f: 1 });
  });

  it('puts a clip after the hand inserted below it', () => {
    let p = addNode(base(), 'LH', { x: 0.4, y: 0.8 }, 'a');
    p = addNode(p, 'RH', { x: 0.6, y: 0.5 }, 'b');
    p = addNode(p, 'LH', { x: 0.4, y: 0.3 }, 'c');
    p = updateMarker(addMarker(p, 'clip', { x: 0.5, y: 0.6 }, 'clip'), 'clip', { move: 1 });
    p = addNode(p, 'LH', { x: 0.4, y: 0.7 }, 'new');
    expect(order(p)).toBe('a new b c');
    expect(markerMoves(p)).toEqual({ clip: 2 });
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
