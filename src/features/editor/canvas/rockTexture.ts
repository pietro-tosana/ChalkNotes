import type { Point, Size } from '../../../model/geometry';
import type { RockKind } from '../../../model/types';
import { rand } from './routeSides';

/**
 * The light texture of a rock on the blueprint: granite speckles, gneiss bands, limestone
 * cracks (with pockets on the red Siurana-like limestone, and the blue-grey water streaks of a
 * Céüse-like yellow wall), the pebbles and holes of conglomerate, sandy blotches on boulders.
 * It is drawn at a few percent of opacity under the grid, so holds and symbols stay in front.
 *
 * Purely decorative and derived (never stored) from a seed, the project id. Like the sides of
 * the route it is measured in grid cells from the bottom-left corner, in square tiles of
 * TILE cells, each with its own random numbers: extending the sheet upwards or to the right
 * keeps what is drawn and adds new tiles.
 */
export interface RockTexture {
  /** Filled dots (granite speckles, sand grains). */
  dots: { x: number; y: number; r: number }[];
  /** Open thin lines (gneiss bands, limestone cracks). */
  lines: Point[][];
  /** Closed soft shapes, filled (blotches on boulders, holes in conglomerate). */
  blobs: Point[][];
  /** Closed soft shapes, outlined (pebbles of conglomerate). */
  outlines: Point[][];
  /** Long vertical bands, filled in the streak colour (the blue-grey water streaks of Céüse). */
  streaks: Point[][];
}

/** Side of a texture tile, in cells. */
export const TILE = 3;

const EMPTY: RockTexture = { dots: [], lines: [], blobs: [], outlines: [], streaks: [] };

export function rockTexture(box: Size, cell: number, seed: number, kind: RockKind | undefined): RockTexture {
  if (!kind || cell <= 0) return EMPTY;
  const out: RockTexture = { dots: [], lines: [], blobs: [], outlines: [], streaks: [] };
  const size = TILE * cell;
  const cols = Math.ceil(box.width / size);
  const rows = Math.ceil(box.height / size);
  // Cell units → world, from the bottom-left corner.
  const at = (cx: number, cy: number): Point => ({ x: cx * cell, y: box.height - cy * cell });

  if (kind === 'gneiss') {
    gneiss(out, box, cell, seed, at);
    return out;
  }
  if (kind === 'limestoneYellow') streaks(out, cols, rows, seed, at);

  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      // A distinct stream of numbers per tile: r(k) is the k-th number of tile (i, j).
      const tileSeed = (seed ^ Math.imul(i + 1, 0x27d4eb2d) ^ Math.imul(j + 1, 0x165667b1)) >>> 0;
      const r = (k: number, m = 0) => rand(tileSeed, k, m);
      const x0 = i * TILE;
      const y0 = j * TILE;
      if (kind === 'granite') granite(out, x0, y0, cell, r, at);
      else if (kind === 'boulders') boulders(out, x0, y0, cell, r, at);
      else if (kind === 'conglomerate') conglomerate(out, x0, y0, r, at);
      else {
        // Céüse: fewer cracks, the streaks are its mark. Siurana: cracks and small pockets.
        limestone(out, x0, y0, r, at, kind === 'limestoneYellow' ? 0.25 : 0.45);
        if (kind === 'limestoneRed') pockets(out, x0, y0, cell, r, at);
      }
    }
  }
  return out;
}

type R = (k: number, m?: number) => number;
type At = (cx: number, cy: number) => Point;

/** Speckles of many sizes, mostly tiny, a few bigger crystals. */
function granite(out: RockTexture, x0: number, y0: number, cell: number, r: R, at: At) {
  const n = 10 + Math.floor(r(0) * 5);
  for (let k = 0; k < n; k++) {
    const p = at(x0 + r(1, k) * TILE, y0 + r(2, k) * TILE);
    const size = r(3, k);
    out.dots.push({ ...p, r: cell * (0.03 + size * size * size * 0.11) });
  }
}

