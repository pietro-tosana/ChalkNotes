// SPDX-License-Identifier: AGPL-3.0-only
import { useImperativeHandle, useState, type Ref } from 'react';
import { Group, Layer, Rect, Text } from 'react-konva';
import type { Side } from '../../../model/extend';
import type { Rect as WorldRect, Size } from '../../../model/geometry';
import { t } from '../../../i18n';
import { canvasPalette } from './palette';
import { PULL_TO_ADD, rubberBand } from './sheetEdges';

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
const ACCENT = '#2f5d46';
const DANGER = '#d1242f';
const INK = '#1f2a3c';

/** Grip pill drawn just outside each extendable edge (screen px). */
const GRIP = { long: 44, short: 6, gap: 10 } as const;
/** Hint pill in the ghost strip (screen px). */
const LABEL = { w: 250, h: 36 } as const;

export interface Stretch {
  side: Side;
  /** Screen px pulled outwards. */
  pull: number;
  /** World thickness of the strip that will be added (or taken away). */
  strip: number;
  /** Pushed inwards: the strip inside the edge will be taken away. */
  inward?: boolean;
  /** Inwards, but something is drawn on the strip: it stays. */
  blocked?: boolean;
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
 * Sheet-edge affordances: a grip on every edge that can grow or shrink, and the rubber-band
 * ghost of the new strip while a finger pulls an edge (or of the strip that goes, while it
 * pushes one inwards). Only this small layer re-renders during the pull.
 */
export function SheetEdgesLayer({ box, scale, sides, ref }: Props) {
  const [stretch, setStretch] = useState<Stretch | null>(null);
  useImperativeHandle(ref, () => ({ show: setStretch, hide: () => setStretch(null) }), []);
  const k = 1 / scale;

  return (
    <Layer listening={false}>
      {!stretch && sides.map((side) => <Grip key={side} side={side} box={box} k={k} />)}
      {stretch && !stretch.inward && <Ghost stretch={stretch} box={box} k={k} />}
      {stretch?.inward && <Cut stretch={stretch} box={box} k={k} />}
    </Layer>
  );
}

function Grip({ side, box, k }: { side: Side; box: Size; k: number }) {
  const pal = canvasPalette();
  const vertical = side === 'top' || side === 'bottom';
  const w = (vertical ? GRIP.long : GRIP.short) * k;
  const h = (vertical ? GRIP.short : GRIP.long) * k;
  const gap = GRIP.gap * k;
  const x = vertical ? box.width / 2 - w / 2 : side === 'left' ? -gap - w : box.width + gap;
  const y = vertical ? (side === 'top' ? -gap - h : box.height + gap) : box.height / 2 - h / 2;
  return <Rect x={x} y={y} width={w} height={h} cornerRadius={3 * k} fill={pal.frame} opacity={0.8} />;
}

function Ghost({ stretch, box, k }: { stretch: Stretch; box: Size; k: number }) {
  const pal = canvasPalette();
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

  const arrow = { top: '↑', bottom: '↓', left: '←', right: '→' }[side];

  return (
    <Group>
      <Rect {...target} stroke={pal.frame} strokeWidth={1.5} strokeScaleEnabled={false} dash={[6 * k, 6 * k]} opacity={0.6} />
      <Rect
        {...ghost}
        fill={pal.paper}
        opacity={armed ? 0.95 : 0.75}
        stroke={armed ? ACCENT : pal.frame}
        strokeWidth={2}
        strokeScaleEnabled={false}
      />
      {len > 24 * k && (
        <Label area={ghost} visible={visible} k={k} fill={armed ? ACCENT : INK} text={`${arrow} ${armed ? t.bg.releaseToAdd : t.bg.pullToAdd}`} />
      )}
    </Group>
  );
}

/**
 * Pushing an edge inwards: the strip that will go is outlined, and the part already pushed
 * is veiled. A strip with something drawn on it turns red and is never taken away.
 */
function Cut({ stretch, box, k }: { stretch: Stretch; box: Size; k: number }) {
  const pal = canvasPalette();
  const { side, pull, strip, visible, blocked } = stretch;
  const len = rubberBand(pull, strip / k) * k;
  const armed = !blocked && pull >= PULL_TO_ADD;
  const rect = (d: number) => {
    switch (side) {
      case 'top':
        return { x: 0, y: 0, width: box.width, height: d };
      case 'bottom':
        return { x: 0, y: box.height - d, width: box.width, height: d };
      case 'left':
        return { x: 0, y: 0, width: d, height: box.height };
      case 'right':
        return { x: box.width - d, y: 0, width: d, height: box.height };
    }
  };
  const target = rect(strip);
  const pushed = rect(len);
  const arrow = { top: '↓', bottom: '↑', left: '→', right: '←' }[side];
  const color = blocked ? DANGER : armed ? ACCENT : pal.frame;
  const text = blocked ? t.bg.stripInUse : `${arrow} ${armed ? t.bg.releaseToRemove : t.bg.pushToRemove}`;

  return (
    <Group>
      <Rect {...target} stroke={color} strokeWidth={2} strokeScaleEnabled={false} dash={[6 * k, 6 * k]} fill={blocked ? '#d1242f14' : undefined} />
      <Rect {...pushed} fill={blocked ? DANGER : INK} opacity={armed ? 0.35 : 0.22} />
      {len > 24 * k && <Label area={target} visible={visible} k={k} fill={blocked ? DANGER : armed ? ACCENT : INK} text={text} />}
    </Group>
  );
}

/** Hint pill centred on `area`, kept inside the visible part of the screen. */
function Label({ area, visible, k, fill, text }: { area: WorldRect; visible: WorldRect; k: number; fill: string; text: string }) {
  const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));
  const margin = (LABEL.w / 2 + 8) * k;
  const cx = clamp(area.x + area.width / 2, Math.max(area.x, visible.x) + margin, Math.min(area.x + area.width, visible.x + visible.width) - margin);
  const cy = clamp(
    area.y + area.height / 2,
    Math.max(area.y, visible.y) + (LABEL.h / 2) * k,
    Math.min(area.y + area.height, visible.y + visible.height) - (LABEL.h / 2) * k,
  );
  return (
    <Group x={cx - (LABEL.w / 2) * k} y={cy - (LABEL.h / 2) * k}>
      <Rect width={LABEL.w * k} height={LABEL.h * k} cornerRadius={8 * k} fill={fill} />
      <Text
        text={text}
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
  );
}
