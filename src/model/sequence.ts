// SPDX-License-Identifier: AGPL-3.0-only
import type { Beta, BetaNode, Limb, TacticalMarker } from './types';

/**
 * Pure, derived views of a beta. Nothing here is stored: the canvas (arrows),
 * the numbering and the future F2 playback all read from these functions.
 */

export type SequenceStep =
  | { kind: 'move'; move: number; nodes: BetaNode[] }
  | { kind: 'tactic'; marker: TacticalMarker };

const byCreation = <T extends { createdAt: string }>(a: T, b: T) => a.createdAt.localeCompare(b.createdAt);

/** The limb that joins a matched hold (the other hand) or takes over a foot swap (the other foot). */
const PARTNER: Record<Limb, Limb> = { LH: 'RH', RH: 'LH', LF: 'RF', RF: 'LF' };
export const partnerOf = (limb: Limb): Limb => PARTNER[limb];

/** Move numbers a node takes part in: its own, plus the match of a matched hold or a foot swap. */
export const movesOf = (n: BetaNode): number[] => (n.match !== undefined ? [n.move, n.match] : [n.move]);

/**
 * Moves in order, each followed by the tactical markers placed after it.
 * A matched hold is in two moves: when the first hand takes it and when the other joins.
 */
export function getSequence(beta: Beta): SequenceStep[] {
  const moves = new Map<number, BetaNode[]>();
  for (const n of beta.nodes) {
    for (const move of movesOf(n)) {
      const list = moves.get(move);
      if (list) list.push(n);
      else moves.set(move, [n]);
    }
  }
  const tactics = beta.markers.filter((m): m is TacticalMarker => m.layer === 'tactics');
  const afterMove = (m: TacticalMarker) => m.afterMove ?? 0;

  const steps: SequenceStep[] = [];
  const pushTactics = (after: number) => {
    for (const m of tactics.filter((t) => afterMove(t) === after).sort(byCreation)) {
      steps.push({ kind: 'tactic', marker: m });
    }
  };
  pushTactics(0);
  const moveNumbers = [...moves.keys()].sort((a, b) => a - b);
  for (const move of moveNumbers) {
    steps.push({ kind: 'move', move, nodes: moves.get(move)!.sort(byCreation) });
    pushTactics(move);
  }
  // Markers pointing to a move that no longer exists go at the end, in order.
  const known = new Set([0, ...moveNumbers]);
  const orphans = tactics.filter((t) => !known.has(afterMove(t))).sort((a, b) => afterMove(a) - afterMove(b));
  for (const m of orphans) steps.push({ kind: 'tactic', marker: m });
  return steps;
}

/** Highest move number in use (a match included), 0 when the beta is empty. */
export function lastMove(beta: Beta): number {
  return beta.nodes.reduce((max, n) => Math.max(max, ...movesOf(n)), 0);
}

/** Move number for the next node: the one after the last. Hand and foot together are set in the item sheet. */
export function nextMove(beta: Beta): number {
  return lastMove(beta) + 1;
}

/** One stop of a limb: the node, and the move at which this limb is on it. */
export interface LimbStop {
  node: BetaNode;
  move: number;
}

/**
 * Per-limb path in move order: used to draw the connection arrows.
 * A matched hold is a stop of both hands, a foot swap of both feet (the partner at its `match`).
 */
export function limbStops(beta: Beta): Record<Limb, LimbStop[]> {
  const paths: Record<Limb, LimbStop[]> = { LH: [], RH: [], LF: [], RF: [] };
  for (const n of beta.nodes) {
    paths[n.limb].push({ node: n, move: n.move });
    if (n.match !== undefined) paths[partnerOf(n.limb)].push({ node: n, move: n.match });
  }
  for (const limb of Object.keys(paths) as Limb[]) {
    paths[limb].sort((a, b) => a.move - b.move || byCreation(a.node, b.node));
  }
  return paths;
}

/** Per-limb nodes in move order (`limbStops` without the moves). */
export function limbPaths(beta: Beta): Record<Limb, BetaNode[]> {
  const stops = limbStops(beta);
  const nodes = (limb: Limb) => stops[limb].map((s) => s.node);
  return { LH: nodes('LH'), RH: nodes('RH'), LF: nodes('LF'), RF: nodes('RF') };
}

