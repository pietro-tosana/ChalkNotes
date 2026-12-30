// SPDX-License-Identifier: AGPL-3.0-only
import { useImperativeHandle, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type Ref } from 'react';
import { Circle, Layer, Line, Stage } from 'react-konva';
import { t } from '../../../i18n';
import { activeBeta, addMarker, isEditable, layerOfMarker, settleMarker, updateMarker } from '../../../model/edit';
import { boxSize, toWorld, WORLD_WIDTH, type Viewport } from '../../../model/geometry';
import { newId } from '../../../model/id';
import { playbackSteps, stepIndexOf, type PlaybackFrame } from '../../../model/playback';
import { lineStops, onLine, sectionNear, type Section } from '../../../model/section';
import { movesOf } from '../../../model/sequence';
import type { Beta, Marker, Project } from '../../../model/types';
import { beginBatch, cancelBatch, endBatch, useDocument } from '../../../store/documentStore';
import { useUi } from '../../../store/uiStore';
import { DEFAULT_TAP_SLOP } from '../gestures/gestureMachine';
import { SIZE } from './items';
import { LineDrawing } from './LineDrawing';
import { LINE, lineHit, lineLayout } from './lineLayout';
import { GLOW, type CanvasPalette } from './palette';

export interface RouteLineHandle {
  /** Follows the wall while a gesture moves it (the store only gets the view at the end). */
  follow: (v: Viewport) => void;
}

interface Props {
  project: Project;
  viewport: Viewport;
  height: number;
  pal: CanvasPalette;
  frame: PlaybackFrame | null;
  section: Section | null;
  /** The finger left the line: bring the section into view. */
  onSettle: () => void;
  ref?: Ref<RouteLineHandle>;
}

type Press =
  | { kind: 'press' | 'scrub'; id: number; startY: number }
  | { kind: 'drag'; id: number; startY: number; marker: Marker; moved: boolean };

/**
 * The route line, in a column left of the wall: it stays there at any zoom and moves up and down
 * with the wall. A tap selects a marker; sliding a finger along it lights up one section of the
 * sequence at a time (in playback, it goes through the steps). The selected marker is dragged up
 * and down. Its gestures are its own: they never pan or zoom the wall.
 */
