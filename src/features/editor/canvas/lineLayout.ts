// SPDX-License-Identifier: AGPL-3.0-only
import { getLayer, highPointFallId } from '../../../model/edit';
import { lineStops, onLine } from '../../../model/section';
import type { Beta, Marker } from '../../../model/types';
import { SIZE } from './items';

/** Sizes of the route line beside the wall, in screen px. */
export const LINE = {
  /** Width of the column: the whole of it is the touch area. */
  width: 46,
  /** Where the line runs in it. */
  x: 20,
  badge: 14,
  cruxBadge: 15.5,
  cross: 5,
  gap: 3,
} as const;

export interface LineItem {
  marker: Marker;
  /** The marker's own height on screen. */
  at: number;
  /** Where it is drawn: moved just enough not to cover its neighbours. */
  y: number;
  /** Half its height. */
  r: number;
  high: boolean;
  /** Opacity of its layer. */
  opacity: number;
}

export interface LineLayout {
  top: number;
  bottom: number;
  items: LineItem[];
  /** Heights of the hands' moves. */
  stops: number[];
}

const radius = (m: Marker) => (!onLine(m) ? LINE.cross : m.kind === 'crux' ? LINE.cruxBadge : LINE.badge);

/**
 * The route line for a wall whose top and bottom edges are at `top` and `bottom` on a screen
 * `height` px tall. Items keep their order and stay as near as possible to their own height.
 */
export function lineLayout(beta: Beta, top: number, bottom: number, height: number): LineLayout {
  const sy = (y: number) => top + y * (bottom - top);
  const high = highPointFallId(beta);
  const shown = beta.markers.filter((m) => getLayer(beta, m.layer).visible).sort((a, b) => a.pos.y - b.pos.y);
  const items = shown.map((marker) => ({
    marker,
    at: sy(marker.pos.y),
    r: radius(marker),
    high: marker.id === high,
    opacity: getLayer(beta, marker.layer).opacity,
  }));
  const ys = spread(items, height);
  return { top, bottom, items: items.map((it, i) => ({ ...it, y: ys[i]! })), stops: lineStops(beta).map((s) => sy(s.node.pos.y)) };
}

/** Least-squares placement without overlaps (pool adjacent violators), kept on screen for what is on screen. */
export function spread(items: readonly { at: number; r: number }[], height: number): number[] {
  // Distance of each item from the first one when they are all packed.
  const packed: number[] = [];
  items.forEach((it, i) => packed.push(i ? packed[i - 1]! + items[i - 1]!.r + it.r + LINE.gap : 0));
  const pools: { sum: number; n: number }[] = [];
  items.forEach((it, i) => {
    pools.push({ sum: it.at - packed[i]!, n: 1 });
    while (pools.length > 1) {
      const b = pools[pools.length - 1]!;
      const a = pools[pools.length - 2]!;
      if (a.sum / a.n <= b.sum / b.n) break;
      a.sum += b.sum;
      a.n += b.n;
      pools.pop();
    }
  });
  const z = pools.flatMap((p) => Array.from({ length: p.n }, () => p.sum / p.n));
  // A crowded group near an edge is not pushed off the screen.
  const edge = (r: number) => r + 2;
  let low = -Infinity;
  items.forEach((it, i) => {
    if (it.at >= 0 && it.at <= height) low = Math.max(low, Math.min(edge(it.r), it.at) - packed[i]!);
    z[i] = Math.max(z[i]!, low);
  });
  let up = Infinity;
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i]!;
    if (it.at >= 0 && it.at <= height) up = Math.min(up, Math.max(height - edge(it.r), it.at) - packed[i]!);
    z[i] = Math.min(z[i]!, up);
  }
  return z.map((v, i) => v + packed[i]!);
}

/** The item under a finger at height `y`: the nearest one within the touch radius. */
export function lineHit(items: readonly LineItem[], y: number): LineItem | null {
  let best: LineItem | null = null;
  let bestD = SIZE.hit / 2;
  for (const it of items) {
    const d = Math.abs(it.y - y);
    if (d <= bestD) {
      best = it;
      bestD = d;
    }
  }
  return best;
}
