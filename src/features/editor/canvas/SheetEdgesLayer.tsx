import { useImperativeHandle, useState, type Ref } from 'react';
import { Group, Layer, Rect, Text } from 'react-konva';
import type { Side } from '../../../model/extend';
import type { Rect as WorldRect, Size } from '../../../model/geometry';
import { t } from '../../../i18n';
import { blueprintColors, type BlueprintColors } from './BackgroundLayer';
import { PULL_TO_ADD, rubberBand } from './sheetEdges';

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
const ACCENT = '#2f5d46';
const INK = '#1f2a3c';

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
  /** Night sheet (dark mode). */
  dark?: boolean;
  ref?: Ref<SheetEdgesHandle>;
}

/**
 * Sheet-edge affordances: a grip on every edge that can grow, and the rubber-band
 * ghost of the new strip while a finger pulls an edge. Only this small layer
 * re-renders during the pull.
 */
export function SheetEdgesLayer({ box, scale, sides, dark, ref }: Props) {
  const colors = blueprintColors(dark);
  const [stretch, setStretch] = useState<Stretch | null>(null);
  useImperativeHandle(ref, () => ({ show: setStretch, hide: () => setStretch(null) }), []);
  const k = 1 / scale;

  return (
    <Layer listening={false}>
      {!stretch && sides.map((side) => <Grip key={side} side={side} box={box} k={k} colors={colors} />)}
      {stretch && <Ghost stretch={stretch} box={box} k={k} colors={colors} />}
    </Layer>
  );
}

function Grip({ side, box, k, colors }: { side: Side; box: Size; k: number; colors: BlueprintColors }) {
  const vertical = side === 'top' || side === 'bottom';
  const w = (vertical ? GRIP.long : GRIP.short) * k;
  const h = (vertical ? GRIP.short : GRIP.long) * k;
  const gap = GRIP.gap * k;
  const x = vertical ? box.width / 2 - w / 2 : side === 'left' ? -gap - w : box.width + gap;
  const y = vertical ? (side === 'top' ? -gap - h : box.height + gap) : box.height / 2 - h / 2;
  return <Rect x={x} y={y} width={w} height={h} cornerRadius={3 * k} fill={colors.frame} opacity={0.8} />;
}

function Ghost({ stretch, box, k, colors }: { stretch: Stretch; box: Size; k: number; colors: BlueprintColors }) {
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
      <Rect {...target} stroke={colors.frame} strokeWidth={1.5} strokeScaleEnabled={false} dash={[6 * k, 6 * k]} opacity={0.6} />
      <Rect
        {...ghost}
        fill={colors.paper}
        opacity={armed ? 0.95 : 0.75}
        stroke={armed ? ACCENT : colors.frame}
        strokeWidth={2}
        strokeScaleEnabled={false}
      />
      {len > 24 * k && (
        <Group x={cx - (LABEL.w / 2) * k} y={cy - (LABEL.h / 2) * k}>
          <Rect width={LABEL.w * k} height={LABEL.h * k} cornerRadius={8 * k} fill={armed ? ACCENT : INK} />
          <Text
            text={`${arrow} ${armed ? t.bg.releaseToAdd : t.bg.pullToAdd}`}
            width={LABEL.w * k}
            height={LABEL.h * k}
            align="center"
            verticalAlign="middle"
            fontSize={15 * k}
            fontStyle="bold"
            fontFamily={FONT}
            fill="#fdfaf2"
          />
        </Group>
      )}
    </Group>
  );
}
