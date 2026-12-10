import type Konva from 'konva';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type WheelEvent } from 'react';
import { Stage } from 'react-konva';
import { uiState } from '../../../db/uiState';
import {
  activeBeta,
  addMarker,
  addNode,
  isEditable,
  layerOfMarker,
  updateMarker,
  updateNode,
} from '../../../model/edit';
import {
  boxSize,
  fitViewport,
  insideBox,
  scaleLimits,
  screenToWorld,
  toNormalized,
  toWorld,
  zoomAt,
  type Point,
  type Size,
  type Viewport,
} from '../../../model/geometry';
import { newId } from '../../../model/id';
import type { NPoint, Project } from '../../../model/types';
import { beginBatch, cancelBatch, endBatch, useDocument } from '../../../store/documentStore';
import { useUi } from '../../../store/uiStore';
import { DEFAULT_TAP_SLOP, idle, step, type GestureEvent, type GestureState } from '../gestures/gestureMachine';
import { BackgroundLayer } from './BackgroundLayer';
import { hitTest } from './items';
import { ItemsLayers } from './ItemsLayers';

/**
 * The canvas: a projection of the document. Gestures go through the pure gesture
 * machine; while they run the stage transform is written directly (no React
 * render), and the result is committed to the UI store once at the end.
 */
