// SPDX-License-Identifier: AGPL-3.0-only
import type { HoldType, Limb } from '../model/types';

/**
 * Hold symbols, drawn in a 24×24 box like the sketches of a climbing topo.
 * One rule: the thick line is the edge you hold (crimp flat, sidepull upright,
 * undercling facing down). Sloper is a dome, pockets are dark holes (dots = fingers).
 *
 * Feet have their own, simpler set (`FOOT_GLYPHS`): dots and short lines, drawn smaller
 * than the hands. Sidepull and gaston are one symbol, mirrored by hand (`glyphFor`).
 *
 * The same primitives feed the SVG icons (sheets, legend) and the Konva canvas, so a
 * hold looks the same everywhere. 'generic' has no glyph: it stays a dot or a square.
 */
export type GlyphPart =
  | { kind: 'stroke'; d: string; width: number }
  /** A filled shape; `soft` = translucent fill (a rib, not a hole). */
  | { kind: 'fill'; d: string; soft?: boolean }
  /** A finger dot inside a pocket, in the paper color. */
  | { kind: 'dot'; cx: number; cy: number; r: number };

/** Ellipse as a path, so every part is a path for Konva too. */
const ellipse = (cx: number, cy: number, rx: number, ry: number) =>
  `M${cx - rx} ${cy} A${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`;

const pocket = (dots: number[]): GlyphPart[] => [
  { kind: 'fill', d: ellipse(12, 12.5, 8.5, 6.2) },
  ...dots.map((cx) => ({ kind: 'dot' as const, cx, cy: 12.5, r: 1.9 })),
];

/**
 * A vertical edge facing left (thick line on the left, the body of the hold on the right).
 * That is a left-hand sidepull (edge away from the body) and a right-hand gaston (edge towards
 * the body, pushed outwards); mirrored, it is the right-hand sidepull and the left-hand gaston.
 */
const VERTICAL_EDGE: GlyphPart[] = [
  { kind: 'stroke', d: 'M8 4 V20', width: 3.2 },
  { kind: 'stroke', d: 'M12.5 6.5 V17.5', width: 1.3 },
  { kind: 'stroke', d: 'M16 9 V15', width: 1.1 },
];

