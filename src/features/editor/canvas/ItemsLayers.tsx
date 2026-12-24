// SPDX-License-Identifier: AGPL-3.0-only
import { Arrow, Circle, Group, Layer, Path, Rect, Text } from 'react-konva';
import { isFoot } from '../../../model/edit';
import { toWorld } from '../../../model/geometry';
import type { ItemPhase, PlaybackFrame } from '../../../model/playback';
import { onLine } from '../../../model/section';
import { limbStops } from '../../../model/sequence';
import type { Beta, BetaNode, ID, Limb, Marker } from '../../../model/types';
import { getPrefs } from '../../../store/prefs';
import type { Selection } from '../../../store/uiStore';
import { glyphFor, type GlyphPart } from '../../../ui/holdGlyphs';
import { MARKER_GLYPHS } from '../../../ui/markerGlyphs';
import { markerFactor, nodeFactor, SIZE, trimSegment } from './items';
import { GLOW, NOTE_DOT, type CanvasPalette } from './palette';

interface Props {
  beta: Beta;
  aspectRatio: number;
  /** Current zoom: sizes are divided by it so items keep their on-screen size. */
  scale: number;
  selection: Selection | null;
  /** Playback: which items are played, lit or still to come. */
  frame?: PlaybackFrame | null;
  /** The items of the section on show (`sectionAt`): all the others fade. */
  lit?: ReadonlySet<ID> | null;
  /** Sheet and side colours (`canvasPalette`). */
  pal: CanvasPalette;
  /** Size multiplier of holds and markers (`itemBoost`: bigger on the blueprint). */
  boost?: number;
}

const sideOf = (pal: CanvasPalette, limb: Limb) => (limb === 'LH' || limb === 'LF' ? pal.left : pal.right);

/** What is outside the section on show stays as faint context. */
const OUTSIDE_OPACITY = 0.16;

/** Playback opacity: the current step stands out, the played ones stay as context. */
const PHASE_OPACITY: Record<ItemPhase, number> = { done: 0.4, active: 1, future: 0.12 };
const phaseOf = (frame: PlaybackFrame | null | undefined, id: ID): ItemPhase | null =>
  frame ? (frame.phase.get(id) ?? 'done') : null;
const opacityOf = (phase: ItemPhase | null) => (phase ? PHASE_OPACITY[phase] : 1);
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';

/**
 * One Konva layer per document layer, in the beta's z-order. Hidden layers are not drawn. Of the
 * markers only the clips are on the wall: the others are on the route line (`LineDrawing`).
 */