/** Long, thin wavy bands across the sheet, broken into pieces, slightly tilted. */
function gneiss(out: RockTexture, box: Size, cell: number, seed: number, at: At) {
  const spacing = 1.4;
  const width = box.width / cell;
  const height = box.height / cell;
  const tilt = (rand(seed, 1) - 0.5) * 0.12;
  const bands = Math.ceil((height + width * Math.abs(tilt)) / spacing) + 1;
  const from = tilt > 0 ? -Math.ceil((width * tilt) / spacing) - 1 : 0;
  for (let b = from; b < bands; b++) {
    const base = (b + 0.5 + (rand(seed, 2, b) - 0.5) * 0.4) * spacing;
    const ph1 = rand(seed, 3, b) * Math.PI * 2;
    const ph2 = rand(seed, 4, b) * Math.PI * 2;
    const l1 = 6 + rand(seed, 5, b) * 4;
    const amp = 0.18 + rand(seed, 6, b) * 0.18;
    const y = (x: number) => base + x * tilt + amp * Math.sin((x / l1) * Math.PI * 2 + ph1) + 0.07 * Math.sin((x / 2.1) * Math.PI * 2 + ph2);
    // Pieces of 2-7 cells with gaps of 0.5-2.5 cells.
    let x = -rand(seed, 7, b) * 3;
    for (let k = 0; x < width; k++) {
      const len = 2 + rand(seed, 8 + k, b) * 5;
      const end = Math.min(width + 0.5, x + len);
      const line: Point[] = [];
      for (let s = Math.max(x, -0.5); s <= end; s += 0.5) line.push(at(s, y(s)));
      if (line.length > 1 && line.some((p) => p.y >= -cell && p.y <= box.height + cell)) out.lines.push(line);
      x = end + 0.5 + rand(seed, 40 + k, b) * 2;
    }
  }
}

/** Now and then a thin crack, mostly vertical, sometimes with a short branch. */
function limestone(out: RockTexture, x0: number, y0: number, r: R, at: At, chance: number) {
  if (r(0) > chance) return;
  let cx = x0 + 0.3 + r(1) * (TILE - 0.6);
  let cy = y0 + 0.3 + r(2) * (TILE - 0.6);
  // Up, within ±30° of vertical.
  let angle = Math.PI / 2 + (r(3) - 0.5) * (Math.PI / 3);
  const steps = 4 + Math.floor(r(4) * 3);
  const crack: Point[] = [at(cx, cy)];
  const mid: { cx: number; cy: number; angle: number }[] = [];
  for (let s = 0; s < steps; s++) {
    const len = 0.3 + r(5, s) * 0.35;
    angle += (r(6, s) - 0.5) * 0.9;
    cx += Math.cos(angle) * len;
    cy += Math.sin(angle) * len;
    crack.push(at(cx, cy));
    mid.push({ cx, cy, angle });
  }
  out.lines.push(crack);
  if (r(7) < 0.45) {
    const from = mid[Math.floor(mid.length / 2)]!;
    const side = r(8) < 0.5 ? -1 : 1;
    const a = from.angle + side * (0.5 + r(9) * 0.5);
    const len = 0.4 + r(10) * 0.5;
    out.lines.push([at(from.cx, from.cy), at(from.cx + Math.cos(a) * len, from.cy + Math.sin(a) * len)]);
  }
}

/** A few small water pockets (gouttes d'eau), mostly in pairs or threes. */
function pockets(out: RockTexture, x0: number, y0: number, cell: number, r: R, at: At) {
  if (r(30) > 0.5) return;
  const cx = x0 + 0.3 + r(31) * (TILE - 0.6);
  const cy = y0 + 0.3 + r(32) * (TILE - 0.6);
  const n = 1 + Math.floor(r(33) * 3);
  for (let k = 0; k < n; k++) {
    const p = at(cx + (r(34, k) - 0.5) * 0.8, cy + (r(35, k) - 0.5) * 0.8);
    out.dots.push({ ...p, r: cell * (0.06 + r(36, k) * 0.07) });
  }
}

/**
 * The blue-grey water streaks of a yellow wall (Céüse, Biographie): in each column of tiles one or
 * two long thin bands running down the wall, measured from the bottom like everything else,
 * narrowing to a drip at their lower end.
 */
function streaks(out: RockTexture, cols: number, rows: number, seed: number, at: At) {
  const height = rows * TILE + 1;
  for (let i = 0; i < cols; i++) {
    for (let lane = 0; lane < 2; lane++) {
      const s = (seed ^ Math.imul(i * 2 + lane + 1, 0x2c1b3c6d)) >>> 0;
      if (lane === 1 && rand(s, 0) < 0.5) continue;
      const cx = i * TILE + 0.4 + rand(s, 1) * (TILE - 0.8);
      const ph = rand(s, 3) * Math.PI * 2;
      // Alternate gaps and streaks up the column.
      let y = rand(s, 4) * 4;
      for (let k = 0; y < height; k++) {
        const len = 5 + rand(s, 5, k) * 10;
        const width = 0.3 + rand(s, 6, k) * 0.5;
        const top = Math.min(height, y + len);
        streak(out, cx, y, top, width, ph + k, at);
        y = top + 1 + rand(s, 7, k) * 5;
      }
    }
  }
}

