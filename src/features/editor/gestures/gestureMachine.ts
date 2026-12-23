// SPDX-License-Identifier: AGPL-3.0-only
import type { Side } from '../../../model/extend';
import { clampScale, screenToWorld, type Point, type ScaleLimits, type Viewport } from '../../../model/geometry';

/**
 * Pure gesture state machine for the canvas (see "Canvas gesture rules" in CLAUDE.md).
 *
 * - 1 pointer: moving more than `tapSlop` screen px turns it into a pan; otherwise
 *   lifting it is a tap (fired on pointer up, never on down).
 * - 1 pointer that went down on the selected editable item (`target`) drags it instead of
 *   panning, relative to where the finger started.
 * - 1 pointer that went down on an extendable sheet edge (`edges`) and leaves the
 *   slop moving mostly outwards stretches the sheet like a rubber band (`stretch`);
 *   the view adds a sheet on release if the pull was long enough. On an edge that
 *   can shrink (`shrinkEdges`), pushing it mostly inwards is the same stretch with
 *   `inward` set: the view takes a strip away on release. Any other direction is a
 *   normal pan.
 * - 2 pointers: pinch-zoom + pan always wins and cancels any pending tap or drag
 *   (`dragCancel`: the view puts the item back where it was).
 * - After a pinch, the finger that stays down keeps panning, and no tap can fire
 *   until every finger is up.
 *
 * The machine emits `transform` while a gesture runs (the view writes it straight
 * to the Konva stage) and `commit` once at the end (the view stores it).
 */

export interface GestureConfig {
  tapSlop: number;
  limits: ScaleLimits;
}

export const DEFAULT_TAP_SLOP = 8;

export type GestureEvent =
  | { type: 'down'; id: number; p: Point; target?: string; edges?: readonly Side[]; shrinkEdges?: readonly Side[] }
  | { type: 'move'; id: number; p: Point }
  | { type: 'up'; id: number; p: Point }
  | { type: 'cancel'; id: number };

export type GestureEffect =
  | { type: 'tap'; p: Point }
  | { type: 'transform'; viewport: Viewport }
  | { type: 'commit'; viewport: Viewport }
  /** Screen-px offset from where the drag started. */
  | { type: 'drag'; target: string; dx: number; dy: number }
  | { type: 'dragEnd'; target: string }
  | { type: 'dragCancel'; target: string }
  /** Screen px the sheet edge is pulled outwards (≥ 0), or pushed inwards when `inward`. */
  | { type: 'stretch'; side: Side; pull: number; inward?: true }
  | { type: 'stretchEnd'; side: Side; pull: number; inward?: true }
  | { type: 'stretchCancel'; side: Side; inward?: true };

export type GestureState =
  | { kind: 'idle' }
  | { kind: 'press'; id: number; start: Point; target?: string; edges?: readonly Side[]; shrinkEdges?: readonly Side[] }
  | { kind: 'drag'; id: number; start: Point; last: Point; target: string }
  | { kind: 'stretch'; id: number; start: Point; last: Point; side: Side; pull: number; inward?: true }
  | { kind: 'pan'; id: number; start: Point; startViewport: Viewport; viewport: Viewport }
  | {
      kind: 'pinch';
      a: { id: number; p: Point };
      b: { id: number; p: Point };
      startDist: number;
      /** World point that stays under the fingers' midpoint. */
      anchor: Point;
      startScale: number;
      viewport: Viewport;
    };

export const idle: GestureState = { kind: 'idle' };

