import type { HoldType } from '../model/types';

/**
 * Hold symbols, drawn in a 24×24 box like the sketches of a climbing topo.
 * One rule: the thick line is the edge you hold (crimp flat, sidepull upright,
 * undercling facing down). Sloper is a dome, pockets are dark holes (dots = fingers).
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
  sloper: [
    { kind: 'stroke', d: 'M3.5 18 Q12 1.5 20.5 18', width: 2.8 },
    { kind: 'stroke', d: 'M2.5 18.5 H21.5', width: 1.1 },
  ],
  pinch: [
    { kind: 'fill', d: 'M9 4 H15 V20 H9 Z', soft: true },
    { kind: 'stroke', d: 'M9 4 V20 M15 4 V20', width: 2.8 },
    { kind: 'stroke', d: 'M2.5 12 H6.5 M4.8 9.8 L6.8 12 L4.8 14.2 M21.5 12 H17.5 M19.2 9.8 L17.2 12 L19.2 14.2', width: 1.7 },
  ],
  pocket: pocket([]),
  'two-finger-pocket': pocket([9.3, 14.7]),
  'three-finger-pocket': pocket([7.6, 12, 16.4]),
  sidepull: [
    { kind: 'stroke', d: 'M10 4 V20', width: 3.2 },
    { kind: 'stroke', d: 'M14.5 6.5 V17.5', width: 1.3 },
    { kind: 'stroke', d: 'M18 9 V15', width: 1.1 },
  ],
  undercling: [
    { kind: 'stroke', d: 'M4 7 H20', width: 3.2 },
    { kind: 'stroke', d: 'M6.5 3.5 H17.5', width: 1.3 },
    { kind: 'stroke', d: 'M12 20.5 V12 M8.8 15 L12 11.6 L15.2 15', width: 1.8 },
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
};

export const glyphOf = (hold: HoldType): GlyphPart[] | null => (hold === 'generic' ? null : HOLD_GLYPHS[hold]);

/** SVG icon of a hold type, for sheets and the legend. `generic` draws a plain dot. */
export function HoldGlyph({
  hold,
  color = 'currentColor',
  paper = 'var(--color-paper)',
  size = 28,
  className,
}: {
  hold: HoldType;
  color?: string;
  paper?: string;
  size?: number;
  className?: string;
}) {
  const parts = glyphOf(hold);
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className={className}>
      {parts ? (
        parts.map((p, i) =>
          p.kind === 'stroke' ? (
            <path key={i} d={p.d} fill="none" stroke={color} strokeWidth={p.width} strokeLinecap="round" strokeLinejoin="round" />
          ) : p.kind === 'fill' ? (
            <path key={i} d={p.d} fill={color} opacity={p.soft ? 0.3 : 1} />
          ) : (
            <circle key={i} cx={p.cx} cy={p.cy} r={p.r} fill={paper} />
          ),
        )
      ) : (
        <circle cx="12" cy="12" r="7" fill={color} />
      )}
    </svg>
  );
}
