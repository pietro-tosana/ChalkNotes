// SPDX-License-Identifier: AGPL-3.0-only
import type { SVGProps } from 'react';
import type { MarkerKind } from '../model/edit';

/**
 * Marker symbols, drawn on a 24×24 grid as strokes: the same paths on the wall (Konva) and in the
 * toolbar (SVG), so the button shows exactly what lands on the wall.
 *   clip   a quickdraw: two carabiners and the sling between them
 *   rest   pause bars
 *   breath wind lines
 *   anchor the chain at the top: two bolts chained to a ring
 *   fall   an arrow down, in a red badge; the highest fall of the route is the high point (a flag)
 *   crux   a key: the key section of the route, in a bright yellow badge that stands out
 *   note   a pencil
 */
export interface MarkerGlyph {
  /** Stroked outline. */
  d: string;
  width: number;
  /** Optional filled part (the quickdraw's sling, the anchor's bolts, the high point's flag). */
  fill?: string;
}

export const MARKER_GLYPHS: Record<MarkerKind, MarkerGlyph> = {
  clip: {
    // Two carabiners with their gates open on opposite sides, joined by the dogbone.
    d: 'M15.5 8.2V5.5a3 3 0 0 0-3-3h-1a3 3 0 0 0-3 3v1.5a3 3 0 0 0 3 3 M8.5 15.8v2.7a3 3 0 0 0 3 3h1a3 3 0 0 0 3-3V17a3 3 0 0 0-3-3',
    width: 2.2,
    fill: 'M10.3 8.3h3.4v7.4h-3.4z',
  },
  rest: { d: 'M8.5 5.5v13 M15.5 5.5v13', width: 3.4 },
  breath: { d: 'M3.5 9h11a3 3 0 1 0-3-3 M3.5 13.5h15a3 3 0 1 1-3 3 M3.5 18h6', width: 2.3 },
  anchor: {
    // Two bolts (filled) chained down to the lowering ring.
    d: 'M7.3 7l3.1 7.6 M16.7 7l-3.1 7.6 M15.5 17.8a3.5 3.5 0 1 1-7 0a3.5 3.5 0 1 1 7 0z',
    width: 2.3,
    fill: 'M8.7 5a2.2 2.2 0 1 1-4.4 0a2.2 2.2 0 1 1 4.4 0z M19.7 5a2.2 2.2 0 1 1-4.4 0a2.2 2.2 0 1 1 4.4 0z',
  },
  fall: { d: 'M12 3.5v16 M6 13.5l6 6 6-6', width: 3 },
  crux: { d: 'M10 12a3.5 3.5 0 1 1-7 0a3.5 3.5 0 1 1 7 0z M10 12h11 M17 12v4 M20.5 12v3', width: 2.7 },
  note: { d: 'M5 19.5l1-4.5 9.5-9.5 3.5 3.5L9.5 18.5z M13.5 7l3.5 3.5', width: 2.1 },
};

/** The highest fall of the route (`highPointFallId`): a flag on its pole, in the fall's red badge. */
export const HIGH_POINT_GLYPH: MarkerGlyph = {
  d: 'M7 21V3.5 M7 4.5h10.5l-2.5 4 2.5 4H7',
  width: 2.4,
  fill: 'M7 4.5h10.5l-2.5 4 2.5 4H7z',
};

/** The symbol of a marker as an inline icon (toolbar, sheets). Colour comes from `currentColor`. */
export function MarkerIcon({ kind, ...props }: { kind: MarkerKind } & SVGProps<SVGSVGElement>) {
  const g = MARKER_GLYPHS[kind];
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden fill="none" stroke="currentColor" strokeWidth={g.width} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d={g.d} />
      {g.fill && <path d={g.fill} fill="currentColor" stroke="none" />}
    </svg>
  );
}
