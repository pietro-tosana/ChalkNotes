// SPDX-License-Identifier: AGPL-3.0-only
import { getLayer } from './edit';
import { limbStops, movesOf, type LimbStop } from './sequence';
import type { Beta, ID, Marker } from './types';

/**
 * The route line beside the wall. Every marker but the clips is drawn on it, at its height; a
 * clip stays on the wall, where the rope runs, and is a white cross on the line. `pos` is stored
 * the same way for all of them: on the line only its height counts.
 */
export const onLine = (m: Marker): boolean => m.kind !== 'clip';

/** Hand moves shown together in a section (the feet moved in between come with them). */
export const SECTION_HANDS = 3;

/** A few moves in a row, lit together while the rest of the sequence fades. */
export interface Section {
  index: number;
  /** How many sections the route has: each starts one hand move after the one before. */
  count: number;
  /** First and last move shown. */
  from: number;
  to: number;
  /** Nodes and markers that belong to it. */
  ids: ReadonlySet<ID>;
  /** Heights on the wall (0 = top) of its highest and lowest hold. */
  top: number;
  bottom: number;
}

/** The hands' stops, which mark the progress of the route; the feet's when there is no hand. */
export function lineStops(beta: Beta): LimbStop[] {
  if (!getLayer(beta, 'movement').visible) return [];
  const paths = limbStops(beta);
  const hands = [...paths.LH, ...paths.RH];
  return hands.length ? hands : [...paths.LF, ...paths.RF];
}

const stopMoves = (stops: LimbStop[]) => [...new Set(stops.map((s) => s.move))].sort((a, b) => a - b);
const countOf = (moves: number[]) => (moves.length ? Math.max(1, moves.length - SECTION_HANDS + 1) : 0);

/** The section at `index` (clamped), or null when no hold is shown. */
export function sectionAt(beta: Beta, index: number): Section | null {
  const moves = stopMoves(lineStops(beta));
  const count = countOf(moves);
  if (!count) return null;
  const i = Math.min(count - 1, Math.max(0, index));
  // The first section starts from the ground, the last one reaches the top: no foot is left out.
  const lo = i === 0 ? 0 : moves[i]!;
  const hi = i === count - 1 ? Infinity : moves[i + SECTION_HANDS - 1]!;
  const inside = (move: number) => move >= lo && move <= hi;
  const nodes = beta.nodes.filter((n) => movesOf(n).some(inside));
  const shown = nodes.flatMap(movesOf).filter(inside);
  const ys = nodes.map((n) => n.pos.y);
  const top = Math.min(...ys);
  const bottom = Math.max(...ys);
  const markers = beta.markers.filter((m) => {
    const move = m.layer === 'tactics' ? m.afterMove : m.move;
    return move === undefined ? m.pos.y >= top && m.pos.y <= bottom : inside(move);
  });
  return {
    index: i,
    count,
    from: Math.min(...shown),
    to: Math.max(...shown),
    ids: new Set([...nodes, ...markers].map((x) => x.id)),
    top,
    bottom,
  };
}

/**
 * The section whose middle hand move is nearest to height `y`. Where several are at the same
 * height (a traverse), the one nearest to `current` wins, so the finger does not jump around.
 */
export function sectionNear(beta: Beta, y: number, current = 0): number | null {
  const stops = lineStops(beta);
  const moves = stopMoves(stops);
  const count = countOf(moves);
  if (!count) return null;
  const mid = Math.min(moves.length - 1, Math.floor(SECTION_HANDS / 2));
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < count; i++) {
    const ys = stops.filter((s) => s.move === moves[i + mid]).map((s) => s.node.pos.y);
    const d = Math.abs(ys.reduce((a, b) => a + b, 0) / ys.length - y);
    if (d < bestD - 1e-3 || (d < bestD + 1e-3 && Math.abs(i - current) < Math.abs(best - current))) {
      best = i;
      bestD = Math.min(d, bestD);
    }
  }
  return best;
}
