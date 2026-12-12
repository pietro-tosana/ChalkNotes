import { Arrow, Circle, Group, Layer, Path, Rect, Text } from 'react-konva';
import { isFoot } from '../../../model/edit';
import { toWorld } from '../../../model/geometry';
import type { ItemPhase, PlaybackFrame } from '../../../model/playback';
import { limbPaths } from '../../../model/sequence';
import type { Beta, BetaNode, ID, Limb, Marker } from '../../../model/types';
import { getPrefs } from '../../../store/prefs';
import type { Selection } from '../../../store/uiStore';
import { glyphOf, type GlyphPart } from '../../../ui/holdGlyphs';
import { MARKER_GLYPHS } from '../../../ui/markerGlyphs';
import { nodeFactor, SIZE, trimSegment } from './items';
import type { CanvasPalette } from './palette';

interface Props {
  beta: Beta;
  aspectRatio: number;
  /** Current zoom: sizes are divided by it so items keep their on-screen size. */
  scale: number;
  selection: Selection | null;
  /** Playback: which items are played, lit or still to come. */
  frame?: PlaybackFrame | null;
  /** Sheet and side colours (`canvasPalette`). */
  pal: CanvasPalette;
}

const sideOf = (pal: CanvasPalette, limb: Limb) => (limb === 'LH' || limb === 'LF' ? pal.left : pal.right);

const GLOW = '#e8b93a';
const NOTE_DOT = '#e8b93a';

/** Playback opacity: the current step stands out, the played ones stay as context. */
const PHASE_OPACITY: Record<ItemPhase, number> = { done: 0.4, active: 1, future: 0.12 };
const phaseOf = (frame: PlaybackFrame | null | undefined, id: ID): ItemPhase | null =>
  frame ? (frame.phase.get(id) ?? 'done') : null;
const opacityOf = (phase: ItemPhase | null) => (phase ? PHASE_OPACITY[phase] : 1);
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';

/** One Konva layer per document layer, in the beta's z-order. Hidden layers are not drawn. */
export function ItemsLayers({ beta, aspectRatio, scale, selection, frame, pal }: Props) {
  const k = 1 / scale;
  // Movement items shrink when zoomed out so they do not overlap; markers stay readable.
  const factor = nodeFactor(scale);
  const nk = k * factor;
  // Device preference (Profile › Settings); the editor and the snapshots mount after any change.
  const arrows = getPrefs().arrows;
  return (
    <>
      {beta.layers.map((layer) => {
        if (!layer.visible) return null;
        return (
          <Layer key={layer.kind} opacity={layer.opacity} listening={false}>
            {layer.kind === 'movement' ? (
              <>
                {arrows && <Arrows beta={beta} aspectRatio={aspectRatio} k={nk} frame={frame} pal={pal} />}
                {beta.nodes.map((n) => (
                  <Node
                    key={n.id}
                    node={n}
                    aspectRatio={aspectRatio}
                    k={nk}
                    selected={selection?.id === n.id}
                    phase={phaseOf(frame, n.id)}
                    pal={pal}
                  />
                ))}
              </>
            ) : (
              beta.markers
                .filter((m) => m.layer === layer.kind)
                .map((m) => (
                  <Pin
                    key={m.id}
                    marker={m}
                    aspectRatio={aspectRatio}
                    k={k}
                    selected={selection?.id === m.id}
                    phase={phaseOf(frame, m.id)}
                    pal={pal}
                  />
                ))
            )}
          </Layer>
        );
      })}
    </>
  );
}

/**
 * Per-limb arrows in move order (derived, never stored). Feet are dashed.
 * In playback an arrow appears with the move it leads to.
 */
