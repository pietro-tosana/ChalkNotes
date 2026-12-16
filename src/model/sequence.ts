// SPDX-License-Identifier: MPL-2.0
import type { Beta, BetaNode, Limb, TacticalMarker } from './types';

/**
 * Pure, derived views of a beta. Nothing here is stored: the canvas (arrows),
 * the numbering and the future F2 playback all read from these functions.
 */

export type SequenceStep =
  | { kind: 'move'; move: number; nodes: BetaNode[] }
  | { kind: 'tactic'; marker: TacticalMarker };

const byCreation = <T extends { createdAt: string }>(a: T, b: T) => a.createdAt.localeCompare(b.createdAt);

/** The hand that joins a matched hold: the other one. */
export const otherHand = (limb: Limb): Limb => (limb === 'LH' ? 'RH' : limb === 'RH' ? 'LH' : limb);

/** Move numbers a node takes part in: its own, plus the match of a matched hold. */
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
 * A matched hold is a stop of both hands (the other hand at its `match`).
 */
export function limbStops(beta: Beta): Record<Limb, LimbStop[]> {
  const paths: Record<Limb, LimbStop[]> = { LH: [], RH: [], LF: [], RF: [] };
  for (const n of beta.nodes) {
    paths[n.limb].push({ node: n, move: n.move });
    if (n.match !== undefined && n.limb !== otherHand(n.limb)) paths[otherHand(n.limb)].push({ node: n, move: n.match });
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
