// SPDX-License-Identifier: AGPL-3.0-only
import type { Beta, BetaNode, ID, Limb, Marker, TacticalMarker } from './types';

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

/** The markers with their move changed by `to`; 0 means "before the first move" (no number). */
function remapMarkers(markers: Marker[], to: (move: number) => number): Marker[] {
  return markers.map((m) => {
    if (m.layer === 'tactics') {
      if (m.afterMove === undefined) return m;
      const { afterMove, ...rest } = m;
      const next = to(afterMove);
      return next ? { ...rest, afterMove: next } : rest;
    }
    if (m.move === undefined) return m;
    // A fall, a crux or a note is on a move, never before the first one.
    return { ...m, move: Math.max(1, to(m.move)) };
  });
}

/**
 * Closes gaps so moves read 1, 2, 3… while keeping their relative order. A marker of a move that is
 * gone stays where it was in the sequence: it goes with the move before.
 */
export function compactMoves(beta: Beta): Beta {
  const used = [...new Set(beta.nodes.flatMap(movesOf))].sort((a, b) => a - b);
  if (!used.length) return beta;
  const remap = (m: number) => used.filter((u) => u <= m).length;
  return {
    ...beta,
    nodes: beta.nodes.map((n) => ({ ...n, move: remap(n.move), ...(n.match !== undefined ? { match: remap(n.match) } : {}) })),
    markers: remapMarkers(beta.markers, remap),
  };
}

/**
 * How many later moves tell that a hold was forgotten and is added afterwards, not the next one of
 * a route drawn in order: the other hand already clearly higher three times, or four hand moves
 * made since both hands were above a foot (a foot often stays while the hands go on).
 */
const HANDS_AHEAD = 3;
const FOOT_HANDS_AHEAD = 4;

/**
 * Where a new node of `limb` at height `y` goes in the sequence. Drawing the route in order, every
 * node opens the next move. A node added afterwards goes in the middle, as a new move (`insert`:
 * the later moves shift by one), when it is
 * - clearly lower (more than `tolerance`) than where this limb already is: between the limb's own
 *   stops around that height;
 * - or left behind by the hands (`HANDS_AHEAD`, `FOOT_HANDS_AHEAD`): after this limb's last stop.
 * In that stretch a hand comes before the other hand gets higher than it; a foot is placed once both
 * hands are above it, before the next hand moves. The climber can always change the move.
 * `drawing: false` = the node is not being drawn in order (it was dragged): one later move is enough.
 */
export function moveForNode(beta: Beta, limb: Limb, y: number, tolerance: number, drawing = true): { move: number; insert: boolean } {
  const paths = limbStops(beta);
  const own = paths[limb];
  const last = own[own.length - 1];
  const lower = !!last && y > last.node.pos.y + tolerance;
  // The limb's own stops around the new node: the first one higher on the wall comes after it.
  const i = lower ? own.findIndex((s) => s.node.pos.y < y) : own.length;
  const after = own[i - 1]?.move ?? 0;
  const before = lower ? own[i]!.move : Infinity;
  const between = (s: LimbStop, from: number) => s.move > from && s.move < before;

  let later: LimbStop[];
  let ahead: number;
  if (limb === 'LH' || limb === 'RH') {
    const top = lower ? y : y - tolerance;
    later = paths[partnerOf(limb)].filter((s) => between(s, after) && s.node.pos.y < top);
    ahead = HANDS_AHEAD;
  } else {
    const above = handsAbove(paths, y);
    later = [...paths.LH, ...paths.RH].filter((s) => between(s, Math.max(after, above))).sort((a, b) => a.move - b.move);
    ahead = FOOT_HANDS_AHEAD;
  }
  if (lower) return { move: later[0]?.move ?? before, insert: true };
  if (later.length >= (drawing ? ahead : 1)) return { move: later[0]!.move, insert: true };
  return { move: nextMove(beta), insert: false };
}

/** The first move after which every hand of the beta is higher than `y`; Infinity when there is none. */
function handsAbove(paths: Record<Limb, LimbStop[]>, y: number): number {
  const hands = [paths.LH, paths.RH].filter((stops) => stops.length);
  const moves = hands.flat().map((s) => s.move).sort((a, b) => a - b);
  const isAbove = (stops: LimbStop[], move: number) => {
    const at = stops.filter((s) => s.move <= move).pop();
    return !!at && at.node.pos.y < y;
  };
  return moves.find((move) => hands.every((stops) => isAbove(stops, move))) ?? Infinity;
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
    markers: remapMarkers(beta.markers, shift),
  };
}

/* ─────────────────────────── Changing the order ─────────────────────────── */

/** A limb arriving on a hold: the node's own limb, or the partner of a match / foot swap. */
interface Arrival {
  id: ID;
  limb: Limb;
  match: boolean;
}

/** One move being reordered: who arrives, and the numbers its markers have until now. */
interface Slot {
  arrivals: Arrival[];
  was: number[];
}

/** The moves of a beta as an ordered list; its numbers must be consecutive (`compactMoves`). */
function toSlots(beta: Beta): Slot[] {
  const slots: Slot[] = Array.from({ length: lastMove(beta) }, (_, i) => ({ arrivals: [], was: [i + 1] }));
  for (const n of beta.nodes) {
    slots[n.move - 1]!.arrivals.push({ id: n.id, limb: n.limb, match: false });
    if (n.match !== undefined) slots[n.match - 1]!.arrivals.push({ id: n.id, limb: partnerOf(n.limb), match: true });
  }
  return slots;
}