function Arrows({
  beta,
  aspectRatio,
  k,
  frame,
  pal,
}: {
  beta: Beta;
  aspectRatio: number;
  k: number;
  frame?: PlaybackFrame | null;
  pal: CanvasPalette;
}) {
  const paths = limbPaths(beta);
  return (
    <>
      {(Object.keys(paths) as Limb[]).flatMap((limb) =>
        paths[limb].slice(1).map((to, i) => {
          const from = paths[limb][i]!;
          const phase = phaseOf(frame, to.id);
          if (phase === 'future') return null;
          const seg = trimSegment(toWorld(from.pos, aspectRatio), toWorld(to.pos, aspectRatio), SIZE.ring * k);
          if (!seg) return null;
          return (
            <Arrow
              key={`${from.id}-${to.id}`}
              opacity={opacityOf(phase)}
              points={[seg[0].x, seg[0].y, seg[1].x, seg[1].y]}
              stroke={sideOf(pal, limb)}
              fill={sideOf(pal, limb)}
              strokeWidth={3 * k}
              pointerLength={10 * k}
              pointerWidth={10 * k}
              dash={isFoot(limb) ? [8 * k, 6 * k] : undefined}
              shadowColor={pal.paper}
              shadowBlur={3 * k}
              shadowOpacity={0.8}
            />
          );
        }),
      )}
    </>
  );
}

/**
 * A node is drawn as its hold, in the color of the side (blue left, orange right), with the
 * move number in a tag: round for a hand, square for a foot (limb coding = color + shape).
 * A 'generic' hold keeps the plain shape: filled circle for hands, outlined square for feet.
 */
function Node({
  node,
  aspectRatio,
  k,
  selected,
  phase,
  pal,
}: {
  node: BetaNode;
  aspectRatio: number;
  k: number;
  selected: boolean;
  phase: ItemPhase | null;
  pal: CanvasPalette;
}) {
  const p = toWorld(node.pos, aspectRatio);
  const color = sideOf(pal, node.limb);
  const foot = isFoot(node.limb);
  const label = String(node.move);
  const glyph = glyphOf(node.hold);
  return (
    <Group x={p.x} y={p.y} opacity={opacityOf(phase)}>
      {phase === 'active' && (
        <Circle radius={(SIZE.ring + 6) * k} stroke={GLOW} strokeWidth={5 * k} fill="#e8b93a40" shadowColor={GLOW} shadowBlur={14 * k} />
      )}
      {selected && <Circle radius={SIZE.ring * k} stroke={pal.ink} strokeWidth={2.5 * k} dash={[5 * k, 3 * k]} fill={pal.veil} />}
      {glyph ? (
        <>
          <Glyph parts={glyph} color={color} k={k} pal={pal} />
          <NumberTag x={19 * k} y={-18 * k} k={k} foot={foot} color={color} label={label} size={22} pal={pal} />
        </>
      ) : (
        <NumberTag x={0} y={0} k={k} foot={foot} color={color} label={label} size={SIZE.foot} pal={pal} />
      )}
      {node.note && <Circle x={(glyph ? -19 : 13) * k} y={(glyph ? -18 : -13) * k} radius={4.5 * k} fill={NOTE_DOT} stroke={pal.ink} strokeWidth={1.5 * k} />}
    </Group>
  );
}

/** The move number: a filled circle for a hand, a thick-outlined square for a foot. */
function NumberTag({
  x,
  y,
  k,
  foot,
  color,
  label,
  size,
  pal,
}: {
  x: number;
  y: number;
  k: number;
  foot: boolean;
  color: string;
  label: string;
  size: number;
  pal: CanvasPalette;
}) {
  const box = size * k;
  const fontSize = (label.length > 2 ? 10 : size > 24 ? 14 : 13) * k;
  return (
    <Group x={x} y={y}>
      {foot ? (
        <Rect x={-box / 2} y={-box / 2} width={box} height={box} cornerRadius={2 * k} fill={pal.paper} stroke={color} strokeWidth={(size > 24 ? SIZE.footStroke : 3.2) * k} />
      ) : (
        <Circle radius={box / 2} fill={color} stroke={pal.ink} strokeWidth={1.5 * k} />
      )}
      <Text
        text={label}
        x={-box / 2}
        y={-box / 2}
        width={box}
        height={box}
        align="center"
        verticalAlign="middle"
        fontSize={fontSize}
        fontStyle="bold"
        fontFamily={FONT}
        fill={foot ? pal.ink : '#ffffff'}
      />
    </Group>
  );
}