export function ItemsLayers({ beta, aspectRatio, scale, selection, frame, lit, pal, boost = 1 }: Props) {
  const k = 1 / scale;
  // Movement items shrink when zoomed out so they do not overlap; markers shrink less.
  const factor = nodeFactor(scale);
  // `boost`: bigger on the blueprint sheet (`itemBoost`).
  const mk = k * markerFactor(scale) * boost;
  const nk = k * factor * boost;
  // Move numbers keep a readable size on screen even when the nodes shrink.
  const minFont = SIZE.minFont * k;
  // Device preference (Profile › Settings); the editor and the snapshots mount after any change.
  const arrows = getPrefs().arrows;
  const fade = (id: ID) => (lit && !lit.has(id) ? OUTSIDE_OPACITY : 1);
  return (
    <>
      {beta.layers.map((layer) => {
        if (!layer.visible) return null;
        return (
          <Layer key={layer.kind} opacity={layer.opacity} listening={false}>
            {layer.kind === 'movement' ? (
              <>
                {arrows && <Arrows beta={beta} aspectRatio={aspectRatio} k={nk} frame={frame} lit={lit} pal={pal} />}
                {beta.nodes.map((n) => (
                  <Node
                    key={n.id}
                    node={n}
                    aspectRatio={aspectRatio}
                    k={nk}
                    minFont={minFont}
                    selected={selection?.id === n.id}
                    phase={phaseOf(frame, n.id)}
                    fade={fade(n.id)}
                    pal={pal}
                  />
                ))}
              </>
            ) : (
              beta.markers
                .filter((m) => m.layer === layer.kind && !onLine(m))
                .map((m) => (
                  <Pin
                    key={m.id}
                    marker={m}
                    aspectRatio={aspectRatio}
                    k={mk}
                    selected={selection?.id === m.id}
                    phase={phaseOf(frame, m.id)}
                    fade={fade(m.id)}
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
  lit,
  pal,
}: {
  beta: Beta;
  aspectRatio: number;
  k: number;
  frame?: PlaybackFrame | null;
  lit?: ReadonlySet<ID> | null;
  pal: CanvasPalette;
}) {
  const paths = limbStops(beta);
  return (
    <>
      {(Object.keys(paths) as Limb[]).flatMap((limb) =>
        paths[limb].slice(1).map((to, i) => {
          const from = paths[limb][i]!;
          // The other hand joining a matched hold appears with its own move, not the first hand's.
          const joins = to.node.limb !== limb;
          const phase = joins && frame && frame.move < to.move ? 'future' : phaseOf(frame, to.node.id);
          if (phase === 'future') return null;
          const seg = trimSegment(toWorld(from.node.pos, aspectRatio), toWorld(to.node.pos, aspectRatio), SIZE.ring * k);
          if (!seg) return null;
          return (
            <Arrow
              key={`${from.node.id}-${to.node.id}-${limb}`}
              opacity={lit && !(lit.has(from.node.id) && lit.has(to.node.id)) ? OUTSIDE_OPACITY : opacityOf(phase)}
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
 * Feet are smaller than hands. A matched hold is split: its left half in the left side's colour,
 * its right half in the right side's, and its tag shows both moves in their colours.
 */
function Node({
  node,
  aspectRatio,
  k,
  minFont,
  selected,
  phase,
  fade,
  pal,
}: {
  node: BetaNode;
  aspectRatio: number;
  k: number;
  minFont: number;
  selected: boolean;
  phase: ItemPhase | null;
  /** 1, or fainter outside the section on show. */
  fade: number;
  pal: CanvasPalette;
}) {
  const p = toWorld(node.pos, aspectRatio);
  const color = sideOf(pal, node.limb);
  const foot = isFoot(node.limb);
  const label = String(node.move);
  const glyph = glyphFor(node.hold, node.limb);
  // A matched hold (hands) or a foot swap (feet): both sides of the body use it.
  const matched = node.match !== undefined;
  const leftMove = node.limb[0] === 'L' ? node.move : node.match;
  const rightMove = node.limb[0] === 'R' ? node.move : node.match;
  const glyphSize = foot ? SIZE.footGlyph : SIZE.glyph;
  // Where the tag and the note dot sit around a symbol: its top corners.
  const corner = foot ? { x: 13, y: -12 } : { x: 19, y: -18 };
  return (
    <Group x={p.x} y={p.y} opacity={fade * opacityOf(phase)}>
      {phase === 'active' && (
        <Circle radius={(SIZE.ring + 6) * k} stroke={GLOW} strokeWidth={5 * k} fill="#e8b93a40" shadowColor={GLOW} shadowBlur={14 * k} />
      )}
      {selected && <Circle radius={SIZE.ring * k} stroke={pal.ink} strokeWidth={2.5 * k} dash={[5 * k, 3 * k]} fill={pal.veil} />}
      {glyph ? (
        <>
          <Glyph
            parts={glyph.parts}
            mirror={glyph.mirror}
            size={glyphSize}
            color={color}
            split={matched ? { left: pal.left, right: pal.right } : undefined}
            k={k}
            pal={pal}
          />
          {matched ? (
            <MatchTag
              x={0}
              y={-(glyphSize / 2 + 4) * k}
              h={foot ? 15 : 18}
              k={k}
              minFont={minFont}
              foot={foot}
              left={String(leftMove)}
              right={String(rightMove)}
              pal={pal}
            />
          ) : (
            <NumberTag x={corner.x * k} y={corner.y * k} k={k} minFont={minFont} foot={foot} color={color} label={label} size={foot ? 16 : 22} pal={pal} />
          )}
        </>
      ) : matched ? (
        <MatchTag
          x={0}
          y={0}
          h={foot ? SIZE.foot : SIZE.hand - 2}
          k={k}
          minFont={minFont}
          foot={foot}
          left={String(leftMove)}
          right={String(rightMove)}
          pal={pal}
        />
      ) : (
        <NumberTag x={0} y={0} k={k} minFont={minFont} foot={foot} color={color} label={label} size={foot ? SIZE.foot : SIZE.hand} pal={pal} />
      )}
      {node.note && (
        <Circle
          x={(glyph ? -corner.x : matched ? -SIZE.hand + 2 : foot ? 9 : 13) * k}
          y={(glyph ? corner.y : foot ? -9 : -13) * k}
          radius={4.5 * k}
          fill={NOTE_DOT}
          stroke={pal.ink}
          strokeWidth={1.5 * k}
        />
      )}
    </Group>
  );
}

const fontOf = (label: string, size: number, k: number, minFont: number) =>
  Math.max((label.length > 2 ? 10 : size > 24 ? 14 : size < 18 ? 10 : size < 21 ? 11 : 13) * k, minFont);

/** The move number: a filled circle for a hand, a thick-outlined square for a foot. */
function NumberTag({
  x,
  y,
  k,
  minFont,
  foot,
  color,
  label,
  size,
  pal,
}: {
  x: number;
  y: number;
  k: number;
  minFont: number;
  foot: boolean;
  color: string;
  label: string;
  size: number;
  pal: CanvasPalette;
}) {
  const box = size * k;
  return (
    <Group x={x} y={y}>
      {foot ? (
        <Rect
          x={-box / 2}
          y={-box / 2}
          width={box}
          height={box}
          cornerRadius={2 * k}
          fill={pal.paper}
          stroke={color}
          strokeWidth={(size >= SIZE.foot ? SIZE.footStroke : 2.6) * k}
        />
      ) : (
        <Circle radius={box / 2} fill={color} stroke={pal.ink} strokeWidth={1.5 * k} />
      )}
      <TagText label={label} box={box} fontSize={fontOf(label, size, k, minFont)} fill={foot ? pal.ink : '#ffffff'} />
    </Group>
  );
}

function TagText({ label, box, fontSize, fill, x = -box / 2 }: { label: string; box: number; fontSize: number; fill: string; x?: number }) {
  return (
    <Text
      text={label}
      x={x}
      y={-box / 2}
      width={box}
      height={box}
      align="center"
      verticalAlign="middle"
      fontSize={fontSize}
      fontStyle="bold"
      fontFamily={FONT}
      fill={fill}
    />
  );
}

/**
 * The tag of a matched hold: a pill, left half the left hand's move, right half the right hand's.
 * A foot swap keeps the feet's shape: two outlined squares side by side, each foot's move in its own.
 */
function MatchTag({
  x,
  y,
  h,
  k,
  minFont,
  foot = false,
  left,
  right,
  pal,
}: {
  x: number;
  y: number;
  h: number;
  k: number;
  minFont: number;
  foot?: boolean;
  left: string;
  right: string;
  pal: CanvasPalette;
}) {
  const box = h * k;
  const r = box / 2;
  const fontSize = fontOf(left.length > right.length ? left : right, h, k, minFont);
  if (foot) {
    const stroke = (h >= SIZE.foot ? SIZE.footStroke : 2.6) * k;
    return (
      <Group x={x} y={y}>
        <Rect x={-box} y={-r} width={box} height={box} cornerRadius={2 * k} fill={pal.paper} stroke={pal.left} strokeWidth={stroke} />
        <Rect x={0} y={-r} width={box} height={box} cornerRadius={2 * k} fill={pal.paper} stroke={pal.right} strokeWidth={stroke} />
        <TagText label={left} box={box} x={-box} fontSize={fontSize} fill={pal.ink} />
        <TagText label={right} box={box} x={0} fontSize={fontSize} fill={pal.ink} />
      </Group>
    );
  }
  return (
    <Group x={x} y={y}>
      <Path data={`M0 ${-r} H${-box + r} A${r} ${r} 0 0 0 ${-box + r} ${r} H0 Z`} fill={pal.left} />
      <Path data={`M0 ${-r} H${box - r} A${r} ${r} 0 0 1 ${box - r} ${r} H0 Z`} fill={pal.right} />
      <Rect x={-box} y={-r} width={box * 2} height={box} cornerRadius={r} stroke={pal.ink} strokeWidth={1.5 * k} />
      <Rect x={-0.75 * k} y={-r} width={1.5 * k} height={box} fill={pal.paper} />
      <TagText label={left} box={box} x={-box} fontSize={fontSize} fill="#ffffff" />
      <TagText label={right} box={box} x={0} fontSize={fontSize} fill="#ffffff" />
    </Group>
  );
}

/**
 * A hold symbol (24×24 units) centered on the node, with a paper halo so it reads on a photo.
 * `mirror` flips it left to right; `split` paints its left half and its right half in two colours.
 */
function Glyph({
  parts,
  mirror,
  size,
  color,
  split,
  k,
  pal,
}: {
  parts: GlyphPart[];
  mirror: boolean;
  size: number;
  color: string;
  split?: { left: string; right: string };
  k: number;
  pal: CanvasPalette;
}) {
  const s = (size / 24) * k;
  const half = (size / 2 + 4) * k;
  const symbol = (paint: string) => (
    <Group scaleX={mirror ? -s : s} scaleY={s} x={(mirror ? 12 : -12) * s} y={-12 * s}>
      {parts.map((part, i) =>
        part.kind === 'stroke' ? (
          <Path key={i} data={part.d} stroke={paint} strokeWidth={part.width} lineCap="round" lineJoin="round" />
        ) : part.kind === 'fill' ? (
          <Path key={i} data={part.d} fill={paint} opacity={part.soft ? 0.3 : 1} />
        ) : (
          <Circle key={i} x={part.cx} y={part.cy} radius={part.r} fill={pal.paper} />
        ),
      )}
    </Group>
  );
  return (
    <>
      <Group scaleX={mirror ? -s : s} scaleY={s} x={(mirror ? 12 : -12) * s} y={-12 * s}>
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
      </Group>
      {split ? (
        <>
          <Group clipX={-half} clipY={-half} clipWidth={half} clipHeight={half * 2}>
            {symbol(split.left)}
          </Group>
          <Group clipX={0} clipY={-half} clipWidth={half} clipHeight={half * 2}>
            {symbol(split.right)}
          </Group>
        </>
      ) : (
        symbol(color)
      )}
    </>
  );
}

/**
 * A clip on the wall: a round badge with the marker's symbol (no words on the wall), on a short
 * stem whose tip is the marked spot. A note on the marker adds a yellow dot.
 */
function Pin({
  marker,
  aspectRatio,
  k,
  selected,
  phase,
  fade,
  pal,
}: {
  marker: Marker;
  aspectRatio: number;
  k: number;
  selected: boolean;
  phase: ItemPhase | null;
  /** 1, or fainter outside the section on show. */
  fade: number;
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
    <Group x={p.x} y={p.y} opacity={fade * opacityOf(phase)}>
      {lit && <Circle y={cy} radius={r + 6 * k} stroke={GLOW} strokeWidth={5 * k} fill="#e8b93a40" shadowColor={GLOW} shadowBlur={14 * k} />}
      {selected && !lit && <Circle y={cy} radius={r + 6 * k} stroke={pal.ink} strokeWidth={2.5 * k} dash={[5 * k, 3 * k]} fill={pal.veil} />}
      {/* Stem: a small triangle from the badge to the spot. */}
      <Path
        data={`M${-4.5 * k} ${cy + r * 0.7} L0 0 L${4.5 * k} ${cy + r * 0.7} Z`}
        fill={border}
      />
      <Circle y={cy} radius={r} fill={pal.markerFill[marker.kind]} stroke={border} strokeWidth={(lit ? 3 : 1.6) * k} />
      <Group x={-12 * icon * k} y={cy - 12 * icon * k} scaleX={icon * k} scaleY={icon * k}>
        <Path data={glyph.d} stroke={pal.markerInk[marker.kind]} strokeWidth={glyph.width} lineCap="round" lineJoin="round" />
        {glyph.fill && <Path data={glyph.fill} fill={pal.markerInk[marker.kind]} />}
      </Group>
      {marker.note && marker.kind !== 'note' && (
        <Circle x={r * 0.75} y={cy - r * 0.75} radius={3.6 * k} fill={NOTE_DOT} stroke={pal.ink} strokeWidth={1.2 * k} />
      )}
    </Group>
  );
}
