// SPDX-License-Identifier: AGPL-3.0-only
import { newId, nowIso } from './id';
import { compactMoves, insertMove, limbStops, moveForMarker, moveForNode, reorderMove, toggleTogether } from './sequence';
import type {
  Beta,
  BetaNode,
  CruxKind,
  HoldType,
  ID,
  Layer,
  LayerKind,
  Limb,
  LimbColorName,
  LimbColors,
  Marker,
  NPoint,
  NumberingMode,
  Project,
  TacticalKind,
} from './types';

/**
 * Pure edits of the active beta. Each returns a new document (or the same object
 * when nothing changes, so the undo history and the autosave skip no-ops).
 */

export const HAND_HOLDS: readonly HoldType[] = [
  'generic',
  'jug',
  'crimp',
  'microcrimp',
  'sloper',
  'pinch',
  'knob',
  'pocket',
  'two-finger-pocket',
  'three-finger-pocket',
  'sidepull',
  'gaston',
  'undercling',
  'finger-jam',
  'crack',
  'fist-jam',
];
export const FOOT_HOLDS: readonly HoldType[] = [
  'generic',
  'jug',
  'crimp',
  'microcrimp',
  'knob',
  'smear',
  'pocket',
  'heel-hook',
  'toe-hook',
  'foot-jam',
  'knee-bar',
];
export const NOTE_MAX = 140;

export const isFoot = (limb: Limb) => limb === 'LF' || limb === 'RF';
export const holdsFor = (limb: Limb) => (isFoot(limb) ? FOOT_HOLDS : HAND_HOLDS);

export type MarkerKind = TacticalKind | CruxKind;
export const TACTICAL_KINDS: readonly TacticalKind[] = ['clip', 'rest', 'breath', 'anchor'];
export const CRUX_KINDS: readonly CruxKind[] = ['fall', 'crux', 'note'];
export const layerOfMarker = (kind: MarkerKind): 'tactics' | 'crux' =>
  (TACTICAL_KINDS as readonly string[]).includes(kind) ? 'tactics' : 'crux';

export function activeBeta(p: Project): Beta {
  return p.betas.find((b) => b.id === p.activeBetaId) ?? p.betas[0]!;
}

function updateBeta(p: Project, fn: (b: Beta) => Beta): Project {
  const current = activeBeta(p);
  const next = fn(current);
  if (next === current) return p;
  return { ...p, betas: p.betas.map((b) => (b === current ? next : b)) };
}

function shallowEqual<T extends object>(a: T, b: T): boolean {
  const ka = Object.keys(a) as (keyof T)[];
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
}

const tidy = (b: Beta) => (b.numbering === 'auto' ? compactMoves(b) : b);

export function getLayer(beta: Beta, kind: LayerKind): Layer {
  return beta.layers.find((l) => l.kind === kind) ?? { kind, visible: true, locked: false, opacity: 1 };
}

/** A layer accepts new items and drags only when it is visible and unlocked. */
export const isEditable = (beta: Beta, kind: LayerKind) => {
  const l = getLayer(beta, kind);
  return l.visible && !l.locked;
};

const cleanNote = (note: string | undefined) => {
  const t = note?.slice(0, NOTE_MAX);
  return t && t.trim() ? t : undefined;
};

/**
 * How far below (in normalized height) a new item must be to count as placed in the middle of the
 * route rather than at its current end: one cell of the sheet's grid.
 */
const heightTolerance = (p: Project) => p.background.blueprint.cellSize * p.background.aspectRatio;

/**
 * A new node opens the next move, unless it was forgotten and is added afterwards: then it goes in
 * the middle of the sequence, at the move of its height (`moveForNode`), and the later ones shift.
 * Hand and foot together are set in the item sheet (`setTogether`).
 */
export function addNode(p: Project, limb: Limb, pos: NPoint, id: ID = newId()): Project {
  return updateBeta(p, (b) => {
    if (!isEditable(b, 'movement')) return b;
    const { move, insert } = moveForNode(b, limb, pos.y, heightTolerance(p));
    const node: BetaNode = { id, limb, hold: 'generic', pos, move, createdAt: nowIso() };
    const room = insert ? insertMove(b, move) : b;
    // A clip or a rest between the move before and the new hand, but higher than it, comes after it.
    const passed = (m: Marker) => m.layer === 'tactics' && (m.afterMove ?? 0) === move - 1 && m.pos.y < pos.y;
    const markers = insert && !isFoot(limb) ? room.markers.map((m) => (passed(m) ? { ...m, afterMove: move } as Marker : m)) : room.markers;
    return { ...room, markers, nodes: [...room.nodes, node] };
  });
}

/** From this many moves away, a dragged hold is where another part of the route is climbed. */
const FAR_MOVES = 3;

