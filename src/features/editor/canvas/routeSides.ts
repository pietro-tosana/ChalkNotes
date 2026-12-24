// SPDX-License-Identifier: AGPL-3.0-only
import type { Point, Size } from '../../../model/geometry';

/**
 * The sides of the route on the blueprint: two rock edges that wander along the left and
 * right of the sheet, a few short cracks off them and the ground line at the foot.
 *
 * Purely decorative: they make the sheet read as a piece of wall, they do not claim to match
 * the real one. The shape is derived (never stored) from a seed, the project id, so each route
 * keeps its own profile. Everything is measured in grid cells from the bottom of the sheet: the
 * profile stays put when the sheet is extended upwards or sideways, and simply grows with it.
 */
export interface RouteSides {
  /** Rock edge on the left, bottom to top. */
  left: Point[];
  /** Rock edge on the right, bottom to top. */
  right: Point[];
  /** Short cracks running from an edge into the wall. */
  cracks: Point[][];
  /** y of the ground line; below it is the ground band. */
  ground: number;
}

/** Distance of an edge from the sheet border, in cells: base ± swing. */
const BASE = 1.05;
const SWING = 0.55;
/** One kink of the rock line every STEP cells. */
const STEP = 1;
/** One crack every CRACK_EVERY cells of height, alternating sides. */
const CRACK_EVERY = 9;
/** Height of the ground band, in cells. */
export const GROUND_CELLS = 0.4;

/** 32-bit FNV-1a: a stable number from the project id. */
export function hashSeed(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** A deterministic number in [0, 1) for (seed, a, b): the same input always gives the same jitter. */
export function rand(seed: number, a: number, b = 0): number {
  let h = seed ^ Math.imul(a + 0x9e37, 0x85ebca6b) ^ Math.imul(b + 0x7f4a, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Smooth wander in [-1, 1] at height s (cells from the bottom), plus a little angular jitter. */
function wander(seed: number, side: number, s: number, i: number): number {
  const p = (k: number) => rand(seed, side * 7 + k) * Math.PI * 2;
  const smooth =
    0.55 * Math.sin((s / 13) * Math.PI * 2 + p(1)) +
    0.3 * Math.sin((s / 5.3) * Math.PI * 2 + p(2)) +
    0.15 * Math.sin((s / 2.2) * Math.PI * 2 + p(3));
  const jitter = (rand(seed, side * 100_003 + i, 1) - 0.5) * 0.35;
  return Math.max(-1, Math.min(1, smooth + jitter));
}

export function routeSides(box: Size, cell: number, seed: number): RouteSides {
  const ground = box.height - GROUND_CELLS * cell;
  const rows = Math.ceil(ground / cell / STEP);
  const edge = (side: 0 | 1): Point[] => {
    const pts: Point[] = [];
    for (let i = 0; i <= rows; i++) {
      const s = Math.min(i * STEP, ground / cell);
      const inset = (BASE + SWING * wander(seed, side, s, i)) * cell;
      pts.push({ x: side === 0 ? inset : box.width - inset, y: ground - s * cell });
    }
    return pts;
  };
  const left = edge(0);
  const right = edge(1);

  const cracks: Point[][] = [];
  const total = ground / cell;
  for (let k = 0; (k + 0.5) * CRACK_EVERY < total - 1; k++) {
    const s = (k + 0.3 + rand(seed, 500 + k) * 0.5) * CRACK_EVERY;
    const fromLeft = (k + (seed & 1)) % 2 === 0;
    const line = fromLeft ? left : right;
    const start = line[Math.min(line.length - 1, Math.round(s / STEP))]!;
    const dir = fromLeft ? 1 : -1;
    const length = 1.2 + rand(seed, 600 + k) * 1.6; // cells
    // Cells; cracks run mostly upwards and stop below the top edge.
    const rise = Math.min(1.5 + rand(seed, 700 + k) * 2.5, (start.y / cell) - 0.2);
    const pts: Point[] = [start];
    const n = 4;
    for (let j = 1; j <= n; j++) {
      const f = j / n;
      const kink = (rand(seed, 800 + k, j) - 0.5) * 0.5;
      pts.push({ x: start.x + dir * (length * f + kink) * cell, y: start.y - rise * f * cell });
    }
    cracks.push(pts);
  }
  return { left, right, cracks, ground };
}