export function EditorCanvas({ project }: { project: Project }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const [size, setSize] = useState<Size | null>(null);
  const viewport = useUi((s) => s.viewport);
  const setViewport = useUi((s) => s.setViewport);
  const fitRequest = useUi((s) => s.fitRequest);
  const selection = useUi((s) => s.selection);
  const beta = activeBeta(project);
  const background = project.background;
  const box = useMemo(() => boxSize(background.aspectRatio), [background.aspectRatio]);

  useLayoutEffect(() => {
    const el = containerRef.current!;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setSize((s) => (s && s.width === r.width && s.height === r.height ? s : { width: r.width, height: r.height }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Initial view: the last one used on this project, or "fit".
  const initialised = useRef(false);
  useEffect(() => {
    if (!size || initialised.current) return;
    initialised.current = true;
    let cancelled = false;
    void uiState.getViewport(project.id).then((saved) => {
      if (!cancelled) setViewport(saved ?? fitViewport(size, box));
    });
    return () => {
      cancelled = true;
      initialised.current = false;
    };
    // Only on first measure; later changes are handled below.
  }, [size !== null, project.id]);

  // Refit when the box shape changes (a photo with another ratio) or on request.
  const lastRatio = useRef(background.aspectRatio);
  const lastFit = useRef(fitRequest);
  useEffect(() => {
    if (!size) return;
    if (lastRatio.current !== background.aspectRatio || lastFit.current !== fitRequest) {
      lastRatio.current = background.aspectRatio;
      lastFit.current = fitRequest;
      setViewport(fitViewport(size, box));
    }
  }, [background.aspectRatio, fitRequest, size, box, setViewport]);

  // Persist the committed view (debounced), so reopening the project lands in the same place.
  useEffect(() => {
    if (!viewport) return;
    const t = setTimeout(() => void uiState.setViewport(project.id, viewport), 300);
    return () => clearTimeout(t);
  }, [viewport, project.id]);

  const limits = useMemo(() => (size ? scaleLimits(size, box) : { min: 0.01, max: 100 }), [size, box]);

  const gesture = useRef<GestureState>(idle);
  /** Item being dragged and where it started (to put it back on cancel). */
  const dragging = useRef<{ type: 'node' | 'marker'; id: string; from: NPoint } | null>(null);
  const applyTransform = (v: Viewport) => {
    const stage = stageRef.current;
    if (!stage) return;
    stage.position({ x: v.x, y: v.y });
    stage.scale({ x: v.scale, y: v.scale });
    stage.batchDraw();
  };

  const feed = useCallback(
    (e: GestureEvent) => {
      const current = useUi.getState().viewport;
      if (!current) return;
      const r = step(gesture.current, e, current, { tapSlop: DEFAULT_TAP_SLOP, limits });
      gesture.current = r.state;
      for (const fx of r.effects) {
        switch (fx.type) {
          case 'transform':
            applyTransform(fx.viewport);
            break;
          case 'commit':
            setViewport(fx.viewport);
            break;
          case 'tap':
            onTap(screenToWorld(fx.p, current), current.scale);
            break;
          case 'drag':
            onDrag(fx.target, fx.dx / current.scale, fx.dy / current.scale);
            break;
          case 'dragEnd':
          case 'dragCancel':
            endDrag(fx.type === 'dragCancel');
            break;
        }
      }
    },
    [limits, setViewport],
  );

  /** The selected item under the finger, if it may be dragged: it then drags instead of panning. */
  const dragTargetAt = (p: Point): string | undefined => {
    const { viewport: v, selection: sel } = useUi.getState();
    const doc = useDocument.getState().project;
    if (!v || !sel || !doc) return undefined;
    const b = activeBeta(doc);
    const hit = hitTest(b, doc.background.aspectRatio, screenToWorld(p, v), v.scale);
    return hit && hit.id === sel.id && isEditable(b, hit.layer) ? hit.id : undefined;
  };

  /** Tap: select what is under the finger, else place with the armed tool, else deselect. */
  const onTap = (world: Point, scale: number) => {
    const doc = useDocument.getState().project;
    if (!doc) return;
    const ui = useUi.getState();
    const b = activeBeta(doc);
    const ratio = doc.background.aspectRatio;
    const hit = hitTest(b, ratio, world, scale);
    if (hit) return ui.select({ type: hit.type, id: hit.id });
    const tool = ui.tool;
    const layer = tool && (tool.type === 'node' ? 'movement' : layerOfMarker(tool.kind));
    if (!tool || !layer || !insideBox(world, ratio) || !isEditable(b, layer)) return ui.select(null);
    const id = newId();
    const pos = toNormalized(world, ratio);
    const { edit } = useDocument.getState();
    if (tool.type === 'node') {
      edit((p) => addNode(p, tool.limb, pos, ui.sameMove, id));
      if (ui.sameMove) ui.setSameMove(false);
      ui.select({ type: 'node', id });
    } else {
      edit((p) => addMarker(p, tool.kind, pos, id));
      ui.select({ type: 'marker', id });
    }
  };

  /** Relative drag: the item moves by the finger's offset, it does not jump under it. */
  const onDrag = (id: string, dxWorld: number, dyWorld: number) => {
    const doc = useDocument.getState().project;
    if (!doc) return;
    const b = activeBeta(doc);
    const ratio = doc.background.aspectRatio;
    if (!dragging.current || dragging.current.id !== id) {
      const node = b.nodes.find((n) => n.id === id);
      const marker = node ? undefined : b.markers.find((m) => m.id === id);
      const item = node ?? marker;
      if (!item) return;
      dragging.current = { type: node ? 'node' : 'marker', id, from: item.pos };
      beginBatch();
    }
    const start = toWorld(dragging.current.from, ratio);
    setItemPos(toNormalized({ x: start.x + dxWorld, y: start.y + dyWorld }, ratio));
  };

  const setItemPos = (pos: NPoint) => {
    const d = dragging.current;
    if (!d) return;
    useDocument.getState().edit((p) => (d.type === 'node' ? updateNode(p, d.id, { pos }) : updateMarker(p, d.id, { pos })));
  };

  const endDrag = (cancel: boolean) => {
    if (!dragging.current) return;
    dragging.current = null;
    if (cancel) cancelBatch();
    else endBatch();
  };

  const local = (e: { clientX: number; clientY: number }): Point => {
    const r = containerRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = local(e);
    feed({ type: 'down', id: e.pointerId, p, target: dragTargetAt(p) });
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => feed({ type: 'move', id: e.pointerId, p: local(e) });
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => feed({ type: 'up', id: e.pointerId, p: local(e) });
  const onPointerCancel = (e: PointerEvent<HTMLDivElement>) => feed({ type: 'cancel', id: e.pointerId });

  // Desktop: wheel / trackpad pinch zooms around the cursor.
  const onWheel = (e: WheelEvent<HTMLDivElement>) => {
    const current = useUi.getState().viewport;
    if (!current || gesture.current.kind !== 'idle') return;
    const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
    setViewport(zoomAt(current, local(e), factor, limits));
  };

  return (
    <div
      ref={containerRef}
      data-testid="canvas"
      data-mode={background.mode}
      data-pattern={background.blueprint.pattern}
      data-ratio={background.aspectRatio.toFixed(4)}
      data-scale={viewport?.scale.toFixed(4)}
      data-nodes={beta.nodes.length}
      data-markers={beta.markers.length}
      className="relative h-full w-full touch-none overflow-hidden bg-ink select-none"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onWheel={onWheel}
      onContextMenu={(e) => e.preventDefault()}
    >
      {size && viewport && (
        <Stage
          ref={stageRef}
          width={size.width}
          height={size.height}
          x={viewport.x}
          y={viewport.y}
          scaleX={viewport.scale}
          scaleY={viewport.scale}
          listening={false}
        >
          <BackgroundLayer background={background} />
          <ItemsLayers beta={beta} aspectRatio={background.aspectRatio} scale={viewport.scale} selection={selection} />
        </Stage>
      )}
    </div>
  );
}
