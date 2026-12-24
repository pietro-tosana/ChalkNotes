// SPDX-License-Identifier: AGPL-3.0-only
import { DEFAULT_ASPECT_RATIO, DEFAULT_CELL_SIZE } from './defaults';
import { WORLD_WIDTH, type Viewport } from './geometry';
import { onLine } from './section';
import type { NPoint, Project } from './types';

/**
 * Extending the blueprint sheet when the route runs out of space.
 *
 * Points are normalized to the box, so growing the box means remapping every
 * node and marker: they keep their place on the wall while the box grows around
 * them. Extensions are whole multiples of 5 grid cells, so the grid (and its
 * stronger line every 5 cells) stays aligned with what is already drawn.
 * Only for projects without a photo: a photo fixes the shape of the wall.
 *
 * Shrinking is the same move backwards: it takes away one strip of the same size,
 * never under the size of a new sheet, and only if nothing is drawn on that strip.
 */

export type Side = 'top' | 'bottom' | 'left' | 'right';

/** Cells added per tap: about half a portrait sheet up/down, half a width left/right. */
export const EXTEND_CELLS = { vertical: 15, horizontal: 10 } as const;
/** Keeps the box between 1:10 and 10:1. */
export const RATIO_LIMITS = { min: 0.1, max: 10 } as const;

export function canExtend(p: Project, side: Side): boolean {
  if (p.background.photo) return false;
  const next = extendedRatio(p, side);
  return next >= RATIO_LIMITS.min && next <= RATIO_LIMITS.max;
}

function deltas(p: Project, side: Side) {
  const cell = p.background.blueprint.cellSize;
  const vertical = side === 'top' || side === 'bottom';
  // Units: box width = 1, height = 1 / aspectRatio.
  return { vertical, d: (vertical ? EXTEND_CELLS.vertical : EXTEND_CELLS.horizontal) * cell, h: 1 / p.background.aspectRatio };
}

function extendedRatio(p: Project, side: Side): number {
  const { vertical, d, h } = deltas(p, side);
  return vertical ? 1 / (h + d) : (1 + d) / h;
}

export function extendSheet(p: Project, side: Side): Project {
  if (!canExtend(p, side)) return p;
  const { vertical, d, h } = deltas(p, side);
  const cellSize = p.background.blueprint.cellSize;
  let remap: (q: NPoint) => NPoint;
  let blueprintCell = cellSize;
  if (vertical) {
    const newH = h + d;
    const shift = side === 'top' ? d : 0;
    remap = (q) => ({ x: q.x, y: (q.y * h + shift) / newH });
  } else {
    const newW = 1 + d;
    const shift = side === 'left' ? d : 0;
    remap = (q) => ({ x: (q.x + shift) / newW, y: q.y });
    // cellSize is a fraction of the width: keep the same physical cell.
    blueprintCell = cellSize / newW;
  }
  return {
    ...p,
    background: {
      ...p.background,
      aspectRatio: extendedRatio(p, side),
      blueprint: { ...p.background.blueprint, cellSize: blueprintCell },
    },
    betas: p.betas.map((b) => ({
      ...b,
      nodes: b.nodes.map((n) => ({ ...n, pos: remap(n.pos) })),
      markers: b.markers.map((m) => ({ ...m, pos: remap(m.pos) })),
    })),
  };
}

/** Thickness of the strip `extendSheet` adds, in world units of the current box (the ghost drawn while pulling). */
export function extensionSize(p: Project, side: Side): number {
  return deltas(p, side).d * WORLD_WIDTH;
}

/**
 * The viewport that keeps everything already drawn exactly where it is on screen
 * after `extendSheet(p, side)`: the new strip simply appears next to the old edge.
 *
 * World coordinates change with the box: extending up shifts everything down by
 * the strip, and extending sideways keeps the world width, so the old content shrinks.
 */
export function viewportAfterExtend(v: Viewport, p: Project, side: Side): Viewport {
  if (!canExtend(p, side)) return v;
  const { vertical, d } = deltas(p, side);
  const shift = (side === 'top' || side === 'left' ? d : 0) * WORLD_WIDTH * v.scale;
  if (vertical) return { ...v, y: v.y - shift };
  return { scale: v.scale * (1 + d), x: v.x - shift, y: v.y };
}

/* ─────────────────────────── Shrinking ─────────────────────────── */

/** A point this close (in box units) past the new edge still counts as inside. */
const EPS = 1e-6;

