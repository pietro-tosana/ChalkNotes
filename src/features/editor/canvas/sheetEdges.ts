// SPDX-License-Identifier: AGPL-3.0-only
import type { Side } from '../../../model/extend';
import type { Point, Size, Viewport } from '../../../model/geometry';

/** Screen px on each side of a sheet edge where a finger grabs it. */
export const EDGE_HIT = 32;
/** Screen px the edge must be pulled outwards to add a sheet on release. */
export const PULL_TO_ADD = 72;

/**
 * Rubber band: the ghost strip follows the finger at first, then resists and never
 * grows past the strip that will really be added (`max`, screen px).
 */
export function rubberBand(pull: number, max: number): number {
  if (pull <= 0 || max <= 0) return 0;
  return max * (1 - Math.exp(-pull / max));
}

/**
 * The extendable edges of the box near a screen point, nearest first.
 * A finger near a corner gets both edges: the direction it moves picks one.
 */
export function edgesAt(p: Point, v: Viewport, box: Size, sides: readonly Side[], hit = EDGE_HIT): Side[] {
  const left = v.x;
  const top = v.y;
  const right = v.x + box.width * v.scale;
  const bottom = v.y + box.height * v.scale;
  const alongX = p.x >= left - hit && p.x <= right + hit;
  const alongY = p.y >= top - hit && p.y <= bottom + hit;
  const dist: Record<Side, number> = {
    top: alongX ? Math.abs(p.y - top) : Infinity,
    bottom: alongX ? Math.abs(p.y - bottom) : Infinity,
    left: alongY ? Math.abs(p.x - left) : Infinity,
    right: alongY ? Math.abs(p.x - right) : Infinity,
  };
  return sides.filter((s) => dist[s] <= hit).sort((a, b) => dist[a] - dist[b]);
}