/** A hold symbol (24×24 units) centered on the node, with a paper halo so it reads on a photo. */
function Glyph({ parts, color, k, pal }: { parts: GlyphPart[]; color: string; k: number; pal: CanvasPalette }) {
  const s = (SIZE.glyph / 24) * k;
  return (
    <Group scaleX={s} scaleY={s} x={-12 * s} y={-12 * s}>
      {parts.map((part, i) =>
        part.kind === 'dot' ? null : (
          <Path
            key={`h${i}`}
            data={part.d}
            stroke={pal.paper}
            strokeWidth={(part.kind === 'stroke' ? part.width : 0) + 2.4}
            lineCap="round"
            lineJoin="round"
            fill={part.kind === 'fill' && !part.soft ? pal.paper : undefined}
          />
        ),
      )}
      {parts.map((part, i) =>
        part.kind === 'stroke' ? (
          <Path key={i} data={part.d} stroke={color} strokeWidth={part.width} lineCap="round" lineJoin="round" />
        ) : part.kind === 'fill' ? (
          <Path key={i} data={part.d} fill={color} opacity={part.soft ? 0.3 : 1} />
        ) : (
          <Circle key={i} x={part.cx} y={part.cy} radius={part.r} fill={pal.paper} />
        ),
      )}
    </Group>
  );
}

/**
 * Tactical and crux markers: a round badge with the marker's symbol (no words on the wall),
 * on a short stem whose tip is the marked spot. A note on the marker adds a yellow dot.
 */
function Pin({
  marker,
  aspectRatio,
  k,
  selected,
  phase,
  pal,
}: {
  marker: Marker;
  aspectRatio: number;
  k: number;
  selected: boolean;
  phase: ItemPhase | null;
  pal: CanvasPalette;
}) {
  const p = toWorld(marker.pos, aspectRatio);
  const lit = phase === 'active';
  const glyph = MARKER_GLYPHS[marker.kind];
  const r = SIZE.markerR * k;
  const cy = -SIZE.markerLift * k;
  const icon = (SIZE.markerR * 1.25) / 24; // the 24-unit symbol, a bit wider than the radius
  const border = lit ? GLOW : pal.ink;
  return (
    <Group x={p.x} y={p.y} opacity={opacityOf(phase)}>
      {lit && <Circle y={cy} radius={r + 6 * k} stroke={GLOW} strokeWidth={5 * k} fill="#e8b93a40" shadowColor={GLOW} shadowBlur={14 * k} />}
      {selected && !lit && <Circle y={cy} radius={r + 6 * k} stroke={pal.ink} strokeWidth={2.5 * k} dash={[5 * k, 3 * k]} fill={pal.veil} />}
      {/* Stem: a small triangle from the badge to the spot. */}
      <Path
        data={`M${-6 * k} ${cy + r * 0.7} L0 0 L${6 * k} ${cy + r * 0.7} Z`}
        fill={border}
      />
      <Circle y={cy} radius={r} fill={pal.markerFill[marker.kind]} stroke={border} strokeWidth={(lit ? 3 : 1.75) * k} />
      <Group x={-12 * icon * k} y={cy - 12 * icon * k} scaleX={icon * k} scaleY={icon * k}>
        <Path data={glyph.d} stroke={pal.markerInk[marker.kind]} strokeWidth={glyph.width} lineCap="round" lineJoin="round" />
        {glyph.fill && <Path data={glyph.fill} fill={pal.markerInk[marker.kind]} />}
      </Group>
      {marker.note && marker.kind !== 'note' && (
        <Circle x={r * 0.75} y={cy - r * 0.75} radius={4.5 * k} fill={NOTE_DOT} stroke={pal.ink} strokeWidth={1.5 * k} />
      )}
    </Group>
  );
}