export const HOLD_GLYPHS: Record<Exclude<HoldType, 'generic'>, GlyphPart[]> = {
  jug: [
    { kind: 'stroke', d: 'M4 5.5 Q4 19.5 12 19.5 Q20 19.5 20 5.5', width: 3.4 },
    { kind: 'stroke', d: 'M8 6 Q8.5 14 12 14 Q15.5 14 16 6', width: 1.5 },
  ],
  crimp: [
    { kind: 'stroke', d: 'M4 10 H20', width: 3.2 },
    { kind: 'stroke', d: 'M6.5 14.5 H17.5', width: 1.3 },
    { kind: 'stroke', d: 'M9 18 H15', width: 1.1 },
  ],
  // A short edge, and only one line of hold under it.
  microcrimp: [
    { kind: 'stroke', d: 'M7.5 11 H16.5', width: 2.4 },
    { kind: 'stroke', d: 'M10 14.5 H14', width: 1.1 },
  ],
  sloper: [
    { kind: 'stroke', d: 'M3.5 18 Q12 1.5 20.5 18', width: 2.8 },
    { kind: 'stroke', d: 'M2.5 18.5 H21.5', width: 1.1 },
  ],
  // Pinch and crack are a pair. Pinch: the hold between two thick sides, squeezed by arrows from outside.
  pinch: [
    { kind: 'fill', d: 'M9 4.5 H15 V19.5 H9 Z', soft: true },
    { kind: 'stroke', d: 'M9 4.5 V19.5 M15 4.5 V19.5', width: 2.8 },
    { kind: 'stroke', d: 'M1.8 12 H6.3 M4.3 9.6 L6.6 12 L4.3 14.4 M22.2 12 H17.7 M19.7 9.6 L17.4 12 L19.7 14.4', width: 1.8 },
  ],
  // A round cap on a short neck: funghetto, gnocco, patata.
  knob: [
    { kind: 'fill', d: 'M4.5 12.5 Q4.5 4 12 4 Q19.5 4 19.5 12.5 Z', soft: true },
    { kind: 'stroke', d: 'M4.5 12.5 Q4.5 4 12 4 Q19.5 4 19.5 12.5 Z', width: 2.6 },
    { kind: 'stroke', d: 'M9.5 12.5 V17 Q12 20 14.5 17 V12.5', width: 1.6 },
  ],
  pocket: pocket([]),
  'two-finger-pocket': pocket([9.3, 14.7]),
  'three-finger-pocket': pocket([7.6, 12, 16.4]),
  sidepull: VERTICAL_EDGE,
  gaston: VERTICAL_EDGE,
  undercling: [
    { kind: 'stroke', d: 'M4 7 H20', width: 3.2 },
    { kind: 'stroke', d: 'M6.5 3.5 H17.5', width: 1.3 },
    { kind: 'stroke', d: 'M12 20.5 V12 M8.8 15 L12 11.6 L15.2 15', width: 1.8 },
  ],
  // Crack / jam: the opposite of the pinch. An empty gap between two walls of rock, with arrows
  // from inside pushing out: the hand jams against both sides.
  crack: [
    { kind: 'stroke', d: 'M3.8 4.5 V19.5 M20.2 4.5 V19.5', width: 2.8 },
    { kind: 'stroke', d: 'M10.6 12 H6.6 M8.9 9.6 L6.6 12 L8.9 14.4 M13.4 12 H17.4 M15.1 9.6 L17.4 12 L15.1 14.4', width: 1.8 },
  ],
  // The other jams (v14) keep the crack's two walls. Finger jam: a thin crack with the fingers
  // stacked in it. Fist jam: a wide crack filled by the fist, knuckles on top.
  'finger-jam': [
    { kind: 'stroke', d: 'M8.2 4.5 V19.5 M15.8 4.5 V19.5', width: 2.8 },
    { kind: 'fill', d: ellipse(12, 7.6, 1.8, 1.8) },
    { kind: 'fill', d: ellipse(12, 12, 1.8, 1.8) },
    { kind: 'fill', d: ellipse(12, 16.4, 1.8, 1.8) },
  ],
  'fist-jam': [
    { kind: 'stroke', d: 'M3.2 4.5 V19.5 M20.8 4.5 V19.5', width: 2.8 },
    { kind: 'fill', d: 'M7.5 7.5 H16.5 Q17.5 7.5 17.5 8.5 V15.5 Q17.5 16.5 16.5 16.5 H7.5 Q6.5 16.5 6.5 15.5 V8.5 Q6.5 7.5 7.5 7.5 Z', soft: true },
    { kind: 'stroke', d: 'M7.5 7.5 H16.5 Q17.5 7.5 17.5 8.5 V15.5 Q17.5 16.5 16.5 16.5 H7.5 Q6.5 16.5 6.5 15.5 V8.5 Q6.5 7.5 7.5 7.5 Z', width: 1.6 },
    { kind: 'stroke', d: 'M9.75 7.8 V11.5 M12 7.8 V11.5 M14.25 7.8 V11.5', width: 1.3 },
  ],
  smear: [
    { kind: 'stroke', d: 'M3 15 Q7.5 11 12 15 T21 15', width: 2.6 },
    { kind: 'stroke', d: 'M6 19.5 H8 M11 19.5 H13 M16 19.5 H18', width: 1.6 },
  ],
  'heel-hook': [
    { kind: 'stroke', d: 'M5 9 H19', width: 2.6 },
    { kind: 'stroke', d: 'M8 3.5 V12 Q8 18 14 18 H19.5', width: 2.4 },
    { kind: 'fill', d: ellipse(8.3, 15.4, 2.3, 2.3) },
  ],
  'toe-hook': [
    { kind: 'stroke', d: 'M5 15 H19', width: 2.6 },
    { kind: 'stroke', d: 'M19.5 20.5 H10 Q5.5 20.5 5.5 15 Q5.5 10 10 10 H12 L15 7.5', width: 2.2 },
  ],
  // Foot jam: the foot wedged between the two walls of the crack, pointing down.
  'foot-jam': [
    { kind: 'stroke', d: 'M5 4.5 V19.5 M19 4.5 V19.5', width: 2.8 },
    { kind: 'fill', d: 'M7.5 8 H16.5 L12 17.5 Z' },
  ],
  // Knee bar: the leg bent like a tent, the knee pressed under the roof, the foot on a ledge.
  'knee-bar': [
    { kind: 'stroke', d: 'M3 4.5 H21', width: 2.8 },
    { kind: 'stroke', d: 'M6 19 L12 8.2 L18.5 15.5', width: 2.6 },
    { kind: 'stroke', d: 'M3 20 H9', width: 2.2 },
  ],
};