/** Closes gaps so moves read 1, 2, 3… while keeping their relative order. */
export function compactMoves(beta: Beta): Beta {
  const used = [...new Set(beta.nodes.flatMap(movesOf))].sort((a, b) => a - b);
  const map = new Map(used.map((m, i) => [m, i + 1]));
  const remap = (m: number) => map.get(m) ?? m;
  return {
    ...beta,
    nodes: beta.nodes.map((n) => ({ ...n, move: remap(n.move), ...(n.match !== undefined ? { match: remap(n.match) } : {}) })),
    markers: beta.markers.map((m) => {
      if (m.layer === 'tactics' && m.afterMove !== undefined) return { ...m, afterMove: remap(m.afterMove) };
      if (m.layer === 'crux' && m.move !== undefined) return { ...m, move: remap(m.move) };
      return m;
    }),
  };
}

/**
 * Where a new node of `limb` at height `y` goes in the sequence. Drawing the route in order, every
 * node opens the next move. A node clearly lower (more than `tolerance`) than where this limb
 * already is was forgotten and is added afterwards: it goes between the limb's own stops around
 * that height, in proportion to the height, as a new move (`insert`: the later moves shift by
 * one). A limb with no stops yet follows its partner (the other hand, the other foot); with none
 * either, it opens the next move. The climber can always change the move with the stepper.
 */
export function moveForNode(beta: Beta, limb: Limb, y: number, tolerance: number): { move: number; insert: boolean } {
  const paths = limbStops(beta);
  const stops = paths[limb].length ? paths[limb] : paths[partnerOf(limb)];
  const last = stops[stops.length - 1];
  if (!last || y <= last.node.pos.y + tolerance) return { move: nextMove(beta), insert: false };
  // The first stop higher on the wall than the new node: the new one comes before it.
  const i = stops.findIndex((s) => s.node.pos.y < y);
  const above = stops[i]!;
  const below = stops[i - 1];
  if (!below || above.move <= below.move) return { move: above.move, insert: true };
  // below.y ≥ y > above.y: the slots between them are below.move + 1 … above.move.
  const share = (below.node.pos.y - y) / (below.node.pos.y - above.node.pos.y);
  return { move: below.move + 1 + Math.floor(share * (above.move - below.move)), insert: true };
}

/**
 * The move a new marker at height `y` belongs to. Within (or above) where the climber is after the
 * last move, from the highest hand down to the lowest foot, it comes after the last move, as it
 * always did while drawing the route in order. Clearly lower (more than `tolerance`), it was added
 * afterwards: it takes the last move before the hands get clearly above it. A fall at a hold is
 * that hold's move, a rest or a clip between two hands comes after the lower one. 0 = before the
 * first move. Without hands, the feet are used.
 */
export function moveForMarker(beta: Beta, y: number, tolerance: number): number {
  const paths = limbStops(beta);
  const last = lastMove(beta);
  const lowest = Math.max(...Object.values(paths).map((stops) => stops[stops.length - 1]?.node.pos.y ?? -Infinity));
  if (y <= lowest + tolerance) return last;
  let stops = [...paths.LH, ...paths.RH];
  if (!stops.length) stops = [...paths.LF, ...paths.RF];
  const moves = [...new Set(beta.nodes.flatMap(movesOf))].sort((a, b) => a - b);
  let before = 0;
  for (const move of moves) {
    if (stops.some((s) => s.move === move && s.node.pos.y < y - tolerance)) return before;
    before = move;
  }
  return before;
}

/** Makes room for a new move `at`: every move from `at` on (nodes, matches, markers) shifts by one. */
export function insertMove(beta: Beta, at: number): Beta {
  const used = beta.nodes.some((n) => movesOf(n).includes(at));
  if (!used) return beta;
  const shift = (m: number) => (m >= at ? m + 1 : m);
  return {
    ...beta,
    nodes: beta.nodes.map((n) => ({ ...n, move: shift(n.move), ...(n.match !== undefined ? { match: shift(n.match) } : {}) })),
    markers: beta.markers.map((m) => {
      if (m.layer === 'tactics' && m.afterMove !== undefined) return { ...m, afterMove: shift(m.afterMove) };
      if (m.layer === 'crux' && m.move !== undefined) return { ...m, move: shift(m.move) };
      return m;
    }),
  };
}
