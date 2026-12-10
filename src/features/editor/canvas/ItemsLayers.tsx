import { Arrow, Circle, Group, Label, Layer, Rect, Tag, Text } from 'react-konva';
import { isFoot } from '../../../model/edit';
import { toWorld } from '../../../model/geometry';
import { limbPaths } from '../../../model/sequence';
import type { Beta, BetaNode, Limb, Marker } from '../../../model/types';
import { t } from '../../../i18n/it';
import type { Selection } from '../../../store/uiStore';
import { BADGE_MIN_FACTOR, LIMB_COLOR, MARKER_COLOR, nodeFactor, SIZE, trimSegment } from './items';

interface Props {
  beta: Beta;
  aspectRatio: number;
  /** Current zoom: sizes are divided by it so items keep their on-screen size. */
  scale: number;
  selection: Selection | null;
}

const INK = '#0b0d10';
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';

/** One Konva layer per document layer, in the beta's z-order. Hidden layers are not drawn. */
export function ItemsLayers({ beta, aspectRatio, scale, selection }: Props) {
  const k = 1 / scale;
  // Movement items shrink when zoomed out so they do not overlap; markers stay readable.
  const factor = nodeFactor(scale);
  const nk = k * factor;
  return (
    <>
      {beta.layers.map((layer) => {
        if (!layer.visible) return null;
        return (
          <Layer key={layer.kind} opacity={layer.opacity} listening={false}>
            {layer.kind === 'movement' ? (
              <>
                <Arrows beta={beta} aspectRatio={aspectRatio} k={nk} />
                {beta.nodes.map((n) => (
                  <Node
                    key={n.id}
                    node={n}
                    aspectRatio={aspectRatio}
                    k={nk}
                    badge={factor >= BADGE_MIN_FACTOR}
                    selected={selection?.id === n.id}
                  />
                ))}
              </>
            ) : (
              beta.markers
                .filter((m) => m.layer === layer.kind)
                .map((m) => (
                  <Pin key={m.id} marker={m} aspectRatio={aspectRatio} k={k} selected={selection?.id === m.id} />
                ))
            )}
          </Layer>
        );
      })}
    </>
  );
}

/** Per-limb arrows in move order (derived, never stored). Feet are dashed. */
function Arrows({ beta, aspectRatio, k }: { beta: Beta; aspectRatio: number; k: number }) {
  const paths = limbPaths(beta);
  return (
    <>
      {(Object.keys(paths) as Limb[]).flatMap((limb) =>
        paths[limb].slice(1).map((to, i) => {
          const from = paths[limb][i]!;
          const seg = trimSegment(toWorld(from.pos, aspectRatio), toWorld(to.pos, aspectRatio), SIZE.ring * k);
          if (!seg) return null;
          return (
            <Arrow
              key={`${from.id}-${to.id}`}
              points={[seg[0].x, seg[0].y, seg[1].x, seg[1].y]}
              stroke={LIMB_COLOR[limb]}
              fill={LIMB_COLOR[limb]}
              strokeWidth={3 * k}
              pointerLength={10 * k}
              pointerWidth={10 * k}
              dash={isFoot(limb) ? [8 * k, 6 * k] : undefined}
              shadowColor={INK}
              shadowBlur={3 * k}
              shadowOpacity={0.8}
            />
          );
        }),
      )}
    </>
  );
}

/** Hands: filled circle. Feet: thick-outlined square. Color = side. */
function Node({
  node,
  aspectRatio,
  k,
  badge,
  selected,
}: {
  node: BetaNode;
  aspectRatio: number;
  k: number;
  badge: boolean;
  selected: boolean;
}) {
  const p = toWorld(node.pos, aspectRatio);
  const color = LIMB_COLOR[node.limb];
  const foot = isFoot(node.limb);
  const label = String(node.move);
  const fontSize = (label.length > 2 ? 11 : 14) * k;
  const box = SIZE.foot * k;
  return (
    <Group x={p.x} y={p.y}>
      {selected && <Circle radius={SIZE.ring * k} stroke="#ffffff" strokeWidth={3 * k} fill="#ffffff33" />}
      {foot ? (
        <Rect
          x={-box / 2}
          y={-box / 2}
          width={box}
          height={box}
          cornerRadius={3 * k}
          fill={INK}
          stroke={color}
          strokeWidth={SIZE.footStroke * k}
        />
      ) : (
        <Circle radius={SIZE.handR * k} fill={color} stroke={INK} strokeWidth={2 * k} />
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
        fill="#ffffff"
      />
      {node.note && <Circle x={13 * k} y={-13 * k} radius={4.5 * k} fill="#ffd23f" stroke={INK} strokeWidth={1.5 * k} />}
      {badge && node.hold !== 'generic' && (
        <Label x={(SIZE.handR + 5) * k} y={-9 * k}>
          <Tag fill={INK} opacity={0.85} cornerRadius={4 * k} />
          <Text
            text={t.hold[node.hold]}
            fontSize={11 * k}
            fontFamily={FONT}
            fontStyle="bold"
            fill="#ffffff"
            padding={3 * k}
          />
        </Label>
      )}
    </Group>
  );
}

/** Tactical and crux markers: a colored pin pointing at the spot. */
function Pin({ marker, aspectRatio, k, selected }: { marker: Marker; aspectRatio: number; k: number; selected: boolean }) {
  const p = toWorld(marker.pos, aspectRatio);
  const text = `${t.marker[marker.kind]}${marker.note ? ' ✎' : ''}`;
  return (
    <Label x={p.x} y={p.y}>
      <Tag
        fill={MARKER_COLOR[marker.kind]}
        pointerDirection="down"
        pointerWidth={10 * k}
        pointerHeight={8 * k}
        cornerRadius={6 * k}
        stroke={selected ? '#ffffff' : INK}
        strokeWidth={(selected ? 3 : 1.5) * k}
      />
      <Text text={text} fontSize={13 * k} fontStyle="bold" fontFamily={FONT} fill={INK} padding={6 * k} />
    </Label>
  );
}
