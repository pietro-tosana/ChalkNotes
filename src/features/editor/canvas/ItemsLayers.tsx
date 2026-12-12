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
import { limbColor, MARKER_COLOR, MARKER_TEXT, nodeFactor, SIZE, trimSegment } from './items';

interface Props {
  beta: Beta;
  aspectRatio: number;
  /** Current zoom: sizes are divided by it so items keep their on-screen size. */
  scale: number;
  selection: Selection | null;
  /** Playback: which items are played, lit or still to come. */
  frame?: PlaybackFrame | null;
}

const INK = '#1f2a3c';
const PAPER = '#fdfaf2';
const GLOW = '#e8b93a';
const NOTE_DOT = '#e8b93a';

/** Playback opacity: the current step stands out, the played ones stay as context. */
const PHASE_OPACITY: Record<ItemPhase, number> = { done: 0.4, active: 1, future: 0.12 };
const phaseOf = (frame: PlaybackFrame | null | undefined, id: ID): ItemPhase | null =>
  frame ? (frame.phase.get(id) ?? 'done') : null;
const opacityOf = (phase: ItemPhase | null) => (phase ? PHASE_OPACITY[phase] : 1);
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';

/** One Konva layer per document layer, in the beta's z-order. Hidden layers are not drawn. */
export function ItemsLayers({ beta, aspectRatio, scale, selection, frame }: Props) {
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
                {arrows && <Arrows beta={beta} aspectRatio={aspectRatio} k={nk} frame={frame} />}
                {beta.nodes.map((n) => (
                  <Node
                    key={n.id}
                    node={n}
                    aspectRatio={aspectRatio}
                    k={nk}
                    selected={selection?.id === n.id}
                    phase={phaseOf(frame, n.id)}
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
}: {
  beta: Beta;
  aspectRatio: number;
  k: number;
  frame?: PlaybackFrame | null;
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
              stroke={limbColor(limb)}
              fill={limbColor(limb)}
              strokeWidth={3 * k}
              pointerLength={10 * k}
              pointerWidth={10 * k}
              dash={isFoot(limb) ? [8 * k, 6 * k] : undefined}
              shadowColor={PAPER}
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
}: {
  node: BetaNode;
  aspectRatio: number;
  k: number;
  selected: boolean;
  phase: ItemPhase | null;
}) {
  const p = toWorld(node.pos, aspectRatio);
  const color = limbColor(node.limb);
  const foot = isFoot(node.limb);
  const label = String(node.move);
  const glyph = glyphOf(node.hold);
  return (
    <Group x={p.x} y={p.y} opacity={opacityOf(phase)}>
      {phase === 'active' && (
        <Circle radius={(SIZE.ring + 6) * k} stroke={GLOW} strokeWidth={5 * k} fill="#e8b93a40" shadowColor={GLOW} shadowBlur={14 * k} />
      )}
      {selected && <Circle radius={SIZE.ring * k} stroke={INK} strokeWidth={2.5 * k} dash={[5 * k, 3 * k]} fill="#fdfaf299" />}
      {glyph ? (
        <>
          <Glyph parts={glyph} color={color} k={k} />
          <NumberTag x={19 * k} y={-18 * k} k={k} foot={foot} color={color} label={label} size={22} />
        </>
      ) : (
        <NumberTag x={0} y={0} k={k} foot={foot} color={color} label={label} size={SIZE.foot} />
      )}
      {node.note && <Circle x={(glyph ? -19 : 13) * k} y={(glyph ? -18 : -13) * k} radius={4.5 * k} fill={NOTE_DOT} stroke={INK} strokeWidth={1.5 * k} />}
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
}: {
  x: number;
  y: number;
  k: number;
  foot: boolean;
  color: string;
  label: string;
  size: number;
}) {
  const box = size * k;
  const fontSize = (label.length > 2 ? 10 : size > 24 ? 14 : 13) * k;
  return (
    <Group x={x} y={y}>
      {foot ? (
        <Rect x={-box / 2} y={-box / 2} width={box} height={box} cornerRadius={2 * k} fill={PAPER} stroke={color} strokeWidth={(size > 24 ? SIZE.footStroke : 3.2) * k} />
      ) : (
        <Circle radius={box / 2} fill={color} stroke={INK} strokeWidth={1.5 * k} />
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
        fill={foot ? INK : '#ffffff'}
      />
    </Group>
  );
}

/** A hold symbol (24×24 units) centered on the node, with a paper halo so it reads on a photo. */
function Glyph({ parts, color, k }: { parts: GlyphPart[]; color: string; k: number }) {
  const s = (SIZE.glyph / 24) * k;
  return (
    <Group scaleX={s} scaleY={s} x={-12 * s} y={-12 * s}>
      {parts.map((part, i) =>
        part.kind === 'dot' ? null : (
          <Path
            key={`h${i}`}
            data={part.d}
            stroke={PAPER}
            strokeWidth={(part.kind === 'stroke' ? part.width : 0) + 2.4}
            lineCap="round"
            lineJoin="round"
            fill={part.kind === 'fill' && !part.soft ? PAPER : undefined}
          />
        ),
      )}
      {parts.map((part, i) =>
        part.kind === 'stroke' ? (
          <Path key={i} data={part.d} stroke={color} strokeWidth={part.width} lineCap="round" lineJoin="round" />
        ) : part.kind === 'fill' ? (
          <Path key={i} data={part.d} fill={color} opacity={part.soft ? 0.3 : 1} />
        ) : (
          <Circle key={i} x={part.cx} y={part.cy} radius={part.r} fill={PAPER} />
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
}: {
  marker: Marker;
  aspectRatio: number;
  k: number;
  selected: boolean;
  phase: ItemPhase | null;
}) {
  const p = toWorld(marker.pos, aspectRatio);
  const lit = phase === 'active';
  const glyph = MARKER_GLYPHS[marker.kind];
  const r = SIZE.markerR * k;
  const cy = -SIZE.markerLift * k;
  const icon = (SIZE.markerR * 1.25) / 24; // the 24-unit symbol, a bit wider than the radius
  const border = lit ? GLOW : INK;
  return (
    <Group x={p.x} y={p.y} opacity={opacityOf(phase)}>
      {lit && <Circle y={cy} radius={r + 6 * k} stroke={GLOW} strokeWidth={5 * k} fill="#e8b93a40" shadowColor={GLOW} shadowBlur={14 * k} />}
      {selected && !lit && <Circle y={cy} radius={r + 6 * k} stroke={INK} strokeWidth={2.5 * k} dash={[5 * k, 3 * k]} fill="#fdfaf299" />}
      {/* Stem: a small triangle from the badge to the spot. */}
      <Path
        data={`M${-6 * k} ${cy + r * 0.7} L0 0 L${6 * k} ${cy + r * 0.7} Z`}
        fill={border}
      />
      <Circle y={cy} radius={r} fill={MARKER_COLOR[marker.kind]} stroke={border} strokeWidth={(lit ? 3 : 1.75) * k} />
      <Group x={-12 * icon * k} y={cy - 12 * icon * k} scaleX={icon * k} scaleY={icon * k}>
        <Path data={glyph.d} stroke={MARKER_TEXT[marker.kind]} strokeWidth={glyph.width} lineCap="round" lineJoin="round" />
        {glyph.fill && <Path data={glyph.fill} fill={MARKER_TEXT[marker.kind]} />}
      </Group>
      {marker.note && marker.kind !== 'note' && (
        <Circle x={r * 0.75} y={cy - r * 0.75} radius={4.5 * k} fill={NOTE_DOT} stroke={INK} strokeWidth={1.5 * k} />
      )}
    </Group>
  );
}