export function RouteLine({ project, viewport, height, pal, frame, section, onSettle, ref }: Props) {
  const [live, setLive] = useState<{ from: Viewport; v: Viewport } | null>(null);
  useImperativeHandle(ref, () => ({ follow: (v) => setLive({ from: useUi.getState().viewport ?? v, v }) }), []);
  // A live view only counts until the store gets a new one.
  const v = live && live.from === viewport ? live.v : viewport;
  const selection = useUi((s) => s.selection);
  const beta = activeBeta(project);
  const wall = boxSize(project.background.aspectRatio).height * v.scale;
  const layout = useMemo(() => lineLayout(beta, v.y, v.y + wall, height), [beta, v.y, wall, height]);
  const press = useRef<Press | null>(null);

  const heightAt = (y: number) => Math.min(1, Math.max(0, (y - v.y) / wall));

  /** Lights up the section under the finger; in playback it goes to that move instead. */
  const scrubTo = (y: number) => {
    const ui = useUi.getState();
    if (ui.diary) return;
    if (ui.playback) {
      const steps = playbackSteps(beta);
      const index = nearestStep(beta, steps, heightAt(y), ui.playback.index);
      if (index >= 0) ui.setPlayback({ index, playing: false });
      return;
    }
    const next = sectionNear(beta, heightAt(y), ui.section ?? 0);
    if (next !== null && next !== ui.section) ui.setSection(next);
  };

  const onTap = (y: number) => {
    const ui = useUi.getState();
    if (ui.diary) return;
    if (ui.fullscreen) return ui.setFullscreen(false);
    const hit = lineHit(layout.items, y);
    if (ui.playback) {
      const index = hit ? stepIndexOf(playbackSteps(beta), hit.marker.id) : -1;
      if (index >= 0) ui.setPlayback({ index, playing: false });
      else scrubTo(y);
      return;
    }
    if (hit) return ui.select({ type: 'marker', id: hit.marker.id });
    const tool = ui.tool;
    if (tool?.type === 'marker' && tool.kind !== 'clip' && isEditable(beta, layerOfMarker(tool.kind)) && y >= v.y && y <= v.y + wall) {
      const id = newId();
      const { kind } = tool;
      useDocument.getState().edit((p) => addMarker(p, kind, { x: 0.5, y: heightAt(y) }, id));
      return ui.select({ type: 'marker', id });
    }
    scrubTo(y);
    onSettle();
  };

  const local = (e: PointerEvent<HTMLDivElement>) => e.clientY - e.currentTarget.getBoundingClientRect().top;

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (press.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const y = local(e);
    const ui = useUi.getState();
    // Only the selected marker is dragged, like on the wall.
    const grabbed = layout.items.find(
      (it) => it.marker.id === ui.selection?.id && onLine(it.marker) && Math.abs(it.y - y) <= SIZE.hit / 2,
    );
    if (grabbed && !ui.playback && !ui.diary && !ui.viewing && isEditable(beta, grabbed.marker.layer)) {
      press.current = { kind: 'drag', id: e.pointerId, startY: y, marker: grabbed.marker, moved: false };
    } else {
      press.current = { kind: 'press', id: e.pointerId, startY: y };
    }
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    const y = local(e);
    const far = Math.abs(y - p.startY) > DEFAULT_TAP_SLOP;
    if (p.kind === 'drag') {
      if (!p.moved) {
        if (!far) return;
        p.moved = true;
        beginBatch();
      }
      const { id, pos } = p.marker;
      const to = Math.min(1, Math.max(0, pos.y + (y - p.startY) / wall));
      useDocument.getState().edit((doc) => updateMarker(doc, id, { pos: { x: pos.x, y: to } }));
      return;
    }
    if (p.kind === 'press' && !far) return;
    p.kind = 'scrub';
    scrubTo(y);
  };

  const end = (e: PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const p = press.current;
    if (!p || p.id !== e.pointerId) return;
    press.current = null;
    if (p.kind === 'drag' && p.moved) {
      if (cancelled) return cancelBatch();
      const { id, pos } = p.marker;
      useDocument.getState().edit((doc) => settleMarker(doc, id, pos));
      return endBatch();
    }
    if (p.kind === 'scrub') return onSettle();
    if (!cancelled) onTap(local(e));
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const by = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
    const ui = useUi.getState();
    if (!by || ui.playback || ui.diary) return;
    e.preventDefault();
    const first = sectionNear(beta, 1);
    if (first === null) return;
    ui.setSection(section ? Math.min(section.count - 1, Math.max(0, section.index + by)) : first);
    onSettle();
  };

  return (
    <div
      data-testid="route-line"
      data-tour="editor-line"
      data-items={layout.items.length}
      role="slider"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={t.section.line}
      aria-valuemin={1}
      aria-valuemax={section?.count ?? 1}
      aria-valuenow={(section?.index ?? 0) + 1}
      aria-valuetext={section ? t.section.moves(section.from, section.to) : t.section.none}
      className="absolute inset-y-0 touch-none overflow-hidden border-r border-line bg-panel select-none"
      style={{ width: LINE.width, left: -LINE.width }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => end(e, false)}
      onPointerCancel={(e) => end(e, true)}
      onKeyDown={onKeyDown}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Stage width={LINE.width} height={height} listening={false}>
        <Layer>
          <LineDrawing
            layout={layout}
            pal={pal}
            selectedId={selection?.id}
            frame={frame}
            lit={section?.ids}
            band={section && { top: v.y + section.top * wall, bottom: v.y + section.bottom * wall }}
          />
        </Layer>
      </Stage>
    </div>
  );
}

/** The move whose hold is nearest to height `y`; at the same height, the nearest to the current step. */
function nearestStep(beta: Beta, steps: ReturnType<typeof playbackSteps>, y: number, current: number): number {
  const stops = lineStops(beta);
  let best = -1;
  let bestD = Infinity;
  steps.forEach((s, i) => {
    const holds = s.kind === 'move' ? stops.filter((h) => h.move === s.move) : [];
    if (!holds.length) return;
    const d = Math.min(...holds.map((h) => Math.abs(h.node.pos.y - y)));
    if (d < bestD - 1e-3 || (d < bestD + 1e-3 && Math.abs(i - current) < Math.abs(best - current))) {
      best = i;
      bestD = Math.min(d, bestD);
    }
  });
  return best;
}

/**
 * On the wall, what the selected marker of the line refers to: a dashed line at its height, coming
 * from the column, and a ring around the holds of its move.
 */
export function HeightGuide({ beta, marker, aspectRatio, scale, pal }: { beta: Beta; marker: Marker; aspectRatio: number; scale: number; pal: CanvasPalette }) {
  const k = 1 / scale;
  const y = toWorld(marker.pos, aspectRatio).y;
  const move = marker.layer === 'tactics' ? marker.afterMove : marker.move;
  const holds = move === undefined || !beta.layers.find((l) => l.kind === 'movement')?.visible ? [] : beta.nodes.filter((n) => movesOf(n).includes(move));
  return (
    <Layer listening={false}>
      {holds.map((n) => {
        const p = toWorld(n.pos, aspectRatio);
        return <Circle key={n.id} x={p.x} y={p.y} radius={SIZE.ring * k} stroke={GLOW} strokeWidth={4 * k} fill={`${GLOW}40`} />;
      })}
      <Line points={[-WORLD_WIDTH * 2, y, WORLD_WIDTH, y]} stroke={pal.ink} strokeWidth={1.5 * k} dash={[5 * k, 4 * k]} />
    </Layer>
  );
}