/**
 * Foot holds: simple marks, smaller than the hands' symbols, so a wall reads hands first.
 * A dot is something you stand on, a line an edge, a wave a smear, a hook a hook.
 */
type FootHold = 'jug' | 'crimp' | 'microcrimp' | 'knob' | 'smear' | 'pocket' | 'heel-hook' | 'toe-hook' | 'foot-jam' | 'knee-bar';

export const FOOT_GLYPHS: Record<FootHold, GlyphPart[]> = {
  jug: [{ kind: 'stroke', d: 'M6 8.5 Q6 16 12 16 Q18 16 18 8.5', width: 3.6 }],
  crimp: [{ kind: 'stroke', d: 'M5 12 H19', width: 3.8 }],
  microcrimp: [{ kind: 'stroke', d: 'M8.5 12 H15.5', width: 2.6 }],
  knob: [{ kind: 'fill', d: ellipse(12, 12, 5.5, 5.5) }],
  smear: [{ kind: 'stroke', d: 'M4 12.5 Q8 8.5 12 12.5 T20 12.5', width: 3.2 }],
  pocket: [
    { kind: 'fill', d: ellipse(12, 12, 6, 4.6) },
    { kind: 'dot', cx: 12, cy: 12, r: 1.8 },
  ],
  'heel-hook': [{ kind: 'stroke', d: 'M8 4.5 V12 Q8 17.5 13.5 17.5 H18.5', width: 3.4 }],
  'toe-hook': [{ kind: 'stroke', d: 'M5.5 17.5 V13 Q5.5 7.5 11 7.5 H18.5', width: 3.4 }],
  // Two short walls with the foot wedged between them; the knee bar: a bent leg under a roof.
  'foot-jam': [
    { kind: 'stroke', d: 'M6.5 5.5 V18.5 M17.5 5.5 V18.5', width: 2.8 },
    { kind: 'fill', d: 'M9 8.5 H15 L12 15.5 Z' },
  ],
  'knee-bar': [
    { kind: 'stroke', d: 'M4 5 H20', width: 2.8 },
    { kind: 'stroke', d: 'M6.5 18.5 L12 8.5 L17.5 15', width: 3.2 },
  ],
};

const isFootLimb = (limb: Limb) => limb === 'LF' || limb === 'RF';

/** The symbol of a hold for a limb (feet: the simple set), and whether to draw it mirrored. */
export function glyphFor(hold: HoldType, limb: Limb): { parts: GlyphPart[]; mirror: boolean } | null {
  if (hold === 'generic') return null;
  if (isFootLimb(limb)) {
    const foot = FOOT_GLYPHS[hold as FootHold];
    if (foot) return { parts: foot, mirror: false };
  }
  const mirror = (hold === 'sidepull' && limb === 'RH') || (hold === 'gaston' && limb === 'LH');
  return { parts: HOLD_GLYPHS[hold], mirror };
}

/** SVG icon of a hold type, for sheets and the legend. `generic` draws a plain dot. */
export function HoldGlyph({
  hold,
  limb = 'LH',
  color = 'currentColor',
  paper = 'var(--color-paper)',
  size = 28,
  className,
}: {
  hold: HoldType;
  /** Feet get the simple set, sidepull and gaston are mirrored by hand. */
  limb?: Limb;
  color?: string;
  paper?: string;
  size?: number;
  className?: string;
}) {
  const glyph = glyphFor(hold, limb);
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className={className}>
      {glyph ? (
        <g transform={glyph.mirror ? 'translate(24 0) scale(-1 1)' : undefined}>
          {glyph.parts.map((p, i) =>
            p.kind === 'stroke' ? (
              <path key={i} d={p.d} fill="none" stroke={color} strokeWidth={p.width} strokeLinecap="round" strokeLinejoin="round" />
            ) : p.kind === 'fill' ? (
              <path key={i} d={p.d} fill={color} opacity={p.soft ? 0.3 : 1} />
            ) : (
              <circle key={i} cx={p.cx} cy={p.cy} r={p.r} fill={paper} />
            ),
          )}
        </g>
      ) : isFootLimb(limb) ? (
        <rect x="6.5" y="6.5" width="11" height="11" rx="1.5" fill="none" stroke={color} strokeWidth="2.6" />
      ) : (
        <circle cx="12" cy="12" r="7" fill={color} />
      )}
    </svg>
  );
}
