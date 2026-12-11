import { WORLD_WIDTH, type Viewport } from './geometry';
import type { NPoint, Project } from './types';

/**
 * Extending the blueprint sheet when the route runs out of space.
 *
 * Points are normalized to the box, so growing the box means remapping every
 * node and marker: they keep their place on the wall while the box grows around
 * them. Extensions are whole multiples of 5 grid cells, so the grid (and its
 * stronger line every 5 cells) stays aligned with what is already drawn.
 * Only for projects without a photo: a photo fixes the shape of the wall.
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
