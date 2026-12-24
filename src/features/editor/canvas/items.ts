// SPDX-License-Identifier: AGPL-3.0-only
import { getLayer } from '../../../model/edit';
import { toWorld, type Point } from '../../../model/geometry';
import { onLine } from '../../../model/section';
import type { BackgroundMode, Beta, ID, LayerKind } from '../../../model/types';

/** On-screen sizes in px; the canvas divides them by the zoom so they stay constant. */
export const SIZE = {
  handR: 15,
  /** A generic hand: a filled circle this wide, with the move number. */
  hand: 28,
  /** A generic foot: a smaller outlined square, so the hands read first. */
  foot: 20,
  footStroke: 3.5,
  /** A typed hold is drawn as its symbol, this wide. */
  glyph: 50,
  /** A typed foothold: a simple mark, smaller than a hand's symbol. */
  footGlyph: 30,
  /** Move numbers never get smaller than this on screen, however far the wall is zoomed out. */
  minFont: 8,
  ring: 23,
  /** Hit area diameter ≥ 44 px (CLAUDE.md): 48 to be generous with cold fingers. */
  hit: 48,
  /** Clips are pins: their badge's center sits this far above the pinned point. */
  markerLift: 20,
  /** Radius of a clip's badge: smaller than a hand, the sequence reads first. */
  markerR: 12.5,
} as const;

/**
 * Zoomed out (e.g. after "Fit"), full-size nodes overlap on a busy crux. Below a
 * certain zoom, nodes shrink with the wall (they keep NODE_WORLD_R world units of
 * radius) down to MIN_NODE_FACTOR of their size; zoomed in they stay at full size.
 * On a phone the fitted wall (scale ≈ 0.38) draws them at about 45%.
 * Only the drawing shrinks: the hit area stays ≥ 44 px on screen.
 */
export const NODE_WORLD_R = 18;
export const MIN_NODE_FACTOR = 0.32;

export function nodeFactor(scale: number): number {
  return Math.min(1, Math.max(MIN_NODE_FACTOR, (NODE_WORLD_R * scale) / SIZE.handR));
}

/** Clips shrink less than holds, so a pin stays easy to spot on a zoomed-out wall. */
export const MIN_MARKER_FACTOR = 0.75;

export function markerFactor(scale: number): number {
  return Math.max(MIN_MARKER_FACTOR, nodeFactor(scale));
}

/**
 * On the blueprint sheet (thin grid, no photo detail to keep visible) holds and markers are drawn
 * this much bigger. Hit areas stay the same; the clip's badge moves up with its size.
 */
export const BLUEPRINT_BOOST = 1.2;
export const itemBoost = (mode: BackgroundMode): number => (mode === 'blueprint' ? BLUEPRINT_BOOST : 1);

export interface Hit {
  type: 'node' | 'marker';
  id: ID;
  layer: LayerKind;
}

/**
 * Nearest hold or clip under a world point, within the hit radius on screen (the other markers
 * are on the route line, `lineHit`).
 * Hidden layers are skipped. Pure, so it is unit-tested instead of relying on Konva hit canvases.
 */
export function hitTest(beta: Beta, aspectRatio: number, p: Point, scale: number, boost = 1): Hit | null {
  const radius = SIZE.hit / 2 / scale;
  let best: Hit | null = null;
  let bestD = Infinity;
  const consider = (hit: Hit, c: Point) => {
    const d = Math.hypot(c.x - p.x, c.y - p.y);
    if (d <= radius && d < bestD) {
      best = hit;
      bestD = d;
    }
  };
  if (getLayer(beta, 'movement').visible) {
    for (const n of beta.nodes) consider({ type: 'node', id: n.id, layer: 'movement' }, toWorld(n.pos, aspectRatio));
  }
  for (const m of beta.markers) {
    if (onLine(m) || !getLayer(beta, m.layer).visible) continue;
    const c = toWorld(m.pos, aspectRatio);
    consider({ type: 'marker', id: m.id, layer: m.layer }, { x: c.x, y: c.y - (SIZE.markerLift * markerFactor(scale) * boost) / scale });
  }
  return best;
}

/**
 * The selected item, if the world point is within its hit radius. Only a selected item
 * can be dragged (an unselected one under the finger pans the wall, so a pan that starts
 * on a hold never moves it by mistake). It wins over a nearer unselected item.
 */
export function selectedHit(
  beta: Beta,
  aspectRatio: number,
  p: Point,
  scale: number,
  selection: { type: 'node' | 'marker'; id: ID } | null,
  boost = 1,
): Hit | null {
  if (!selection) return null;
  const radius = SIZE.hit / 2 / scale;
  if (selection.type === 'node') {
    const n = beta.nodes.find((x) => x.id === selection.id);
    if (!n || !getLayer(beta, 'movement').visible) return null;
    const c = toWorld(n.pos, aspectRatio);
    return Math.hypot(c.x - p.x, c.y - p.y) <= radius ? { type: 'node', id: n.id, layer: 'movement' } : null;
  }
  const m = beta.markers.find((x) => x.id === selection.id);
  if (!m || onLine(m) || !getLayer(beta, m.layer).visible) return null;
  const c = toWorld(m.pos, aspectRatio);
  return Math.hypot(c.x - p.x, c.y - (p.y + (SIZE.markerLift * markerFactor(scale) * boost) / scale)) <= radius ? { type: 'marker', id: m.id, layer: m.layer } : null;
}

/** Segment between two node centers, trimmed so the arrow starts and ends at the node edges. */
export function trimSegment(a: Point, b: Point, trim: number): [Point, Point] | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len <= trim * 2) return null;
  const ux = dx / len;
  const uy = dy / len;
  return [
    { x: a.x + ux * trim, y: a.y + uy * trim },
    { x: b.x - ux * trim, y: b.y - uy * trim },
  ];
}