/** Size of the sheet in grid cells. */
function cellsOf(p: Project) {
  const cell = p.background.blueprint.cellSize;
  return { width: 1 / cell, height: 1 / p.background.aspectRatio / cell };
}

/** Size in cells of a new sheet: shrinking never goes under it. */
const MIN_CELLS = { width: 1 / DEFAULT_CELL_SIZE, height: 1 / DEFAULT_ASPECT_RATIO / DEFAULT_CELL_SIZE };

function shrunkRatio(p: Project, side: Side): number {
  const { vertical, d, h } = deltas(p, side);
  return vertical ? 1 / (h - d) : (1 - d) / h;
}

/** The sheet is big enough on `side` to give back one strip (whatever is drawn on it). */
export function canShrink(p: Project, side: Side): boolean {
  if (p.background.photo) return false;
  const vertical = side === 'top' || side === 'bottom';
  const now = cellsOf(p);
  const min = MIN_CELLS;
  const strip = vertical ? EXTEND_CELLS.vertical : EXTEND_CELLS.horizontal;
  const left = (vertical ? now.height : now.width) - strip;
  if (left < (vertical ? min.height : min.width) - EPS) return false;
  const next = shrunkRatio(p, side);
  return next >= RATIO_LIMITS.min && next <= RATIO_LIMITS.max;
}

/** The new edge, in box units of the current sheet (x as a fraction of the width, y of the height). */
function cutAt(p: Project, side: Side): number {
  const { vertical, d, h } = deltas(p, side);
  if (vertical) return side === 'top' ? d / h : 1 - d / h;
  return side === 'left' ? d : 1 - d;
}

/**
 * Any hold or marker of any beta on the strip that shrinking `side` would take away. Sideways, only
 * what is drawn on the wall counts: the markers on the route line have just a height.
 */
export function stripOccupied(p: Project, side: Side): boolean {
  const cut = cutAt(p, side);
  const vertical = side === 'top' || side === 'bottom';
  const outside = (q: NPoint) => {
    switch (side) {
      case 'top':
        return q.y < cut - EPS;
      case 'bottom':
        return q.y > cut + EPS;
      case 'left':
        return q.x < cut - EPS;
      case 'right':
        return q.x > cut + EPS;
    }
  };
  return p.betas.some((b) => b.nodes.some((n) => outside(n.pos)) || b.markers.some((m) => (vertical || !onLine(m)) && outside(m.pos)));
}

/** Takes one strip away from `side` (the reverse of `extendSheet`); unchanged if it cannot. */
export function shrinkSheet(p: Project, side: Side): Project {
  if (!canShrink(p, side) || stripOccupied(p, side)) return p;
  const { vertical, d, h } = deltas(p, side);
  const cellSize = p.background.blueprint.cellSize;
  let remap: (q: NPoint) => NPoint;
  let blueprintCell = cellSize;
  // Points on the new edge (within EPS) are clamped onto it.
  const unit = (v: number) => Math.min(1, Math.max(0, v));
  if (vertical) {
    const newH = h - d;
    const shift = side === 'top' ? d : 0;
    remap = (q) => ({ x: q.x, y: unit((q.y * h - shift) / newH) });
  } else {
    const newW = 1 - d;
    const shift = side === 'left' ? d : 0;
    remap = (q) => ({ x: unit((q.x - shift) / newW), y: q.y });
    blueprintCell = cellSize / newW;
  }
  return {
    ...p,
    background: {
      ...p.background,
      aspectRatio: shrunkRatio(p, side),
      blueprint: { ...p.background.blueprint, cellSize: blueprintCell },
    },
    betas: p.betas.map((b) => ({
      ...b,
      nodes: b.nodes.map((n) => ({ ...n, pos: remap(n.pos) })),
      markers: b.markers.map((m) => ({ ...m, pos: remap(m.pos) })),
    })),
  };
}

/** The viewport that keeps what stays on the sheet exactly where it is on screen after `shrinkSheet(p, side)`. */
export function viewportAfterShrink(v: Viewport, p: Project, side: Side): Viewport {
  if (!canShrink(p, side)) return v;
  const { vertical, d } = deltas(p, side);
  const shift = (side === 'top' || side === 'left' ? d : 0) * WORLD_WIDTH * v.scale;
  if (vertical) return { ...v, y: v.y + shift };
  return { scale: v.scale * (1 - d), x: v.x + shift, y: v.y };
}
