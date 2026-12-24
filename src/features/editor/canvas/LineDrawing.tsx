// SPDX-License-Identifier: AGPL-3.0-only
import { Fragment } from 'react';
import { Circle, Group, Line, Path } from 'react-konva';
import type { ItemPhase, PlaybackFrame } from '../../../model/playback';
import { onLine } from '../../../model/section';
import type { ID } from '../../../model/types';
import { HIGH_POINT_GLYPH, MARKER_GLYPHS } from '../../../ui/markerGlyphs';
import { LINE, type LineItem, type LineLayout } from './lineLayout';
import { GLOW, NOTE_DOT, type CanvasPalette } from './palette';

/** Dark edge of a clip's white cross, by day and by night. */
const CROSS_EDGE = '#1f2a3c';

/** Played and coming markers are paler, but still readable: the line is the plan of the route. */
const PHASE_OPACITY: Record<ItemPhase, number> = { done: 0.55, active: 1, future: 0.35 };

interface Props {
  layout: LineLayout;
  pal: CanvasPalette;
  selectedId?: ID;
  frame?: PlaybackFrame | null;
  /** Items of the section on show: the others fade. */
  lit?: ReadonlySet<ID> | null;
  /** Heights (px) of the section on show. */
  band?: { top: number; bottom: number } | null;
}

/**
 * The route as one vertical line (screen px, LINE.width wide): the ground, a dot for every hand
 * move, a white cross for every clip and the other markers as badges, each with a tick at its
 * height on the wall. Used beside the wall in the editor and in the shared image.
 */
export function LineDrawing({ layout, pal, selectedId, frame, lit, band }: Props) {
  const { top, bottom, items, stops } = layout;
  const x = LINE.x;
  return (
    <>
      {band && <Line points={[x, band.top, x, band.bottom]} stroke={GLOW} strokeWidth={20} lineCap="round" opacity={0.55} />}
      <Line points={[x, top, x, bottom]} stroke={pal.ink} strokeWidth={3} lineCap="round" />
      <Line points={[x - 9, bottom, x + 9, bottom]} stroke={pal.ink} strokeWidth={3} lineCap="round" />
      {stops.map((y, i) => (
        <Circle key={i} x={x} y={y} radius={3.2} fill={pal.paper} stroke={pal.ink} strokeWidth={1.6} />
      ))}
      {items.map((item) => {
        const phase = frame ? (frame.phase.get(item.marker.id) ?? 'done') : null;
        const faded = lit && !lit.has(item.marker.id) ? 0.35 : 1;
        const opacity = item.opacity * faded * (phase ? PHASE_OPACITY[phase] : 1);
        return (
          <Fragment key={item.marker.id}>
            {/* The line does not show through a pale badge. */}
            {onLine(item.marker) && opacity < 1 && <Circle x={x} y={item.y} radius={item.r} fill={pal.panel} />}
            <Group opacity={opacity}>
              {onLine(item.marker) ? (
                <Badge item={item} pal={pal} on={item.marker.id === selectedId || phase === 'active'} />
              ) : (
                <Cross item={item} on={item.marker.id === selectedId || phase === 'active'} />
              )}
            </Group>
          </Fragment>
        );
      })}
    </>
  );
}

function Badge({ item, pal, on }: { item: LineItem; pal: CanvasPalette; on: boolean }) {
  const { marker, at, y, r, high } = item;
  const x = LINE.x;
  const glyph = high ? HIGH_POINT_GLYPH : MARKER_GLYPHS[marker.kind];
  const s = (r * 1.25) / 24; // the 24-unit symbol, a bit wider than the radius
  const ink = pal.markerInk[marker.kind];
  return (
    <>
      <Line points={[x + r, y, LINE.width - 5, at, LINE.width, at]} stroke={pal.ink} strokeWidth={1.75} lineJoin="round" />
      {on && <Circle x={x} y={y} radius={r + 2.5} stroke={GLOW} strokeWidth={4} />}
      <Circle x={x} y={y} radius={r} fill={pal.markerFill[marker.kind]} stroke={pal.ink} strokeWidth={marker.kind === 'crux' ? 2.25 : 1.6} />
      <Group x={x - 12 * s} y={y - 12 * s} scaleX={s} scaleY={s}>
        <Path data={glyph.d} stroke={ink} strokeWidth={glyph.width} lineCap="round" lineJoin="round" />
        {glyph.fill && <Path data={glyph.fill} fill={ink} />}
      </Group>
      {marker.note && marker.kind !== 'note' && (
        <Circle x={x + r * 0.75} y={y - r * 0.75} radius={3.6} fill={NOTE_DOT} stroke={pal.ink} strokeWidth={1.2} />
      )}
    </>
  );
}

/** A clip: a white cross with a dark edge, so it reads on the light column too. */
function Cross({ item, on }: { item: LineItem; on: boolean }) {
  const d = LINE.cross;
  const arms = `M${-d} ${-d} L${d} ${d} M${d} ${-d} L${-d} ${d}`;
  return (
    <Group x={LINE.x} y={item.y}>
      {on && <Circle radius={d + 6} stroke={GLOW} strokeWidth={4} />}
      <Path data={arms} stroke={CROSS_EDGE} strokeWidth={6.5} lineCap="round" />
      <Path data={arms} stroke="#ffffff" strokeWidth={3} lineCap="round" />
    </Group>
  );
}