interface Result {
  state: GestureState;
  effects: GestureEffect[];
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

function startPinch(a: { id: number; p: Point }, b: { id: number; p: Point }, viewport: Viewport): GestureState {
  return {
    kind: 'pinch',
    a,
    b,
    startDist: Math.max(1, dist(a.p, b.p)),
    anchor: screenToWorld(mid(a.p, b.p), viewport),
    startScale: viewport.scale,
    viewport,
  };
}

/** Outward unit normal of each sheet edge, in screen space. */
export const OUTWARD: Record<Side, Point> = {
  top: { x: 0, y: -1 },
  bottom: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

const outward = (side: Side, start: Point, p: Point) =>
  (p.x - start.x) * OUTWARD[side].x + (p.y - start.y) * OUTWARD[side].y;

/** The edge the finger pulls away from: the movement must be mostly outwards (or inwards with `inward`). */
export function pulledEdge(edges: readonly Side[], start: Point, p: Point, inward = false): Side | null {
  const d = Math.hypot(p.x - start.x, p.y - start.y);
  let best: Side | null = null;
  let bestOut = 0;
  for (const side of edges) {
    const out = outward(side, start, p) * (inward ? -1 : 1);
    // Mostly outwards: within 45° of the normal.
    if (out > bestOut && out >= d * Math.SQRT1_2) {
      best = side;
      bestOut = out;
    }
  }
  return best;
}

function startPan(id: number, p: Point, viewport: Viewport): GestureState {
  return { kind: 'pan', id, start: p, startViewport: viewport, viewport };
}

/**
 * @param viewport the committed viewport, used when a gesture starts.
 */
export function step(state: GestureState, e: GestureEvent, viewport: Viewport, config: GestureConfig): Result {
  const same = { state, effects: [] };

  switch (state.kind) {
    case 'idle':
      if (e.type === 'down') {
        return { state: { kind: 'press', id: e.id, start: e.p, target: e.target, edges: e.edges, shrinkEdges: e.shrinkEdges }, effects: [] };
      }
      return same;

    case 'press':
      if (e.type === 'down') return { state: startPinch({ id: state.id, p: state.start }, { id: e.id, p: e.p }, viewport), effects: [] };
      if (e.id !== state.id) return same;
      if (e.type === 'move') {
        if (dist(e.p, state.start) <= config.tapSlop) return same;
        if (state.target) {
          const drag: GestureState = { kind: 'drag', id: state.id, start: state.start, last: e.p, target: state.target };
          return step(drag, e, viewport, config);
        }
        const side = state.edges && pulledEdge(state.edges, state.start, e.p);
        if (side) {
          const stretch: GestureState = { kind: 'stretch', id: state.id, start: state.start, last: e.p, side, pull: 0 };
          return step(stretch, e, viewport, config);
        }
        const pushed = state.shrinkEdges && pulledEdge(state.shrinkEdges, state.start, e.p, true);
        if (pushed) {
          const stretch: GestureState = { kind: 'stretch', id: state.id, start: state.start, last: e.p, side: pushed, pull: 0, inward: true };
          return step(stretch, e, viewport, config);
        }
        const pan = startPan(state.id, state.start, viewport);
        return step(pan, e, viewport, config);
      }
      if (e.type === 'up') return { state: idle, effects: [{ type: 'tap', p: e.p }] };
      return { state: idle, effects: [] }; // cancel: no tap

    case 'drag': {
      if (e.type === 'down') {
        return {
          state: startPinch({ id: state.id, p: state.last }, { id: e.id, p: e.p }, viewport),
          effects: [{ type: 'dragCancel', target: state.target }],
        };
      }
      if (e.id !== state.id) return same;
      if (e.type === 'move') {
        return {
          state: { ...state, last: e.p },
          effects: [{ type: 'drag', target: state.target, dx: e.p.x - state.start.x, dy: e.p.y - state.start.y }],
        };
      }
      if (e.type === 'up') return { state: idle, effects: [{ type: 'dragEnd', target: state.target }] };
      return { state: idle, effects: [{ type: 'dragCancel', target: state.target }] };
    }

    case 'stretch': {
      const dir = state.inward ? { inward: true as const } : {};
      if (e.type === 'down') {
        return {
          state: startPinch({ id: state.id, p: state.last }, { id: e.id, p: e.p }, viewport),
          effects: [{ type: 'stretchCancel', side: state.side, ...dir }],
        };
      }
      if (e.id !== state.id) return same;
      const pullAt = (p: Point) => Math.max(0, outward(state.side, state.start, p) * (state.inward ? -1 : 1));
      if (e.type === 'move') {
        const pull = pullAt(e.p);
        return { state: { ...state, last: e.p, pull }, effects: [{ type: 'stretch', side: state.side, pull, ...dir }] };
      }
      if (e.type === 'up') return { state: idle, effects: [{ type: 'stretchEnd', side: state.side, pull: pullAt(e.p), ...dir }] };
      return { state: idle, effects: [{ type: 'stretchCancel', side: state.side, ...dir }] };
    }

    case 'pan': {
      if (e.type === 'down') {
        // We only know the panning finger's last position through the current offset.
        const last = {
          x: state.start.x + (state.viewport.x - state.startViewport.x),
          y: state.start.y + (state.viewport.y - state.startViewport.y),
        };
        return { state: startPinch({ id: state.id, p: last }, { id: e.id, p: e.p }, state.viewport), effects: [] };
      }
      if (e.id !== state.id) return same;
      if (e.type === 'move') {
        const v = {
          scale: state.startViewport.scale,
          x: state.startViewport.x + e.p.x - state.start.x,
          y: state.startViewport.y + e.p.y - state.start.y,
        };
        return { state: { ...state, viewport: v }, effects: [{ type: 'transform', viewport: v }] };
      }
      return { state: idle, effects: [{ type: 'commit', viewport: state.viewport }] };
    }

    case 'pinch': {
      if (e.type === 'down') return same; // a third finger is ignored
      const which = e.id === state.a.id ? 'a' : e.id === state.b.id ? 'b' : null;
      if (!which) return same;
      if (e.type === 'move') {
        const next = { ...state, [which]: { id: e.id, p: e.p } };
        const m = mid(next.a.p, next.b.p);
        const scale = clampScale(state.startScale * (dist(next.a.p, next.b.p) / state.startDist), config.limits);
        const v = { scale, x: m.x - state.anchor.x * scale, y: m.y - state.anchor.y * scale };
        return { state: { ...next, viewport: v }, effects: [{ type: 'transform', viewport: v }] };
      }
      // One finger lifted: the other one keeps panning from where it is. No tap.
      const rest = which === 'a' ? state.b : state.a;
      return { state: startPan(rest.id, rest.p, state.viewport), effects: [] };
    }
  }
}