/** Numbers the list 1, 2, 3… again: every hold and every marker follows its move. */
function fromSlots(beta: Beta, slots: Slot[]): Beta {
  const numbers = new Map<number, number>();
  const move = new Map<ID, number>();
  const match = new Map<ID, number>();
  slots.forEach((slot, i) => {
    for (const w of slot.was) numbers.set(w, i + 1);
    for (const a of slot.arrivals) (a.match ? match : move).set(a.id, i + 1);
  });
  return {
    ...beta,
    nodes: beta.nodes.map((n) => ({ ...n, move: move.get(n.id)!, ...(n.match !== undefined ? { match: match.get(n.id)! } : {}) })),
    markers: remapMarkers(beta.markers, (m) => numbers.get(m) ?? Math.min(m, slots.length)),
  };
}

const isArrival = (id: ID, match: boolean) => (a: Arrival) => a.id === id && a.match === match;

const insertAt = (slots: Slot[], index: number, ...added: Slot[]): Slot[] => [...slots.slice(0, index), ...added, ...slots.slice(index)];

/** Takes one arrival out of the list: with its whole move when it is alone in it. */
function takeOut(slots: Slot[], id: ID, match: boolean): { rest: Slot[]; taken: Slot } {
  const is = isArrival(id, match);
  const slot = slots.find((s) => s.arrivals.some(is))!;
  if (slot.arrivals.length === 1) return { rest: slots.filter((s) => s !== slot), taken: slot };
  return {
    rest: slots.map((s) => (s === slot ? { ...s, arrivals: s.arrivals.filter((a) => !is(a)) } : s)),
    taken: { arrivals: slot.arrivals.filter(is), was: [] },
  };
}

/**
 * Makes a hold its own move number `to` (its match with `match`): the moves in between shift by one,
 * their markers with them. A match right after its hold goes along (always with `carry`), so the
 * other hand never comes first. The numbers must be consecutive.
 */
export function reorderMove(beta: Beta, id: ID, to: number, { match = false, carry = false } = {}): Beta {
  const node = beta.nodes.find((n) => n.id === id);
  if (!node || (match && node.match === undefined)) return beta;
  const slots = toSlots(beta);
  const { rest, taken } = takeOut(slots, id, match);
  if (match) {
    const at = Math.min(rest.length + 1, Math.max(node.move + 1, to));
    return fromSlots(beta, insertAt(rest, at - 1, taken));
  }
  const alone = (move: number) => slots[move - 1]!.arrivals.length === 1;
  const together =
    node.match !== undefined &&
    (carry || node.match <= to || (node.match === node.move + 1 && (to > node.move || (alone(node.move) && alone(node.match)))));
  const other = together ? takeOut(rest, id, true) : undefined;
  const list = other?.rest ?? rest;
  const at = Math.min(list.length + 1, Math.max(1, to));
  return fromSlots(beta, insertAt(list, at - 1, taken, ...(other ? [other.taken] : [])));
}

/** The highest number `reorderMove` can give to a hold (or to its match). */
export function lastMoveFor(beta: Beta, id: ID, match = false): number {
  const node = beta.nodes.find((n) => n.id === id);
  if (!node) return 1;
  const slots = toSlots(beta);
  const { rest } = takeOut(slots, id, match);
  return (match || node.match === undefined ? rest : takeOut(rest, id, true).rest).length + 1;
}

/** Who moves together with a hold, or who it could join: the limbs and their move. */
export interface Company {
  move: number;
  limbs: Limb[];
  /** True when they already are one move. */
  joined: boolean;
}

/**
 * The limbs that move at the same time as a hold. When it is a move of its own: the ones it could
 * join, of the move before or else of the move after (never the same limb twice in a move).
 */
export function companyOf(beta: Beta, id: ID): Company | null {
  const node = beta.nodes.find((n) => n.id === id);
  if (!node) return null;
  const slots = toSlots(beta);
  const others = slots[node.move - 1]!.arrivals.filter((a) => a.id !== id);
  if (others.length) return { move: node.move, limbs: others.map((a) => a.limb), joined: true };
  for (const move of [node.move - 1, node.move + 1]) {
    const arrivals = slots[move - 1]?.arrivals;
    if (arrivals && arrivals.every((a) => a.limb !== node.limb && a.id !== id)) return { move, limbs: arrivals.map((a) => a.limb), joined: false };
  }
  return null;
}

/** Makes a hold one move with its `companyOf`, or, when it already is, the move right after them. */
export function toggleTogether(beta: Beta, id: ID): Beta {
  const company = companyOf(beta, id);
  if (!company) return beta;
  const slots = toSlots(beta);
  const target = slots[company.move - 1]!;
  const { rest, taken } = takeOut(slots, id, false);
  if (company.joined) return fromSlots(beta, insertAt(rest, company.move, taken));
  const joined = { arrivals: [...target.arrivals, ...taken.arrivals], was: [...target.was, ...taken.was] };
  return fromSlots(beta, rest.map((s) => (s === target ? joined : s)));
}
