import type { Beta, BetaNode, Limb, TacticalMarker } from './types';

/**
 * Pure, derived views of a beta. Nothing here is stored: the canvas (arrows),
 * the numbering and the future F2 playback all read from these functions.
 */

export type SequenceStep =
  | { kind: 'move'; move: number; nodes: BetaNode[] }
  | { kind: 'tactic'; marker: TacticalMarker };

const byCreation = <T extends { createdAt: string }>(a: T, b: T) => a.createdAt.localeCompare(b.createdAt);

/** Moves in order, each followed by the tactical markers placed after it. */
export function getSequence(beta: Beta): SequenceStep[] {
  const moves = new Map<number, BetaNode[]>();
  for (const n of beta.nodes) {
    const list = moves.get(n.move);
    if (list) list.push(n);
    else moves.set(n.move, [n]);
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

/** Highest move number in use, 0 when the beta is empty. */
export function lastMove(beta: Beta): number {
  return beta.nodes.reduce((max, n) => Math.max(max, n.move), 0);
}

/** Move number for the next node: same as the last one, or the following one. */
export function nextMove(beta: Beta, sameMove: boolean): number {
  const last = lastMove(beta);
  return sameMove ? Math.max(last, 1) : last + 1;
}

/** Per-limb path in move order: used to draw the connection arrows. */
export function limbPaths(beta: Beta): Record<Limb, BetaNode[]> {
  const paths: Record<Limb, BetaNode[]> = { LH: [], RH: [], LF: [], RF: [] };
  for (const n of beta.nodes) paths[n.limb].push(n);
  for (const limb of Object.keys(paths) as Limb[]) {
    paths[limb].sort((a, b) => a.move - b.move || byCreation(a, b));
  }
  return paths;
}

/** Closes gaps so moves read 1, 2, 3… while keeping their relative order. */
export function compactMoves(beta: Beta): Beta {
  const used = [...new Set(beta.nodes.map((n) => n.move))].sort((a, b) => a - b);
  const map = new Map(used.map((m, i) => [m, i + 1]));
  const remap = (m: number) => map.get(m) ?? m;
  return {
    ...beta,
    nodes: beta.nodes.map((n) => ({ ...n, move: remap(n.move) })),
    markers: beta.markers.map((m) => {
      if (m.layer === 'tactics' && m.afterMove !== undefined) return { ...m, afterMove: remap(m.afterMove) };
      if (m.layer === 'crux' && m.move !== undefined) return { ...m, move: remap(m.move) };
      return m;
    }),
  };
}