function streak(out: RockTexture, cx: number, bottom: number, top: number, width: number, ph: number, at: At) {
  const left: Point[] = [];
  const right: Point[] = [];
  const steps = Math.max(4, Math.round((top - bottom) / 0.5));
  for (let k = 0; k <= steps; k++) {
    const y = bottom + ((top - bottom) * k) / steps;
    const f = k / steps;
    // A thin drip at the bottom, full width from a quarter up, softly closed under the ledge.
    const shape = Math.min(1, f * 4) * Math.min(1, (1 - f) * 10);
    const half = (width / 2) * (0.2 + 0.8 * shape) * (1 + 0.2 * Math.sin(y / 1.3 + ph));
    const mid = cx + 0.2 * Math.sin(y / 3.7 + ph);
    left.push(at(mid - half, y));
    right.push(at(mid + half, y));
  }
  out.streaks.push([...left, ...right.reverse()]);
}

/** Rounded pebbles of many sizes set in the rock, and here and there the hole of a lost one. */
function conglomerate(out: RockTexture, x0: number, y0: number, r: R, at: At) {
  const placed: { x: number; y: number; rad: number }[] = [];
  const n = 5 + Math.floor(r(0) * 4);
  for (let k = 0; k < n; k++) {
    const rad = 0.12 + r(1, k) ** 2 * 0.4;
    const x = x0 + r(2, k) * TILE;
    const y = y0 + r(3, k) * TILE;
    if (placed.some((p) => Math.hypot(p.x - x, p.y - y) < (p.rad + rad) * 0.9)) continue;
    placed.push({ x, y, rad });
    const hole = r(4, k) < 0.2;
    const stretch = 0.75 + r(5, k) * 0.5;
    const tilt = r(6, k) * Math.PI;
    const pts: Point[] = [];
    const m = 8;
    for (let q = 0; q < m; q++) {
      const a = (q / m) * Math.PI * 2;
      const wob = 1 + (r(7 + q, k) - 0.5) * 0.2;
      const ex = Math.cos(a) * rad * stretch * wob;
      const ey = Math.sin(a) * (rad / stretch) * wob;
      pts.push(at(x + ex * Math.cos(tilt) - ey * Math.sin(tilt), y + ex * Math.sin(tilt) + ey * Math.cos(tilt)));
    }
    (hole ? out.blobs : out.outlines).push(pts);
  }
}

/** Now and then a wide soft blotch, and a few grains of sand. */
function boulders(out: RockTexture, x0: number, y0: number, cell: number, r: R, at: At) {
  const n = r(0) < 0.5 ? 1 : 0;
  for (let b = 0; b < n; b++) {
    const cx = x0 + r(1, b) * TILE;
    const cy = y0 + r(2, b) * TILE;
    const radius = 0.6 + r(3, b) * 0.8;
    const stretch = 0.7 + r(4, b) * 0.6;
    const ph = r(5, b) * Math.PI * 2;
    const pts: Point[] = [];
    const m = 9;
    for (let k = 0; k < m; k++) {
      const a = (k / m) * Math.PI * 2;
      const wobble = 1 + 0.18 * Math.sin(a * 2 + ph) + (r(6 + k, b) - 0.5) * 0.25;
      pts.push(at(cx + Math.cos(a) * radius * stretch * wobble, cy + Math.sin(a) * (radius / stretch) * wobble));
    }
    out.blobs.push(pts);
  }
  for (let k = 0; k < 5; k++) {
    out.dots.push({ ...at(x0 + r(20, k) * TILE, y0 + r(21, k) * TILE), r: cell * (0.025 + r(22, k) * 0.03) });
  }
}

/**
 * A closed blob as a smooth path: quadratic curves through the midpoints of its sides.
 * `ctx` is a Canvas 2D context or anything with the same three path calls (e.g. an SVG path builder).
 */
export function traceBlob(
  ctx: { moveTo(x: number, y: number): void; quadraticCurveTo(cx: number, cy: number, x: number, y: number): void; closePath(): void },
  pts: Point[],
) {
  const n = pts.length;
  if (n < 3) return;
  const mid = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const start = mid(pts[n - 1]!, pts[0]!);
  ctx.moveTo(start.x, start.y);
  for (let k = 0; k < n; k++) {
    const p = pts[k]!;
    const next = mid(p, pts[(k + 1) % n]!);
    ctx.quadraticCurveTo(p.x, p.y, next.x, next.y);
  }
  ctx.closePath();
}