/**
 * After a node was dragged from `from`: with automatic numbering it takes the move of its new height
 * when the drag took it out of its place, past the stops of its own limb or `FAR_MOVES` away from
 * its move. A small correction, or a place that was already unusual (a downclimb), changes no number.
 */
export function settleNode(p: Project, id: ID, from: NPoint): Project {
  return updateBeta(p, (b) => {
    const node = b.nodes.find((n) => n.id === id);
    const tolerance = heightTolerance(p);
    if (!node || b.numbering !== 'auto' || Math.abs(node.pos.y - from.y) <= tolerance) return b;
    const tidied = compactMoves(b);
    const { move } = tidied.nodes.find((n) => n.id === id)!;
    const rest = compactMoves({ ...b, nodes: b.nodes.filter((n) => n.id !== id) });
    const own = limbStops(tidied)[node.limb];
    const i = own.findIndex((s) => s.node.id === id && s.move === move);
    const below = own[i - 1]?.node.pos.y ?? Infinity;
    const above = own[i + 1]?.node.pos.y ?? -Infinity;
    const moveAt = (y: number) => moveForNode(rest, node.limb, y, tolerance, false).move;
    const misplaced = (y: number) => y > below + tolerance || y < above - tolerance || Math.abs(moveAt(y) - move) >= FAR_MOVES;
    if (misplaced(from.y) || !misplaced(node.pos.y)) return b;
    return reorderMove(tidied, id, moveAt(node.pos.y), { carry: true });
  });
}

/** Automatic numbering: the hold becomes move `move` and the others make room (`reorderMove`). */
export function moveNode(p: Project, id: ID, move: number): Project {
  return updateBeta(p, (b) => reorderMove(compactMoves(b), id, move));
}

/** Automatic numbering: the other hand (or foot) joins the hold at move `move`, the others make room. */
export function moveMatch(p: Project, id: ID, move: number): Project {
  return updateBeta(p, (b) => reorderMove(compactMoves(b), id, move, { match: true }));
}

/** Automatic numbering: a hold joins the move next to it, or leaves it for a move of its own. */
export function setTogether(p: Project, id: ID): Project {
  return updateBeta(p, (b) => toggleTogether(compactMoves(b), id));
}

/**
 * Turns the match of a hold (or the foot swap) on, right after the hold, or off. With automatic
 * numbering the other hand joining is a new move: the later ones shift.
 */
export function setMatched(p: Project, id: ID, on: boolean): Project {
  const node = activeBeta(p).nodes.find((n) => n.id === id);
  if (!node || (node.match !== undefined) === on) return p;
  if (!on) return updateNode(p, id, { match: 0 });
  const match = node.move + 1;
  const room = updateBeta(p, (b) => (b.numbering === 'auto' ? insertMove(b, match) : b));
  return updateNode(room, id, { match });
}

/** `match: 0` clears the match of a hold (or the foot swap). */
export type NodePatch = Partial<Pick<BetaNode, 'limb' | 'hold' | 'pos' | 'move' | 'match' | 'note'>>;

export function updateNode(p: Project, id: ID, patch: NodePatch): Project {
  return updateBeta(p, (b) => {
    const old = b.nodes.find((n) => n.id === id);
    if (!old) return b;
    const next: BetaNode = { ...old, ...patch };
    if ('note' in patch) {
      const note = cleanNote(patch.note);
      if (note === undefined) delete next.note;
      else next.note = note;
    }
    if (patch.move !== undefined) next.move = Math.max(1, Math.round(patch.move));
    // A heel hook makes no sense on a hand: fall back to generic when the limb changes.
    if (!holdsFor(next.limb).includes(next.hold)) next.hold = 'generic';
    // A match (the other hand joins later) or a foot swap (the other foot takes over later) comes
    // always after the first limb's move. Turning a hand into a foot or back drops it.
    if (next.match !== undefined) {
      if (!next.match || isFoot(next.limb) !== isFoot(old.limb)) delete next.match;
      else next.match = Math.max(next.move + 1, Math.round(next.match));
    }
    if (shallowEqual(next, old)) return b;
    const beta = { ...b, nodes: b.nodes.map((n) => (n.id === id ? next : n)) };
    return patch.move !== undefined || 'match' in patch ? tidy(beta) : beta;
  });
}

export function deleteNode(p: Project, id: ID): Project {
  return updateBeta(p, (b) => (b.nodes.some((n) => n.id === id) ? tidy({ ...b, nodes: b.nodes.filter((n) => n.id !== id) }) : b));
}

/** The move a marker takes from its height (`moveForMarker`); 0 = before the first move. */
function markerMove(p: Project, b: Beta, layer: Marker['layer'], y: number): number {
  const at = moveForMarker(b, y, heightTolerance(p));
  // A fall or a crux under the first hold still belongs to the first move.
  return layer === 'crux' && !at && b.nodes.length ? Math.min(...b.nodes.map((n) => n.move)) : at;
}

