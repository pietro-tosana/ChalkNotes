import { useImperativeHandle, useState, type Ref } from 'react';
import { Group, Layer, Rect, Text } from 'react-konva';
import type { Side } from '../../../model/extend';
import type { Rect as WorldRect, Size } from '../../../model/geometry';
import { t } from '../../../i18n/it';
import { BLUEPRINT_COLORS } from './BackgroundLayer';
import { PULL_TO_ADD, rubberBand } from './sheetEdges';

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
const ACCENT = '#ffd23f';
const INK = '#0b0d10';

/** Grip pill drawn just outside each extendable edge (screen px). */
const GRIP = { long: 44, short: 6, gap: 10 } as const;
/** Hint pill in the ghost strip (screen px). */
const LABEL = { w: 250, h: 36 } as const;

export interface Stretch {
  side: Side;
  /** Screen px pulled outwards. */
  pull: number;
  /** World thickness of the strip that will be added. */
  strip: number;
  /** World rect visible on screen, to keep the label in view. */
  visible: WorldRect;
}

export interface SheetEdgesHandle {
  show: (s: Stretch) => void;
  hide: () => void;
}

interface Props {
  box: Size;
  scale: number;
  sides: readonly Side[];
  ref?: Ref<SheetEdgesHandle>;
}

/**
 * Sheet-edge affordances: a grip on every edge that can grow, and the rubber-band
 * ghost of the new strip while a finger pulls an edge. Only this small layer
 * re-renders during the pull.
 */
export function SheetEdgesLayer({ box, scale, sides, ref }: Props) {
  const [stretch, setStretch] = useState<Stretch | null>(null);
  useImperativeHandle(ref, () => ({ show: setStretch, hide: () => setStretch(null) }), []);
  const k = 1 / scale;

  return (
    <Layer listening={false}>
      {!stretch && sides.map((side) => <Grip key={side} side={side} box={box} k={k} />)}
      {stretch && <Ghost stretch={stretch} box={box} k={k} />}
    </Layer>
  );
}

function Grip({ side, box, k }: { side: Side; box: Size; k: number }) {
  const vertical = side === 'top' || side === 'bottom';
  const w = (vertical ? GRIP.long : GRIP.short) * k;
  const h = (vertical ? GRIP.short : GRIP.long) * k;
  const gap = GRIP.gap * k;
  const x = vertical ? box.width / 2 - w / 2 : side === 'left' ? -gap - w : box.width + gap;
  const y = vertical ? (side === 'top' ? -gap - h : box.height + gap) : box.height / 2 - h / 2;
  return <Rect x={x} y={y} width={w} height={h} cornerRadius={3 * k} fill={BLUEPRINT_COLORS.frame} opacity={0.8} />;
}

function Ghost({ stretch, box, k }: { stretch: Stretch; box: Size; k: number }) {
  const { side, pull, strip, visible } = stretch;
  const len = rubberBand(pull, strip / k) * k;
  const armed = pull >= PULL_TO_ADD;
  const vertical = side === 'top' || side === 'bottom';
  const rect = (d: number) =>
    vertical
      ? { x: 0, y: side === 'top' ? -d : box.height, width: box.width, height: d }
      : { x: side === 'left' ? -d : box.width, y: 0, width: d, height: box.height };
  const target = rect(strip);
  const ghost = rect(len);

  // Label: centred on the ghost, kept inside the visible part of the screen.
  const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));
  const margin = (LABEL.w / 2 + 8) * k;
  const cx = clamp(ghost.x + ghost.width / 2, Math.max(ghost.x, visible.x) + margin, Math.min(ghost.x + ghost.width, visible.x + visible.width) - margin);
  const cy = clamp(ghost.y + ghost.height / 2, Math.max(ghost.y, visible.y) + (LABEL.h / 2) * k, Math.min(ghost.y + ghost.height, visible.y + visible.height) - (LABEL.h / 2) * k);
  const arrow = { top: '↑', bottom: '↓', left: '←', right: '→' }[side];

  return (
    <Group>
      <Rect {...target} stroke={BLUEPRINT_COLORS.frame} strokeWidth={1.5} strokeScaleEnabled={false} dash={[6 * k, 6 * k]} opacity={0.6} />
      <Rect
        {...ghost}
        fill={BLUEPRINT_COLORS.paper}
        opacity={armed ? 0.95 : 0.75}
        stroke={armed ? ACCENT : BLUEPRINT_COLORS.frame}
        strokeWidth={2}
        strokeScaleEnabled={false}
      />
      {len > 24 * k && (
        <Group x={cx - (LABEL.w / 2) * k} y={cy - (LABEL.h / 2) * k}>
          <Rect width={LABEL.w * k} height={LABEL.h * k} cornerRadius={8 * k} fill={armed ? ACCENT : '#161a20'} />
          <Text
            text={`${arrow} ${armed ? t.bg.releaseToAdd : t.bg.pullToAdd}`}
            width={LABEL.w * k}
            height={LABEL.h * k}
            align="center"
            verticalAlign="middle"
            fontSize={15 * k}
            fontStyle="bold"
            fontFamily={FONT}
            fill={armed ? INK : '#f4f6f8'}
          />
        </Group>
      )}
    </Group>
  );
}