/** A new marker takes the move at its height: after the last move for a marker at the top. */
export function addMarker(p: Project, kind: MarkerKind, pos: NPoint, id: ID = newId()): Project {
  return updateBeta(p, (b) => {
    const layer = layerOfMarker(kind);
    if (!isEditable(b, layer)) return b;
    const move = markerMove(p, b, layer, pos.y);
    const base = { id, pos, createdAt: nowIso() };
    const marker: Marker =
      layer === 'tactics'
        ? { ...base, layer, kind: kind as TacticalKind, ...(move ? { afterMove: move } : {}) }
        : { ...base, layer, kind: kind as CruxKind, ...(move ? { move } : {}) };
    return { ...b, markers: [...b.markers, marker] };
  });
}

/**
 * After a marker was dragged from `from`: with automatic numbering it takes the move of its new
 * height, if that is another one than at the old height.
 */
export function settleMarker(p: Project, id: ID, from: NPoint): Project {
  const b = activeBeta(p);
  const marker = b.markers.find((m) => m.id === id);
  if (!marker || b.numbering !== 'auto' || Math.abs(marker.pos.y - from.y) <= heightTolerance(p)) return p;
  const move = markerMove(p, b, marker.layer, marker.pos.y);
  return move === markerMove(p, b, marker.layer, from.y) ? p : updateMarker(p, id, { move });
}

export interface MarkerPatch {
  pos?: NPoint;
  note?: string;
  /** afterMove for tactics, move for crux; 0 clears it. */
  move?: number;
}

export function updateMarker(p: Project, id: ID, patch: MarkerPatch): Project {
  return updateBeta(p, (b) => {
    const old = b.markers.find((m) => m.id === id);
    if (!old) return b;
    const next = { ...old } as Marker;
    if (patch.pos) next.pos = patch.pos;
    if ('note' in patch) {
      const note = cleanNote(patch.note);
      if (note === undefined) delete next.note;
      else next.note = note;
    }
    if (patch.move !== undefined) {
      const m = Math.max(0, Math.round(patch.move));
      if (next.layer === 'tactics') {
        if (m) next.afterMove = m;
        else delete next.afterMove;
      } else if (m) next.move = m;
      else delete next.move;
    }
    return { ...b, markers: b.markers.map((m) => (m.id === id ? next : m)) };
  });
}

export function deleteMarker(p: Project, id: ID): Project {
  return updateBeta(p, (b) => (b.markers.some((m) => m.id === id) ? { ...b, markers: b.markers.filter((m) => m.id !== id) } : b));
}

/**
 * The high point of the route: the highest of its fall markers, drawn as a flag instead of the fall
 * arrow. Derived, never stored. Highest = the latest move; on the same (or no) move, the one higher
 * on the wall. A single fall has nothing to be compared with, so it stays a plain fall.
 */
export function highPointFallId(beta: Beta): ID | undefined {
  let best: Marker | undefined;
  let falls = 0;
  for (const m of beta.markers) {
    if (m.layer !== 'crux' || m.kind !== 'fall') continue;
    falls++;
    if (!best || higherFall(m, best)) best = m;
  }
  return falls >= 2 ? best?.id : undefined;
}

const fallMove = (m: Marker) => (m.layer === 'crux' ? (m.move ?? 0) : 0);
const higherFall = (a: Marker, b: Marker) =>
  fallMove(a) !== fallMove(b) ? fallMove(a) > fallMove(b) : a.pos.y < b.pos.y;

export function setLayer(p: Project, kind: LayerKind, patch: Partial<Omit<Layer, 'kind'>>): Project {
  return updateBeta(p, (b) => {
    const exists = b.layers.some((l) => l.kind === kind);
    const layers = exists
      ? b.layers.map((l) => (l.kind === kind ? { ...l, ...patch } : l))
      : [...b.layers, { ...getLayer(b, kind), ...patch }];
    return { ...b, layers };
  });
}

export function setNumbering(p: Project, numbering: NumberingMode): Project {
  return updateBeta(p, (b) => (b.numbering === numbering ? b : tidy({ ...b, numbering })));
}

/**
 * Gives one side of this route a colour. `defaults` are the device colours the route used until
 * now. Picking for one side the colour of the other swaps them, so the two sides never look the same.
 */
export function setLimbColor(p: Project, side: keyof LimbColors, color: LimbColorName, defaults: LimbColors): Project {
  const current = p.limbColors ?? defaults;
  if (current[side] === color && p.limbColors) return p;
  const other = side === 'left' ? 'right' : 'left';
  const next: LimbColors = { ...current, [side]: color };
  if (next[other] === color) next[other] = current[side];
  return { ...p, limbColors: next };
}

/** The route goes back to the device colours of Profile › Settings. */
export function resetLimbColors(p: Project): Project {
  if (!p.limbColors) return p;
  const { limbColors: _drop, ...rest } = p;
  return rest;
}
